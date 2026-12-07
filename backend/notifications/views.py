from rest_framework import viewsets, permissions, status, serializers 
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.decorators import action
from .models import Notification
from .serializers import NotificationSerializer
from .service import notify
from rap_pro.models import Probleme 
from django.contrib.auth import get_user_model
import logging

User = get_user_model()
logger = logging.getLogger(__name__)

class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # Users should only see notifications sent *to* them
        return Notification.objects.filter(receiver=self.request.user).select_related("sender", "probleme", "probleme__machine") # Optimize query

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        # One notification per technician: there is no single object to return.
        return Response({"detail": "Technicians notified."}, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        sender = self.request.user
        probleme_id = self.request.data.get("probleme_id")
        message_content = serializer.validated_data.get("message", "Nouveau problème signalé")

        technicians = User.objects.filter(role="Technicien")

        linked_probleme = None
        if probleme_id:
            try:
                probleme_id_int = int(probleme_id)
                linked_probleme = Probleme.objects.get(id=probleme_id_int)
            except Probleme.DoesNotExist:
                logger.warning(f"Probleme with id {probleme_id} not found, proceeding without linking.")
            except (ValueError, TypeError):
                logger.warning(f"Invalid probleme_id format: '{probleme_id}', proceeding without linking.")

        if not technicians.exists():
            logger.warning(f"No technicians found to send notification from {sender.username}")
            return

        for technician in technicians:
            notify(sender=sender, receiver=technician, message=message_content, probleme=linked_probleme,
                   kind="reported" if linked_probleme else "")

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def mark_as_read(self, request, pk=None):
        try:
            notification = self.get_queryset().get(pk=pk, receiver=request.user)
            if not notification.read:
                notification.read = True
                notification.save(update_fields=["read"])
            return Response({"status": "marked as read"}, status=status.HTTP_200_OK)
        except Notification.DoesNotExist:
            return Response({"error": "Notification not found or not yours"}, status=status.HTTP_404_NOT_FOUND)


    @action(detail=True, methods=["get"], permission_classes=[IsAuthenticated])
    def retrieve_notification(self, request, pk=None):
        try:
            notification = self.get_queryset().get(pk=pk)
            serializer = self.get_serializer(notification)
            return Response(serializer.data, status=status.HTTP_200_OK)
        except Notification.DoesNotExist:
            return Response({"error": "Notification not found or not accessible."}, status=status.HTTP_404_NOT_FOUND)
