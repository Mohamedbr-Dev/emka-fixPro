"""Quantities, capacity and piece requests must stay consistent."""
from unittest.mock import patch

from rest_framework.test import APITestCase

from stock.models import PieceDeRechange, PieceRequest, Stock, StockPiece
from users.models import Utilisateur


def make_user(numidentif, role, **extra):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role, **extra)


class QuantityTestCase(APITestCase):
    def setUp(self):
        self.magasinier = make_user(1, "Magasinier", numtel="22123456")
        self.tech = make_user(2, "Technicien")
        self.stock = Stock.objects.create(content="c", capacite=100)
        self.client.force_authenticate(self.magasinier)

    def add(self, reference="R1", quantite=10, **extra):
        return self.client.post("/pieces/", {
            "name": "Joint", "reference": reference, "categorie": "c", "quantite": quantite,
            "prxUnitaire": 2, "stock_id": self.stock.id, **extra}, format="json")

    def piece(self, quantite=50):
        piece = PieceDeRechange.objects.create(
            name="P", reference="P1", categorie="c", quantite=quantite, prxUnitaire=2)
        StockPiece.objects.create(stock=self.stock, piece=piece, quantite=quantite)
        return piece

    def quantities(self, piece):
        piece.refresh_from_db()
        return piece.quantite, StockPiece.objects.get(piece=piece).quantite


class AddPieceTests(QuantityTestCase):
    def test_quantity_is_counted_once(self):
        self.assertEqual(self.add().status_code, 201)
        self.assertEqual(StockPiece.objects.get().quantite, 10)

    def test_capacity_is_enforced(self):
        self.assertEqual(self.add(quantite=101).status_code, 400)
        self.assertFalse(PieceDeRechange.objects.exists())

    def test_capacity_counts_what_is_already_stored(self):
        self.add("R1", 60)
        self.assertEqual(self.add("R2", 60).status_code, 400)
        self.assertEqual(self.add("R3", 40).status_code, 201)

    def test_stock_is_required(self):
        resp = self.client.post("/pieces/", {
            "name": "J", "reference": "R", "categorie": "c", "quantite": 1, "prxUnitaire": 1}, format="json")
        self.assertEqual(resp.status_code, 400)

    def test_duplicate_reference_is_rejected(self):
        self.add()
        self.assertEqual(self.add().status_code, 400)
        self.assertEqual(StockPiece.objects.get().quantite, 10)


class UpdatePieceTests(QuantityTestCase):
    def test_partial_update(self):
        piece = self.piece()
        resp = self.client.patch(f"/pieces/{piece.id}/", {"prxUnitaire": 3}, format="json")
        self.assertEqual(resp.status_code, 200, resp.data)
        piece.refresh_from_db()
        self.assertEqual((piece.prxUnitaire, piece.quantite), (3, 50))

    def test_quantity_change_reaches_the_stock(self):
        piece = self.piece()
        self.client.patch(f"/pieces/{piece.id}/", {"quantite": 70}, format="json")
        self.assertEqual(self.quantities(piece), (70, 70))

    def test_capacity_is_enforced_on_update(self):
        piece = self.piece()
        self.assertEqual(self.client.patch(f"/pieces/{piece.id}/", {"quantite": 101}, format="json").status_code, 400)
        self.assertEqual(self.quantities(piece), (50, 50))

    def test_condition_can_be_changed(self):
        piece = self.piece()
        self.client.patch(f"/pieces/{piece.id}/", {"condition": "Used"}, format="json")
        piece.refresh_from_db()
        self.assertEqual(piece.condition, "Used")

    def test_negative_values_are_rejected(self):
        piece = self.piece()
        self.assertEqual(self.client.patch(f"/pieces/{piece.id}/", {"quantite": -1}, format="json").status_code, 400)


class RequestTests(QuantityTestCase):
    def request(self, piece, quantite=10):
        return PieceRequest.objects.create(piece=piece, stock=self.stock, quantite=quantite, requester=self.tech)

    def approve(self, piece_request):
        return self.client.post(f"/request-piece/{piece_request.id}/approve/")

    def test_approval_updates_both_quantities(self):
        piece = self.piece()
        self.assertEqual(self.approve(self.request(piece)).status_code, 200)
        self.assertEqual(self.quantities(piece), (40, 40))

    def test_approval_never_goes_below_zero(self):
        piece = self.piece(15)
        first, second = self.request(piece), self.request(piece)
        self.approve(first)
        self.assertEqual(self.approve(second).status_code, 400)
        self.assertEqual(self.quantities(piece), (5, 5))
        second.refresh_from_db()
        self.assertEqual(second.status, "pending")

    def test_request_cannot_be_approved_twice(self):
        piece, = [self.piece()]
        piece_request = self.request(piece)
        self.approve(piece_request)
        self.assertEqual(self.approve(piece_request).status_code, 400)
        self.assertEqual(self.quantities(piece), (40, 40))

    def test_piece_no_longer_in_stock(self):
        piece = self.piece()
        piece_request = self.request(piece)
        StockPiece.objects.all().delete()
        self.assertEqual(self.approve(piece_request).status_code, 400)

    @patch("notifications.tasks.sms_service.send_sms")
    @patch("notifications.tasks.email_service.send_email")
    def test_storekeeper_is_notified_by_email_and_sms(self, email, sms):
        self.client.force_authenticate(self.tech)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/request-piece/", {
                "piece": self.piece().id, "stock": self.stock.id, "quantite": 2}, format="json")
        self.assertEqual(email.call_args.kwargs["to"], self.magasinier.email)
        self.assertEqual(sms.call_args.kwargs["to"], "22123456")


class StockPieceTests(QuantityTestCase):
    def test_stock_content_cannot_be_written_directly(self):
        self.piece()
        resp = self.client.post("/stockpieces/", {"quantite": 5}, format="json")
        self.assertEqual(resp.status_code, 405)
        url = f"/stockpieces/{StockPiece.objects.get().id}/"
        self.assertEqual(self.client.patch(url, {"quantite": 5}, format="json").status_code, 405)

    def test_content_can_be_listed(self):
        self.piece()
        self.assertEqual(len(self.client.get(f"/stockpieces/?stock={self.stock.id}").data), 1)
