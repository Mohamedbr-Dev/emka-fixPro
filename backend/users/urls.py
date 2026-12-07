from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import DemoLoginView, LoginView, LogoutView, ProtectedView, SessionRefreshView, SocketTicketView, UserSessionsView, UserView, UtilisateurViewSet, MagasinierViewSet, OperateurViewSet, AdministrateurViewSet, ResponsableViewSet, TechnicienViewSet, CompanyViewSet, StatusAPIView , UtilisateurListCreateView , UtilisateurDetailView
from rest_framework_simplejwt.views import TokenRefreshView

router = DefaultRouter()
router.register(r'utilisateurs', UtilisateurViewSet)
router.register(r'magasiniers', MagasinierViewSet)
router.register(r'operateurs', OperateurViewSet)
router.register(r'administrateurs', AdministrateurViewSet)
router.register(r'responsables', ResponsableViewSet)
router.register(r'techniciens', TechnicienViewSet, basename='technicien')
router.register(r'company', CompanyViewSet)


urlpatterns = [
    path('', include(router.urls)),
    path('users/', UtilisateurListCreateView.as_view(), name='utilisateur-list-create'),
    path('users/<int:pk>/', UtilisateurDetailView.as_view(), name='utilisateur-detail'),
    path('api/login/', LoginView.as_view(), name='login'),
    path('api/demo-login/', DemoLoginView.as_view(), name='demo-login'),
    path('api/user/', UserView.as_view(), name='user-info'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/session/refresh/', SessionRefreshView.as_view(), name='session-refresh'),
    path('api/logout/', LogoutView.as_view(), name='logout'),
    path('api/ws-ticket/', SocketTicketView.as_view(), name='ws-ticket'),
    path('api/protected/', ProtectedView.as_view(), name='protected'),
    path('api/status/', StatusAPIView.as_view(), name="status"),
    path('api/sessions/', UserSessionsView.as_view(), name='user-sessions'),
    path('api/sessions/<int:session_id>/', UserSessionsView.as_view(), name='user-session-detail'),
]

