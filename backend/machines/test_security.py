"""Security regression tests: who may change machines and maintenance work."""
from django.utils import timezone
from rest_framework.test import APITestCase

from machines.models import Intervention, Machine, Tache
from users.models import Utilisateur

ROLES = ["Admin", "Responsable", "Technicien", "Operateur", "Magasinier"]


def make_user(numidentif, role):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role)


class MachinePermissionTests(APITestCase):
    def setUp(self):
        self.users = {role: make_user(i, role) for i, role in enumerate(ROLES, start=1)}
        self.machine = Machine.objects.create(nom="M", type="t")
        self.intervention = Intervention.objects.create(description="d", machine=self.machine)
        self.tache = Tache.objects.create(description="d", date_debut=timezone.now())

    def call(self, role, method, url, data=None):
        self.client.force_authenticate(self.users[role])
        return getattr(self.client, method)(url, data, format="json").status_code

    def assert_allowed_only(self, allowed, method, url, data, success):
        for role in ROLES:
            with self.subTest(role):
                expected = success if role in allowed else 403
                self.assertEqual(self.call(role, method, url, data), expected)

    def test_everyone_can_read(self):
        for role in ROLES:
            for url in ("/machines/", "/taches/", "/interventions/", "/schedules/"):
                with self.subTest(role=role, url=url):
                    self.client.force_authenticate(self.users[role])
                    self.assertEqual(self.client.get(url).status_code, 200)

    def test_only_admin_and_responsable_create_machines(self):
        self.assert_allowed_only(
            {"Admin", "Responsable"}, "post", "/machines/", {"nom": "N", "type": "t"}, 201)

    def test_only_admin_and_responsable_edit_machines(self):
        self.assert_allowed_only(
            {"Admin", "Responsable"}, "patch", f"/machines/{self.machine.id}/", {"nom": "N"}, 200)

    def test_operator_cannot_delete_machine(self):
        self.assertEqual(self.call("Operateur", "delete", f"/machines/{self.machine.id}/"), 403)

    def test_only_maintenance_team_creates_tasks(self):
        self.assert_allowed_only(
            {"Admin", "Responsable", "Technicien"}, "post", "/taches/",
            {"description": "d", "date_debut": "2026-01-01T00:00:00Z"}, 201)

    def test_operator_cannot_complete_task(self):
        self.assertEqual(self.call("Operateur", "post", f"/taches/{self.tache.id}/accomplir/"), 403)

    def test_operator_cannot_delete_task(self):
        self.assertEqual(self.call("Operateur", "delete", f"/taches/{self.tache.id}/"), 403)

    def test_technician_can_complete_task(self):
        self.assertEqual(self.call("Technicien", "post", f"/taches/{self.tache.id}/accomplir/"), 200)

    def test_operator_cannot_finalize_intervention(self):
        url = f"/interventions/{self.intervention.id}/finaliser/"
        self.assertEqual(self.call("Operateur", "post", url), 403)

    def test_operator_cannot_delete_intervention(self):
        url = f"/interventions/{self.intervention.id}/"
        self.assertEqual(self.call("Operateur", "delete", url), 403)

    def test_operator_cannot_create_schedule(self):
        self.assertEqual(self.call("Operateur", "post", "/schedules/", {}), 403)
