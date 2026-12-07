from django.forms import ValidationError
from rest_framework import viewsets, permissions, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes
from django.contrib.auth import authenticate, login
from . import demo
from .authentication import REFRESH_COOKIE, check_uploads, clear_auth_cookies, set_auth_cookies
from .throttling import LoginThrottle, SignupThrottle
from .permissions import ADMINS, MANAGERS, TEAM_ROLES, TECHNICIEN, IsAdminOrCanViewSpecificUsers, RolePermission
from .models import Utilisateur, Magasinier, Operateur, Administrateur, Responsable, Company
from .serializers import UtilisateurSerializer, MagasinierSerializer, OperateurSerializer, AdministrateurSerializer, ResponsableSerializer, PublicUserSerializer, CompanySerializer
from django.contrib.auth import get_user_model
from rest_framework.authentication import SessionAuthentication
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.contrib.auth.hashers import check_password
from rest_framework_simplejwt.views import TokenObtainPairView
from websocket.auth import create_ticket
from django.contrib.auth import logout
from django.middleware.csrf import get_token
from users.models import UserSession
from rest_framework import generics


class UtilisateurViewSet(viewsets.ModelViewSet):
    queryset = Utilisateur.objects.all()
    serializer_class = UtilisateurSerializer
    permission_classes = [IsAdminOrCanViewSpecificUsers]  # السماح لأي شخص بإنشاء مستخدم
    parser_classes = (MultiPartParser, FormParser)
    def get_throttles(self):
        return [SignupThrottle()] if self.action == "create" else []

    def get_queryset(self):
        user = self.request.user

        if user.is_admin:
            return Utilisateur.objects.all()

        if demo.is_demo(self.request):
            return Utilisateur.objects.filter(email__endswith=f"@{demo.EMAIL_DOMAIN}")

        if user.is_responsable:
            return Utilisateur.objects.filter(Q(role__in=TEAM_ROLES) | Q(id=user.id))

        return Utilisateur.objects.filter(id=user.id)  # المستخدم يرى بياناته فقط

    def create(self, request, *args, **kwargs):
        """
        أي شخص يمكنه إنشاء مستخدم جديد.
        """
        check_uploads(request)  # nobody is logged in yet
        data = request.data
        try:
            employee = Company.objects.filter(numidentifuc=data.get("numidentif")).first()
        except (ValueError, TypeError):
            employee = None
        # The same answer in both cases: do not reveal which IDs are registered.
        if employee is None or not employee.is_named(data.get("first_name"), data.get("last_name")):
            return Response(
                {"code": "not_registered", "error": "No registered employee matches this information."},
                status=status.HTTP_400_BAD_REQUEST)

        if 'role' not in data:
            return Response({'role': ['This field is required.']}, status=status.HTTP_400_BAD_REQUEST)
        
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        # نتحقق من أن المستخدم هو نفسه أو أنه إداري
        instance = self.get_object()
        if request.user != instance and not request.user.is_admin:
            return Response({'detail': 'Not authorized to update this user'}, status=status.HTTP_403_FORBIDDEN)

        # إذا كانت الطلب هو PUT أو PATCH، نقوم بتحديث البيانات باستخدام الـ serializer
        serializer = self.get_serializer(instance, data=request.data, partial=True)  # نستخدم partial=True لتحديث الحقول المحددة فقط
        if serializer.is_valid():
            serializer.save()  # حفظ التعديلات
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class MagasinierViewSet(viewsets.ModelViewSet):
    queryset = Magasinier.objects.all()
    serializer_class = MagasinierSerializer
    permission_classes = [RolePermission]
    read_roles = MANAGERS
    write_roles = ADMINS

class OperateurViewSet(viewsets.ModelViewSet):
    queryset = Operateur.objects.all()
    serializer_class = OperateurSerializer
    permission_classes = [RolePermission]
    read_roles = MANAGERS
    write_roles = ADMINS

class AdministrateurViewSet(viewsets.ModelViewSet):
    queryset = Administrateur.objects.all()
    serializer_class = AdministrateurSerializer
    permission_classes = [RolePermission]
    read_roles = ADMINS
    write_roles = ADMINS

class ResponsableViewSet(viewsets.ModelViewSet):
    queryset = Responsable.objects.all()
    serializer_class = ResponsableSerializer
    permission_classes = [RolePermission]
    read_roles = MANAGERS
    write_roles = ADMINS

class TechnicienViewSet(viewsets.ReadOnlyModelViewSet):
    """Accounts that work can be assigned to; visible to everyone, so no private data."""
    queryset = Utilisateur.objects.filter(role=TECHNICIEN, is_active=True).order_by("first_name", "last_name")
    serializer_class = PublicUserSerializer
    permission_classes = [RolePermission]


class CompanyViewSet(viewsets.ModelViewSet):
    # The whitelist that gates self-signup.
    queryset = Company.objects.all()
    serializer_class = CompanySerializer
    permission_classes = [RolePermission]
    read_roles = ADMINS
    write_roles = ADMINS


User = get_user_model()

from django.conf import settings
from django.utils import timezone

class LoginView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        email = request.data.get("email")
        password = request.data.get("password")
        
        if not email or not password:
            return Response({"detail": "Email and password are required"}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).order_by("id").first()
        # The same answer in every case: do not reveal which emails have an account.
        if user is None or not user.is_active or not user.check_password(password):
            return Response({"detail": "Wrong email or password"}, status=status.HTTP_401_UNAUTHORIZED)

        refresh = RefreshToken.for_user(user)
        return open_session(request, user, refresh, {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        })


