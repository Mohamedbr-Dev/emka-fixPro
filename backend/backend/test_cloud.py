"""Running in one small container: no Redis, no Celery worker, no disk, another host for the web app."""
import io
import json
import os
import subprocess
import sys
import threading
from pathlib import Path
from unittest.mock import patch

from asgiref.sync import async_to_sync
from channels.testing import WebsocketCommunicator
from django.conf import settings
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, TransactionTestCase, override_settings
from rest_framework.test import APITestCase

from backend.asgi import application
from backend.background import run_later
from machines.models import Machine, Tache
from rap_pro.models import Probleme, Rapport
from rap_pro.test_ai_flow import png
from stock.models import PieceDeRechange, PieceImage, Stock
from users.models import Company, Utilisateur

BASE = Path(__file__).resolve().parent.parent


def read_settings(expression, **env):
    """Evaluate an expression on the real settings, in a new process with this environment."""
    code = f"import json; from backend import settings; print('=>' + json.dumps({expression}))"
    result = subprocess.run(
        [sys.executable, "-c", code], cwd=BASE, capture_output=True, text=True,
        env={**os.environ, "DJANGO_SECRET_KEY": "x" * 50, "USE_SQLITE": "False", "DATABASE_URL": "",
             "FRONTEND_ORIGIN": "", "RENDER_EXTERNAL_HOSTNAME": "", **env})
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout.split("=>")[1])


class SettingsTests(SimpleTestCase):
    def test_database_url(self):
        options = read_settings(
            "settings.DATABASES['default']",
            DATABASE_URL="postgresql://me:p%40ss@host.neon.tech/emka?sslmode=require&channel_binding=require")
        self.assertEqual(
            {k: options[k] for k in ("NAME", "USER", "PASSWORD", "HOST", "PORT")},
            {"NAME": "emka", "USER": "me", "PASSWORD": "p@ss", "HOST": "host.neon.tech", "PORT": "5432"})
        self.assertEqual(options["OPTIONS"], {"sslmode": "require", "channel_binding": "require"})

    def test_without_redis_everything_stays_in_the_process(self):
        self.assertEqual(
            read_settings("[settings.TASKS_IN_THREADS, settings.CHANNEL_LAYERS['default']['BACKEND'],"
                          " settings.CACHES['default']['BACKEND']]", REDIS_URL=""),
            [True, "channels.layers.InMemoryChannelLayer", "django.core.cache.backends.locmem.LocMemCache"])

    def test_with_redis_nothing_changes(self):
        self.assertEqual(
            read_settings("[settings.TASKS_IN_THREADS, settings.CHANNEL_LAYERS['default']['BACKEND']]",
                          REDIS_URL="redis://redis:6379"),
            [False, "channels_redis.core.RedisChannelLayer"])

    def test_the_address_render_gives_is_allowed(self):
        self.assertEqual(read_settings("settings.ALLOWED_HOSTS", ALLOWED_HOSTS="", RENDER_EXTERNAL_HOSTNAME="api.onrender.com"),
                         ["api.onrender.com"])
        self.assertEqual(read_settings("settings.ALLOWED_HOSTS", ALLOWED_HOSTS="a.test", RENDER_EXTERNAL_HOSTNAME="api.onrender.com"),
                         ["a.test", "api.onrender.com"])

    def test_frontend_on_another_host(self):
        self.assertEqual(
            read_settings("settings.CSRF_TRUSTED_ORIGINS", FRONTEND_ORIGIN="https://emka.vercel.app"),
            ["https://emka.vercel.app"])
        self.assertEqual(read_settings("settings.CSRF_TRUSTED_ORIGINS"), [])


class BackgroundTests(SimpleTestCase):
    @override_settings(TASKS_IN_THREADS=True)
    def test_the_caller_does_not_wait(self):
        started, release, done = threading.Event(), threading.Event(), threading.Event()

        def task(value):
            started.set()
            release.wait(5)
            done.set()
        run_later(task, 1)
        self.assertTrue(started.wait(5))
        self.assertFalse(done.is_set())
        release.set()
        self.assertTrue(done.wait(5))

    @override_settings(TASKS_IN_THREADS=True)
    def test_a_failing_task_is_logged(self):
        logged = threading.Event()
        with patch("backend.background.logger.exception", side_effect=lambda *a: logged.set()):
            run_later(lambda: 1 / 0)
            self.assertTrue(logged.wait(5))

    @override_settings(TASKS_IN_THREADS=False)
    def test_celery_otherwise(self):
        class Task:
            calls = []

            def delay(self, *args):
                self.calls.append(args)
        run_later(Task(), 1, 2)
        self.assertEqual(Task.calls, [(1, 2)])


