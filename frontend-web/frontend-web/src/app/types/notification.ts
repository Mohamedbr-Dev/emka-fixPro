// src/types/notification.ts (Corrected)

// Interface for the basic problem details included in the notification
export interface ProblemeDetails {
  id: number;
  description: string | null;
  machine_name: string | null;
  // Add other fields from probleme_details if available
}

export interface PieceRequestDetails  {
    id: number;
    piece: { id: number; name: string };
    stock: { id: number; name: string };
    quantite: number;
    comment: string | null;
    created_at: string;
    status: string;
    requester: { id: number; username: string };
  }

// Updated Notification type to include probleme details
export interface Notification {
  id: number;
  sender: number | null; // Assuming sender ID is sent
  receiver: number | null; // Assuming receiver ID is sent
  message: string;
  kind?: "" | "assigned" | "reported" | "piece_request" | "request_approved" | "request_rejected"; // known kinds are worded in the reader's language
  created_at: string; // ISO date string
  read: boolean;
  sender_username: string | null;
  sender_image: string | null;
  
  // --- Added fields from Django backend --- 
  probleme_id: number | null; // The ID of the related Probleme (can be null)
  probleme_details: ProblemeDetails | null;
  piece_request_details: PieceRequestDetails | null; // Basic details of the related Probleme (can be null)
  
}

