"""Only Django's background worker may call this service."""
import os

import jwt
from fastapi import HTTPException, Request, status

SIGNING_KEY = os.getenv("JWT_SIGNING_KEY")
if not SIGNING_KEY:
    raise RuntimeError("JWT_SIGNING_KEY must be set to the same value as in Django.")


def require_service(request: Request) -> None:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    try:
        claims = jwt.decode(token, SIGNING_KEY, algorithms=["HS256"], options={"require": ["exp"]})
    except jwt.PyJWTError:
        claims = {}
    if scheme.lower() != "bearer" or claims.get("token_type") != "service":
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Service token required.", headers={"WWW-Authenticate": "Bearer"})
