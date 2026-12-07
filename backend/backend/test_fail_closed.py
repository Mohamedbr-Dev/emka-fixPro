"""settings.py must fail closed. Each case loads it in a clean process."""
import os
import subprocess
import sys
from pathlib import Path

from django.test import SimpleTestCase

BACKEND_DIR = Path(__file__).resolve().parent.parent


def load_settings(expression, **env):
    # Values set here win over .env: load_dotenv never overrides the environment.
    return subprocess.run(
        [sys.executable, "-c", f"from backend import settings as s; print({expression})"],
        cwd=BACKEND_DIR,
        env={**os.environ, "DJANGO_DEBUG": "False", **env},
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )


class SettingsFailClosedTests(SimpleTestCase):
    def test_refuses_to_start_without_secret_key(self):
        proc = load_settings("1", DJANGO_SECRET_KEY="")
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("DJANGO_SECRET_KEY", proc.stderr)

    def test_refuses_insecure_secret_key_in_production(self):
        proc = load_settings("1", DJANGO_SECRET_KEY="django-insecure-abc")
        self.assertNotEqual(proc.returncode, 0)

    def test_allowed_hosts_never_defaults_to_wildcard(self):
        proc = load_settings("s.ALLOWED_HOSTS", DJANGO_SECRET_KEY="k" * 50, ALLOWED_HOSTS="")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotIn("*", proc.stdout)

    def test_jwt_uses_dedicated_signing_key(self):
        proc = load_settings(
            "s.SIMPLE_JWT.get('SIGNING_KEY')", DJANGO_SECRET_KEY="k" * 50, JWT_SIGNING_KEY="j" * 50)
        self.assertEqual(proc.stdout.strip(), "j" * 50)
