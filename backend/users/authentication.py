from django.conf import settings
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken

from . import demo

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"


class CookieJWTAuthentication(JWTAuthentication):
    """JWT from the Authorization header, or from the HttpOnly access cookie.

    Browsers attach cookies to cross-site requests on their own, so cookie
    authentication also requires a CSRF token on unsafe methods. A header
    cannot be forged cross-site and needs none.
    """

    def authenticate(self, request):
        result = self._authenticate(request)
        if result is not None and result[1].get(demo.CLAIM):
            demo.check_request(request)
        if result is not None:
            check_uploads(request)
        return result

    def _authenticate(self, request):
        if self.get_header(request) is not None:
            return super().authenticate(request)

        raw_token = request.COOKIES.get(ACCESS_COOKIE)
        if not raw_token:
            return None
        try:
            token = self.get_validated_token(raw_token.encode())
            user = self.get_user(token)
        except (InvalidToken, AuthenticationFailed):
            # A stale cookie means "anonymous": public endpoints keep working
            # and protected ones answer 401.
            return None

        SessionAuthentication().enforce_csrf(request)
        return user, token


def check_uploads(request):
    if not settings.UPLOADS and request.method not in SAFE_METHODS and request.FILES:
        raise PermissionDenied({"code": "no_upload", "detail": "This server does not keep files."})


def _cookie_options():
    return {"path": "/", "samesite": "Lax"}


def set_auth_cookies(response, access, refresh):
    lifetimes = settings.SIMPLE_JWT
    for name, value, lifetime in (
        (ACCESS_COOKIE, access, lifetimes["ACCESS_TOKEN_LIFETIME"]),
        (REFRESH_COOKIE, refresh, lifetimes["REFRESH_TOKEN_LIFETIME"]),
    ):
        response.set_cookie(
            name, value,
            max_age=int(lifetime.total_seconds()),
            httponly=True,
            secure=settings.AUTH_COOKIE_SECURE,
            **_cookie_options(),
        )


def clear_auth_cookies(response):
    for name in (ACCESS_COOKIE, REFRESH_COOKIE):
        response.delete_cookie(name, **_cookie_options())
