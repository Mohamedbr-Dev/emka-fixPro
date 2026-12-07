"""The reasons a password was refused are machine-readable, so the web app can explain them."""
from .test_signup import SignupTests as _Signup
from rest_framework.test import APITestCase

from users.models import Company, Utilisateur


class PasswordRefusalTests(APITestCase):
    setUp = _Signup.setUp
    signup = _Signup.signup

    def codes(self, password):
        resp = self.signup(password=password)
        self.assertEqual(resp.status_code, 400)
        return set(resp.data["password_codes"])

    def test_each_reason_has_a_code(self):
        self.assertIn("password_too_short", self.codes("aZ9!"))
        self.assertIn("password_entirely_numeric", self.codes("83920174655"))
        self.assertIn("password_too_common", self.codes("password123"))
        self.assertIn("password_too_similar", self.codes("benromdhane"))

    def test_all_reasons_are_given_at_once(self):
        self.assertEqual(
            self.codes("1234"), {"password_too_short", "password_too_common", "password_entirely_numeric"})

    def test_other_refusals_have_no_password_codes(self):
        self.assertNotIn("password_codes", self.signup(email="").data)
        self.assertFalse(Utilisateur.objects.exists())
