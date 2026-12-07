"""The phone app has no cookies: it keeps its own tokens and sends them in a header."""
from django.conf import settings
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from users.models import Utilisateur

PASSWORD = "Xk9-maintenance-77"


class MobileCase(APITestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            username="t", email="t@test.com", password=PASSWORD, numidentif=1, role="Technicien")
        self.tokens = self.client.post(
            "/api/login/", {"email": "t@test.com", "password": PASSWORD}, format="json").data
        self.client = APIClient()  # no cookies

    def status(self, access):
        return self.client.get("/api/status/", HTTP_AUTHORIZATION=f"Bearer {access}")

    def refresh(self, refresh):
        return self.client.post("/api/token/refresh/", {"refresh": refresh}, format="json")


class SessionTests(MobileCase):
    def test_header_is_enough(self):
        self.assertEqual(self.status(self.tokens["access"]).status_code, 200)

    def test_renewal_gives_a_new_pair_and_ends_the_old_one(self):
        renewed = self.refresh(self.tokens["refresh"])
        self.assertEqual(renewed.status_code, 200)
        self.assertEqual(self.status(renewed.data["access"]).status_code, 200)
        self.assertEqual(self.refresh(self.tokens["refresh"]).status_code, 401)
        self.assertEqual(self.refresh(renewed.data["refresh"]).status_code, 200)

    def test_logout_ends_the_session(self):
        resp = self.client.post("/api/logout/", {"refresh": self.tokens["refresh"]}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(self.refresh(self.tokens["refresh"]).status_code, 401)

    def test_logout_with_garbage_is_harmless(self):
        for body in ({"refresh": "x"}, {"refresh": 5}, {"refresh": None}, {}):
            self.assertEqual(self.client.post("/api/logout/", body, format="json").status_code, 200)

    def test_deactivated_user_cannot_renew(self):
        Utilisateur.objects.update(is_active=False)
        self.assertEqual(self.refresh(self.tokens["refresh"]).status_code, 401)

    def test_passwords_can_only_be_tried_where_attempts_are_limited(self):
        resp = self.client.post("/api/token/", {"username": "t", "password": PASSWORD}, format="json")
        self.assertEqual(resp.status_code, 404)

    def test_status_says_whether_files_are_kept(self):
        self.assertTrue(self.status(self.tokens["access"]).data["user"]["uploads"])
        with override_settings(UPLOADS=False):
            self.assertFalse(self.status(self.tokens["access"]).data["user"]["uploads"])


@override_settings(DEMO_LOGIN=True, CACHES=settings.LIMITS_CACHE)
class DemoTests(MobileCase):
    def setUp(self):
        super().setUp()
        cache.clear()
        Utilisateur.objects.create_user(
            username="d", email="operateur@demo.emka.example", password=None, numidentif=2, role="Operateur")

    def enter(self, **extra):
        return self.client.post("/api/demo-login/", {"role": "Operateur", **extra}, format="json")

    def test_tokens_only_when_asked_for(self):
        self.assertEqual(set(self.enter().data), {"role"})
        self.assertEqual(set(self.enter(tokens=True).data), {"role", "access", "refresh"})

    def test_the_demo_limits_survive_a_renewal(self):
        renewed = self.refresh(self.enter(tokens=True).data["refresh"]).data
        user = self.status(renewed["access"]).data["user"]
        self.assertEqual((user["demo"], user["uploads"]), (True, False))
