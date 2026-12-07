"""Fill the app with realistic data to try it or show it, and remove that data again."""
import json
import random
import secrets
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from machines.models import Intervention, Machine, Tache
from notifications.models import Notification
from rap_pro.models import Probleme, Rapport
from rap_pro.tasks import analyze_probleme, enqueue
from stock.models import PieceDeRechange, PieceRequest, Stock, StockPiece
from users.demo import EMAIL_DOMAIN
from users.models import Company, Utilisateur

# How demo rows are recognised when they are removed, with the email domain of the accounts.
REFERENCE_PREFIX = "DEMO-"

PEOPLE = [  # login, first name, last name, role
    ("responsable", "Sonia", "Trabelsi", "Responsable"),
    ("technicien", "Karim", "Ben Salah", "Technicien"),
    ("technicien2", "Nour", "Gharbi", "Technicien"),
    ("magasinier", "Hedi", "Mansour", "Magasinier"),
    ("operateur", "Amine", "Jaziri", "Operateur"),
    ("operateur2", "Leila", "Chaabane", "Operateur"),
]
FIRST_ID = 90000001
# Registered employees without an account, to try the sign-up page.
NEW_EMPLOYEES = [("Yassine", "Mejri"), ("Rania", "Ferchichi")]

MACHINES = [  # name, type, days since the last maintenance
    ("PH-210 Presse hydraulique", "Hydraulique", 41),
    ("PH-180 Presse plieuse", "Hydraulique", 22),
    ("CN-05 Tour CNC", "Usinage", 18),
    ("CN-08 Fraiseuse CNC", "Usinage", 132),
    ("CN-11 Centre d'usinage 5 axes", "Usinage", 9),
    ("CV-01 Convoyeur principal", "Convoyage", 35),
    ("CV-02 Convoyeur d'emballage", "Convoyage", 64),
    ("CP-03 Compresseur d'air à vis", "Pneumatique", 97),
    ("RB-02 Robot de soudage", "Robotique", 14),
    ("RB-04 Robot de palettisation", "Robotique", 28),
    ("EL-07 Armoire électrique ligne A", "Électrique", 55),
    ("GE-01 Groupe électrogène", "Électrique", 74),
]

FAILURES = {  # per machine type: description, severity
    "Hydraulique": [
        ("Fuite d'huile au niveau du vérin principal, flaque sous la machine.", "high"),
        ("Perte de pression pendant la descente du coulisseau.", "high"),
        ("Bruit anormal de la pompe hydraulique au démarrage.", "medium"),
        ("Température d'huile trop élevée après une heure de production.", "medium"),
    ],
    "Usinage": [
        ("Vibrations importantes de la broche au-dessus de 6000 tr/min.", "high"),
        ("Écart de cote de 0,08 mm sur l'axe X.", "medium"),
        ("Niveau de liquide de coupe insuffisant, alarme récurrente.", "low"),
        ("Changeur d'outils bloqué en position 4.", "medium"),
    ],
    "Convoyage": [
        ("La bande se décale vers la gauche et frotte contre le châssis.", "medium"),
        ("Arrêt intempestif : capteur de présence encrassé.", "low"),
        ("Moteur d'entraînement en surchauffe, odeur de brûlé.", "high"),
    ],
    "Pneumatique": [
        ("Pression réseau instable, chute à 4 bars en pointe.", "high"),
        ("Purge automatique bloquée, eau dans le circuit.", "medium"),
        ("Filtre d'aspiration colmaté.", "low"),
    ],
    "Robotique": [
        ("Défaut de suivi sur l'axe 3, le robot passe en arrêt d'urgence.", "high"),
        ("Cordon de soudure irrégulier, dévidoir à vérifier.", "medium"),
        ("Préhenseur à vide : perte de ventouse sur les cartons.", "low"),
    ],
    "Électrique": [
        ("Disjoncteur général qui déclenche au démarrage de la ligne.", "high"),
        ("Échauffement d'un bornier constaté à la caméra thermique.", "medium"),
        ("Voyant de défaut d'isolement allumé.", "medium"),
    ],
}

