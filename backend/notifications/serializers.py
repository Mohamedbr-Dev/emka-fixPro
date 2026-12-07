from rest_framework import serializers
from .models import Notification
from rap_pro.models import Probleme
from stock.models import PieceRequest
from django.contrib.auth import get_user_model

User = get_user_model()

class PieceRequestDetailsSerializer(serializers.ModelSerializer):
    piece = serializers.SerializerMethodField()
    stock = serializers.SerializerMethodField()

    class Meta:
        model = PieceRequest
        fields = ['id', 'piece', 'stock', 'quantite', 'comment', 'status']

    def get_piece(self, obj):
        return {"id": obj.piece.id, "name": obj.piece.name}

    def get_stock(self, obj):
        return {"id": obj.stock.id, "name": obj.stock.name}

class NotificationSerializer(serializers.ModelSerializer):
    kind = serializers.CharField(read_only=True)
    sender_username = serializers.CharField(source='sender.username', read_only=True)
    sender_image = serializers.SerializerMethodField()
    probleme_details = serializers.SerializerMethodField()
    piece_request_details = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ['id', 'message', 'kind', 'sender_username', 'sender_image', 'created_at', 'read', 'probleme_details', 'piece_request_details']

    def get_sender_image(self, obj):
        return obj.sender.image.url if hasattr(obj.sender, 'image') and obj.sender.image else None

    def get_probleme_details(self, obj):
        if obj.probleme:
            return {
                "id": obj.probleme.id,
                "description": obj.probleme.description,
                "status": obj.probleme.status,
                "machine_name": obj.probleme.machine.nom,
            }
        return None

    def get_piece_request_details(self, obj):
        if obj.piece_request:
            return PieceRequestDetailsSerializer(obj.piece_request).data
        return None