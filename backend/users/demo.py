"""Trying the app without an account.

`seed_demo` creates accounts at an address that cannot receive email. With
DEMO_LOGIN=True, anybody may enter them without a password. Such sessions carry
a "demo" claim in their tokens, which limits what they can do; somebody who
knows the password of a demo account is not limited.
"""
from django.conf import settings
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS

from .models import Utilisateur
from .permissions import MAGASINIER, OPERATEUR, RESPONSABLE, TECHNICIEN
from .throttling import PerVisitorThrottle

EMAIL_DOMAIN = "demo.emka.example"
CLAIM = "demo"
ROLES = (RESPONSABLE, TECHNICIEN, MAGASINIER, OPERATEUR)  # never Admin


def is_demo_email(email):
    return (email or "").lower().endswith(f"@{EMAIL_DOMAIN}")


def is_demo(request):
    return bool(request.auth and request.auth.get(CLAIM))


def find_account(role):
    if not settings.DEMO_LOGIN or role not in ROLES:
        return None
    return Utilisateur.objects.filter(
        email__endswith=f"@{EMAIL_DOMAIN}", role=role, is_active=True).order_by("id").first()


def check_request(request):
    """Refuse what a visitor could use to spoil the demo or to look at other people."""
    changes = request.method not in SAFE_METHODS
    if (request.method == "DELETE"
            or request.path.startswith("/api/sessions/")
            or (request.path.startswith("/utilisateurs/") and changes and request.method != "POST")
            or (changes and request.FILES)):
        raise PermissionDenied({"code": "demo", "detail": "Not available in the demo."})


class EntryThrottle(PerVisitorThrottle):
    scope = "demo_entry"
    rate = "30/hour"


class AnalysisThrottle(PerVisitorThrottle):
    """The AI quota is shared by everybody."""
    scope = "demo_analysis"
    rate = "10/hour"

    def allow_request(self, request, view):
        return not is_demo(request) or super().allow_request(request, view)
