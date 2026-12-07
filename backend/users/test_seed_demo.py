"""Demo data: complete, usable, and removable without touching real data."""
import io

from django.core.management import CommandError, call_command
from django.test import TestCase
from django.utils import timezone

from machines.models import Intervention, Machine, Tache
from notifications.models import Notification
from rap_pro.dashboard import build_dashboard
from rap_pro.models import Probleme, Rapport
from stock.models import PieceDeRechange, PieceRequest, Stock, StockPiece
from users.models import Company, Utilisateur

PASSWORD = "Xk9-maintenance-77"
MODELS = (Machine, Intervention, Tache, Notification, Probleme, Rapport, PieceDeRechange,
          PieceRequest, Stock, StockPiece, Company, Utilisateur)


def seed(*args, **kwargs):
    out = io.StringIO()
    call_command("seed_demo", *args, stdout=out, **kwargs)
    return out.getvalue()


class SeedDemoTests(TestCase):
    def test_every_role_can_log_in(self):
        seed(password=PASSWORD)
        roles = set()
        for user in Utilisateur.objects.all():
            resp = self.client.post(
                "/api/login/", {"email": user.email, "password": PASSWORD}, content_type="application/json")
            self.assertEqual(resp.status_code, 200, user.email)
            roles.add(user.role)
        self.assertEqual(roles, {"Responsable", "Technicien", "Magasinier", "Operateur"})

    def test_no_demo_admin(self):
        seed(password=PASSWORD)
        self.assertFalse(Utilisateur.objects.filter(role="Admin").exists())

    def test_without_a_password_one_is_generated_and_shown(self):
        password = next(w for w in seed().split() if w.startswith("Demo-"))
        self.assertTrue(Utilisateur.objects.first().check_password(password))

    def test_screens_have_something_to_show(self):
        seed(password=PASSWORD)
        self.assertEqual(set(Machine.objects.values_list("statut", flat=True)),
                         {"Fonctionnel", "En panne", "Maintenance"})
        self.assertEqual(set(Probleme.objects.values_list("status", flat=True)),
                         {"ouvert", "en_cours", "resolu", "ferme"})
        self.assertEqual(set(PieceRequest.objects.values_list("status", flat=True)),
                         {"pending", "approved", "rejected"})
        self.assertEqual(set(Tache.objects.values_list("statut", flat=True)),
                         {"En attente", "En cours", "Terminé"})
        self.assertTrue(Rapport.objects.exists() and Notification.objects.filter(read=False).exists())
        self.assertTrue(StockPiece.objects.filter(quantite=0).exists())

    def test_dashboard_has_history_costs_and_alerts(self):
        seed(password=PASSWORD)
        data = build_dashboard(timezone.now())
        self.assertTrue(all(m["failures"] for m in data["months"][:-1]))
        self.assertTrue(data["kpis"]["parts_cost"]["previous"])
        self.assertGreaterEqual(len({a["kind"] for a in data["alerts"]}), 2)
        for month in data["months"]:
            self.assertGreater(month["availability"], 70)

    def test_stock_quantities_agree_and_fit(self):
        seed(password=PASSWORD)
        for stock in Stock.objects.all():
            self.assertGreaterEqual(stock.capacite_libre, 0)
        for link in StockPiece.objects.select_related("piece"):
            self.assertEqual(link.quantite, link.piece.quantite)

    def test_an_employee_is_left_to_try_signing_up(self):
        seed(password=PASSWORD)
        used = Utilisateur.objects.values_list("numidentif", flat=True)
        employee = Company.objects.exclude(numidentifuc__in=used).first()
        resp = self.client.post("/utilisateurs/", {
            "first_name": employee.prenomuc, "last_name": employee.nomuc, "numidentif": employee.numidentifuc,
            "email": "new@test.com", "numtel": "20000000", "password": PASSWORD, "role": "Operateur"})
        self.assertEqual(resp.status_code, 201, resp.content)

    def test_seeding_twice_is_refused(self):
        seed(password=PASSWORD)
        before = [m.objects.count() for m in MODELS]
        with self.assertRaises(CommandError):
            seed(password=PASSWORD)
        self.assertEqual(before, [m.objects.count() for m in MODELS])

    def test_weak_password_is_refused(self):
        with self.assertRaises(CommandError):
            seed(password="1234")
        self.assertFalse(Machine.objects.exists())

    def test_removal_only_removes_demo_data(self):
        mine = Utilisateur.objects.create_user(
            username="me", email="me@test.com", password="x", numidentif=5, role="Admin")
        machine = Machine.objects.create(nom="Ma presse", type="Hydraulique")
        before = [m.objects.count() for m in MODELS]
        seed(password=PASSWORD)
        seed(remove=True)
        self.assertEqual(before, [m.objects.count() for m in MODELS])
        self.assertTrue(Machine.objects.filter(pk=machine.pk).exists())
        self.assertTrue(Utilisateur.objects.filter(pk=mine.pk).exists())

    def test_nobody_is_emailed(self):
        from unittest.mock import patch
        with patch("notifications.tasks.deliver.delay") as delay, self.captureOnCommitCallbacks(execute=True):
            seed(password=PASSWORD)
        delay.assert_not_called()
