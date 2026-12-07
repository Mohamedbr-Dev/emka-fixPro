from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import RefreshToken

from backend.asgi import application
from users.models import Utilisateur


@override_settings(ALLOWED_HOSTS=["testserver"])
class NotificationSocketTests(TransactionTestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            username="u", email="u@test.com", password="x", numidentif=1, role="Technicien")
        self.token = str(RefreshToken.for_user(self.user).access_token)
        self.other = Utilisateur.objects.create_user(
            username="o", email="o@test.com", password="x", numidentif=2, role="Technicien")

    def socket(self, user_id=None, token=None, origin="http://testserver"):
        if token is None:
            token = self.token
        headers = [(b"origin", origin.encode()), (b"cookie", f"access_token={token}".encode())]
        return WebsocketCommunicator(application, f"/ws/notifications/{user_id or self.user.id}/", headers=headers)

    def connect(self, **kwargs):
        async def run():
            socket = self.socket(**kwargs)
            connected, _ = await socket.connect()
            if connected:
                await socket.disconnect()
            return connected
        return async_to_sync(run)()

    def test_jwt_cookie_is_accepted(self):
        self.assertTrue(self.connect())

    def test_invalid_token_is_rejected(self):
        self.assertFalse(self.connect(token="garbage"))

    def test_refresh_token_is_rejected(self):
        self.assertFalse(self.connect(token=str(RefreshToken.for_user(self.user))))

    def test_inactive_user_is_rejected(self):
        token = str(RefreshToken.for_user(self.user).access_token)
        Utilisateur.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertFalse(self.connect(token=token))

    def test_other_users_channel_is_rejected(self):
        self.assertFalse(self.connect(user_id=self.other.id))

    def test_foreign_origin_is_rejected(self):
        self.assertFalse(self.connect(origin="https://evil.example"))

    def test_notification_is_delivered_in_the_format_the_frontend_reads(self):
        async def run():
            socket = self.socket()
            await socket.connect()
            await get_channel_layer().group_send(
                f"user_{self.user.id}", {"type": "notification_message", "message": {"id": 7}})
            received = await socket.receive_json_from()
            await socket.disconnect()
            return received
        self.assertEqual(async_to_sync(run)(), {"type": "notification_message", "message": {"id": 7}})

    def test_client_messages_are_not_rebroadcast(self):
        async def run():
            socket = self.socket()
            await socket.connect()
            await socket.send_json_to({"message": "spoof"})
            nothing = await socket.receive_nothing()
            await socket.disconnect()
            return nothing
        self.assertTrue(async_to_sync(run)())
