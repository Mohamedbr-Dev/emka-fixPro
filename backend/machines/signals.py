# Probleme updates its machine itself, in Probleme.save().
from django.db.models.signals import post_save
from django.dispatch import receiver
from .models import Intervention, Tache

@receiver(post_save, sender=Intervention)
def update_machine_status_intervention(sender, instance, **kwargs):
    try:
        instance.machine.update_status_based_on_related()
    except Exception as e:
        print(f"Error updating machine status for intervention {instance.id}: {e}")

@receiver(post_save, sender=Tache)
def update_machine_status_tache(sender, instance, **kwargs):
    machine = instance.get_related_machine()
    if machine:
        try:
            machine.update_status_based_on_related()
        except Exception as e:
            print(f"Error updating machine status for tache {instance.id}: {e}")
