"""On the demo server, put the demo data back every night: a service kept awake
would otherwise keep what visitors did for days (starting it also resets it)."""
import logging
import threading
import time
from datetime import datetime, timedelta, timezone

from django.conf import settings
from django.core.management import call_command
from django.db import connections

logger = logging.getLogger(__name__)

RESET_HOUR = 3  # UTC: the quietest hour (4 h in Tunisia)


def seconds_until_next(now):
    reset = now.replace(hour=RESET_HOUR, minute=0, second=0, microsecond=0)
    if reset <= now:
        reset += timedelta(days=1)
    return (reset - now).total_seconds()


def reset_once(stdout=None):
    try:
        call_command("seed_demo", reset=True, stdout=stdout)
    except Exception:
        logger.exception("Nightly demo reset failed")
    finally:
        connections.close_all()  # this thread never ends


def _every_night():
    while True:
        time.sleep(seconds_until_next(datetime.now(timezone.utc)))
        reset_once()


def start():
    if not settings.DEMO_RESET:
        return None
    thread = threading.Thread(target=_every_night, name="nightly-reset", daemon=True)
    thread.start()
    return thread
