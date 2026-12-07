import logging

from celery import shared_task
from kombu.exceptions import OperationalError

from backend.background import run_later

from .ai_client import AIServiceError, analyze
from .models import Probleme

logger = logging.getLogger(__name__)


def _save(probleme_id, **fields):
    # update() and not save(): the analysis takes minutes and must not
    # overwrite what people changed on the problem in the meantime.
    Probleme.objects.filter(pk=probleme_id).update(**fields)


def _payload(probleme, language):
    return {
        "description": probleme.description,
        "machine_name": probleme.machine.nom,
        "machine_type": probleme.machine.type,
        "language": language,
    }


@shared_task
def analyze_probleme(probleme_id, language):
    probleme = Probleme.objects.select_related("machine").get(pk=probleme_id)
    try:
        result = analyze("operator", _payload(probleme, language))
        fields = {
            "ai_analysis": result["analysis"],
            "ai_recommendations": result["recommendations"],
            "ai_estimated_time": result["estimated_time"][:100],
            "ai_potential_causes": result["potential_causes"],
            "ai_severity": result["severity"],
            "ai_required_tools": result["required_tools"],
        }
    except (AIServiceError, KeyError) as error:
        logger.error("Analysis of probleme %s failed: %s", probleme_id, error)
        _save(probleme_id, ai_status=Probleme.AI_FAILED)
        return
    _save(probleme_id, ai_status=Probleme.AI_DONE, ai_analysis_completed=True, **fields)


@shared_task
def analyze_for_technician(probleme_id, language):
    probleme = Probleme.objects.select_related("machine").get(pk=probleme_id)
    payload = {
        **_payload(probleme, language),
        "operator_analysis": probleme.ai_analysis,
        "operator_recommendations": probleme.ai_recommendations,
        "operator_severity": probleme.ai_severity,
    }
    try:
        result = analyze("technician", payload)
        fields = {
            "ai_technician_analysis": result["technician_analysis"],
            "ai_technician_solutions": result["technician_solutions"],
            "ai_technician_precautions": result["technician_precautions"],
        }
    except (AIServiceError, KeyError) as error:
        logger.error("Technician analysis of probleme %s failed: %s", probleme_id, error)
        _save(probleme_id, ai_technician_status=Probleme.AI_FAILED)
        return
    _save(probleme_id, ai_technician_status=Probleme.AI_DONE, **fields)


def enqueue(task, probleme_id, language, status_field):
    """Start a task; a broken queue must not lose the report itself."""
    try:
        run_later(task, probleme_id, language)
    except OperationalError as error:
        logger.error("Could not queue %s: %s", task.name, error)
        _save(probleme_id, **{status_field: Probleme.AI_FAILED})
