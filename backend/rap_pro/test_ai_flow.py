"""Problem reporting: Django owns the data, analysis runs in the background."""
import io
import shutil
import tempfile
from datetime import timedelta
from unittest.mock import patch

from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from kombu.exceptions import OperationalError
from PIL import Image
from rest_framework.test import APITestCase

from machines.models import Machine
from rap_pro.ai_client import AIServiceError
from rap_pro.models import Probleme, ProblemeImage
from users.models import Utilisateur

MEDIA = tempfile.mkdtemp()

OPERATOR_RESULT = {
    "analysis": "Fuite hydraulique", "recommendations": "Arreter la machine",
    "estimated_time": "2 h", "potential_causes": ["joint use"],
    "severity": "high", "required_tools": ["cle"],
}
TECHNICIAN_RESULT = {
    "technician_analysis": "Joint du verin", "technician_solutions": "Remplacer",
    "technician_precautions": "Depressuriser",
}


def make_user(numidentif, role):
    email = f"{role.lower()}{numidentif}@test.com"
    return Utilisateur.objects.create_user(
        username=email, email=email, password="x", numidentif=numidentif, role=role)


def png(name="photo.png"):
    buffer = io.BytesIO()
    Image.new("RGB", (4, 4)).save(buffer, "PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


@override_settings(MEDIA_ROOT=MEDIA)
class FlowTestCase(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.operateur = make_user(1, "Operateur")
        self.other = make_user(2, "Operateur")
        self.tech = make_user(3, "Technicien")
        self.machine = Machine.objects.create(nom="Presse", type="Hydraulique")
        self.client.force_authenticate(self.operateur)

    def report(self, **data):
        payload = {"description": "fuite", "machine_id": self.machine.id, "status": "ouvert", **data}
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post("/problemes/", payload)

    def probleme(self, **kwargs):
        return Probleme.objects.create(description="d", machine=self.machine, operateur=self.operateur, **kwargs)


class ReportTests(FlowTestCase):
    @patch("rap_pro.tasks.analyze", return_value=OPERATOR_RESULT)
    def test_report_is_analyzed_and_stored_in_django(self, analyze):
        resp = self.report(language="ar")
        self.assertEqual(resp.status_code, 201, resp.data)
        probleme = Probleme.objects.get(pk=resp.data["id"])
        self.assertEqual(probleme.ai_status, "done")
        self.assertTrue(probleme.ai_analysis_completed)
        self.assertEqual(probleme.ai_severity, "high")
        self.assertEqual(probleme.ai_potential_causes, ["joint use"])
        kind, payload = analyze.call_args.args
        self.assertEqual(kind, "operator")
        self.assertEqual(payload["language"], "ar")
        self.assertEqual(payload["machine_name"], "Presse")

    @patch("rap_pro.tasks.analyze", side_effect=AIServiceError("down"))
    def test_report_survives_ai_failure(self, analyze):
        resp = self.report()
        self.assertEqual(resp.status_code, 201, resp.data)
        probleme = Probleme.objects.get()
        self.assertEqual(probleme.ai_status, "failed")
        self.assertFalse(probleme.ai_analysis_completed)

    @patch("rap_pro.tasks.analyze_probleme.delay", side_effect=OperationalError("no broker"))
    def test_report_survives_broker_failure(self, delay):
        self.assertEqual(self.report().status_code, 201)
        self.assertEqual(Probleme.objects.get().ai_status, "failed")

    @patch("rap_pro.tasks.analyze", return_value=OPERATOR_RESULT)
    def test_images_are_really_stored(self, analyze):
        resp = self.report(images=[png("a.png"), png("b.png")])
        self.assertEqual(resp.status_code, 201, resp.data)
        images = ProblemeImage.objects.all()
        self.assertEqual(len(images), 2)
        for image in images:
            self.assertTrue(default_storage.exists(image.image_path_or_url))
        self.assertTrue(resp.data["images"][0]["url"].startswith("/media/probleme_images/"))

    @patch("rap_pro.tasks.analyze", return_value=OPERATOR_RESULT)
    def test_non_image_upload_is_rejected(self, analyze):
        bad = SimpleUploadedFile("x.png", b"<script>", content_type="image/png")
        self.assertEqual(self.report(images=[bad]).status_code, 400)
        self.assertFalse(Probleme.objects.exists())

    def test_unknown_machine_is_a_validation_error(self):
        self.assertEqual(self.report(machine_id=9999).status_code, 400)

    def test_unknown_language_is_a_validation_error(self):
        self.assertEqual(self.report(language="xx").status_code, 400)


class RetryTests(FlowTestCase):
    def analyze(self, probleme, user=None):
        self.client.force_authenticate(user or self.operateur)
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(f"/problemes/{probleme.id}/analyze/", {"language": "fr"}, format="json")

    @patch("rap_pro.tasks.analyze", return_value=OPERATOR_RESULT)
    def test_reporter_can_retry_after_failure(self, analyze):
        probleme = self.probleme(ai_status="failed")
        self.assertEqual(self.analyze(probleme).status_code, 202)
        probleme.refresh_from_db()
        self.assertEqual(probleme.ai_status, "done")

    def test_other_operator_cannot_retry(self):
        self.assertEqual(self.analyze(self.probleme(ai_status="failed"), self.other).status_code, 403)

    def test_running_analysis_is_not_started_twice(self):
        probleme = self.probleme(ai_status="pending", ai_requested_at=timezone.now())
        self.assertEqual(self.analyze(probleme).status_code, 409)

    @patch("rap_pro.tasks.analyze", return_value=OPERATOR_RESULT)
    def test_lost_analysis_can_be_restarted(self, analyze):
        probleme = self.probleme(ai_status="pending", ai_requested_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.analyze(probleme).status_code, 202)


class TechnicianAnalysisTests(FlowTestCase):
    def request(self, probleme, user):
        self.client.force_authenticate(user)
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(f"/problemes/{probleme.id}/analyze-technician/", {"language": "fr"}, format="json")

    @patch("rap_pro.tasks.analyze", return_value=TECHNICIAN_RESULT)
    def test_technician_gets_detailed_analysis(self, analyze):
        probleme = self.probleme(ai_analysis="initial", ai_severity="high")
        self.assertEqual(self.request(probleme, self.tech).status_code, 202)
        probleme.refresh_from_db()
        self.assertEqual(probleme.ai_technician_status, "done")
        self.assertEqual(probleme.ai_technician_solutions, "Remplacer")
        kind, payload = analyze.call_args.args
        self.assertEqual(kind, "technician")
        self.assertEqual(payload["operator_analysis"], "initial")

    def test_operator_cannot_request_it(self):
        self.assertEqual(self.request(self.probleme(), self.operateur).status_code, 403)

    @patch("rap_pro.tasks.analyze", side_effect=AIServiceError("down"))
    def test_failure_is_visible(self, analyze):
        probleme = self.probleme()
        self.request(probleme, self.tech)
        probleme.refresh_from_db()
        self.assertEqual(probleme.ai_technician_status, "failed")


class ProblemeUpdateTests(FlowTestCase):
    def patch_as_tech(self, probleme, **data):
        self.client.force_authenticate(self.tech)
        resp = self.client.patch(f"/problemes/{probleme.id}/", data, format="json")
        probleme.refresh_from_db()
        return resp

    def test_machine_can_be_changed(self):
        probleme, other = self.probleme(), Machine.objects.create(nom="B", type="t")
        self.assertEqual(self.patch_as_tech(probleme, machine_id=other.id).status_code, 200)
        self.assertEqual(probleme.machine, other)

    def test_technician_can_be_assigned(self):
        probleme = self.probleme()
        self.assertEqual(self.patch_as_tech(probleme, technicien_id=self.tech.id).status_code, 200)
        self.assertEqual(probleme.technicien, self.tech)

    def test_only_technicians_can_be_assigned(self):
        self.assertEqual(self.patch_as_tech(self.probleme(), technicien_id=self.other.id).status_code, 400)

    def test_resolution_date_follows_status(self):
        probleme = self.probleme()
        self.patch_as_tech(probleme, status="resolu")
        self.assertIsNotNone(probleme.dateResolution)
        self.patch_as_tech(probleme, status="en_cours")
        self.assertIsNone(probleme.dateResolution)

    def test_ai_fields_cannot_be_edited(self):
        probleme = self.probleme(ai_analysis="real")
        self.patch_as_tech(probleme, ai_analysis="fake")
        self.assertEqual(probleme.ai_analysis, "real")

    @patch("rap_pro.tasks.analyze")
    def test_analysis_does_not_undo_a_change_made_meanwhile(self, analyze):
        probleme = self.probleme()

        def slow(kind, payload):
            Probleme.objects.filter(pk=probleme.pk).update(status="resolu")
            return OPERATOR_RESULT
        analyze.side_effect = slow
        from rap_pro.tasks import analyze_probleme
        analyze_probleme(probleme.pk, "fr")
        probleme.refresh_from_db()
        self.assertEqual(probleme.status, "resolu")
        self.assertEqual(probleme.ai_status, "done")


class PrivacyTests(FlowTestCase):
    def test_problem_list_does_not_expose_private_data_of_people(self):
        self.probleme(technicien=self.tech)
        listed = self.client.get("/problemes/").data[0]
        for person in (listed["operateur"], listed["technicien"]):
            self.assertEqual(set(person), {"id", "username", "first_name", "last_name", "image"})
