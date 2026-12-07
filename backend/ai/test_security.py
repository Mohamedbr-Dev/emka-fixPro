from rest_framework.test import APITestCase

from users.models import Utilisateur


class AiEndpointPermissionTests(APITestCase):
    ENDPOINTS = ["/api/analyzers/", "/api/recommendations/", "/api/diagnostics/"]

    def test_anonymous_cannot_read(self):
        for url in self.ENDPOINTS:
            with self.subTest(url):
                self.assertEqual(self.client.get(url).status_code, 401)

    def test_authenticated_user_can_read(self):
        self.client.force_authenticate(Utilisateur.objects.create_user(
            username="o", email="o@test.com", password="x", numidentif=1, role="Operateur"))
        for url in self.ENDPOINTS:
            with self.subTest(url):
                self.assertEqual(self.client.get(url).status_code, 200)
