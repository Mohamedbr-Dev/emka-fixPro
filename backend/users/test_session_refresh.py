"""Keeping a browser session alive with the HttpOnly refresh cookie."""
from rest_framework.test import APIClient, APITestCase

from users.models import UserSession, Utilisateur

STRONG = "Xk9-maintenance-77"
URL = "/api/session/refresh/"


class SessionRefreshTests(APITestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            username="u", email="u@test.com", password=STRONG, numidentif=1, role="Operateur")
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.post("/api/login/", {"email": "u@test.com", "password": STRONG}, format="json")

    def refresh(self, **headers):
        headers.setdefault("HTTP_X_CSRFTOKEN", self.client.cookies["csrftoken"].value)
        return self.client.post(URL, **headers)

    def test_refresh_issues_new_cookies(self):
        old_access = self.client.cookies["access_token"].value
        old_refresh = self.client.cookies["refresh_token"].value
        resp = self.refresh()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertNotEqual(resp.cookies["access_token"].value, old_access)
        self.assertNotEqual(resp.cookies["refresh_token"].value, old_refresh)
        self.assertTrue(resp.cookies["refresh_token"]["httponly"])

    def test_tokens_are_not_exposed_to_javascript(self):
        self.assertEqual(set(self.refresh().data), {"detail"})

    def test_refresh_works_when_access_token_has_expired(self):
        self.client.cookies["access_token"] = "expired"
        self.assertEqual(self.refresh().status_code, 200)
        self.assertEqual(self.client.get("/api/status/").status_code, 200)

    def test_user_endpoints_still_work_after_rotation(self):
        self.refresh()
        self.assertEqual(self.client.get("/utilisateurs/").status_code, 200)
        self.assertEqual(UserSession.objects.count(), 1)

    def test_old_refresh_token_cannot_be_reused(self):
        old = self.client.cookies["refresh_token"].value
        self.refresh()
        self.client.cookies["refresh_token"] = old
        self.assertEqual(self.refresh().status_code, 401)

    def test_terminated_session_cannot_be_refreshed(self):
        UserSession.objects.all().delete()
        self.assertEqual(self.refresh().status_code, 401)

    def test_deactivated_user_cannot_refresh(self):
        Utilisateur.objects.update(is_active=False)
        self.assertEqual(self.refresh().status_code, 401)

    def test_refresh_requires_csrf_token(self):
        self.assertEqual(self.refresh(HTTP_X_CSRFTOKEN="").status_code, 403)

    def test_missing_cookie(self):
        del self.client.cookies["refresh_token"]
        self.assertEqual(self.refresh().status_code, 401)

    def test_logout_after_rotation_ends_the_session(self):
        self.refresh()
        self.client.post("/api/logout/")
        self.assertFalse(UserSession.objects.exists())
