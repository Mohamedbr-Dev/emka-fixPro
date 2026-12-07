import io
from datetime import datetime, timezone
from unittest.mock import patch

from django.test import SimpleTestCase, TestCase, override_settings

from machines.models import Machine
from users import nightly_reset


def at(hour, minute=0):
    return datetime(2026, 12, 4, hour, minute, tzinfo=timezone.utc)


class WhenTests(SimpleTestCase):
    def test_waits_for_the_next_reset_hour(self):
        self.assertEqual(nightly_reset.seconds_until_next(at(1)), 2 * 3600)
        self.assertEqual(nightly_reset.seconds_until_next(at(2, 30)), 30 * 60)

    def test_after_the_hour_waits_for_the_next_night(self):
        self.assertEqual(nightly_reset.seconds_until_next(at(3)), 24 * 3600)
        self.assertEqual(nightly_reset.seconds_until_next(at(4)), 23 * 3600)


class StartTests(SimpleTestCase):
    def test_nothing_runs_on_a_server_with_real_data(self):
        with patch("threading.Thread.start") as start:
            self.assertIsNone(nightly_reset.start())
        start.assert_not_called()

    @override_settings(DEMO_RESET=True)
    def test_runs_in_the_background_on_a_demo_server(self):
        with patch("threading.Thread.start") as start:
            thread = nightly_reset.start()
        start.assert_called_once()
        self.assertTrue(thread.daemon)


class ResetTests(TestCase):
    @override_settings(DEMO_RESET=True)
    def test_what_visitors_did_is_undone(self):
        Machine.objects.create(nom="Graffiti", type="T")
        nightly_reset.reset_once(stdout=io.StringIO())
        self.assertFalse(Machine.objects.filter(nom="Graffiti").exists())
        self.assertEqual(Machine.objects.count(), 12)

    def test_a_failure_does_not_stop_the_server(self):
        Machine.objects.create(nom="Ma presse", type="T")  # refused: DEMO_RESET is off
        with self.assertLogs("users.nightly_reset", "ERROR"):
            nightly_reset.reset_once(stdout=io.StringIO())
        self.assertTrue(Machine.objects.filter(nom="Ma presse").exists())