class SocketTicketTests(TransactionTestCase):
    """The web app's cookies do not reach another host: the socket is opened with a ticket."""

    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            username="u", email="u@test.com", password="x", numidentif=1, role="Technicien")
        self.other = Utilisateur.objects.create_user(
            username="o", email="o@test.com", password="x", numidentif=2, role="Technicien")

    def ticket(self):
        from rest_framework.test import APIClient
        client = APIClient()
        client.force_authenticate(self.user)
        return client.get("/api/ws-ticket/").data["ticket"]

    def connect(self, ticket, user_id=None, headers=((b"origin", b"http://testserver"),)):
        async def run():
            socket = WebsocketCommunicator(
                application, f"/ws/notifications/{user_id or self.user.id}/?ticket={ticket}", headers=list(headers))
            connected, _ = await socket.connect()
            if connected:
                await socket.disconnect()
            return connected
        return async_to_sync(run)()

    def test_ticket_is_accepted(self):
        self.assertTrue(self.connect(self.ticket()))

    def test_phones_send_no_origin(self):  # browsers always do
        self.assertTrue(self.connect(self.ticket(), headers=()))

    def test_foreign_page_is_rejected_even_with_a_ticket(self):
        self.assertFalse(self.connect(self.ticket(), headers=((b"origin", b"https://evil.example"),)))

    def test_ticket_only_opens_ones_own_channel(self):
        self.assertFalse(self.connect(self.ticket(), self.other.id))

    def test_forged_and_expired_tickets_are_rejected(self):
        self.assertFalse(self.connect("garbage"))
        ticket = self.ticket()
        with patch("websocket.auth.TICKET_SECONDS", -1):
            self.assertFalse(self.connect(ticket))

    def test_inactive_user_is_rejected(self):
        ticket = self.ticket()
        Utilisateur.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertFalse(self.connect(ticket))

    def test_anonymous_gets_no_ticket(self):
        self.assertEqual(self.client.get("/api/ws-ticket/").status_code, 401)


class UploadTests(APITestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            username="u", email="u@test.com", password="x", numidentif=1, role="Operateur")
        self.machine = Machine.objects.create(nom="M", type="T")

    def report(self):
        from rest_framework_simplejwt.tokens import RefreshToken
        token = RefreshToken.for_user(self.user).access_token
        return self.client.post(
            "/problemes/", {"machine_id": self.machine.pk, "description": "x", "images": png()},
            format="multipart", HTTP_AUTHORIZATION=f"Bearer {token}")

    @override_settings(UPLOADS=False)
    def test_refused_without_a_disk(self):
        self.assertEqual(self.report().status_code, 403)
        Company.objects.create(nomuc="B", prenomuc="A", numidentifuc=7)
        resp = self.client.post("/utilisateurs/", {
            "first_name": "A", "last_name": "B", "numidentif": 7, "email": "n@test.com", "numtel": "1",
            "password": "Xk9-maintenance-77", "role": "Operateur", "image": png()})
        self.assertEqual(resp.status_code, 403)

    @patch("rap_pro.tasks.analyze_probleme.delay")
    def test_accepted_otherwise(self, _delay):
        with patch("rap_pro.serializers.default_storage.save", return_value="x.png"):
            self.assertEqual(self.report().status_code, 201)

    def test_pictures_are_kept_as_they_are_without_rembg(self):
        piece = PieceDeRechange.objects.create(
            name="P", reference="R", categorie="C", quantite=1, prxUnitaire=1)
        with patch.dict(sys.modules, {"rembg": None}), \
                patch("django.core.files.storage.FileSystemStorage.save", return_value="x.png"):
            self.assertTrue(PieceImage.objects.create(piece=piece, image=png()).pk)


