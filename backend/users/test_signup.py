"""Self-signup of employees registered by an Admin."""
from rest_framework.test import APITestCase

from users.models import Company, Utilisateur

STRONG = "Xk9-maintenance-77"


class SignupTests(APITestCase):
    def setUp(self):
        # What the Admin form stores: nomuc = last name, prenomuc = first name.
        Company.objects.create(nomuc="Benromdhane", prenomuc="Mohamed", numidentifuc=14521211)

    def signup(self, **overrides):
        data = {
            "first_name": "Mohamed", "last_name": "Benromdhane", "numidentif": "14521211",
            "email": "m@test.com", "numtel": "23782882", "password": STRONG, "role": "Operateur",
        }
        data.update(overrides)
        return self.client.post("/utilisateurs/", data)

    def test_registered_employee_can_sign_up(self):
        resp = self.signup()
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Utilisateur.objects.get().role, "Operateur")

    def test_case_spaces_and_accents_do_not_matter(self):
        Company.objects.create(nomuc="Ben  Youssef", prenomuc="Aïcha", numidentifuc=7)
        resp = self.signup(first_name=" aicha", last_name="BEN YOUSSEF ", numidentif="7")
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_first_and_last_name_may_be_swapped(self):
        self.assertEqual(self.signup(first_name="Benromdhane", last_name="Mohamed").status_code, 201)

    def test_arabic_names(self):
        Company.objects.create(nomuc="بن رمضان", prenomuc="محمد", numidentifuc=8)
        self.assertEqual(self.signup(first_name="محمد", last_name="بن رمضان", numidentif="8").status_code, 201)

    def test_unknown_id_and_wrong_name_get_the_same_answer(self):
        unknown, wrong = self.signup(numidentif="999"), self.signup(last_name="Autre")
        self.assertEqual((unknown.status_code, wrong.status_code), (400, 400))
        self.assertEqual(unknown.data["code"], "not_registered")
        self.assertEqual(unknown.data, wrong.data)

    def test_one_matching_name_is_not_enough(self):
        self.assertEqual(self.signup(first_name="Mohamed", last_name="Mohamed").status_code, 400)

    def test_employee_cannot_sign_up_twice(self):
        self.signup()
        resp = self.signup(email="other@test.com")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("numidentif", resp.data)

    def test_email_must_be_unique_whatever_the_case(self):
        self.signup()
        Company.objects.create(nomuc="B", prenomuc="A", numidentifuc=9)
        resp = self.signup(first_name="A", last_name="B", numidentif="9", email="M@Test.com")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("email", resp.data)

    def test_email_is_required(self):
        self.assertIn("email", self.signup(email="").data)

    def test_namesakes_can_both_sign_up(self):
        Company.objects.create(nomuc="Benromdhane", prenomuc="Mohamed", numidentifuc=10)
        self.assertEqual(self.signup().status_code, 201)
        resp = self.signup(numidentif="10", email="m2@test.com")
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Utilisateur.objects.values("username").distinct().count(), 2)

    def test_password_too_close_to_the_name_is_rejected(self):
        self.assertIn("password", self.signup(password="benromdhane").data)

    def test_login_works_right_after_signup_whatever_the_email_case(self):
        self.signup()
        resp = self.client.post("/api/login/", {"email": "M@test.com", "password": STRONG}, format="json")
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_profile_can_be_saved_without_changing_the_email(self):
        user_id = self.signup().data["id"]
        self.client.force_authenticate(Utilisateur.objects.get(pk=user_id))
        self.assertEqual(self.client.patch(f"/utilisateurs/{user_id}/", {"email": "m@test.com"}).status_code, 200)

    def test_only_field_roles_can_be_chosen(self):
        for role in ("Admin", "Responsable"):
            with self.subTest(role):
                resp = self.signup(role=role)
                self.assertEqual(resp.status_code, 400)
                self.assertIn("role", resp.data)
        self.assertFalse(Utilisateur.objects.exists())

    def test_admin_can_create_a_responsable(self):
        admin = Utilisateur.objects.create_user(
            username="a", email="a@test.com", password=STRONG, numidentif=1, role="Admin")
        self.client.force_authenticate(admin)
        resp = self.signup(role="Responsable")
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(Utilisateur.objects.get(numidentif=14521211).role, "Responsable")
