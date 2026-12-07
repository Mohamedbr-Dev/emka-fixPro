from rest_framework import permissions
from users.models import UserSession

ADMIN = "Admin"
RESPONSABLE = "Responsable"
TECHNICIEN = "Technicien"
MAGASINIER = "Magasinier"
OPERATEUR = "Operateur"

TEAM_ROLES = frozenset({MAGASINIER, OPERATEUR, TECHNICIEN})

ADMINS = frozenset({ADMIN})
MANAGERS = frozenset({ADMIN, RESPONSABLE})
MAINTENANCE_TEAM = frozenset({ADMIN, RESPONSABLE, TECHNICIEN})


class RolePermission(permissions.BasePermission):
    """Role policy declared on the view.

    read_roles / write_roles / delete_roles are sets of role names; None means
    any authenticated user. Reads are open by default, writes are denied by
    default, and deletes follow write_roles unless delete_roles is set.
    """

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        write_roles = getattr(view, "write_roles", frozenset())
        if request.method in permissions.SAFE_METHODS:
            roles = getattr(view, "read_roles", None)
        elif request.method == "DELETE":
            roles = getattr(view, "delete_roles", write_roles)
        else:
            roles = write_roles
        return roles is None or user.role in roles


class IsAdminOrCanViewSpecificUsers(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method == "POST":
            return True

        if not request.user.is_authenticated:
            return False

        # التحقق من وجود الجلسة في UserSession
        refresh_token = request.COOKIES.get('refresh_token')
        if refresh_token and not UserSession.objects.filter(user=request.user, refresh_token=refresh_token).exists():
            return False

        if request.user.is_admin:
            return True

        if request.method in permissions.SAFE_METHODS:
            return True

        return True

    def has_object_permission(self, request, view, obj):
        if request.user.is_admin:
            return True

        if request.user.is_responsable and request.method in permissions.SAFE_METHODS:
            return obj.role in TEAM_ROLES or obj == request.user

        return obj == request.user