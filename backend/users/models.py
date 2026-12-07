import os
import unicodedata
from django.db import models
from django.contrib.auth.models import AbstractUser, Group, Permission
from stock.models import Stock
from datetime import datetime
from django.core.files.base import ContentFile
from PIL import Image
from io import BytesIO

def get_upload_path(instance, filename):
    return f"imgUser/{datetime.now().strftime('%Y/%m/%d')}/{instance.username or instance.id}_{filename}"
class Utilisateur(AbstractUser):
    ROLES = (
        ('Technicien', 'Technicien'),
        ('Operateur', 'Operateur'),
        ('Admin', 'Admin'),
        ('Magasinier', 'Magasinier'),
        ('Responsable', 'Responsable'),
    )
    username = models.CharField(max_length=150, unique=True, blank=True, null=True) 
    role = models.CharField(max_length=20, choices=ROLES)
    numidentif = models.IntegerField(unique=True)
    numtel = models.CharField(max_length=15, blank=True, null=True)
    image = models.ImageField(upload_to="imgUser/%Y/%m/%d", null=True, blank=True)
    # حل مشكلة التعارض بإضافة related_name
    groups = models.ManyToManyField(Group, related_name="custom_user_groups" , blank=True )
    user_permissions = models.ManyToManyField(Permission, related_name="custom_user_permissions", blank=True)
    
    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        if not extra_fields.get('numidentif'):
            raise ValueError('Superuser must have numidentif.')

        return self.create_user(email, password, **extra_fields)
    
    @property
    def is_admin(self):
        return self.role == 'Admin'

    @property
    def is_responsable(self):
        return self.role == 'Responsable'
    
    @property
    def is_magasinier(self):
        return self.role == 'Magasinier'
    
    def __str__(self):
        return f"{self.first_name} {self.last_name}" if self.first_name and self.last_name else self.email
    
    def save(self, *args, **kwargs):
        is_new = self._state.adding

        if self.image and not is_new:
            try:
                old = Utilisateur.objects.get(pk=self.pk)
                image_changed = old.image != self.image
            except Utilisateur.DoesNotExist:
                image_changed = True
        else:
            image_changed = True

        if self.image and image_changed:
            self.image.open()
            img = Image.open(self.image).convert("RGBA")
            img = img.resize((300, 300))

            buffer = BytesIO()
            img.save(buffer, format='PNG')
            image_content = ContentFile(buffer.getvalue())

            # إعادة تعيين الاسم حسب التاريخ
            new_name = get_upload_path(self, os.path.basename(self.image.name))
            self.image.save(new_name, image_content, save=False)

        super().save(*args, **kwargs)



class Magasinier(Utilisateur):
    stockgere = models.ManyToManyField(Stock)
    
    class Meta:
        verbose_name = "Magasinier"

class Operateur(Utilisateur):
    machinessurveillees = models.ManyToManyField('machines.Machine', blank=True)
    class Meta:
        verbose_name = "Operateur"

class Administrateur(Utilisateur):
    utilisateursgeres = models.ManyToManyField('self', symmetrical=False)
    is_admin = models.BooleanField(default=False)  # إضافة هذا الحقل
    
    def __str__(self):
        return f"{self.first_name} {self.last_name}"

    class Meta:
        verbose_name = "Administrateur"
    
    

class Responsable(Utilisateur):
    class Meta:
        verbose_name = "Responsable"

class Technicien(Utilisateur):
    specialite = models.CharField(max_length=255)
    interventionsEffectuees = models.ManyToManyField('machines.Intervention', blank=True)

    class Meta:
        verbose_name = "Technicien"

def _normalize_name(name):
    """Compare names regardless of case, accents and spacing."""
    decomposed = unicodedata.normalize("NFKD", name or "")
    letters = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(letters.casefold().split())


class Company(models.Model):
    """An employee allowed to sign up."""
    nomuc = models.CharField(max_length=255)  # last name
    prenomuc = models.CharField(max_length=255)  # first name
    numidentifuc = models.IntegerField(unique=True)

    def is_named(self, first_name, last_name):
        # People (and the translated forms) mix up the two fields; the ID
        # number already identifies the employee, so the order is not checked.
        return (sorted(map(_normalize_name, (first_name, last_name)))
                == sorted(map(_normalize_name, (self.nomuc, self.prenomuc))))
    
class UserSession(models.Model):
    user = models.ForeignKey(Utilisateur, on_delete=models.CASCADE, related_name="sessions")
    refresh_token = models.TextField()  # تخزين Refresh Token
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    device_info = models.CharField(max_length=255, blank=True, null=True)  # معلومات الجهاز (اختياري)

    class Meta:
        verbose_name = "User Session"