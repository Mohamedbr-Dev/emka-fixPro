from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from channels.sessions import CookieMiddleware
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core import signing
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken

from users.authentication import ACCESS_COOKIE

TICKET_SALT = "websocket-ticket"
TICKET_SECONDS = 60


def create_ticket(user):
    """Opens the user's socket from a page whose cookies do not reach this host."""
    return signing.dumps(user.pk, salt=TICKET_SALT)


@database_sync_to_async
def user_of_token(raw_token):
    authentication = JWTAuthentication()
    try:
        return authentication.get_user(authentication.get_validated_token(raw_token))
    except (InvalidToken, AuthenticationFailed):
        return AnonymousUser()


@database_sync_to_async
def user_of_ticket(ticket):
    try:
        pk = signing.loads(ticket, salt=TICKET_SALT, max_age=TICKET_SECONDS)
    except signing.BadSignature:
        return AnonymousUser()
    return get_user_model().objects.filter(pk=pk, is_active=True).first() or AnonymousUser()


class JWTCookieMiddleware(BaseMiddleware):
    """Same identity as the REST API (the HttpOnly access cookie), or a ticket it gave."""

    async def __call__(self, scope, receive, send):
        raw_token = scope["cookies"].get(ACCESS_COOKIE)
        ticket = parse_qs(scope["query_string"].decode()).get("ticket", [""])[0]
        if ticket:
            user = await user_of_ticket(ticket)
        elif raw_token:
            user = await user_of_token(raw_token.encode())
        else:
            user = AnonymousUser()
        return await super().__call__({**scope, "user": user}, receive, send)


def JWTCookieMiddlewareStack(inner):
    return CookieMiddleware(JWTCookieMiddleware(inner))
