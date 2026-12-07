from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from users.models import Utilisateur
from stock.models import PieceDeRechange, Stock, StockPiece, PieceRequest


def make_user(numidentif, role, email):
    return Utilisateur.objects.create_user(
        username=email,
        email=email,
        password="pass1234",
        numidentif=numidentif,
        role=role,
    )


class PieceDeRechangePermissionTests(APITestCase):
    def setUp(self):
        self.magasinier = make_user(1, "Magasinier", "mag@test.com")
        self.operateur = make_user(2, "Operateur", "op@test.com")
        self.stock = Stock.objects.create(content="main", capacite=1000)

    def test_magasinier_can_create_piece(self):
        self.client.force_authenticate(user=self.magasinier)
        resp = self.client.post(
            reverse("piece-list"),
            {
                "name": "Bolt",
                "reference": "REF-1",
                "categorie": "fixings",
                "quantite": 10,
                "prxUnitaire": 2.5,
                "stock_id": self.stock.id,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        piece = PieceDeRechange.objects.get(reference="REF-1")
        self.assertTrue(StockPiece.objects.filter(piece=piece, stock=self.stock).exists())

    def test_operateur_cannot_create_piece(self):
        self.client.force_authenticate(user=self.operateur)
        resp = self.client.post(
            reverse("piece-list"),
            {
                "name": "Bolt",
                "reference": "REF-2",
                "categorie": "fixings",
                "quantite": 10,
                "prxUnitaire": 2.5,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_anyone_authenticated_can_list_pieces(self):
        self.client.force_authenticate(user=self.operateur)
        resp = self.client.get(reverse("piece-list"))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)


class PieceRequestFlowTests(APITestCase):
    def setUp(self):
        self.operateur = make_user(2, "Operateur", "op@test.com")
        self.magasinier = make_user(3, "Magasinier", "mag@test.com")
        self.stock = Stock.objects.create(content="main", capacite=1000)
        self.piece = PieceDeRechange.objects.create(
            name="Bolt", reference="REF-1", categorie="fixings",
            quantite=50, prxUnitaire=2.5,
        )
        self.stock_piece = StockPiece.objects.create(
            stock=self.stock, piece=self.piece, quantite=50
        )

    def test_create_request_and_approve_decrements_stock(self):
        self.client.force_authenticate(user=self.operateur)
        resp = self.client.post(
            reverse("request-piece-list"),
            {"piece": self.piece.id, "stock": self.stock.id, "quantite": 10},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        request_id = resp.data["id"]

        self.client.force_authenticate(user=self.magasinier)
        resp = self.client.post(reverse("request-piece-approve", args=[request_id]))
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)

        self.stock_piece.refresh_from_db()
        self.assertEqual(self.stock_piece.quantite, 40)
        self.assertEqual(PieceRequest.objects.get(id=request_id).status, "approved")

    def test_request_exceeding_stock_is_rejected_at_validation(self):
        self.client.force_authenticate(user=self.operateur)
        resp = self.client.post(
            reverse("request-piece-list"),
            {"piece": self.piece.id, "stock": self.stock.id, "quantite": 999},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_request(self):
        request = PieceRequest.objects.create(
            piece=self.piece, stock=self.stock, quantite=5,
            requester=self.operateur,
        )
        self.client.force_authenticate(user=self.magasinier)
        resp = self.client.post(reverse("request-piece-reject", args=[request.id]))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        request.refresh_from_db()
        self.assertEqual(request.status, "rejected")
