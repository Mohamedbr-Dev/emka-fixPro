"""
ASGI config for backend project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.1/howto/deployment/asgi/
"""

import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
django.setup()

from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import OriginValidator
from django.conf import settings
from websocket.auth import JWTCookieMiddlewareStack
from websocket.routing import websocket_urlpatterns


class SiteOriginValidator(OriginValidator):
    """Other sites must not open the socket. Browsers always say which site they
    are on; the phone app may not, and has no cookies a site could abuse."""

    def valid_origin(self, parsed_origin):
        return parsed_origin is None or super().valid_origin(parsed_origin)


application = ProtocolTypeRouter({
    "http": get_asgi_application(),
    # Cookies authenticate the socket, so other sites must not be able to open it.
    "websocket": SiteOriginValidator(
        JWTCookieMiddlewareStack(
            URLRouter(
                websocket_urlpatterns
            )
        ),
        [*settings.ALLOWED_HOSTS, *settings.CSRF_TRUSTED_ORIGINS],
    ),
})

# The demo server puts its demo data back every night.
from users import nightly_reset  # noqa: E402

nightly_reset.start()
