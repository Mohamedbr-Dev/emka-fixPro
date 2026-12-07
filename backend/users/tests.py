from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from users.models import Utilisateur, Company


def make_user(numidentif=1, role="Admin", email="admin@test.com", password="pass1234"):
    return Utilisateur.objects.create_user(
        username=email,
        email=email,
        password=password,
        numidentif=numidentif,
        role=role,
    )


class LoginTests(APITestCase):
    def setUp(self):
        self.user = make_user(email="user@test.com", password="secret123")

    def test_login_success_returns_tokens(self):
        resp = self.client.post(
            reverse("login"),
            {"email": "user@test.com", "password": "secret123"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.assertIn("access", resp.data)
        self.assertIn("refresh", resp.data)

    def test_login_wrong_password(self):
        resp = self.client.post(
            reverse("login"),
            {"email": "user@test.com", "password": "wrong"},
            format="json",
        )
        self.assertNotEqual(resp.status_code, status.HTTP_200_OK)

    def test_login_unknown_user(self):
        resp = self.client.post(
            reverse("login"),
            {"email": "nobody@test.com", "password": "x"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_missing_fields(self):
        resp = self.client.post(reverse("login"), {"email": "user@test.com"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)


class UserInfoTests(APITestCase):
    def setUp(self):
        self.user = make_user(email="me@test.com")

    def test_status_endpoint_requires_auth(self):
        resp = self.client.get(reverse("status"))
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_status_endpoint_returns_user(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.get(reverse("status"))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["authenticated"])
        self.assertEqual(resp.data["user"]["email"], "me@test.com")


class UserCreationTests(APITestCase):
    def test_create_user_requires_matching_company(self):
        # No company record -> creation rejected with 400.
        resp = self.client.post(
            reverse("utilisateur-list"),
            {
                "first_name": "Ali",
                "last_name": "Ben",
                "numidentif": 555,
                "email": "ali@test.com",
                "password": "pass1234",
                "role": "Technicien",
            },
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_user_with_matching_company(self):
        Company.objects.create(nomuc="Ali", prenomuc="Ben", numidentifuc=555)
        resp = self.client.post(
            reverse("utilisateur-list"),
            {
                "first_name": "Ali",
                "last_name": "Ben",
                "numidentif": 555,
                "email": "ali@test.com",
                "password": "Xk9-maintenance-77",
                "role": "Technicien",
            },
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertTrue(Utilisateur.objects.filter(email="ali@test.com").exists())
