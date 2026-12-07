from rest_framework import permissions

from users.permissions import ADMIN, MAGASINIER

class IsMagasinierOrReadOnly(permissions.BasePermission):
    """
    السماح فقط لـ Magasinier بإدارة المخزون وقطع الغيار،
    بينما يمكن للمستخدمين الآخرين فقط رؤية البيانات.
    """

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        if request.method in permissions.SAFE_METHODS:
            return True

        return request.user.role in (ADMIN, MAGASINIER)
