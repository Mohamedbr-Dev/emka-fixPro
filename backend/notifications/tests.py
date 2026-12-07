from unittest.mock import patch

from rest_framework.test import APITestCase

from machines.models import Machine
from notifications.models import Notification
from rap_pro.models import Probleme
from users.models import Utilisateur


def make_user(numidentif, role):
    return Utilisateur.objects.create_user(
        username=f"{role}{numidentif}", email=f"{role}{numidentif}@test.com", password="x",
        numidentif=numidentif, role=role)


@patch("notifications.tasks.sms_service.send_sms")
@patch("notifications.tasks.email_service.send_email")
class ReportNotificationTests(APITestCase):
    def setUp(self):
        self.operateur = make_user(1, "Operateur")
        machine = Machine.objects.create(nom="M", type="t")
        self.probleme = Probleme.objects.create(description="d", machine=machine, operateur=self.operateur)
        self.client.force_authenticate(self.operateur)

    def send(self):
        return self.client.post(
            "/notifications/", {"message": "panne", "probleme_id": self.probleme.id}, format="json")

    def test_every_technician_is_notified(self, email, sms):
        technicians = [make_user(2, "Technicien"), make_user(3, "Technicien")]
        self.assertEqual(self.send().status_code, 201)
        self.assertEqual(
            list(Notification.objects.filter(probleme=self.probleme).values_list("receiver", flat=True).order_by("receiver")),
            [t.id for t in technicians])

    def test_succeeds_without_technicians(self, email, sms):
        self.assertEqual(self.send().status_code, 201)
        self.assertFalse(Notification.objects.exists())
