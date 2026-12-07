import hmac
import ipaddress

from django.conf import settings
from rest_framework.throttling import SimpleRateThrottle


class PerVisitorThrottle(SimpleRateThrottle):
    """Limits each address, whoever is logged in."""

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.visitor(request)}

    def visitor(self, request):
        """The web app on Vercel forwards everybody from Vercel's few addresses: it
        names the visitor in a header, believed only with the secret they share."""
        secret = settings.WEB_PROXY_SECRET
        given = request.META.get("HTTP_X_EMKA_PROXY", "")
        if secret and hmac.compare_digest(given.encode(), secret.encode()):
            try:
                return str(ipaddress.ip_address(request.META.get("HTTP_X_EMKA_CLIENT_IP", "").strip()))
            except ValueError:
                pass
        return self.get_ident(request)


class LoginThrottle(PerVisitorThrottle):
    scope = "login"
    rate = "10/min"


class SignupThrottle(PerVisitorThrottle):
    scope = "signup"
    rate = "20/hour"