# Reported recently and not solved yet: machine, hours ago, status, technician, description, severity
OPEN_FAILURES = [
    (0, 5, "ouvert", None, "Fuite d'huile importante au niveau du vérin principal pendant le cycle de pressage. "
     "La pression chute de 180 à 120 bars et la pièce n'est plus formée correctement.", "high"),
    (5, 9, "en_cours", "technicien", "Le convoyeur s'arrête toutes les dix minutes. Le moteur est très chaud au "
     "toucher et le relais thermique déclenche.", "medium"),
    (8, 3, "ouvert", None, "Le robot de soudage s'arrête avec un défaut de suivi sur l'axe 3 lorsque le bras est "
     "en extension complète.", "high"),
]
# What the model really answered about these, in the same order.
ANALYSES = json.loads(Path(__file__).with_name("seed_demo_analyses.json").read_text(encoding="utf-8"))
UNDER_MAINTENANCE = 2  # index in MACHINES
RECURRING = 6  # fails again and again: shows the dashboard alert

STOCKS = [  # name, content, capacity, pieces
    ("Magasin central", "Pièces mécaniques et hydrauliques", 400, [
        ("Joint de vérin 80 mm", "JV-80", "Hydraulique", 34, 18.5),
        ("Flexible hydraulique 1/2\"", "FH-12", "Hydraulique", 12, 64.0),
        ("Filtre à huile hydraulique", "FO-25", "Hydraulique", 27, 42.9),
        ("Pompe à engrenages 25 cc", "PE-25", "Hydraulique", 2, 890.0),
        ("Roulement 6205-2RS", "RL-6205", "Mécanique", 85, 9.8),
        ("Courroie trapézoïdale SPB", "CT-SPB", "Mécanique", 18, 31.5),
        ("Bande de convoyeur 600 mm (m)", "BC-600", "Convoyage", 40, 55.0),
    ]),
    ("Magasin électrique", "Composants électriques et capteurs", 250, [
        ("Contacteur 25 A", "CO-25", "Électrique", 16, 74.0),
        ("Relais thermique 9-13 A", "RT-13", "Électrique", 0, 58.0),
        ("Capteur inductif M12", "CI-M12", "Capteur", 22, 37.5),
        ("Variateur de vitesse 4 kW", "VV-4", "Électrique", 3, 1240.0),
        ("Disjoncteur moteur 16 A", "DM-16", "Électrique", 9, 96.0),
        ("Câble blindé 4x1,5 mm² (m)", "CB-415", "Électrique", 120, 4.2),
    ]),
    ("Atelier CNC et robots", "Outillage et pièces d'usure", 120, [
        ("Plaquette carbure CNMG", "PC-CN", "Outillage", 60, 12.4),
        ("Liquide de coupe (bidon 20 L)", "LC-20", "Consommable", 6, 145.0),
        ("Ventouse de préhension 40 mm", "VP-40", "Robotique", 14, 22.0),
        ("Buse de soudage MIG", "BS-MIG", "Robotique", 25, 8.6),
        ("Servomoteur axe 3", "SM-A3", "Robotique", 1, 2150.0),
    ]),
]

TASKS = [  # days from today, description, status, priority, technician, machine under maintenance?
    (-9, "Graissage des guidages - CN-11", "Terminé", "normal", "technicien", False),
    (-6, "Contrôle des flexibles - PH-180", "Terminé", "normal", "technicien2", False),
    (-2, "Remplacement du filtre à huile - PH-210", "Terminé", "normal", "technicien", False),
    (0, "Remplacement des roulements de broche - CN-05", "En cours", "urgent", "technicien2", True),
    (0, "Vérifier la tension de bande - CV-01", "En attente", "urgent", "technicien", False),
    (2, "Nettoyage des capteurs - CV-02", "En attente", "normal", "technicien", False),
    (4, "Contrôle thermographique - EL-07", "En attente", "normal", "technicien2", False),
    (7, "Maintenance préventive trimestrielle - CN-08", "En attente", "urgent", None, False),
    (10, "Vidange et remplacement du séparateur - CP-03", "En attente", "normal", "technicien", False),
    (13, "Essai en charge - GE-01", "En attente", "normal", "technicien2", False),
]

