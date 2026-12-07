from django.db import transaction
from django.db.models import F
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import PieceDeRechange, StockPiece, Stock, PieceRequest
from .serializers import PieceDeRechangeSerializer, PieceRequestSerializer, StockPieceSerializer, StockSerializer
from .permissions import IsMagasinierOrReadOnly
from notifications.service import notify
from users.permissions import MAGASINIER
from django.contrib.auth import get_user_model

User = get_user_model()

class PieceDeRechangeViewSet(viewsets.ModelViewSet):
    # prefetch images: the serializer nests image_list for every piece.
    queryset = PieceDeRechange.objects.prefetch_related("images").all()
    serializer_class = PieceDeRechangeSerializer
    permission_classes = [permissions.IsAuthenticated, IsMagasinierOrReadOnly]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.images.all().delete()
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)

class StockPieceViewSet(viewsets.ModelViewSet):
    # select_related stock/piece and prefetch the nested piece images to
    # avoid N+1 from the nested PieceDeRechangeSerializer.
    queryset = (
        StockPiece.objects
        .select_related("stock", "piece")
        .prefetch_related("piece__images")
    )
    serializer_class = StockPieceSerializer
    permission_classes = [IsMagasinierOrReadOnly]
    # Quantities change through pieces and approved requests only.
    http_method_names = ["get", "delete", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        stock_id = self.request.query_params.get("stock")
        piece_id = self.request.query_params.get("piece")
        if stock_id:
            queryset = queryset.filter(stock__id=stock_id)
        if piece_id:
            queryset = queryset.filter(piece__id=piece_id)
        return queryset

    @action(detail=False, methods=["delete"])
    def delete_by_piece(self, request):
        piece_id = request.query_params.get("piece")
        if not piece_id:
            return Response({"error": "Piece ID is required"}, status=status.HTTP_400_BAD_REQUEST)
        deleted, _ = StockPiece.objects.filter(piece__id=piece_id).delete()
        if deleted:
            return Response(status=status.HTTP_204_NO_CONTENT)
        return Response({"error": "StockPiece not found"}, status=status.HTTP_404_NOT_FOUND)

class StockViewSet(viewsets.ModelViewSet):
    queryset = Stock.objects.all()
    serializer_class = StockSerializer
    permission_classes = [IsMagasinierOrReadOnly]

class PieceRequestViewSet(viewsets.ModelViewSet):
    # select_related requester/piece/stock: the serializer nests requester and
    # the validate()/str paths touch piece and stock.
    queryset = PieceRequest.objects.select_related("requester", "piece", "stock").order_by("-created_at", "-id")
    serializer_class = PieceRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    # A request only changes through approve/reject.
    http_method_names = ["get", "post", "head", "options"]

    @transaction.atomic
    def perform_create(self, serializer):
        piece_request = serializer.save(requester=self.request.user)
        message = f"Demande de pièce : {piece_request.quantite} x {piece_request.piece.name}"
        if piece_request.comment:
            message += f" ({piece_request.comment})"
        for magasinier in User.objects.filter(role=MAGASINIER):
            notify(sender=self.request.user, receiver=magasinier, message=message,
                   piece_request=piece_request, kind="piece_request")

    def _answer(self, piece_request, status, label):
        piece_request.status = status
        piece_request.save(update_fields=["status"])
        if piece_request.requester and piece_request.requester != self.request.user:
            notify(sender=self.request.user, receiver=piece_request.requester, piece_request=piece_request,
                   kind=f"request_{status}",
                   message=f"Demande {label} : {piece_request.quantite} x {piece_request.piece.name}")

    def _lock_pending(self):
        """The request, locked until the end of the transaction, or None if already handled."""
        piece_request = PieceRequest.objects.select_for_update().get(pk=self.get_object().pk)
        return piece_request if piece_request.status == "pending" else None

    @action(detail=True, methods=["post"], permission_classes=[IsMagasinierOrReadOnly])
    @transaction.atomic
    def approve(self, request, pk=None):
        piece_request = self._lock_pending()
        if piece_request is None:
            return Response({"detail": "Request is not pending."}, status=status.HTTP_400_BAD_REQUEST)
        stock_piece = (
            StockPiece.objects.select_for_update()
            .filter(stock=piece_request.stock_id, piece=piece_request.piece_id).first())
        if stock_piece is None or stock_piece.quantite < piece_request.quantite:
            return Response({"detail": "Insufficient stock quantity."}, status=status.HTTP_400_BAD_REQUEST)
        stock_piece.quantite -= piece_request.quantite
        stock_piece.save(update_fields=["quantite"])
        PieceDeRechange.objects.filter(pk=piece_request.piece_id).update(quantite=F("quantite") - piece_request.quantite)
        self._answer(piece_request, "approved", "approuvée")
        return Response({"detail": "Request approved and stock updated."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], permission_classes=[IsMagasinierOrReadOnly])
    @transaction.atomic
    def reject(self, request, pk=None):
        piece_request = self._lock_pending()
        if piece_request is None:
            return Response({"detail": "Request is not pending."}, status=status.HTTP_400_BAD_REQUEST)
        self._answer(piece_request, "rejected", "refusée")
        return Response({"detail": "Request rejected."}, status=status.HTTP_200_OK)
