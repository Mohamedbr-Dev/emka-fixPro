"""Dashboard figures come from real problems, machines and piece requests."""
from datetime import datetime, timedelta, timezone as tz
from unittest.mock import patch

from rest_framework.test import APITestCase

from machines.models import Machine
from rap_pro.models import Probleme, Rapport
from stock.models import PieceDeRechange, PieceRequest, Stock
from users.models import Utilisateur

NOW = datetime(2026, 6, 11, 0, 0, tzinfo=tz.utc)  # 10 full days into June = 240 h


def make_user(numidentif, role):
    return Utilisateur.objects.create_user(
        username=f"u{numidentif}", email=f"u{numidentif}@test.com", password="x", numidentif=numidentif, role=role)


class DashboardTests(APITestCase):
    def setUp(self):
        self.user = make_user(1, "Operateur")
        self.client.force_authenticate(self.user)
        self.machine = Machine.objects.create(nom="Presse", type="Hydraulique", dateDerniereMaintenance=NOW)

    def problem(self, start, hours=None, machine=None):
        """Create a problem at `start`, repaired after `hours` (still open when None)."""
        probleme = Probleme.objects.create(description="d", machine=machine or self.machine, operateur=self.user)
        Probleme.objects.filter(pk=probleme.pk).update(
            dateSignalement=start, status="ouvert" if hours is None else "resolu",
            dateResolution=None if hours is None else start + timedelta(hours=hours))
        return probleme

    def get(self):
        with patch("rap_pro.dashboard.timezone.now", return_value=NOW):
            resp = self.client.get("/dashboard/")
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def day(self, month, day, hour=0):
        return datetime(2026, month, day, hour, tzinfo=tz.utc)

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/dashboard/").status_code, 401)

    def test_empty_database(self):
        Machine.objects.all().delete()
        data = self.get()
        self.assertEqual(data["kpis"]["failures"], {"value": 0, "previous": 0})
        self.assertEqual(data["kpis"]["mttr"], {"value": None, "previous": None})
        self.assertEqual(data["kpis"]["availability"], {"value": None, "previous": None})
        self.assertEqual(data["alerts"], [])

    def test_failures_are_counted_by_month(self):
        self.problem(self.day(6, 2), 1)
        self.problem(self.day(6, 3), 1)
        self.problem(self.day(5, 30), 1)
        data = self.get()
        self.assertEqual(data["kpis"]["failures"], {"value": 2, "previous": 1})
        self.assertEqual([m["month"] for m in data["months"]],
                         ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"])
        self.assertEqual([m["failures"] for m in data["months"]], [0, 0, 0, 0, 1, 2])

    def test_mttr_is_the_mean_repair_time(self):
        self.problem(self.day(6, 2), 2)
        self.problem(self.day(6, 3), 4)
        self.problem(self.day(6, 9))  # still open: not a repair yet
        self.assertEqual(self.get()["kpis"]["mttr"]["value"], 3.0)

    def test_mtbf_is_running_time_per_failure(self):
        self.problem(self.day(6, 2), 20)
        self.problem(self.day(6, 5), 20)
        # 240 h elapsed - 40 h down, over 2 failures
        self.assertEqual(self.get()["kpis"]["mtbf"]["value"], 100.0)

    def test_availability(self):
        Machine.objects.create(nom="B", type="t", dateDerniereMaintenance=NOW)
        self.problem(self.day(6, 2), 48)
        # 48 h down out of 2 machines x 240 h
        self.assertEqual(self.get()["kpis"]["availability"]["value"], 90.0)

    def test_overlapping_problems_count_downtime_once(self):
        self.problem(self.day(6, 2), 24)
        self.problem(self.day(6, 2), 24)
        self.assertEqual(self.get()["kpis"]["availability"]["value"], 90.0)

    def test_downtime_is_clipped_to_the_month(self):
        self.problem(self.day(5, 31), 48)  # half of it in June
        self.assertEqual(self.get()["kpis"]["availability"]["value"], 90.0)

    def test_open_problem_counts_until_now(self):
        self.problem(self.day(6, 10))
        self.assertEqual(self.get()["kpis"]["availability"]["value"], 90.0)

    def test_cost_is_the_value_of_approved_parts(self):
        stock = Stock.objects.create(content="c", capacite=100)
        piece = PieceDeRechange.objects.create(name="p", reference="r", categorie="c", quantite=10, prxUnitaire=12.5)
        for status, created in (("approved", self.day(6, 3)), ("pending", self.day(6, 3)), ("approved", self.day(5, 3))):
            request = PieceRequest.objects.create(piece=piece, stock=stock, quantite=2, status=status)
            PieceRequest.objects.filter(pk=request.pk).update(created_at=created)
        self.assertEqual(self.get()["kpis"]["parts_cost"], {"value": 25.0, "previous": 25.0})

    def test_failures_by_machine_type(self):
        other = Machine.objects.create(nom="B", type="Electrique", dateDerniereMaintenance=NOW)
        self.problem(self.day(6, 2), 1)
        self.problem(self.day(4, 2), 1)
        self.problem(self.day(6, 3), 1, other)
        self.assertEqual(self.get()["failures_by_type"], [
            {"type": "Hydraulique", "count": 2}, {"type": "Electrique", "count": 1}])

    def test_repeated_failures_alert(self):
        for day in (3, 5, 8):
            self.problem(self.day(6, day), 1)
        self.assertIn({"kind": "repeated_failures", "machine": "Presse", "count": 3, "days": 30}, self.get()["alerts"])

    def test_availability_drop_alert(self):
        Machine.objects.filter(pk=self.machine.pk).update(dateDerniereMaintenance=NOW)
        self.problem(self.day(6, 2), 48)
        alerts = [a for a in self.get()["alerts"] if a["kind"] == "availability_drop"]
        self.assertEqual(alerts, [{"kind": "availability_drop", "points": 20.0}])

    def test_overdue_maintenance_alert(self):
        Machine.objects.filter(pk=self.machine.pk).update(dateDerniereMaintenance=NOW - timedelta(days=120))
        self.assertIn({"kind": "maintenance_due", "machine": "Presse", "days": 120}, self.get()["alerts"])

    def test_query_count_does_not_depend_on_data(self):
        self.problem(self.day(6, 2), 1)
        with patch("rap_pro.dashboard.timezone.now", return_value=NOW):
            with self.assertNumQueries(3):
                self.client.get("/dashboard/")


class RapportTests(APITestCase):
    def test_report_without_date_uses_today(self):
        self.client.force_authenticate(make_user(1, "Operateur"))
        resp = self.client.post("/rapports/", {"contenu": "x", "type": "t"}, format="json")
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Rapport.objects.get().contenu, "x")
