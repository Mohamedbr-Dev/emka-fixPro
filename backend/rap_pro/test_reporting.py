"""What an operator's report may contain, and who is told about it."""
from unittest.mock import patch

from notifications.models import Notification
from rap_pro.models import Probleme

from .test_ai_flow import FlowTestCase


class ReportStatusTests(FlowTestCase):
    @patch("rap_pro.tasks.analyze_probleme.delay")
    def test_a_new_report_is_always_open(self, _delay):
        self.client.force_authenticate(self.operateur)
        resp = self.client.post("/problemes/", {
            "machine_id": self.machine.id, "description": "Fuite", "status": "resolu"}, format="multipart")
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Probleme.objects.get().status, "ouvert")


class ReportNotificationTests(FlowTestCase):
    @patch("notifications.tasks.sms_service.send_sms")
    @patch("notifications.tasks.email_service.send_email")
    def test_technicians_get_a_notification_of_a_known_kind(self, _email, _sms):
        probleme = self.probleme()
        self.client.force_authenticate(self.operateur)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/notifications/", {"message": "x", "probleme_id": probleme.id}, format="json")
        self.assertEqual(Notification.objects.get(receiver=self.tech).kind, "reported")
