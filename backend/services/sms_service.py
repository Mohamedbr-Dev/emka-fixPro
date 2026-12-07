from django.conf import settings
import logging
import re

logger = logging.getLogger(__name__)

class SMSService:
    def __init__(self):
        self.client = None
        if all([settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN, settings.TWILIO_PHONE_NUMBER]):
            from twilio.rest import Client  # not installed on a small server
            self.client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        else:
            logger.warning("Twilio is not configured: SMS are disabled")
        self.from_number = settings.TWILIO_PHONE_NUMBER

    def send_sms(self, to: str, body: str) -> bool:
        if self.client is None:
            return False
        to = self.format_phone_number(to)
        if not to:
            logger.error(f"Invalid phone number format: {to}")
            return False
        try:
            message = self.client.messages.create(
                body=body,
                from_=self.from_number,
                to=to
            )
            logger.info(f"SMS sent successfully to {to}, SID: {message.sid}")
            return True
        except Exception as e:
            logger.error(f"Error sending SMS to {to}: {str(e)}")
            return False

    def format_phone_number(self, number) -> str:
        if isinstance(number, (int, float)):
            number = str(int(number))
        elif not isinstance(number, str):
            logger.warning(f"Invalid phone number type: {type(number)}")
            return None

        # إزالة أي أحرف غير رقمية
        number = re.sub(r'\D', '', number)
        # التحقق من طول الرقم قبل إضافة رمز البلد
        if len(number) < 8 or len(number) > 15:
            logger.warning(f"Phone number length invalid: {number}")
            return None
        # إضافة رمز البلد (+216) إذا لم يكن موجودًا
        if not number.startswith('216'):
            number = f'216{number}'
        # إضافة '+' إذا لم يكن موجودًا
        if not number.startswith('+'):
            number = f'+{number}'
        # إزالة تكرار رمز البلد (مثل +216216)
        if number.startswith('+216216'):
            number = f'+216{number[7:]}'
        # التحقق من صحة الرقم النهائي
        if len(number) != 12 or not number.startswith('+216'):  # توقع 8 أرقام +216
            logger.warning(f"Invalid phone number format after processing: {number}")
            return None
        return number

sms_service = SMSService()