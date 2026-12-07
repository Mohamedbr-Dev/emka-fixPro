from django.test import SimpleTestCase, override_settings

from services.sms_service import SMSService


@override_settings(TWILIO_ACCOUNT_SID=None, TWILIO_AUTH_TOKEN=None, TWILIO_PHONE_NUMBER=None)
class SmsWithoutTwilioTests(SimpleTestCase):
    def test_the_application_starts_and_sms_are_skipped(self):
        self.assertFalse(SMSService().send_sms(to="23782882", body="x"))
