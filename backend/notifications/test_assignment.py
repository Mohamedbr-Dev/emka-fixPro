"""A technician is told when a problem is assigned to them."""
from unittest.mock import patch

from kombu.exceptions import OperationalError

from notifications.models import Notification
from rap_pro.models import Probleme
from rap_pro.test_ai_flow import FlowTestCase, make_user


@patch("notifications.tasks.sms_service.send_sms")
@patch("notifications.tasks.email_service.send_email")
class AssignmentNotificationTests(FlowTestCase):
    def setUp(self):
        super().setUp()
        self.responsable = make_user(4, "Responsable")
        self.problem = self.probleme()

    def assign(self, technicien, user=None, **data):
        self.client.force_authenticate(user or self.responsable)
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.patch(
                f"/problemes/{self.problem.id}/",
                {"technicien_id": technicien and technicien.id, **data}, format="json")

    def test_assigned_technician_is_notified(self, email, sms):
        self.assertEqual(self.assign(self.tech).status_code, 200)
        notification = Notification.objects.get()
        self.assertEqual(
            (notification.receiver, notification.sender, notification.probleme, notification.kind),
            (self.tech, self.responsable, self.problem, "assigned"))

    def test_demo_accounts_are_never_emailed(self, email, sms):
        self.tech.email = "technicien@demo.emka.example"
        self.tech.save()
        self.assign(self.tech)
        self.assertTrue(Notification.objects.filter(receiver=self.tech).exists())
        email.assert_not_called()

    def test_email_is_sent_to_the_technician(self, email, sms):
        self.assign(self.tech)
        self.assertEqual(email.call_args.kwargs["to"], self.tech.email)
        self.assertIn("Presse", email.call_args.kwargs["text"])

    @patch("notifications.service.get_channel_layer")
    def test_notification_is_pushed_live(self, layer, email, sms):
        sent = []

        async def group_send(group, event):
            sent.append((group, event))
        layer.return_value.group_send = group_send
        self.assign(self.tech)
        (group, event), = sent
        self.assertEqual(group, f"user_{self.tech.id}")
        self.assertEqual(event["message"]["kind"], "assigned")
        self.assertEqual(event["message"]["probleme_details"]["machine_name"], "Presse")

    def test_same_technician_is_not_notified_twice(self, email, sms):
        self.assign(self.tech)
        self.assign(self.tech, status="en_cours")
        self.assertEqual(Notification.objects.count(), 1)

    def test_new_technician_is_notified_after_a_change(self, email, sms):
        self.assign(self.tech)
        other = make_user(5, "Technicien")
        self.assign(other)
        self.assertTrue(Notification.objects.filter(receiver=other, kind="assigned").exists())

    def test_taking_a_problem_oneself_sends_nothing(self, email, sms):
        self.assign(self.tech, user=self.tech)
        self.assertFalse(Notification.objects.exists())

    def test_unassigning_sends_nothing(self, email, sms):
        Probleme.objects.filter(pk=self.problem.pk).update(technicien=self.tech)
        self.assertEqual(self.assign(None).status_code, 200)
        self.assertFalse(Notification.objects.exists())

    def test_assignment_survives_broken_redis(self, email, sms):
        with patch("notifications.service.get_channel_layer", side_effect=OSError("down")), \
                patch("notifications.tasks.deliver.delay", side_effect=OperationalError("down")):
            self.assertEqual(self.assign(self.tech).status_code, 200)
        self.assertEqual(Notification.objects.get().receiver, self.tech)
