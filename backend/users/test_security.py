"""Security regression tests for accounts, authentication and cookies."""
from io import StringIO

from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from users.models import Company, Magasinier, Responsable, UserSession, Utilisateur

STRONG = "Xk9-maintenance-77"


def make_user(numidentif, role, **extra):
    email = extra.pop("email", f"{role.lower()}{numidentif}@test.com")
    return Utilisateur.objects.create_user(
        username=email, email=email, password=STRONG,
        numidentif=numidentif, role=role, **extra,
    )


def account(**overrides):
    data = {
        "first_name": "Ali", "last_name": "Ben", "numidentif": 555,
        "email": "ali@test.com", "password": STRONG, "role": "Technicien",
    }
    data.update(overrides)
    return data


class AccountCreationTests(APITestCase):
    def test_anonymous_cannot_use_admin_creation_endpoint(self):
        resp = self.client.post("/users/", account(role="Admin"))
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(Utilisateur.objects.exists())

    def test_non_admin_cannot_use_admin_creation_endpoint(self):
        self.client.force_authenticate(make_user(1, "Operateur"))
        resp = self.client.post("/users/", account())
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_create_user_of_any_role(self):
        self.client.force_authenticate(make_user(1, "Admin"))
        resp = self.client.post("/users/", account(role="Admin"))
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_self_signup_cannot_choose_admin_role(self):
        Company.objects.create(nomuc="Ali", prenomuc="Ben", numidentifuc=555)
        resp = self.client.post("/utilisateurs/", account(role="Admin"))
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Utilisateur.objects.exists())

    def test_self_signup_rejects_weak_password(self):
        Company.objects.create(nomuc="Ali", prenomuc="Ben", numidentifuc=555)
        resp = self.client.post("/utilisateurs/", account(password="p"))
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", resp.data)

    def test_self_signup_with_non_numeric_id_is_a_validation_error(self):
        resp = self.client.post("/utilisateurs/", account(numidentif="abc"))
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_admin_command_bootstraps_first_admin(self):
        call_command(
            "create_admin", email="root@test.com", numidentif=900,
            password=STRONG, stdout=StringIO(),
        )
        user = Utilisateur.objects.get(email="root@test.com")
        self.assertEqual(user.role, "Admin")
        self.assertTrue(user.check_password(STRONG))