@override_settings(CACHES=settings.LIMITS_CACHE)
class LimitTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def test_password_guessing_is_limited(self):
        codes = [self.client.post("/api/login/", {"email": "a@test.com", "password": "x"}, format="json").status_code
                 for _ in range(11)]
        self.assertEqual((codes[0], codes[-1]), (401, 429))

    def test_other_visitors_are_not_blocked(self):
        for _ in range(11):
            self.client.post("/api/login/", {"email": "a@test.com", "password": "x"}, format="json")
        resp = self.client.post(
            "/api/login/", {"email": "a@test.com", "password": "x"}, format="json", REMOTE_ADDR="10.9.8.7")
        self.assertEqual(resp.status_code, 401)

    def guess_through_web_app(self, visitor, secret="s3cret-proxy-key"):
        return self.client.post(
            "/api/login/", {"email": "a@test.com", "password": "x"}, format="json",
            HTTP_X_EMKA_PROXY=secret, HTTP_X_EMKA_CLIENT_IP=visitor).status_code

    @override_settings(WEB_PROXY_SECRET="s3cret-proxy-key")
    def test_web_app_proxy_names_the_visitor(self):
        # Every visitor of the Vercel web app arrives from Vercel's few addresses.
        codes = [self.guess_through_web_app("203.0.113.5") for _ in range(11)]
        self.assertEqual(codes[-1], 429)
        self.assertEqual(self.guess_through_web_app("198.51.100.7"), 401)

    @override_settings(WEB_PROXY_SECRET="s3cret-proxy-key")
    def test_visitor_header_needs_the_proxy_secret(self):
        codes = [self.guess_through_web_app(f"203.0.113.{i}", secret="guessed") for i in range(11)]
        self.assertEqual(codes[-1], 429)

    @override_settings(WEB_PROXY_SECRET="")
    def test_visitor_header_ignored_without_a_secret(self):
        codes = [self.guess_through_web_app(f"203.0.113.{i}", secret="") for i in range(11)]
        self.assertEqual(codes[-1], 429)

    @override_settings(WEB_PROXY_SECRET="s3cret-proxy-key")
    def test_visitor_header_must_be_an_address(self):
        codes = [self.guess_through_web_app(f"junk{i}") for i in range(11)]
        self.assertEqual(codes[-1], 429)

    def test_account_creation_is_limited(self):
        codes = [self.client.post("/utilisateurs/", {"numidentif": 1}).status_code for _ in range(21)]
        self.assertEqual((codes[0], codes[-1]), (400, 429))


class ResetTests(TestCase):
    def reset(self):
        call_command("seed_demo", reset=True, stdout=io.StringIO())

    def test_refused_unless_this_server_is_only_a_demo(self):
        Machine.objects.create(nom="Ma presse", type="T")
        with self.assertRaises(CommandError):
            self.reset()
        self.assertTrue(Machine.objects.filter(nom="Ma presse").exists())

    @override_settings(DEMO_RESET=True)
    def test_what_visitors_did_is_undone(self):
        self.reset()
        machine = Machine.objects.create(nom="Graffiti", type="T")
        Stock.objects.create(name="Graffiti", content="x", capacite=1)
        Tache.objects.create(description="Graffiti", date_debut="2026-01-01T00:00Z")
        Rapport.objects.create(contenu="Graffiti")
        Probleme.objects.create(machine=machine, description="Graffiti")
        Machine.objects.filter(nom="CN-05 Tour CNC").update(nom="Graffiti")
        self.reset()
        for model, field in ((Machine, "nom"), (Stock, "name"), (Tache, "description"),
                             (Rapport, "contenu"), (Probleme, "description")):
            self.assertFalse(model.objects.filter(**{field: "Graffiti"}).exists(), model)
        self.assertEqual(Machine.objects.count(), 12)

    @override_settings(DEMO_RESET=True)
    def test_real_accounts_are_kept(self):
        Utilisateur.objects.create_user(
            username="me", email="me@test.com", password="x", numidentif=5, role="Admin")
        Company.objects.create(nomuc="A", prenomuc="B", numidentifuc=6)
        self.reset()
        self.reset()
        self.assertTrue(Utilisateur.objects.filter(email="me@test.com").exists())
        self.assertTrue(Company.objects.filter(numidentifuc=6).exists())

    @override_settings(DEMO_RESET=True)
    def test_demo_accounts_have_no_password(self):
        self.reset()
        for user in Utilisateur.objects.all():
            self.assertFalse(user.has_usable_password(), user.email)

    @override_settings(DEMO_RESET=True)
    def test_a_password_can_be_given(self):
        call_command("seed_demo", reset=True, password="Xk9-maintenance-77", stdout=io.StringIO())
        self.assertTrue(Utilisateur.objects.get(email="technicien@demo.emka.example").check_password("Xk9-maintenance-77"))

    @override_settings(DEMO_RESET=True)
    def test_open_problems_already_have_an_analysis(self):
        self.reset()
        for problem in Probleme.objects.filter(status__in=["ouvert", "en_cours"]):
            self.assertEqual(problem.ai_status, "done")
            self.assertTrue(problem.ai_recommendations and problem.ai_potential_causes and problem.ai_required_tools)
