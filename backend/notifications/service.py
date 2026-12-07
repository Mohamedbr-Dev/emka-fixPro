"""Create a notification and get it to its receiver."""
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from kombu.exceptions import OperationalError

from backend.background import run_later

from .models import Notification
from .serializers import NotificationSerializer
from .tasks import deliver

logger = logging.getLogger(__name__)


def notify(*, sender, receiver, message, probleme=None, piece_request=None, kind=""):
    notification = Notification.objects.create(
        sender=sender, receiver=receiver, message=message, probleme=probleme,
        piece_request=piece_request, kind=kind)
    transaction.on_commit(lambda: _send(notification))
    return notification


def _send(notification):
    # The notification is already stored: a broken Redis must not fail the request.
    try:
        async_to_sync(get_channel_layer().group_send)(
            f"user_{notification.receiver_id}",
            {"type": "notification_message", "message": NotificationSerializer(notification).data})
    except Exception as error:  # redis, socket and channel-layer errors share no base class
        logger.error("Live notification %s failed: %s", notification.pk, error)
    try:
        run_later(deliver, notification.pk)
    except OperationalError as error:
        logger.error("Could not queue the email/SMS of notification %s: %s", notification.pk, error)
