from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from users.models import Utilisateur
from machines.models import Machine
from rap_pro.models import Probleme, ProblemeImage


def make_user(numidentif=1, role="Operateur", email="op@test.com"):
    return Utilisateur.objects.create_user(
        username=email,
        email=email,
        password="pass1234",
        numidentif=numidentif,
        role=role,
    )


class ProblemeApiTests(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)
        self.machine = Machine.objects.create(nom="M1", type="T1")

    def test_create_probleme_sets_operateur_and_machine(self):
        resp = self.client.post(
            reverse("probleme-list"),
            {"description": "broke down", "machine_id": self.machine.id},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        probleme = Probleme.objects.get()
        self.assertEqual(probleme.operateur, self.user)
        self.assertEqual(probleme.machine, self.machine)

    def test_record_acceptance(self):
        probleme = Probleme.objects.create(
            description="x", machine=self.machine, operateur=self.user
        )
        resp = self.client.post(
            reverse("probleme-record-acceptance"),
            {"probleme_id": probleme.id, "accepted": True, "feedback": "good"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        probleme.refresh_from_db()
        self.assertTrue(probleme.ai_accepted)
        self.assertEqual(probleme.ai_feedback, "good")


class ProblemeQueryCountTests(APITestCase):
    """Guards against N+1 regressions: the list endpoint must use a constant
    number of queries regardless of how many problemes (and images) exist."""

    def setUp(self):
        self.user = make_user()
        self.client.force_authenticate(user=self.user)
        self.machine = Machine.objects.create(nom="M1", type="T1")

    def _create_problemes(self, count):
        for i in range(count):
            p = Probleme.objects.create(
                description=f"p{i}", machine=self.machine, operateur=self.user
            )
            ProblemeImage.objects.create(probleme=p, image_path_or_url=f"img{i}.png")

    def _list_query_count(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.client.get(reverse("probleme-list"))
            self.assertEqual(resp.status_code, status.HTTP_200_OK)
        return len(ctx.captured_queries), resp

    def test_list_query_count_is_constant(self):
        self._create_problemes(2)
        small_count, resp_small = self._list_query_count()
        self.assertEqual(len(resp_small.data), 2)

        self._create_problemes(8)  # now 10 total
        large_count, resp_large = self._list_query_count()
        self.assertEqual(len(resp_large.data), 10)

        # Without select_related/prefetch this grows with the number of rows.
        self.assertEqual(
            small_count,
            large_count,
            f"N+1 regression: {small_count} queries for 2 rows vs "
            f"{large_count} for 10 rows",
        )
