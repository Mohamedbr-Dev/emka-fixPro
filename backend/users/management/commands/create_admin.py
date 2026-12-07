import os
from getpass import getpass

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Max

from users.management.commands.seed_demo import FIRST_ID
from users.models import Utilisateur


class Command(BaseCommand):
    help = "Create an Admin account (Admins can no longer be created by self-signup)."

    def add_arguments(self, parser):
        parser.add_argument("--email")
        parser.add_argument("--numidentif", type=int)
        parser.add_argument("--first-name", default="")
        parser.add_argument("--last-name", default="")
        parser.add_argument("--password", help="Prompted for when omitted.")
        parser.add_argument(
            "--from-env", action="store_true",
            help="Run at every start of a hosted server: ADMIN_EMAIL and ADMIN_PASSWORD "
                 "create this Admin, or give it this password again. Without them, nothing.")

    def handle(self, *args, **options):
        if options["from_env"]:
            return self.from_env()
        email, numidentif = options["email"], options["numidentif"]
        if not email or numidentif is None:
            raise CommandError("--email and --numidentif are required.")
        if Utilisateur.objects.filter(email=email).exists():
            raise CommandError("A user with this email already exists.")
        if Utilisateur.objects.filter(numidentif=numidentif).exists():
            raise CommandError("A user with this numidentif already exists.")

        password = options["password"] or getpass("Password: ")
        try:
            validate_password(password)
        except ValidationError as error:
            raise CommandError(" ".join(error.messages))

        Utilisateur.objects.create_user(
            username=email, email=email, password=password, role="Admin",
            numidentif=numidentif,
            first_name=options["first_name"], last_name=options["last_name"],
        )
        self.stdout.write(self.style.SUCCESS(f"Admin {email} created."))

    def from_env(self):
        # Never raises: a mistake in the settings must not keep the server down.
        email = os.environ.get("ADMIN_EMAIL", "").strip()
        password = os.environ.get("ADMIN_PASSWORD", "")
        if not email or not password:
            return
        user = Utilisateur.objects.filter(email__iexact=email).first()
        try:
            validate_password(password, user=user)
        except ValidationError as error:
            self.stderr.write(f"ADMIN_PASSWORD refused, no Admin account: {' '.join(error.messages)}")
            return
        if user is None:
            Utilisateur.objects.create_user(
                username=email, email=email, password=password, role="Admin", numidentif=self.free_number(),
                first_name=os.environ.get("ADMIN_FIRST_NAME", "Admin"), last_name=os.environ.get("ADMIN_LAST_NAME", ""))
            self.stdout.write(f"Admin account {email} created.")
            return
        if user.numidentif >= FIRST_ID:  # given by an earlier version: visitors sign up with these numbers
            user.numidentif = self.free_number()
            user.save(update_fields=["numidentif"])
        if not user.check_password(password):
            user.set_password(password)
            user.save(update_fields=["password"])
            self.stdout.write(f"Password of {email} replaced by ADMIN_PASSWORD.")

    @staticmethod
    def free_number():
        # below the numbers the demo keeps for itself
        used = Utilisateur.objects.filter(numidentif__lt=FIRST_ID).aggregate(top=Max("numidentif"))["top"]
        return (used or 0) + 1
