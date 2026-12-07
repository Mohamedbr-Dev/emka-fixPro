"""Client for any hosted model with an OpenAI-compatible API (Groq, Gemini, OpenRouter...)."""
import json
import logging
import os
import re
from typing import Type, TypeVar

import requests
from pydantic import BaseModel, ValidationError

API_KEY = os.getenv("LLM_API_KEY", "").strip()
BASE_URL = (os.getenv("LLM_BASE_URL") or "https://api.groq.com/openai/v1").rstrip("/")
MODEL = os.getenv("LLM_MODEL") or "openai/gpt-oss-120b"
TIMEOUT = (5, 90)
ATTEMPTS = 2  # these APIs do not all enforce the schema

logger = logging.getLogger("uvicorn.error")
Model = TypeVar("Model", bound=BaseModel)


class HostedError(Exception):
    pass


def _call(system: str, prompt: str, answer: Type[BaseModel]) -> str:
    schema = json.dumps(answer.model_json_schema())
    try:
        response = requests.post(
            f"{BASE_URL}/chat/completions", timeout=TIMEOUT,
            headers={"Authorization": f"Bearer {API_KEY}"},
            json={
                "model": MODEL,
                "temperature": 0.2,
                "max_tokens": 4000,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": f"{system}\nAnswer with one JSON object following this schema: {schema}"},
                    {"role": "user", "content": prompt},
                ],
            })
    except requests.RequestException as error:
        raise HostedError(f"unreachable ({type(error).__name__})") from error
    if response.status_code != 200:
        raise HostedError(f"status {response.status_code}")
    try:
        choice = response.json()["choices"][0]
        content = choice["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise HostedError("unexpected answer format") from error
    if choice.get("finish_reason") == "length":
        raise HostedError("answer cut off")
    return re.sub(r"^```(?:json)?\s*|\s*```$", "", (content or "").strip())


def ask(system: str, prompt: str, answer: Type[Model]) -> Model:
    for attempt in range(1, ATTEMPTS + 1):
        content = _call(system, prompt, answer)
        try:
            return answer.model_validate_json(content)
        except ValidationError as error:
            logger.warning("Unusable answer from the hosted model (attempt %s): %s fields", attempt, error.error_count())
    raise HostedError("unusable answer")
