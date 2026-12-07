"""The online server gets its first Admin from the host's settings, at every start."""
import io
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase, override_settings

from users.management.commands.seed_demo import FIRST_ID
from users.models import Company, Utilisateur

STRONG = "Xk9-maintenance-77"


def start(**env):
    out = io.StringIO()
    with patch.dict("os.environ", env, clear=False):
        call_command("create_admin", from_env=True, stdout=out, stderr=out)
    return out.getvalue()


class AdminFromEnvTests(TestCase):
    def test_created_from_the_settings(self):
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        user = Utilisateur.objects.get(email="me@test.com")
        self.assertEqual(user.role, "Admin")
        self.assertTrue(user.check_password(STRONG))

    def test_the_next_starts_change_nothing(self):
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        Utilisateur.objects.filter(email="me@test.com").update(first_name="Changed in the app")
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        self.assertEqual(Utilisateur.objects.get(email="me@test.com").first_name, "Changed in the app")

    def test_a_new_password_in_the_settings_replaces_the_old(self):  # the way back in after forgetting it
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD="Other-strong-pass-42")
        self.assertTrue(Utilisateur.objects.get(email="me@test.com").check_password("Other-strong-pass-42"))

    def test_nothing_without_settings(self):
        with patch.dict("os.environ", {}, clear=True):
            call_command("create_admin", from_env=True, stdout=io.StringIO())
        self.assertFalse(Utilisateur.objects.exists())

    def test_a_weak_password_does_not_stop_the_server(self):
        output = start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD="1234")
        self.assertFalse(Utilisateur.objects.exists())
        self.assertIn("ADMIN_PASSWORD", output)
        self.assertNotIn("1234", output)

    @override_settings(DEMO_RESET=True)
    def test_the_identifier_stays_out_of_the_demo_numbers(self):  # they are for visitors' sign-ups
        call_command("seed_demo", reset=True, stdout=io.StringIO())
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        number = Utilisateur.objects.get(email="me@test.com").numidentif
        self.assertLess(number, FIRST_ID)
        self.assertFalse(Company.objects.filter(numidentifuc=number).exists())

    @override_settings(DEMO_RESET=True)
    def test_an_admin_given_a_demo_number_gets_another(self):
        Utilisateur.objects.create_user(username="me@test.com", email="me@test.com", password=STRONG,
                                        numidentif=FIRST_ID + 6, role="Admin")
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        self.assertLess(Utilisateur.objects.get(email="me@test.com").numidentif, FIRST_ID)

    def test_the_identifier_does_not_take_one_already_used(self):
        Utilisateur.objects.create_user(username="x", email="x@test.com", password="x", numidentif=1, role="Operateur")
        start(ADMIN_EMAIL="me@test.com", ADMIN_PASSWORD=STRONG)
        self.assertNotEqual(Utilisateur.objects.get(email="me@test.com").numidentif, 1)
