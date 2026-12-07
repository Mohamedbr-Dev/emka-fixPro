"""Security regression tests: who may change stock."""
from rest_framework.test import APITestCase

from stock.models import PieceDeRechange, PieceRequest, Stock, StockPiece
from users.models import Utilisateur


def make_user(numidentif, role):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role)


class StockPermissionTests(APITestCase):
    def setUp(self):
        self.operateur = make_user(1, "Operateur")
        self.magasinier = make_user(2, "Magasinier")
        self.stock = Stock.objects.create(content="c", capacite=100)
        self.piece = PieceDeRechange.objects.create(
            name="Bolt", reference="R1", categorie="c", quantite=50, prxUnitaire=1)
        self.stock_piece = StockPiece.objects.create(stock=self.stock, piece=self.piece, quantite=50)
        self.piece_request = PieceRequest.objects.create(
            piece=self.piece, stock=self.stock, quantite=5, requester=self.operateur)
        self.request_url = f"/request-piece/{self.piece_request.id}/"
        self.client.force_authenticate(self.operateur)

    def test_operator_cannot_delete_stock(self):
        self.assertEqual(self.client.delete(f"/stocks/{self.stock.id}/").status_code, 403)

    def test_operator_cannot_create_stock(self):
        resp = self.client.post("/stocks/", {"content": "c", "capacite": 1}, format="json")
        self.assertEqual(resp.status_code, 403)

    def test_magasinier_can_create_stock(self):
        self.client.force_authenticate(self.magasinier)
        resp = self.client.post("/stocks/", {"content": "c", "capacite": 1}, format="json")
        self.assertEqual(resp.status_code, 201)

    def test_everyone_authenticated_can_read_stocks(self):
        self.assertEqual(self.client.get("/stocks/").status_code, 200)

    def test_operator_cannot_delete_stock_piece(self):
        self.assertEqual(self.client.delete(f"/stockpieces/{self.stock_piece.id}/").status_code, 403)

    def test_operator_cannot_bulk_delete_stock_pieces(self):
        resp = self.client.delete(f"/stockpieces/delete_by_piece/?piece={self.piece.id}")
        self.assertEqual(resp.status_code, 403)

    def test_requester_cannot_approve_own_request(self):
        self.assertEqual(self.client.post(f"{self.request_url}approve/").status_code, 403)
        self.stock_piece.refresh_from_db()
        self.assertEqual(self.stock_piece.quantite, 50)

    def test_operator_cannot_reject_request(self):
        self.assertEqual(self.client.post(f"{self.request_url}reject/").status_code, 403)

    def test_status_cannot_be_set_on_creation(self):
        resp = self.client.post("/request-piece/", {
            "piece": self.piece.id, "stock": self.stock.id, "quantite": 1, "status": "approved",
        }, format="json")
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["status"], "pending")

    def test_requests_cannot_be_edited_directly(self):
        self.client.force_authenticate(self.magasinier)
        resp = self.client.patch(self.request_url, {"quantite": 1}, format="json")
        self.assertEqual(resp.status_code, 405)

    def test_requests_cannot_be_deleted_directly(self):
        self.client.force_authenticate(self.magasinier)
        self.assertEqual(self.client.delete(self.request_url).status_code, 405)
