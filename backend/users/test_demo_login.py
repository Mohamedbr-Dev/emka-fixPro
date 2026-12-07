"""Visitors try the app with the demo accounts, without a password and without being able to spoil it."""
import io
from unittest.mock import patch

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from machines.models import Machine
from rap_pro.models import Probleme
from rap_pro.test_ai_flow import png
from users.models import UserSession, Utilisateur

PASSWORD = "Xk9-maintenance-77"


@override_settings(CACHES=settings.LIMITS_CACHE)
class DemoCase(APITestCase):
    def setUp(self):
        cache.clear()  # throttling
        call_command("seed_demo", password=PASSWORD, stdout=io.StringIO())
        self.client = APIClient(enforce_csrf_checks=True)

    def enter(self, role="Responsable"):
        resp = self.client.post("/api/demo-login/", {"role": role}, format="json")
        self.csrf = {"HTTP_X_CSRFTOKEN": self.client.cookies["csrftoken"].value} if resp.status_code == 200 else {}
        return resp


class DisabledTests(DemoCase):
    def test_off_by_default(self):
        self.assertEqual(self.client.get("/api/demo-login/").data, {"roles": []})
        self.assertEqual(self.enter().status_code, 404)


@override_settings(DEMO_LOGIN=True)
class EntryTests(DemoCase):
    def test_roles_are_offered(self):
        self.assertEqual(
            self.client.get("/api/demo-login/").data,
            {"roles": ["Responsable", "Technicien", "Magasinier", "Operateur"]})

    def test_nothing_is_offered_without_demo_data(self):
        call_command("seed_demo", remove=True, stdout=io.StringIO())
        self.assertEqual(self.client.get("/api/demo-login/").data, {"roles": []})
        self.assertEqual(self.enter().status_code, 404)

    def test_entering_opens_a_session_of_the_role(self):
        for role in ("Responsable", "Technicien", "Magasinier", "Operateur"):
            with self.subTest(role):
                resp = self.enter(role)
                self.assertEqual(resp.status_code, 200)
                self.assertNotIn("access", resp.data)
                user = self.client.get("/api/status/").data["user"]
                self.assertEqual((user["role"], user["demo"]), (role, True))

    def test_admin_and_unknown_roles_are_refused(self):
        for role in ("Admin", "x", None):
            self.assertEqual(self.client.post("/api/demo-login/", {"role": role}, format="json").status_code, 404)

    def test_a_real_account_is_never_entered(self):
        Utilisateur.objects.filter(email__endswith="@demo.emka.example", role="Operateur").delete()
        Utilisateur.objects.create_user(
            username="r", email="real@test.com", password="x", numidentif=5, role="Operateur")
        self.assertEqual(self.enter("Operateur").status_code, 404)

    def test_the_session_stays_a_demo_after_renewal(self):
        self.enter()
        resp = self.client.post("/api/session/refresh/", **self.csrf)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(self.client.get("/api/status/").data["user"]["demo"])

    def test_logging_in_with_the_password_is_not_a_demo(self):
        self.client.post("/api/login/", {"email": "responsable@demo.emka.example", "password": PASSWORD}, format="json")
        self.assertFalse(self.client.get("/api/status/").data["user"]["demo"])

    def test_entries_are_limited(self):
        codes = [self.enter("Operateur").status_code for _ in range(31)]
        self.assertEqual((codes[0], codes[-1]), (200, 429))


