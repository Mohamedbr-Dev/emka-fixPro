"""Settings used only when running the test suite.

Run with:  python manage.py test --settings=backend.test_settings

It builds the schema directly from the current models (skipping migrations),
which keeps tests fast and sidesteps a legacy SQLite-only migration issue in the
`users` app. It also swaps Redis/Celery-backed services for in-memory equivalents
so tests have no external dependencies.
"""
import os

os.environ.setdefault("DJANGO_SECRET_KEY", "test-only-key-" + "x" * 40)

from .settings import *  # noqa: E402,F401,F403


# In-memory SQLite -> fast, isolated, no external DB needed.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}


class _DisableMigrations:
    """Make Django create tables straight from models, skipping migrations."""

    def __contains__(self, item):
        return True

    def __getitem__(self, item):
        return None


MIGRATION_MODULES = _DisableMigrations()

# Fast password hashing for tests.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Replace Redis/Celery-backed infrastructure with in-memory equivalents.
SESSION_ENGINE = "django.contrib.sessions.backends.db"
CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
CELERY_TASK_ALWAYS_EAGER = True
CELERY_BROKER_URL = "memory://"
CELERY_RESULT_BACKEND = "cache+memory://"
CELERY_TASK_EAGER_PROPAGATES = False

# Keep tests quiet and avoid touching real email/SMS providers.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Tests must not depend on the developer's .env.
DEMO_LOGIN = False

# No request limits from one test to the next; tests of the limits use LIMITS_CACHE.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.dummy.DummyCache"}}
LIMITS_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
