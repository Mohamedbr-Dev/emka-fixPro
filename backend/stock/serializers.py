from django.db import transaction
from rest_framework import serializers
from .models import PieceDeRechange, PieceImage, Stock, StockPiece, PieceRequest
from users.models import Utilisateur
import logging

logger = logging.getLogger(__name__)

class UtilisateurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur
        fields = ['id', 'username']

class PieceImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PieceImage
        fields = ['id', 'image']

class PieceDeRechangeSerializer(serializers.ModelSerializer):
    stock_id = serializers.IntegerField(required=False)
    images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=False,
        allow_empty=True
    )
    image_list = PieceImageSerializer(many=True, read_only=True, source='images')

    class Meta:
        model = PieceDeRechange
        fields = ["id", "name", "reference", "categorie", "quantite", "prxUnitaire", "condition", "images", "image_list", "stock_id"]

    def validate_stock_id(self, value):
        if not Stock.objects.filter(id=value).exists():
            raise serializers.ValidationError("المخزن غير موجود.")
        return value

    def validate_prxUnitaire(self, value):
        if value <= 0:
            raise serializers.ValidationError("Unit price must be greater than 0.")
        return value

    def validate_quantite(self, value):
        # An existing piece may be out of stock; a new one may not.
        if value < (0 if self.instance else 1):
            raise serializers.ValidationError("Quantity must be greater than 0.")
        return value

    def validate(self, data):
        if self.instance is None and "stock_id" not in data:
            raise serializers.ValidationError({"stock_id": "This field is required."})
        return data

    def _reserve(self, stock_id, extra):
        """Lock the stock and check that `extra` more units fit."""
        stock = Stock.objects.select_for_update().get(id=stock_id)
        if extra > stock.capacite_libre:
            raise serializers.ValidationError(
                {"quantite": f"Not enough room in this stock ({stock.capacite_libre} free)."})
        return stock

    @transaction.atomic
    def create(self, validated_data):
        images = validated_data.pop("images", [])
        stock = self._reserve(validated_data.pop("stock_id"), validated_data["quantite"])
        piece = PieceDeRechange.objects.create(**validated_data)
        StockPiece.objects.create(stock=stock, piece=piece, quantite=piece.quantite)
        for image in images:
            PieceImage.objects.create(piece=piece, image=image)
        return piece

    @transaction.atomic
    def update(self, instance, validated_data):
        images = validated_data.pop("images", [])
        validated_data.pop("stock_id", None)

        change = validated_data.get("quantite", instance.quantite) - instance.quantite
        stock_piece = StockPiece.objects.select_for_update().filter(piece=instance).first()
        if change and stock_piece:
            if change > 0:
                self._reserve(stock_piece.stock_id, change)
            if stock_piece.quantite + change < 0:
                raise serializers.ValidationError({"quantite": "Quantity cannot be negative."})
            stock_piece.quantite += change
            stock_piece.save(update_fields=["quantite"])

        for name, value in validated_data.items():
            setattr(instance, name, value)
        instance.save()

        if images:
            instance.images.all().delete()
            for image in images:
                PieceImage.objects.create(piece=instance, image=image)
        return instance


class StockSerializer(serializers.ModelSerializer):
    class Meta:
        model = Stock
        fields = ["id", "name", "content", "capacite", "capacite_utilisee", "capacite_libre"]

class StockPieceSerializer(serializers.ModelSerializer):
    piece = PieceDeRechangeSerializer()
    stock = serializers.StringRelatedField()

    class Meta:
        model = StockPiece
        fields = ["id", "piece", "quantite", "stock"]

class PieceRequestSerializer(serializers.ModelSerializer):
    requester = UtilisateurSerializer(read_only=True)
    piece = serializers.PrimaryKeyRelatedField(queryset=PieceDeRechange.objects.all())
    stock = serializers.PrimaryKeyRelatedField(queryset=Stock.objects.all())

    class Meta:
        model = PieceRequest
        fields = ['id', 'piece', 'stock', 'quantite', 'comment', 'status', 'created_at', 'requester']
        read_only_fields = ['status']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["piece"] = {"id": instance.piece.id, "name": instance.piece.name, "reference": instance.piece.reference}
        data["stock"] = {"id": instance.stock.id, "name": instance.stock.name}
        return data

    def validate(self, data):
        piece = data.get('piece')  # كائن PieceDeRechange
        stock = data.get('stock')  # كائن Stock
        quantite = data.get('quantite')

        # تحويل الكائنات إلى قيم id
        piece_id = piece.id if isinstance(piece, PieceDeRechange) else piece
        stock_id = stock.id if isinstance(stock, Stock) else stock

        logger.debug(f"Validating request: piece_id={piece_id}, stock_id={stock_id}, quantite={quantite}")

        if quantite <= 0:
            raise serializers.ValidationError({"quantite": "Quantity must be greater than 0."})

        try:
            stock_obj = Stock.objects.get(id=stock_id)
        except Stock.DoesNotExist:
            raise serializers.ValidationError({"stock": "المخزن غير موجود."})

        stock_piece = StockPiece.objects.filter(piece=piece_id, stock=stock_obj).first()
        if not stock_piece:
            raise serializers.ValidationError({"piece": "This piece is not available in the specified stock."})
        if stock_piece.quantite < quantite:
            raise serializers.ValidationError({"quantite": "Insufficient stock quantity."})

        return data

    def create(self, validated_data):
        logger.debug(f"Creating PieceRequest with validated data: {validated_data}")
        validated_data['requester'] = self.context['request'].user
        return PieceRequest.objects.create(**validated_data)