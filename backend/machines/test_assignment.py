"""Assigning work to technicians, and machine status following that work."""
from django.utils import timezone
from rest_framework.test import APITestCase

from machines.models import Intervention, Machine, Tache
from users.models import Utilisateur


def make_user(numidentif, role):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role,
        first_name="F", last_name=str(numidentif))


class TaskAssignmentTests(APITestCase):
    def setUp(self):
        self.responsable = make_user(1, "Responsable")
        self.tech = make_user(2, "Technicien")
        self.operateur = make_user(3, "Operateur")
        self.client.force_authenticate(self.responsable)

    def create(self, **data):
        return self.client.post("/taches/", {"description": "d", "date_debut": "2026-01-05", **data}, format="json")

    def test_task_can_be_assigned_to_a_signed_up_technician(self):
        resp = self.create(technicien=self.tech.id)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Tache.objects.get().technicien, self.tech)

    def test_assignment_can_be_changed_and_removed(self):
        tache = Tache.objects.create(description="d", date_debut=timezone.now())
        url = f"/taches/{tache.id}/"
        self.assertEqual(self.client.patch(url, {"technicien": self.tech.id}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(url, {"technicien": None}, format="json").data["technicien"], None)

    def test_only_technicians_can_be_assigned(self):
        self.assertEqual(self.create(technicien=self.operateur.id).status_code, 400)

    def test_technicians_endpoint_lists_technician_accounts(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.get("/techniciens/")
        self.assertEqual([t["id"] for t in resp.data], [self.tech.id])
        self.assertNotIn("password", resp.data[0])

    def test_technicians_endpoint_hides_private_data(self):
        self.client.force_authenticate(self.operateur)
        technician = self.client.get("/techniciens/").data[0]
        self.assertEqual(set(technician), {"id", "username", "first_name", "last_name", "image"})

    def test_tasks_can_be_filtered(self):
        self.create(priority="urgent")
        self.create(isAI=True)
        self.create()
        self.assertEqual(len(self.client.get("/taches/?priority=urgent").data), 1)
        self.assertEqual(len(self.client.get("/taches/?isAI=true").data), 1)
        self.assertEqual(len(self.client.get("/taches/").data), 3)


class MachineStatusTests(APITestCase):
    def setUp(self):
        self.machine = Machine.objects.create(nom="M", type="t")

    def status(self):
        self.machine.refresh_from_db()
        return self.machine.statut

    def test_started_intervention_puts_machine_in_maintenance(self):
        Intervention.objects.create(description="d", machine=self.machine, status="En cours")
        self.assertEqual(self.status(), "Maintenance")

    def test_finished_intervention_restores_machine_and_records_the_date(self):
        old = timezone.now() - timezone.timedelta(days=200)
        Machine.objects.filter(pk=self.machine.pk).update(dateDerniereMaintenance=old)
        intervention = Intervention.objects.create(description="d", machine=self.machine, status="En cours")
        intervention.finaliser()
        self.assertEqual(self.status(), "Fonctionnel")
        self.assertGreater(self.machine.dateDerniereMaintenance, old)

    def test_started_task_puts_machine_in_maintenance(self):
        intervention = Intervention.objects.create(description="d", machine=self.machine)
        Tache.objects.create(description="t", date_debut=timezone.now(), statut="En cours", intervention=intervention)
        self.assertEqual(self.status(), "Maintenance")


class ResponsableVisibilityTests(APITestCase):
    def test_responsable_sees_their_team_only(self):
        responsable = make_user(1, "Responsable")
        team = [make_user(2, "Technicien"), make_user(3, "Operateur"), make_user(4, "Magasinier")]
        admin = make_user(5, "Admin")
        self.client.force_authenticate(responsable)
        ids = {u["id"] for u in self.client.get("/utilisateurs/").data}
        self.assertEqual(ids, {u.id for u in team} | {responsable.id})
        self.assertEqual(self.client.get(f"/utilisateurs/{team[0].id}/").status_code, 200)
        self.assertEqual(self.client.get(f"/utilisateurs/{admin.id}/").status_code, 404)
        self.assertEqual(self.client.patch(f"/utilisateurs/{team[0].id}/", {"numtel": "1"}).status_code, 403)
