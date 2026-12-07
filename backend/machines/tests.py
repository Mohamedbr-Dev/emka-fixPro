from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from users.models import Utilisateur
from machines.models import Machine, Intervention, Tache


def make_user(numidentif=1, role="Admin", email="admin@test.com"):
    return Utilisateur.objects.create_user(
        username=email,
        email=email,
        password="pass1234",
        numidentif=numidentif,
        role=role,
    )


class MachineCRUDTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)

    def test_create_and_list_machine(self):
        resp = self.client.post(
            reverse("machine-list-create"),
            {"nom": "Press A", "type": "Hydraulic"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertEqual(resp.data["statut"], "Fonctionnel")

        resp = self.client.get(reverse("machine-list-create"))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)

    def test_update_and_delete_machine(self):
        machine = Machine.objects.create(nom="M1", type="T1")
        url = reverse("machine-detail", args=[machine.id])

        resp = self.client.patch(url, {"statut": "Maintenance"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        machine.refresh_from_db()
        self.assertEqual(machine.statut, "Maintenance")

        resp = self.client.delete(url)
        self.assertEqual(resp.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Machine.objects.filter(id=machine.id).exists())

    def test_requires_authentication(self):
        self.client.force_authenticate(user=None)
        resp = self.client.get(reverse("machine-list-create"))
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)


class InterventionTacheFlowTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)
        self.machine = Machine.objects.create(nom="M1", type="T1")

    def test_finalize_intervention_updates_machine(self):
        intervention = Intervention.objects.create(
            description="fix", machine=self.machine, status="En cours"
        )
        self.machine.statut = "Maintenance"
        self.machine.save()

        url = reverse("intervention-finaliser", args=[intervention.id])
        resp = self.client.post(url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        intervention.refresh_from_db()
        self.assertEqual(intervention.status, "Terminé")
        self.assertIsNotNone(intervention.dateFin)

    def test_accomplir_tache(self):
        intervention = Intervention.objects.create(
            description="fix", machine=self.machine
        )
        tache = Tache.objects.create(
            description="task",
            date_debut=timezone.now(),
            intervention=intervention,
        )
        url = reverse("tache-accomplir", args=[tache.id])
        resp = self.client.post(url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        tache.refresh_from_db()
        self.assertEqual(tache.statut, Tache.TERMINE)
        self.assertIsNotNone(tache.date_fin)

    def test_finalize_missing_intervention_returns_404(self):
        resp = self.client.post(reverse("intervention-finaliser", args=[9999]))
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