REPORTS = [  # days ago, type, author, text
    (3, "Intervention", "technicien", "Remplacement du filtre à huile de la PH-210.\nPression stabilisée à 180 bars "
     "après purge. Prévoir le remplacement du joint de vérin au prochain arrêt."),
    (8, "Sécurité", "operateur", "Carter du CV-02 remonté sans sa vis inférieure. Vis remplacée avant redémarrage."),
    (15, "Inventaire", "magasinier", "Inventaire du magasin électrique : plus de relais thermique 9-13 A en stock. "
     "Commande urgente à passer."),
    (21, "Bilan mensuel", "responsable", "Le CV-02 concentre l'essentiel des arrêts courts. Décision : nettoyage "
     "hebdomadaire des capteurs et suivi sur un mois."),
]


def email(login):
    return f"{login}@{EMAIL_DOMAIN}"


class Command(BaseCommand):
    help = "Create demo data (accounts, machines, problems, stock...), or remove it with --remove."

    def add_arguments(self, parser):
        parser.add_argument("--password", help="Password of every demo account; generated when omitted.")
        parser.add_argument("--analyze", action="store_true", help="Also start the AI analysis of the open problems.")
        parser.add_argument("--reset", action="store_true", help="Erase ALL the work data, then create the demo data "
                            "(with accounts that have no password unless --password). Needs DEMO_RESET=True.")
        parser.add_argument("--remove", action="store_true", help="Delete the demo data and nothing else.")

    def handle(self, *args, **options):
        if options["remove"]:
            return self._remove()
        if options["reset"]:
            if not settings.DEMO_RESET:
                raise CommandError("--reset erases all the work data; it needs DEMO_RESET=True.")
            return self._reset(options["password"])

        if (Utilisateur.objects.filter(email__endswith=f"@{EMAIL_DOMAIN}").exists()
                or Machine.objects.filter(nom__in=[name for name, *_ in MACHINES]).exists()
                or PieceDeRechange.objects.filter(reference__startswith=REFERENCE_PREFIX).exists()):
            raise CommandError("Demo data already exists. Remove it first with --remove.")
        password = options["password"] or f"Demo-{secrets.token_urlsafe(9)}"
        try:
            validate_password(password)
        except ValidationError as error:
            raise CommandError(" ".join(error.messages))

        self._create(password, options["analyze"])

        self.stdout.write(self.style.SUCCESS("Demo data created."))
        for login, _first, _last, role in PEOPLE:
            self.stdout.write(f"  {role:<12} {email(login)}")
        self.stdout.write(f"Password of these accounts: {password}")
        for number, (first, last) in enumerate(NEW_EMPLOYEES, FIRST_ID + len(PEOPLE)):
            self.stdout.write(f"Try the sign-up page as: {first} / {last} / {number}")

    @transaction.atomic
    def _create(self, password, analyze=False):
        self.now = timezone.now()
        self.random = random.Random(7)  # the same data every time
        self._people(password)
        self._machines()
        self._problems(analyze)
        self._stock()
        self._tasks()
        self._reports()

    @transaction.atomic
    def _reset(self, password=None):
        for model in (Notification, Rapport, Tache, Machine, PieceRequest, PieceDeRechange, Stock):
            model.objects.all().delete()  # with everything linked to them
        self._remove()
        self._create(password)
        self.stdout.write(self.style.SUCCESS("Demo data reset."))

    def _people(self, password):
        self.users = {}
        for number, (login, first, last, role) in enumerate(PEOPLE, FIRST_ID):
            self.users[login] = Utilisateur.objects.create_user(
                username=f"{first} {last}", email=email(login), password=password, role=role,
                numidentif=number, first_name=first, last_name=last)
        everyone = [(first, last) for _login, first, last, _role in PEOPLE] + NEW_EMPLOYEES
        Company.objects.bulk_create(
            Company(prenomuc=first, nomuc=last, numidentifuc=number)
            for number, (first, last) in enumerate(everyone, FIRST_ID))

    def _machines(self):
        broken = {index for index, *_ in OPEN_FAILURES}
        self.machines = [
            Machine.objects.create(
                nom=name, type=kind, dateDerniereMaintenance=self.now - timedelta(days=days),
                statut="En panne" if i in broken else "Maintenance" if i == UNDER_MAINTENANCE else "Fonctionnel")
            for i, (name, kind, days) in enumerate(MACHINES)]

    def _past_failure(self, machine, reported, status="resolu"):
        description, severity = self.random.choice(FAILURES[machine.type])
        hours = {"low": (0.5, 2), "medium": (1, 5), "high": (3, 12)}[severity]
        resolved = min(reported + timedelta(hours=self.random.uniform(*hours)), self.now)
        return Probleme(
            machine=machine, description=description, ai_severity=severity, status=status,
            dateSignalement=reported, dateResolution=resolved,
            operateur=self.users[self.random.choice(["operateur", "operateur2"])],
            technicien=self.users[self.random.choice(["technicien", "technicien2"])])

    def _problems(self, analyze):
        problems = []
        month = self.now
        for count in (7, 9, 8, 6, 5):  # from last month back to five months ago
            month = (month.replace(day=1) - timedelta(days=1)).replace(day=1, hour=8, minute=0, second=0, microsecond=0)
            for _ in range(count):
                reported = month + timedelta(days=self.random.randrange(27), hours=self.random.uniform(0, 9))
                problems.append(self._past_failure(
                    self.random.choice(self.machines), reported, self.random.choice(["resolu", "resolu", "ferme"])))
        for days in (19, 11, 5):
            problems.append(self._past_failure(self.machines[RECURRING], self.now - timedelta(days=days)))
        problems[0].status = "ferme"

        unsolved = [
            Probleme(
                machine=self.machines[index], description=description, status=status, ai_severity=severity,
                dateSignalement=self.now - timedelta(hours=hours), operateur=self.users["operateur"],
                technicien=self.users.get(technicien))
            for index, hours, status, technicien, description, severity in OPEN_FAILURES]
        for p, analysis in zip(unsolved, ANALYSES):
            if analyze:
                p.ai_status, p.ai_requested_at = Probleme.AI_PENDING, self.now
            else:
                p.ai_status, p.ai_analysis_completed = Probleme.AI_DONE, True
                for field, value in analysis.items():
                    setattr(p, field, value)

        saved = sorted(problems + unsolved, key=lambda p: p.dateSignalement)  # numbered in order
        dates = [p.dateSignalement for p in saved]
        Probleme.objects.bulk_create(saved)  # sets every date to now...
        for p, date in zip(saved, dates):
            p.dateSignalement = date
        Probleme.objects.bulk_update(saved, ["dateSignalement"])

        for p in unsolved:
            for login in ("technicien", "technicien2"):
                self._notify("operateur", login, "reported", p.description, p.dateSignalement, probleme=p)
            if analyze:
                transaction.on_commit(lambda pk=p.pk: enqueue(analyze_probleme, pk, "fr", "ai_status"))
        self._notify("responsable", "technicien", Notification.ASSIGNED, "Panne assignée",
                     self.now - timedelta(hours=8), probleme=unsolved[1])

    def _notify(self, sender, receiver, kind, message, when, **links):
        # Only stored: nobody must be emailed about demo data.
        notification = Notification.objects.create(
            sender=self.users[sender], receiver=self.users[receiver], kind=kind, message=message, **links)
        Notification.objects.filter(pk=notification.pk).update(created_at=when)

    def _stock(self):
        places = {}
        for name, content, capacity, pieces in STOCKS:
            stock = Stock.objects.create(name=name, content=content, capacite=capacity)
            for piece_name, reference, category, quantity, price in pieces:
                piece = PieceDeRechange.objects.create(
                    name=piece_name, reference=REFERENCE_PREFIX + reference, categorie=category,
                    quantite=quantity, prxUnitaire=price)
                StockPiece.objects.create(stock=stock, piece=piece, quantite=quantity)
                places[reference] = (stock, piece)

        last_month = self.now.replace(day=1) - timedelta(days=8)
        requests = [  # reference, quantity, status, date, requester, comment
            ("FO-25", 2, "approved", last_month, "technicien", "Maintenance préventive PH-210"),
            ("RL-6205", 8, "approved", last_month - timedelta(days=3), "technicien2", ""),
            ("JV-80", 4, "approved", self.now - timedelta(hours=30), "technicien", "Fuite PH-210"),
            ("CT-SPB", 2, "approved", self.now - timedelta(hours=6), "technicien2", ""),
            ("VV-4", 1, "rejected", self.now - timedelta(days=4), "technicien", "Le variateur en place est réparable"),
            ("FH-12", 1, "pending", self.now - timedelta(hours=2), "technicien", "Pour la fuite de la PH-210"),
            ("SM-A3", 1, "pending", self.now - timedelta(hours=1), "technicien2", "Défaut axe 3 du RB-02"),
        ]
        for reference, quantity, status, when, requester, comment in requests:
            stock, piece = places[reference]
            request = PieceRequest.objects.create(
                stock=stock, piece=piece, quantite=quantity, status=status, comment=comment,
                requester=self.users[requester])
            PieceRequest.objects.filter(pk=request.pk).update(created_at=when)
            if status == "pending":
                self._notify(requester, "magasinier", "piece_request", piece.name, when, piece_request=request)

    def _tasks(self):
        maintenance = Intervention(
            machine=self.machines[UNDER_MAINTENANCE], status="En cours", dateDebut=self.now - timedelta(hours=4),
            description="Remplacement des roulements de broche")
        Intervention.objects.bulk_create([maintenance])
        day = self.now.replace(hour=9, minute=0, second=0, microsecond=0)
        Tache.objects.bulk_create(
            Tache(
                description=description, statut=status, priority=priority,
                technicien=self.users.get(technicien), date_debut=day + timedelta(days=offset),
                date_fin=day + timedelta(days=offset, hours=2) if status == "Terminé" else None,
                intervention=maintenance if linked else None)
            for offset, description, status, priority, technicien, linked in TASKS)

    def _reports(self):
        Rapport.objects.bulk_create(
            Rapport(date_creation=timezone.localdate() - timedelta(days=days), type=kind,
                    auteur=self.users[author], contenu=text)
            for days, kind, author, text in REPORTS)

    @transaction.atomic
    def _remove(self):
        users = Utilisateur.objects.filter(email__endswith=f"@{EMAIL_DOMAIN}")
        Rapport.objects.filter(auteur__in=users).delete()
        Tache.objects.filter(description__in=[task[1] for task in TASKS]).delete()
        Notification.objects.filter(sender__in=users).delete()
        Notification.objects.filter(receiver__in=users).delete()
        Machine.objects.filter(nom__in=[name for name, *_ in MACHINES]).delete()  # with its problems
        PieceDeRechange.objects.filter(reference__startswith=REFERENCE_PREFIX).delete()  # with its requests
        Stock.objects.filter(name__in=[name for name, *_ in STOCKS], stockpiece__isnull=True).delete()
        last_id = FIRST_ID + len(PEOPLE) + len(NEW_EMPLOYEES) - 1
        Company.objects.filter(numidentifuc__range=(FIRST_ID, last_id)).delete()
        users.delete()
        self.stdout.write(self.style.SUCCESS("Demo data removed."))
