from django.db import models
from django.conf import settings
from machines.models import Machine
from django.utils import timezone

class Probleme(models.Model):
    STATUT_CHOICES = [
        ("ouvert", "Ouvert"),
        ("en_cours", "En cours"),
        ("resolu", "Résolu"),
        ("ferme", "Fermé"),
    ]

    AI_PENDING, AI_DONE, AI_FAILED = "pending", "done", "failed"
    AI_STATUS_CHOICES = [(AI_PENDING, "Pending"), (AI_DONE, "Done"), (AI_FAILED, "Failed")]

    description = models.TextField()
    status = models.CharField(max_length=20, choices=STATUT_CHOICES, default="ouvert")
    dateSignalement = models.DateTimeField(auto_now_add=True)
    dateResolution = models.DateTimeField(null=True, blank=True)
    operateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="problemes_operateurs",
    )
    technicien = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="problemes_techniciens",
    )
    machine = models.ForeignKey(Machine, on_delete=models.CASCADE, related_name='problemes')
    
    ai_analysis = models.TextField(null=True, blank=True)
    ai_recommendations = models.TextField(null=True, blank=True)
    ai_estimated_time = models.CharField(max_length=100, null=True, blank=True)
    ai_potential_causes = models.JSONField(null=True, blank=True)
    ai_severity = models.CharField(max_length=20, null=True, blank=True)
    ai_required_tools = models.JSONField(null=True, blank=True)
    ai_image_analysis = models.TextField(null=True, blank=True)
    ai_analysis_completed = models.BooleanField(default=False)
    ai_accepted = models.BooleanField(null=True, blank=True)
    ai_feedback = models.TextField(null=True, blank=True)
    ai_status = models.CharField(max_length=10, choices=AI_STATUS_CHOICES, null=True, blank=True)
    ai_requested_at = models.DateTimeField(null=True, blank=True)

    ai_technician_status = models.CharField(max_length=10, choices=AI_STATUS_CHOICES, null=True, blank=True)
    ai_technician_requested_at = models.DateTimeField(null=True, blank=True)
    ai_technician_analysis = models.TextField(null=True, blank=True)
    ai_technician_solutions = models.TextField(null=True, blank=True)
    ai_technician_precautions = models.TextField(null=True, blank=True)

    class Meta:
        # Hot paths: list ordered by -dateSignalement and filtering by status.
        ordering = ["-dateSignalement"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["-dateSignalement"]),
        ]

    def save(self, *args, **kwargs):
        if self.status not in ("resolu", "ferme"):
            self.dateResolution = None
        elif self.dateResolution is None:
            self.dateResolution = timezone.now()
        super().save(*args, **kwargs)
        try:
            self.machine.update_status_based_on_related()
        except Exception as e:
            print(f"Error updating machine status for probleme {self.id}: {e}")

    def __str__(self):
        return f"Problème {self.id} sur {self.machine.nom} ({self.status})"

class ProblemeImage(models.Model):
    probleme = models.ForeignKey(Probleme, related_name="images", on_delete=models.CASCADE)
    image_path_or_url = models.CharField(max_length=512)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Image for Probleme {self.probleme} - {self.image_path_or_url[:50]}"

class Rapport(models.Model):
    date_creation = models.DateField(default=timezone.localdate)
    type = models.CharField(max_length=255, blank=True, null=True)
    contenu = models.TextField()
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="rapports")

    def generer_pdf(self):
        pass

    def envoyer_par_email(self, destinataire):
        pass

    def afficher_details(self):
        return f"Type: {self.type}, Contenu: {self.contenu[:50]}..."

    def __str__(self):
        return f"Rapport {self.id} - {self.type if self.type else 'Sans type'}"