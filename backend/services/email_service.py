from django.core.mail import send_mail
from django.conf import settings
import logging

logger = logging.getLogger(__name__)

class EmailService:
    def __init__(self):
        self.from_email = settings.EMAIL_HOST_USER

    def send_email(self, to: str, subject: str, text: str, html: str = None) -> bool:
        try:
            send_mail(
                subject=subject,
                message=text,
                from_email=self.from_email,
                recipient_list=[to],
                html_message=html,
                fail_silently=False,
            )
            logger.info(f"Email sent successfully to {to}")
            return True
        except Exception as e:
            logger.error(f"Error sending email to {to}: {str(e)}")
            return False

email_service = EmailService() 