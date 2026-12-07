from django.conf import settings
from django.db import models
from django.utils import timezone

class Machine(models.Model):
    STATUT_CHOICES = [
        ('Fonctionnel', 'Fonctionnel'),
        ('En panne', 'En panne'),
        ('Maintenance', 'Maintenance'),
    ]
    nom = models.CharField(max_length=255)
    type = models.CharField(max_length=100)
    statut = models.CharField(max_length=50, choices=STATUT_CHOICES, default='Fonctionnel')
    dateDerniereMaintenance = models.DateTimeField(default=timezone.now)
    image = models.ImageField(upload_to='machine_images/', null=True, blank=True)

    def mettreAJourStatut(self, nouveau_statut):
        self.statut = nouveau_statut
        self.save()

    def update_status_based_on_related(self):
        """Update Machine.statut based on related Probleme, Intervention, and Tache."""
        from rap_pro.models import Probleme
        problemes = Probleme.objects.filter(machine=self)
        interventions = self.interventions.all()
        taches = Tache.objects.filter(intervention__machine=self)

        try:
            # Check if any Probleme is critical
            if problemes.filter(status__in=['ouvert', 'en_cours']).exists():
                self.mettreAJourStatut('En panne')
                return

            # Check if any Intervention or Tache is in progress
            if interventions.filter(status='En cours').exists() or taches.filter(statut='En cours').exists():
                self.mettreAJourStatut('Maintenance')
                return

            # If all related objects are resolved/terminated, set to Fonctionnel
            if (not problemes.exists() or problemes.filter(status__in=['resolu', 'ferme']).count() == problemes.count()) and \
               (not interventions.exists() or interventions.filter(status='Terminé').count() == interventions.count()) and \
               (not taches.exists() or taches.filter(statut='Terminé').count() == taches.count()):
                self.mettreAJourStatut('Fonctionnel')
        except Exception as e:
            print(f"Error in update_status_based_on_related for machine {self.nom}: {e}")
            self.mettreAJourStatut('Fonctionnel')

    def __str__(self):
        return f"{self.nom} ({self.statut})"

class Schedule(models.Model):
    date_creation = models.DateTimeField(auto_now_add=True)
    tache = models.ForeignKey('Tache', on_delete=models.CASCADE, related_name='schedules', null=True, blank=True)
    
    def __str__(self):
        return f"Schedule {self.id} - {self.date_creation}"

class Intervention(models.Model):
    STATUT_CHOICES = [
        ('En attente', 'En attente'),
        ('En cours', 'En cours'),
        ('Terminé', 'Terminé'),
    ]
    description = models.TextField()
    dateDebut = models.DateTimeField(default=timezone.now)
    dateFin = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=50, choices=STATUT_CHOICES, default='En attente')
    machine = models.ForeignKey(Machine, on_delete=models.CASCADE, related_name='interventions')

    class Meta:
        indexes = [models.Index(fields=["status"])]

    def ajouterTache(self, tache):
        tache.intervention = self
        tache.save()

    def finaliser(self):
        self.status = 'Terminé'
        self.dateFin = timezone.now()
        self.machine.dateDerniereMaintenance = self.dateFin
        self.save()  # the signal updates and saves the machine

    def __str__(self):
        return f"Intervention {self.id} - {self.status}"

class Tache(models.Model):
    EN_ATTENTE = 'En attente'
    EN_COURS = 'En cours'
    TERMINE = 'Terminé'
    
    STATUT_CHOICES = [
        (EN_ATTENTE, 'En attente'),
        (EN_COURS, 'En cours'),
        (TERMINE, 'Terminé'),
    ]

    PRIORITY_CHOICES = [
        ('normal', 'Normal'),
        ('urgent', 'Urgent'),
    ]

    description = models.TextField()
    technicien = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='taches')
    date_debut = models.DateTimeField()
    date_fin = models.DateTimeField(null=True, blank=True)
    statut = models.CharField(max_length=20, choices=STATUT_CHOICES, default=EN_ATTENTE)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_taches')
    schedule = models.ForeignKey(Schedule, on_delete=models.SET_NULL, null=True, blank=True, related_name='taches')
    intervention = models.ForeignKey(Intervention, on_delete=models.CASCADE, related_name='taches_intervention', null=True, blank=True)
    isAI = models.BooleanField(default=False)
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default='normal')

    class Meta:
        indexes = [models.Index(fields=["statut"])]

    def accomplir(self):
        self.statut = self.TERMINE
        self.date_fin = timezone.now()
        self.save()
        machine = self.get_related_machine()
        if machine:
            machine.update_status_based_on_related()
        return True

    def get_related_machine(self):
        if self.intervention:
            return self.intervention.machine
        return None

    def __str__(self):
        return f"Tâche {self.id} - {self.statut}"