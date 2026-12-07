from rest_framework import serializers
from .models import Utilisateur, Magasinier, Operateur, Administrateur, Responsable, Company
from .demo import is_demo_email
from .permissions import TEAM_ROLES
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

class UtilisateurSerializer(serializers.ModelSerializer):
    ROLE_CHOICES = [
        ('Technicien', 'Technicien'),
        ('Magasinier', 'Magasinier'),
        ('Responsable', 'Responsable'),
        ('Operateur', 'Operateur'),
        ('Admin', 'Admin'),
    ]
    
    role = serializers.ChoiceField(choices=ROLE_CHOICES, required=False)  # جعل role اختياريًا
    email = serializers.EmailField()
    image = serializers.ImageField(required=False)  # السماح بتحديث الصورة اختياريًا

    class Meta:
        model = Utilisateur
        fields = ["id","username", "first_name", "last_name", "email", "password", "numidentif", "numtel", "role", "image"]
        extra_kwargs = {
            'password': {'write_only': True}  # لا نعرض كلمة المرور في الاستجابة
        }
        
    def validate_email(self, value):
        # `seed_demo --remove` deletes these accounts.
        if is_demo_email(value) and value != getattr(self.instance, "email", None):
            raise serializers.ValidationError("This address is reserved.")
        # Login is by email, so it must identify one account.
        others = Utilisateur.objects.filter(email__iexact=value)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError("This email is already used.")
        return value

    def _check_password(self, attrs):
        profile = {name: attrs[name] for name in ("username", "first_name", "last_name", "email") if name in attrs}
        user = self.instance or Utilisateur(**profile)
        try:
            validate_password(attrs["password"], user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({
                "password": error.messages,
                "password_codes": [reason.code for reason in error.error_list],
            })

    def validate(self, attrs):
        # Only an Admin decides roles; everyone else may pick a field role at
        # signup and cannot change an existing role (including their own).
        request = self.context.get("request")
        if not getattr(getattr(request, "user", None), "is_admin", False):
            if self.instance is not None:
                attrs.pop("role", None)
            elif attrs.get("role") not in TEAM_ROLES:
                raise serializers.ValidationError({"role": ["This role cannot be self-assigned."]})
        if "password" in attrs:
            self._check_password(attrs)
        return attrs

    def _split_many_to_many(self, validated_data):
        names = {field.name for field in self.Meta.model._meta.many_to_many}
        return {name: validated_data.pop(name) for name in names & set(validated_data)}

    def create(self, validated_data):
        many_to_many = self._split_many_to_many(validated_data)

        # Set username if not provided
        if "username" not in validated_data or not validated_data["username"]:
            username = f"{validated_data['first_name']} {validated_data['last_name']}"
            if Utilisateur.objects.filter(username=username).exists():  # a namesake
                username = f"{username} {validated_data['numidentif']}"
            validated_data["username"] = username
        
        # Remove password from validated_data to handle it separately
        password = validated_data.pop('password', None)
        
        # Create the user instance
        user = self.Meta.model(**validated_data)
        
        # Set and hash the password
        if password:
            user.set_password(password)
        
        # Save the user to the database
        user.save()
        for name, value in many_to_many.items():
            getattr(user, name).set(value)

        return user

    def update(self, instance, validated_data):
        many_to_many = self._split_many_to_many(validated_data)

        # Update fields in validated_data
        for attr, value in validated_data.items():
            if attr == 'password':
                instance.set_password(value)  # Hash password if provided
            else:
                setattr(instance, attr, value)
                
        instance.save()
        for name, value in many_to_many.items():
            getattr(instance, name).set(value)
        return instance


class MagasinierSerializer(UtilisateurSerializer):
    class Meta(UtilisateurSerializer.Meta):
        model = Magasinier
        fields = UtilisateurSerializer.Meta.fields + ['stockgere']

class OperateurSerializer(UtilisateurSerializer):
    class Meta(UtilisateurSerializer.Meta):
        model = Operateur
        fields = UtilisateurSerializer.Meta.fields + ['machinessurveillees']

class AdministrateurSerializer(UtilisateurSerializer):
    class Meta(UtilisateurSerializer.Meta):
        model = Administrateur
        fields = UtilisateurSerializer.Meta.fields + ['utilisateursgeres']

class ResponsableSerializer(UtilisateurSerializer):
    class Meta(UtilisateurSerializer.Meta):
        model = Responsable
        fields = UtilisateurSerializer.Meta.fields

class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur
        fields = ["id", "username", "first_name", "last_name", "image"]


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = '__all__'