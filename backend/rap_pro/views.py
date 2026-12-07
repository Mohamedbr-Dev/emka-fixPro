# backend_django/probleme/views.py
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework import generics
from rest_framework.views import APIView
from notifications.models import Notification
from notifications.service import notify
from users.demo import AnalysisThrottle
from users.permissions import MAINTENANCE_TEAM, MANAGERS, RolePermission
from .models import Probleme, Rapport
from .tasks import analyze_for_technician, analyze_probleme, enqueue
from .serializers import (
    AnalysisRequestSerializer,
    ProblemeSerializer,
    ProblemeCreateSerializer,
    RecommendationAcceptanceSerializer,
    RapportSerializer
)

# After this long, a pending analysis is considered lost and may be restarted.
ANALYSIS_TIMEOUT = timedelta(minutes=20)


class ProblemeViewSet(viewsets.ModelViewSet):
    # select_related/prefetch_related avoid N+1 queries: the serializer nests
    # machine, operateur, technicien and images for every Probleme.
    queryset = (
        Probleme.objects
        .select_related("machine", "operateur", "technicien")
        .prefetch_related("images")
        .order_by("-dateSignalement")
    )
    serializer_class = ProblemeSerializer
    permission_classes = [RolePermission]
    delete_roles = MANAGERS
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @property
    def write_roles(self):
        # Anyone may report a problem; only the maintenance team edits one.
        # record_acceptance and analyze check ownership themselves.
        return None if self.action in ("create", "record_acceptance", "analyze") else MAINTENANCE_TEAM

    def get_throttles(self):
        starts_analysis = self.action in ("create", "analyze", "analyze_technician")
        return [AnalysisThrottle()] if starts_analysis else []

    def get_serializer_class(self):
        if self.action == "create":
            return ProblemeCreateSerializer
        return ProblemeSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context.update({"request": self.request})
        return context

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        language = serializer.validated_data["language"]
        with transaction.atomic():
            probleme = serializer.save(status="ouvert")  # only the maintenance team changes it
            self._start(probleme, analyze_probleme, language, "ai_status", "ai_requested_at")
        # Read it back: the analysis may already have updated the row.
        probleme = self.get_queryset().get(pk=probleme.pk)
        data = ProblemeSerializer(probleme, context=self.get_serializer_context()).data
        return Response(data, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def perform_update(self, serializer):
        previous = serializer.instance.technicien_id
        probleme = serializer.save()
        technicien = probleme.technicien
        if technicien is None or technicien.pk in (previous, self.request.user.pk):
            return
        notify(
            sender=self.request.user, receiver=technicien, probleme=probleme, kind=Notification.ASSIGNED,
            message=f"La panne #{probleme.pk} ({probleme.machine.nom}) vous est assignée : {probleme.description}")

    def _start(self, probleme, task, language, status_field, time_field):
        """Claim the analysis and queue it; False when one is already running."""
        now = timezone.now()
        running = Q(**{status_field: Probleme.AI_PENDING, f"{time_field}__gt": now - ANALYSIS_TIMEOUT})
        claimed = Probleme.objects.filter(pk=probleme.pk).exclude(running).update(
            **{status_field: Probleme.AI_PENDING, time_field: now})
        if claimed:
            transaction.on_commit(lambda: enqueue(task, probleme.pk, language, status_field))
        return bool(claimed)

    def _analysis_response(self, request, probleme, *args):
        serializer = AnalysisRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            started = self._start(probleme, args[0], serializer.validated_data["language"], *args[1:])
        if not started:
            return Response({"detail": "An analysis is already running."}, status=status.HTTP_409_CONFLICT)
        return Response({"detail": "Analysis started."}, status=status.HTTP_202_ACCEPTED)

    @action(detail=True, methods=["post"])
    def analyze(self, request, pk=None):
        probleme = self.get_object()
        if probleme.operateur_id != request.user.id and request.user.role not in MAINTENANCE_TEAM:
            raise PermissionDenied()
        return self._analysis_response(request, probleme, analyze_probleme, "ai_status", "ai_requested_at")

    @action(detail=True, methods=["post"], url_path="analyze-technician")
    def analyze_technician(self, request, pk=None):
        return self._analysis_response(
            request, self.get_object(), analyze_for_technician,
            "ai_technician_status", "ai_technician_requested_at")

    @action(detail=False, methods=["post"], url_path="record-acceptance", serializer_class=RecommendationAcceptanceSerializer)
    def record_acceptance(self, request):
        serializer = RecommendationAcceptanceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        probleme_id = serializer.validated_data["probleme_id"]
        try:
            probleme_instance = Probleme.objects.get(pk=probleme_id)
        except Probleme.DoesNotExist:
            return Response({"detail": f"Probleme with id {probleme_id} not found."}, status=status.HTTP_404_NOT_FOUND)
        if probleme_instance.operateur_id != request.user.id and request.user.role not in MAINTENANCE_TEAM:
            raise PermissionDenied()
        updated_instance = serializer.update(probleme_instance, serializer.validated_data)
        response_serializer = ProblemeSerializer(updated_instance, context=self.get_serializer_context())
        return Response(response_serializer.data, status=status.HTTP_200_OK)

class OwnRapportsMixin:
    """Managers see every report, other people only the ones they wrote."""
    serializer_class = RapportSerializer
    permission_classes = [RolePermission]

    def get_queryset(self):
        rapports = Rapport.objects.select_related("auteur").order_by("-date_creation", "-id")
        if self.request.user.role in MANAGERS:
            return rapports
        return rapports.filter(auteur=self.request.user)

class RapportListCreateView(OwnRapportsMixin, generics.ListCreateAPIView):
    write_roles = None

    def perform_create(self, serializer):
        serializer.save(auteur=self.request.user)

class RapportDetailView(OwnRapportsMixin, generics.RetrieveUpdateDestroyAPIView):
    write_roles = MANAGERS

class RapportGenererPDFView(APIView):
    def post(self, request, pk):
        try:
            rapport = Rapport.objects.get(pk=pk)
            rapport.generer_pdf()
            return Response({"message": "PDF généré avec succès (simulation)."})
        except Rapport.DoesNotExist:
            return Response({"error": "Rapport non trouvé."}, status=404)