def open_session(request, user, refresh, data):
    UserSession.objects.create(
        user=user,
        refresh_token=str(refresh),
        expires_at=timezone.now() + settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'],
        device_info=request.META.get('HTTP_USER_AGENT', 'unknown')[:255]
    )
    response = Response(data)
    set_auth_cookies(response, str(refresh.access_token), str(refresh))
    get_token(request)  # sets the csrftoken cookie
    return response


class DemoLoginView(APIView):
    """GET: the roles a visitor may try. POST: enter one of them."""
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get_throttles(self):
        return [demo.EntryThrottle()] if self.request.method == "POST" else []

    def get(self, request):
        return Response({"roles": [role for role in demo.ROLES if demo.find_account(role)]})

    def post(self, request):
        user = demo.find_account(request.data.get("role"))
        if user is None:
            return Response({"detail": "Not available."}, status=status.HTTP_404_NOT_FOUND)
        refresh = RefreshToken.for_user(user)
        refresh[demo.CLAIM] = True
        data = {"role": user.role}
        if request.data.get("tokens") is True:  # the phone app, which has no cookies
            data.update(access=str(refresh.access_token), refresh=str(refresh))
        return open_session(request, user, refresh, data)


class UserView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def get(self, request):
        user = request.user
        return Response({
            "username": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "image": request.build_absolute_uri(user.image.url) if user.image else None,
            "user": str(request.user)
        })

from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

class LogoutView(APIView):
    # Must always succeed: the cookies are HttpOnly, so only the server can
    # clear them, even when the tokens inside are already expired.
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.COOKIES.get(REFRESH_COOKIE) or request.data.get("refresh")
        if isinstance(refresh_token, str) and refresh_token:
            UserSession.objects.filter(refresh_token=refresh_token).delete()
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
                pass  # expired or already blacklisted

        response = Response({"detail": "Logged out successfully"}, status=status.HTTP_200_OK)
        clear_auth_cookies(response)
        return response


class SessionRefreshView(APIView):
    """Renew the browser session from the HttpOnly refresh cookie."""
    authentication_classes = []  # the access token has usually expired
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        SessionAuthentication().enforce_csrf(request)
        raw = request.COOKIES.get(REFRESH_COOKIE)
        with transaction.atomic():
            session = UserSession.objects.select_for_update().filter(refresh_token=raw).first() if raw else None
            try:
                token = RefreshToken(raw) if session else None
            except TokenError:
                token = None
            if token is None or not session.user.is_active:
                # Cookies are left alone: another tab may just have renewed them.
                return Response({"detail": "Session expired."}, status=status.HTTP_401_UNAUTHORIZED)
            token.blacklist()
            renewed = RefreshToken.for_user(session.user)
            if token.get(demo.CLAIM):
                renewed[demo.CLAIM] = True
            session.refresh_token = str(renewed)
            session.expires_at = timezone.now() + settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME']
            session.save(update_fields=["refresh_token", "expires_at"])

        response = Response({"detail": "Session renewed."})
        set_auth_cookies(response, str(renewed.access_token), str(renewed))
        get_token(request)
        return response


class ProtectedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"detail": "This is a protected route"})
    
class SocketTicketView(APIView):
    def get(self, request):
        return Response({"ticket": create_ticket(request.user)})


class StatusAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        get_token(request)  # a session that outlives the CSRF cookie gets a new one
        return Response({
            "authenticated": True,
            "user": {
                "id" : request.user.id,
                "username": request.user.username,
                "email": request.user.email,
                "first_name": request.user.first_name,
                "last_name": request.user.last_name,
                "role": request.user.role,
                "demo": demo.is_demo(request),
                "uploads": settings.UPLOADS and not demo.is_demo(request),
                "numidentif" : request.user.numidentif,
                "numtel" : request.user.numtel,
                "image": request.build_absolute_uri(request.user.image.url) if request.user.image else None
            }
        })
class UserSessionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        sessions = UserSession.objects.filter(user=request.user)
        data = [{
            'id': session.id,
            'device_info': session.device_info,
            'created_at': session.created_at,
            'expires_at': session.expires_at
        } for session in sessions]
        return Response(data)

    def delete(self, request, session_id=None):
        if session_id:
            try:
                session = UserSession.objects.get(id=session_id, user=request.user)
                token = RefreshToken(session.refresh_token)
                token.blacklist()
                session.delete()
                return Response({"detail": "Session terminated"}, status=status.HTTP_200_OK)
            except UserSession.DoesNotExist:
                return Response({"detail": "Session not found"}, status=status.HTTP_404_NOT_FOUND)
        else:
            # إنهاء جميع الجلسات
            sessions = UserSession.objects.filter(user=request.user)
            for session in sessions:
                token = RefreshToken(session.refresh_token)
                token.blacklist()
                session.delete()
            response = Response({"detail": "All sessions terminated"}, status=status.HTTP_200_OK)
            clear_auth_cookies(response)
            return response


class UtilisateurListCreateView(generics.ListCreateAPIView):
    queryset = Utilisateur.objects.all()  # جلب جميع المستخدمين
    serializer_class = UtilisateurSerializer
    permission_classes = [RolePermission]
    read_roles = ADMINS
    write_roles = ADMINS
    parser_classes = (MultiPartParser, FormParser)

class UtilisateurDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Utilisateur.objects.all()
    serializer_class = UtilisateurSerializer
    permission_classes = [RolePermission]
    read_roles = ADMINS
    write_roles = ADMINS
    parser_classes = (MultiPartParser, FormParser)
