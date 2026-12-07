# backend_django/probleme/serializers.py
import os
import uuid

from django.core.files.storage import default_storage
from django.db import transaction
from rest_framework import serializers
from .models import Probleme, ProblemeImage, Rapport
from machines.serializers import MachineSerializer
from users.models import Utilisateur
from users.permissions import TECHNICIEN
from users.serializers import PublicUserSerializer
from machines.models import Machine

LANGUAGES = ["ar", "en", "fr"]
MAX_IMAGES = 5
MAX_IMAGE_BYTES = 10 * 1024 * 1024


def validate_image_size(image):
    if image.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError("Image larger than 10 MB.")


class ProblemeImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProblemeImage
        fields = ["id", "image_path_or_url", "url", "uploaded_at"]

    def get_url(self, image):
        path = image.image_path_or_url
        return path if path.startswith(("http://", "https://")) else default_storage.url(path)


class AnalysisRequestSerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=LANGUAGES, default="fr")

AI_FIELDS = [
    "ai_status",
    "ai_analysis",
    "ai_recommendations",
    "ai_estimated_time",
    "ai_potential_causes",
    "ai_severity",
    "ai_required_tools",
    "ai_image_analysis",
    "ai_analysis_completed",
    "ai_accepted",
    "ai_feedback",
    "ai_technician_status",
    "ai_technician_analysis",
    "ai_technician_solutions",
    "ai_technician_precautions",
]


class ProblemeSerializer(serializers.ModelSerializer):
    machine = MachineSerializer(read_only=True)
    operateur = PublicUserSerializer(read_only=True)
    technicien = PublicUserSerializer(read_only=True, allow_null=True)
    images = ProblemeImageSerializer(many=True, read_only=True)
    machine_id = serializers.PrimaryKeyRelatedField(
        write_only=True, required=False, source="machine", queryset=Machine.objects.all())
    technicien_id = serializers.PrimaryKeyRelatedField(
        write_only=True, required=False, allow_null=True, source="technicien",
        queryset=Utilisateur.objects.filter(role=TECHNICIEN))

    class Meta:
        model = Probleme
        fields = [
            "id",
            "description",
            "status", 
            "dateSignalement",
            "dateResolution",
            "operateur",
            "technicien",
            "machine",
            "machine_id",
            "technicien_id",
            "images",
            *AI_FIELDS,
        ]
        # Everything about the analysis is written by the background tasks only.
        read_only_fields = ["id", "dateSignalement", "dateResolution", "operateur", "technicien", "machine", "images", *AI_FIELDS]

class ProblemeCreateSerializer(serializers.ModelSerializer):
    machine_id = serializers.PrimaryKeyRelatedField(source="machine", queryset=Machine.objects.all())
    images = serializers.ListField(
        child=serializers.ImageField(validators=[validate_image_size]),
        required=False, max_length=MAX_IMAGES, write_only=True)
    language = serializers.ChoiceField(choices=LANGUAGES, default="fr", write_only=True)

    class Meta:
        model = Probleme
        fields = ["description", "status", "machine_id", "images", "language"]

    def create(self, validated_data):
        images = validated_data.pop("images", [])
        validated_data.pop("language")
        with transaction.atomic():
            probleme = Probleme.objects.create(operateur=self.context["request"].user, **validated_data)
            for image in images:
                # A generated name: the original one is chosen by the user.
                extension = os.path.splitext(image.name)[1].lower()
                path = default_storage.save(f"probleme_images/{probleme.id}/{uuid.uuid4().hex}{extension}", image)
                ProblemeImage.objects.create(probleme=probleme, image_path_or_url=path)
        return probleme


class RecommendationAcceptanceSerializer(serializers.Serializer):
    probleme_id = serializers.IntegerField()
    accepted = serializers.BooleanField()
    feedback = serializers.CharField(required=False, allow_blank=True)

    def update(self, instance, validated_data):
        instance.ai_accepted = validated_data.get("accepted", instance.ai_accepted)
        instance.ai_feedback = validated_data.get("feedback", instance.ai_feedback)
        instance.save()
        return instance

class RapportSerializer(serializers.ModelSerializer):
    auteur = PublicUserSerializer(read_only=True)

    class Meta:
        model = Rapport
        fields = ['id', 'date_creation', 'type', 'contenu', 'auteur']
        read_only_fields = ['date_creation']
