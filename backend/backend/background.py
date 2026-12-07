"""Run a Celery task later: on the worker, or in this process when there is none."""
import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import connections

logger = logging.getLogger(__name__)
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="task")


def _run(task, args):
    try:
        task(*args)
    except Exception:
        logger.exception("Background task failed")
    finally:
        connections.close_all()  # threads of the pool never end


def run_later(task, *args):
    if settings.TASKS_IN_THREADS:
        _pool.submit(_run, task, args)
    else:
        task.delay(*args)
