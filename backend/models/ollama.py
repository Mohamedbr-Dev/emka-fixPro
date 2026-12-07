"""Minimal client for a local Ollama server."""
import logging
import os
from typing import Type, TypeVar

import requests
from fastapi import HTTPException, status
from pydantic import BaseModel, ValidationError

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b")
TIMEOUT = (5, 570)  # slightly below the caller's, so it gets our error message

logger = logging.getLogger("uvicorn.error")
Model = TypeVar("Model", bound=BaseModel)


def _fail(code: int, message: str) -> HTTPException:
    logger.error(message)
    return HTTPException(code, message)


def ask(system: str, prompt: str, answer: Type[Model]) -> Model:
    """Ask the model for an answer constrained to the given schema."""
    if not OLLAMA_URL:
        raise _fail(status.HTTP_503_SERVICE_UNAVAILABLE, "No model can answer: no Ollama configured.")
    try:
        response = requests.post(f"{OLLAMA_URL}/api/chat", timeout=TIMEOUT, json={
            "model": OLLAMA_MODEL,
            "stream": False,
            "format": answer.model_json_schema(),
            "options": {"temperature": 0.2, "num_predict": 1500},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
        })
    except requests.RequestException as error:
        raise _fail(status.HTTP_503_SERVICE_UNAVAILABLE, f"Ollama unreachable at {OLLAMA_URL}: {error}")
    if response.status_code != 200:
        raise _fail(status.HTTP_503_SERVICE_UNAVAILABLE,
                    f"Ollama answered {response.status_code} (is {OLLAMA_MODEL} installed?): {response.text[:200]}")

    body = response.json()
    if body.get("done_reason") == "length":
        raise _fail(status.HTTP_502_BAD_GATEWAY, "The model's answer was cut off.")
    try:
        return answer.model_validate_json(body["message"]["content"])
    except (KeyError, ValidationError) as error:
        raise _fail(status.HTTP_502_BAD_GATEWAY, f"The model's answer is unusable: {error}")
