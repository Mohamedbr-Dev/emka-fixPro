"""Stock access of Admins, and what the request list and notifications contain."""
from unittest.mock import patch

from rest_framework.test import APITestCase

from notifications.models import Notification
from stock.models import PieceDeRechange, PieceRequest, Stock, StockPiece

from .tests import make_user


class RequestCase(APITestCase):
    def setUp(self):
        self.admin = make_user(1, "Admin", "admin@test.com")
        self.magasinier = make_user(2, "Magasinier", "mag@test.com")
        self.tech = make_user(3, "Technicien", "tech@test.com")
        self.stock = Stock.objects.create(name="Atelier", content="main", capacite=100)
        self.piece = PieceDeRechange.objects.create(
            name="Bolt", reference="REF-1", categorie="fixings", quantite=50, prxUnitaire=2.5)
        StockPiece.objects.create(stock=self.stock, piece=self.piece, quantite=50)

    def post_request(self):
        self.client.force_authenticate(self.tech)
        with patch("notifications.tasks.email_service.send_email"), \
                patch("notifications.tasks.sms_service.send_sms"), \
                self.captureOnCommitCallbacks(execute=True):
            return self.client.post(
                "/request-piece/", {"piece": self.piece.id, "stock": self.stock.id, "quantite": 3}, format="json")


class RequestDetailsTests(RequestCase):
    def test_names_are_returned(self):
        request_id = self.post_request().data["id"]
        for url in ("/request-piece/", f"/request-piece/{request_id}/"):
            data = self.client.get(url).data
            data = data[0] if isinstance(data, list) else data
            self.assertEqual(data["piece"], {"id": self.piece.id, "name": "Bolt", "reference": "REF-1"})
            self.assertEqual(data["stock"], {"id": self.stock.id, "name": "Atelier"})
            self.assertEqual(data["requester"]["id"], self.tech.id)

    def test_newest_first(self):
        first, second = self.post_request().data["id"], self.post_request().data["id"]
        self.assertEqual([r["id"] for r in self.client.get("/request-piece/").data], [second, first])


class RequestNotificationTests(RequestCase):
    def test_storekeepers_get_a_notification_of_a_known_kind(self):
        request_id = self.post_request().data["id"]
        notification = Notification.objects.get()
        self.assertEqual(
            (notification.receiver, notification.kind, notification.piece_request_id),
            (self.magasinier, "piece_request", request_id))

    def test_requester_is_told_the_answer(self):
        for action, kind in (("approve", "request_approved"), ("reject", "request_rejected")):
            with self.subTest(action):
                request_id = self.post_request().data["id"]
                self.client.force_authenticate(self.magasinier)
                with patch("notifications.tasks.email_service.send_email"), \
                        patch("notifications.tasks.sms_service.send_sms"), \
                        self.captureOnCommitCallbacks(execute=True):
                    self.client.post(f"/request-piece/{request_id}/{action}/")
                self.assertTrue(Notification.objects.filter(
                    receiver=self.tech, kind=kind, piece_request_id=request_id).exists())


class AdminStockTests(RequestCase):
    def test_admin_manages_stocks_and_requests(self):
        request_id = self.post_request().data["id"]
        self.client.force_authenticate(self.admin)
        self.assertEqual(
            self.client.post("/stocks/", {"name": "B", "content": "x", "capacite": 5}, format="json").status_code, 201)
        self.assertEqual(self.client.post(f"/request-piece/{request_id}/approve/").status_code, 200)

    def test_technician_still_cannot(self):
        self.client.force_authenticate(self.tech)
        self.assertEqual(
            self.client.post("/stocks/", {"name": "B", "content": "x", "capacite": 5}, format="json").status_code, 403)