class AccountAccessTests(APITestCase):
    def setUp(self):
        self.admin = make_user(1, "Admin")
        self.operateur = make_user(2, "Operateur")
        self.responsable = make_user(3, "Responsable")

    def test_non_admin_cannot_list_all_users(self):
        self.client.force_authenticate(self.operateur)
        self.assertEqual(self.client.get("/users/").status_code, status.HTTP_403_FORBIDDEN)

    def test_non_admin_cannot_read_another_user(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.get(f"/users/{self.admin.id}/")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_non_admin_cannot_change_admin_password(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.patch(f"/users/{self.admin.id}/", {"password": "Hacked-pw-991"})
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password(STRONG))

    def test_non_admin_cannot_delete_user(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.delete(f"/users/{self.responsable.id}/")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Utilisateur.objects.filter(pk=self.responsable.pk).exists())

    def test_admin_can_update_user_role(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.patch(f"/users/{self.operateur.id}/", {"role": "Magasinier"})
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.operateur.refresh_from_db()
        self.assertEqual(self.operateur.role, "Magasinier")

    def test_user_cannot_promote_self(self):
        self.client.force_authenticate(self.operateur)
        self.client.patch(f"/utilisateurs/{self.operateur.id}/", {"role": "Admin"})
        self.operateur.refresh_from_db()
        self.assertEqual(self.operateur.role, "Operateur")

    def test_user_can_still_edit_own_profile(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.put(f"/utilisateurs/{self.operateur.id}/", {"numtel": "22123456"})
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.operateur.refresh_from_db()
        self.assertEqual(self.operateur.numtel, "22123456")

    def test_weak_password_rejected_on_update(self):
        self.client.force_authenticate(self.operateur)
        resp = self.client.patch(f"/utilisateurs/{self.operateur.id}/", {"password": "p"})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_non_admin_cannot_manage_company_whitelist(self):
        self.client.force_authenticate(self.operateur)
        data = {"nomuc": "a", "prenomuc": "b", "numidentifuc": 4242}
        self.assertEqual(self.client.post("/company/", data).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/company/").status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_manage_company_whitelist(self):
        self.client.force_authenticate(self.admin)
        data = {"nomuc": "a", "prenomuc": "b", "numidentifuc": 4242}
        self.assertEqual(self.client.post("/company/", data).status_code, status.HTTP_201_CREATED)


class RoleModelEndpointTests(APITestCase):
    ENDPOINTS = ["magasiniers", "operateurs", "administrateurs", "responsables", "techniciens"]

    def setUp(self):
        self.admin = make_user(1, "Admin")
        self.operateur = make_user(2, "Operateur")

    def test_non_admin_cannot_create_role_accounts(self):
        self.client.force_authenticate(self.operateur)
        for name in self.ENDPOINTS:
            with self.subTest(name):
                resp = self.client.post(f"/{name}/", {}, format="json")
                self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_anonymous_cannot_create_role_accounts(self):
        for name in self.ENDPOINTS:
            with self.subTest(name):
                resp = self.client.post(f"/{name}/", {}, format="json")
                self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_superuser_flags_are_never_writable(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.post("/responsables/", account(
            role="Responsable", is_superuser=True, is_staff=True), format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        user = Responsable.objects.get(numidentif=555)
        self.assertFalse(user.is_superuser or user.is_staff)
        self.assertTrue(user.check_password(STRONG))

    def test_password_hash_is_never_returned(self):
        Magasinier.objects.create(username="m", email="m@test.com", numidentif=77, role="Magasinier")
        self.client.force_authenticate(self.admin)
        resp = self.client.get("/magasiniers/")
        self.assertEqual(len(resp.data), 1)
        self.assertNotIn("password", resp.data[0])

    def test_any_authenticated_user_can_list_technicians(self):
        self.client.force_authenticate(self.operateur)
        self.assertEqual(self.client.get("/techniciens/").status_code, status.HTTP_200_OK)

    def test_operator_cannot_list_administrators(self):
        self.client.force_authenticate(self.operateur)
        self.assertEqual(self.client.get("/administrateurs/").status_code, status.HTTP_403_FORBIDDEN)


class CookieAuthTests(APITestCase):
    COMPANY = {"nomuc": "a", "prenomuc": "b", "numidentifuc": 1}

    def setUp(self):
        self.user = make_user(1, "Admin", email="admin@test.com")
        self.client = APIClient(enforce_csrf_checks=True)

    def login(self):
        return self.client.post("/api/login/", {"email": "admin@test.com", "password": STRONG}, format="json")

    def write(self, **headers):
        return self.client.post("/company/", self.COMPANY, format="json", **headers)

    def test_inactive_user_cannot_log_in(self):
        Utilisateur.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.login().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_cookies_are_httponly_and_samesite_lax(self):
        resp = self.login()
        for name in ("access_token", "refresh_token"):
            with self.subTest(name):
                self.assertTrue(resp.cookies[name]["httponly"])
                self.assertEqual(resp.cookies[name]["samesite"], "Lax")

    def test_login_cookies_follow_secure_setting(self):
        with self.settings(AUTH_COOKIE_SECURE=True):
            self.assertTrue(self.login().cookies["access_token"]["secure"])
        with self.settings(AUTH_COOKIE_SECURE=False):
            self.assertFalse(self.login().cookies["access_token"]["secure"])

    def test_cookie_alone_authenticates_safe_requests(self):
        self.login()
        self.assertEqual(self.client.get("/api/status/").status_code, status.HTTP_200_OK)

    def test_status_reissues_missing_csrf_cookie(self):
        self.login()
        self.client.cookies.pop("csrftoken", None)
        self.assertIn("csrftoken", self.client.get("/api/status/").cookies)

    def test_cookie_write_without_csrf_token_is_rejected(self):
        self.login()
        self.assertEqual(self.write().status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Company.objects.exists())

    def test_cookie_write_from_foreign_origin_is_rejected(self):
        token = self.login().cookies["csrftoken"].value
        resp = self.write(HTTP_X_CSRFTOKEN=token, HTTP_ORIGIN="https://evil.example")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_cookie_write_with_csrf_token_succeeds(self):
        token = self.login().cookies["csrftoken"].value
        resp = self.write(HTTP_X_CSRFTOKEN=token)
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_bearer_header_does_not_need_csrf(self):
        token = self.login().data["access"]
        resp = APIClient(enforce_csrf_checks=True).post(
            "/company/", self.COMPANY, format="json", HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_stale_cookie_does_not_block_login(self):
        self.client.cookies["access_token"] = "garbage"
        self.assertEqual(self.login().status_code, status.HTTP_200_OK)

    def test_stale_cookie_does_not_block_signup(self):
        Company.objects.create(nomuc="Ali", prenomuc="Ben", numidentifuc=555)
        self.client.cookies["access_token"] = "garbage"
        resp = self.client.post("/utilisateurs/", account())
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_logout_clears_cookies_and_session(self):
        self.login()
        resp = self.client.post("/api/logout/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.cookies["access_token"].value, "")
        self.assertEqual(resp.cookies["refresh_token"].value, "")
        self.assertFalse(UserSession.objects.exists())

    def test_logout_clears_cookies_even_when_tokens_are_invalid(self):
        self.client.cookies["access_token"] = "garbage"
        self.client.cookies["refresh_token"] = "garbage"
        resp = self.client.post("/api/logout/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.cookies["access_token"].value, "")
