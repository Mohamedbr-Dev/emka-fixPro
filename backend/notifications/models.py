from django.db import models
from django.contrib.auth import get_user_model
# Assuming your Probleme model is in an app named 'probleme'
# Adjust the import path if your app structure is different
from rap_pro.models import Probleme # <<< Import Probleme model
from stock.models import PieceRequest

User = get_user_model()

class Notification(models.Model):
    ASSIGNED = "assigned"
    KINDS = [
        (ASSIGNED, "Assigned"),
        ("reported", "Problem reported"),
        ("piece_request", "Piece requested"),
        ("request_approved", "Piece request approved"),
        ("request_rejected", "Piece request rejected"),
    ]

    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sent_notifications", null=True, blank=True)
    receiver = models.ForeignKey(User, on_delete=models.CASCADE, related_name="received_notifications", null=True, blank=True)
    message = models.TextField() # Can still hold the main message text
    # A known kind is worded by the web app in the reader's language.
    kind = models.CharField(max_length=20, blank=True, default="", choices=KINDS)
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)
    
    # --- Link to the related Probleme --- 
    probleme = models.ForeignKey(
        Probleme, 
        on_delete=models.CASCADE, # Or models.SET_NULL if a notification should persist even if the problem is deleted
        related_name="notifications", 
        null=True, 
        blank=True
    ) 
    piece_request = models.ForeignKey(PieceRequest, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        problem_info = f" (Problem: {self.probleme.id})" if self.probleme else ""
        return f"{self.sender.username} → {self.receiver.username}: {self.message[:30]}{problem_info}"
