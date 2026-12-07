"""Security regression tests: problem reports and written reports."""
from rest_framework.test import APITestCase

from machines.models import Machine
from rap_pro.models import Probleme, Rapport
from users.models import Utilisateur


def make_user(numidentif, role):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role)


class ProblemePermissionTests(APITestCase):
    def setUp(self):
        self.reporter = make_user(1, "Operateur")
        self.other = make_user(2, "Operateur")
        self.tech = make_user(3, "Technicien")
        self.responsable = make_user(4, "Responsable")
        self.machine = Machine.objects.create(nom="M", type="t")
        self.probleme = Probleme.objects.create(
            description="d", machine=self.machine, operateur=self.reporter)
        self.url = f"/problemes/{self.probleme.id}/"

    def set_status(self, user):
        self.client.force_authenticate(user)
        return self.client.patch(self.url, {"status": "resolu"}, format="json").status_code

    def test_operator_cannot_change_status(self):
        self.assertEqual(self.set_status(self.reporter), 403)

    def test_technician_can_change_status(self):
        self.assertEqual(self.set_status(self.tech), 200)

    def test_technician_cannot_delete_problem(self):
        self.client.force_authenticate(self.tech)
        self.assertEqual(self.client.delete(self.url).status_code, 403)

    def test_responsable_can_delete_problem(self):
        self.client.force_authenticate(self.responsable)
        self.assertEqual(self.client.delete(self.url).status_code, 204)

    def test_other_operator_cannot_record_acceptance(self):
        self.client.force_authenticate(self.other)
        resp = self.client.post(
            "/problemes/record-acceptance/",
            {"probleme_id": self.probleme.id, "accepted": True}, format="json")
        self.assertEqual(resp.status_code, 403)

    def test_refresh_images_endpoint_is_gone(self):
        self.client.raise_request_exception = False
        self.assertEqual(self.client.get("/refresh-images/").status_code, 404)


class RapportPermissionTests(APITestCase):
    def setUp(self):
        self.operateur = make_user(1, "Operateur")
        self.responsable = make_user(2, "Responsable")
        self.rapport = Rapport.objects.create(contenu="x")
        self.url = f"/rapports/{self.rapport.id}/"

    def test_operator_can_write_report(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.post("/rapports/", {"contenu": "y", "date_creation": "2026-01-01"}, format="json")
        self.assertEqual(resp.status_code, 201)

    def test_operator_cannot_delete_report(self):
        self.client.force_authenticate(self.operateur)
        self.assertEqual(self.client.delete(self.url).status_code, 403)

    def test_responsable_can_delete_report(self):
        self.client.force_authenticate(self.responsable)
        self.assertEqual(self.client.delete(self.url).status_code, 204)


class RapportAuthorTests(APITestCase):
    def setUp(self):
        self.operateur = make_user(1, "Operateur")
        self.other = make_user(2, "Technicien")
        self.admin = make_user(3, "Admin")
        self.responsable = make_user(4, "Responsable")
        self.old = Rapport.objects.create(contenu="without author")

    def write(self, user, **data):
        self.client.force_authenticate(user)
        return self.client.post("/rapports/", {"contenu": "y", **data}, format="json")

    def listed(self, user):
        self.client.force_authenticate(user)
        return [r["id"] for r in self.client.get("/rapports/").data]

    def test_author_is_the_signed_in_user(self):
        resp = self.write(self.operateur, auteur=self.other.id)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Rapport.objects.get(pk=resp.data["id"]).auteur, self.operateur)

    def test_author_is_shown_without_private_data(self):
        author = self.write(self.operateur).data["auteur"]
        self.assertEqual(set(author), {"id", "username", "first_name", "last_name", "image"})

    def test_date_is_decided_by_the_server(self):
        resp = self.write(self.operateur, date_creation="2001-01-01")
        self.assertNotEqual(resp.data["date_creation"], "2001-01-01")

    def test_people_see_their_own_reports_only(self):
        mine, theirs = self.write(self.operateur).data["id"], self.write(self.other).data["id"]
        self.assertEqual(self.listed(self.operateur), [mine])
        self.client.force_authenticate(self.operateur)
        self.assertEqual(self.client.get(f"/rapports/{mine}/").status_code, 200)
        self.assertEqual(self.client.get(f"/rapports/{theirs}/").status_code, 404)

    def test_managers_see_every_report_newest_first(self):
        first, second = self.write(self.operateur).data["id"], self.write(self.other).data["id"]
        for manager in (self.admin, self.responsable):
            self.assertEqual(self.listed(manager), [second, first, self.old.id])

    def test_list_query_count_is_constant(self):
        for user in (self.operateur, self.other):
            self.write(user)
        self.client.force_authenticate(self.admin)
        with self.assertNumQueries(1):
            self.client.get("/rapports/")

    def test_report_survives_its_author(self):
        pk = self.write(self.operateur).data["id"]
        self.operateur.delete()
        self.assertIsNone(Rapport.objects.get(pk=pk).auteur)
