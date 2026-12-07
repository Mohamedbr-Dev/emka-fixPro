from rest_framework import serializers
from .models import Machine, Intervention, Tache, Schedule
from users.models import Utilisateur
from users.permissions import TECHNICIEN

class MachineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Machine
        fields = '__all__'

class InterventionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Intervention
        fields = '__all__'

class TacheSerializer(serializers.ModelSerializer):
    technicien = serializers.PrimaryKeyRelatedField(
        queryset=Utilisateur.objects.filter(role=TECHNICIEN), required=False, allow_null=True)
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=Utilisateur.objects.filter(role=TECHNICIEN), required=False, allow_null=True)

    class Meta:
        model = Tache
        fields = ['id', 'description', 'technicien', 'date_debut', 'date_fin', 'statut', 'assigned_to', 'schedule', 'intervention', 'isAI', 'priority']
        extra_kwargs = {
            'schedule': {'required': False},
            'intervention': {'required': False}
        }
class ScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Schedule
        fields = '__all__'
