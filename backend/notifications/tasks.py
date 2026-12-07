from celery import shared_task

from services.email_service import email_service
from services.sms_service import sms_service

from users.demo import is_demo_email

from .models import Notification


@shared_task
def deliver(notification_id):
    """Email and SMS; both services log their own failures and never raise."""
    notification = Notification.objects.select_related("sender", "receiver").get(pk=notification_id)
    receiver = notification.receiver
    # Visitors must not reach real people, and demo addresses cannot receive anything.
    if is_demo_email(receiver.email) or (notification.sender and is_demo_email(notification.sender.email)):
        return
    if receiver.email:
        email_service.send_email(to=receiver.email, subject="EMKA Maintenance", text=notification.message)
    if receiver.numtel:
        sms_service.send_sms(to=receiver.numtel, body=notification.message)
