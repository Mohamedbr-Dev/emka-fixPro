"""Client for the internal analysis service (backend/models)."""
import time

import jwt
import requests
from django.conf import settings

# The local model needs a minute or two, and requests queue up behind each other.
TIMEOUT = (5, 600)


class AIServiceError(Exception):
    pass


def analyze(kind, payload):
    """Run an "operator" or "technician" analysis and return its fields."""
    token = jwt.encode(
        {"token_type": "service", "exp": int(time.time()) + 60},
        settings.SIMPLE_JWT["SIGNING_KEY"], algorithm="HS256")
    try:
        response = requests.post(
            f"{settings.AI_SERVICE_URL}/analyze/{kind}", json=payload,
            headers={"Authorization": f"Bearer {token}"}, timeout=TIMEOUT)
    except requests.RequestException as error:
        raise AIServiceError(f"AI service unreachable: {error}") from error
    if response.status_code != 200:
        raise AIServiceError(f"AI service answered {response.status_code}: {response.text[:200]}")
    try:
        return response.json()
    except ValueError as error:
        raise AIServiceError("AI service returned invalid JSON") from error
