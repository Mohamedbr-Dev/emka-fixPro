# backend/machines/views.py
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from users.permissions import MAINTENANCE_TEAM, MANAGERS, RolePermission
from .models import Machine, Intervention, Tache, Schedule
from .serializers import MachineSerializer, InterventionSerializer, TacheSerializer, ScheduleSerializer

class MachineListCreateView(generics.ListCreateAPIView):
    queryset = Machine.objects.all()
    serializer_class = MachineSerializer
    permission_classes = [RolePermission]
    write_roles = MANAGERS

class MachineDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Machine.objects.all()
    serializer_class = MachineSerializer
    permission_classes = [RolePermission]
    write_roles = MANAGERS

class InterventionListCreateView(generics.ListCreateAPIView):
    queryset = Intervention.objects.all()
    serializer_class = InterventionSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

class InterventionDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Intervention.objects.all()
    serializer_class = InterventionSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

class InterventionFinalizeView(APIView):
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

    def post(self, request, pk):
        try:
            intervention = Intervention.objects.get(pk=pk)
            intervention.finaliser()
            return Response({'message': 'Intervention finalisée avec succès.'})
        except Intervention.DoesNotExist:
            return Response({'error': 'Intervention non trouvée.'}, status=404)

class TacheListCreateView(generics.ListCreateAPIView):
    queryset = Tache.objects.all()
    serializer_class = TacheSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("priority"):
            queryset = queryset.filter(priority=params["priority"])
        if params.get("isAI"):
            queryset = queryset.filter(isAI=params["isAI"].lower() == "true")
        return queryset


class TacheDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Tache.objects.all()
    serializer_class = TacheSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

class TacheAccomplirView(APIView):
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

    def post(self, request, pk):
        try:
            tache = Tache.objects.get(pk=pk)
            tache.accomplir()
            return Response({'message': 'Tâche accomplie avec succès.'})
        except Tache.DoesNotExist:
            return Response({'error': 'Tâche non trouvée.'}, status=404)

class ScheduleListCreateView(generics.ListCreateAPIView):
    queryset = Schedule.objects.all()
    serializer_class = ScheduleSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM

class ScheduleDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Schedule.objects.all()
    serializer_class = ScheduleSerializer
    permission_classes = [RolePermission]
    write_roles = MAINTENANCE_TEAM