@override_settings(DEMO_LOGIN=True)
class RestrictionTests(DemoCase):
    def setUp(self):
        super().setUp()
        self.enter()

    def assertRefused(self, resp):
        self.assertEqual((resp.status_code, resp.data.get("code")), (403, "demo"), resp.data)

    def test_nothing_can_be_deleted(self):
        machine = Machine.objects.first()
        self.assertRefused(self.client.delete(f"/machines/{machine.pk}/", **self.csrf))
        self.assertTrue(Machine.objects.filter(pk=machine.pk).exists())

    def test_no_file_can_be_uploaded(self):
        self.assertRefused(self.client.post(
            "/problemes/", {"machine_id": Machine.objects.first().pk, "description": "x", "images": png()},
            format="multipart", **self.csrf))

    def test_the_account_cannot_be_changed(self):
        user = Utilisateur.objects.get(email="responsable@demo.emka.example")
        self.assertRefused(self.client.patch(
            f"/utilisateurs/{user.pk}/", {"first_name": "X"}, format="multipart", **self.csrf))
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Sonia")

    def test_other_sessions_are_not_visible(self):
        self.assertRefused(self.client.get("/api/sessions/"))

    def test_real_people_are_not_visible(self):
        Utilisateur.objects.create_user(
            username="r", email="real@test.com", password="x", numidentif=5, role="Operateur", numtel="22222222")
        emails = [u["email"] for u in self.client.get("/utilisateurs/").data]
        self.assertTrue(emails)
        self.assertTrue(all(e.endswith("@demo.emka.example") for e in emails), emails)

    def test_the_limits_also_hold_with_a_token_header(self):
        client = APIClient()
        token = self.client.cookies["access_token"].value
        self.assertRefused(client.delete(
            f"/machines/{Machine.objects.first().pk}/", HTTP_AUTHORIZATION=f"Bearer {token}"))

    def test_useful_work_is_possible(self):
        problem = Probleme.objects.filter(status="ouvert").first()
        tech = Utilisateur.objects.get(email="technicien@demo.emka.example")
        resp = self.client.patch(
            f"/problemes/{problem.pk}/", {"technicien_id": tech.pk}, format="json", **self.csrf)
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_logout_works(self):
        self.assertEqual(self.client.post("/api/logout/").status_code, 200)
        self.assertFalse(UserSession.objects.exists())

    @patch("notifications.tasks.sms_service.send_sms")
    @patch("notifications.tasks.email_service.send_email")
    def test_real_people_are_not_emailed_by_visitors(self, email, sms):
        real = Utilisateur.objects.create_user(
            username="r", email="real@test.com", password="x", numidentif=5, role="Technicien", numtel="22222222")
        problem = Probleme.objects.filter(status="ouvert").first()
        with self.captureOnCommitCallbacks(execute=True):
            self.client.patch(f"/problemes/{problem.pk}/", {"technicien_id": real.pk}, format="json", **self.csrf)
        email.assert_not_called()
        sms.assert_not_called()

    @patch("rap_pro.tasks.analyze_probleme.delay")
    def test_reports_are_limited(self, delay):
        data = {"machine_id": Machine.objects.first().pk, "description": "x"}
        for _ in range(11):
            with self.captureOnCommitCallbacks(execute=True):
                resp = self.client.post("/problemes/", data, format="multipart", **self.csrf)
        self.assertEqual(resp.status_code, 429)
        self.assertEqual(delay.call_count, 10)


class AccountTests(APITestCase):
    def test_wrong_email_and_wrong_password_get_the_same_answer(self):
        Utilisateur.objects.create_user(username="a", email="a@test.com", password=PASSWORD, numidentif=1, role="Admin")
        answers = [self.client.post("/api/login/", {"email": e, "password": "wrong"}, format="json")
                   for e in ("a@test.com", "nobody@test.com")]
        self.assertEqual([r.status_code for r in answers], [401, 401])
        self.assertEqual(answers[0].data, answers[1].data)

    def test_nobody_can_take_a_demo_address(self):
        admin = Utilisateur.objects.create_user(
            username="a", email="a@test.com", password=PASSWORD, numidentif=1, role="Admin")
        self.client.force_authenticate(admin)
        resp = self.client.patch(f"/users/{admin.pk}/", {"email": "a@Demo.emka.example"}, format="multipart")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("email", resp.data)
