import API from "./apiConfig";
import { Notification } from "../types/notification";
import refreshSession from "../utils/session";

// Only set when the API is on another host (wss://...): cookies do not reach it,
// so the socket is opened with a ticket.
const WS_ORIGIN = process.env.NEXT_PUBLIC_WS_ORIGIN;

interface ReportIssueData {
  message: string;
  probleme_id: number; 
}


class NotificationService {
  private ws: WebSocket | null = null;
  private messageHandlers: ((data: Notification) => void)[] = [];
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private userId: string | null = null;
  private isConnecting: boolean = false;
  private failedAttempts: number = 0;

  initializeWebSocket(userId: number | string) {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.isConnecting)) {
      return;
    }
    this.userId = String(userId);
    this.connectWebSocket();
  }

  private async connectWebSocket() {
    if (!this.userId || this.isConnecting) return;

    this.isConnecting = true;
    const userId = this.userId;
    let query = "";
    if (WS_ORIGIN) {
      try {
        query = `?ticket=${encodeURIComponent((await API.get<{ ticket: string }>("/api/ws-ticket/")).data.ticket)}`;
      } catch {
        this.isConnecting = false;
        this.scheduleReconnection();
        return;
      }
      if (this.userId !== userId) { // logged out, or somebody else, meanwhile
        this.isConnecting = false;
        if (this.userId) this.connectWebSocket();
        return;
      }
    }
    const origin = WS_ORIGIN ?? `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;
    this.ws = new WebSocket(`${origin}/ws/notifications/${userId}/${query}`);

    this.ws.onopen = () => {
      this.isConnecting = false;
      this.failedAttempts = 0;
      if (this.reconnectTimeout) {
        clearTimeout(this.reconnectTimeout);
        this.reconnectTimeout = null;
      }
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "notification_message" && data.message) {
          const notificationData = data.message as Notification;
          this.messageHandlers.forEach(handler => handler(notificationData));
        } else {
          console.warn("Unexpected WebSocket message format:", data);
        }
      } catch (error) {
        console.error("Error parsing WebSocket message:", error, event.data);
      }
    };

    this.ws.onerror = (error) => {
      console.error("WebSocket Error:", error);
      this.isConnecting = false;
    };

    this.ws.onclose = () => {
      this.ws = null;
      this.isConnecting = false;
      this.scheduleReconnection();
    };
  }

  private scheduleReconnection() {
    if (!this.userId || this.reconnectTimeout) return; // closed on purpose, or already scheduled
    // 5s, 10s, 20s... up to a minute: a refused connection must not be hammered.
    const delay = Math.min(60000, 5000 * 2 ** this.failedAttempts++);
    this.reconnectTimeout = setTimeout(async () => {
      this.reconnectTimeout = null;
      await refreshSession(); // the socket authenticates with the access cookie
      if (this.userId) this.connectWebSocket();
    }, delay);
  }

  closeWebSocket() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.userId = null;
    this.isConnecting = false;
  }

  addMessageHandler(handler: (data: Notification) => void) {
    this.messageHandlers.push(handler);
  }

  removeMessageHandler(handler: (data: Notification) => void) {
    this.messageHandlers = this.messageHandlers.filter(h => h !== handler);
  }

  async getNotifications(): Promise<Notification[]> {
    try {
      const response = await API.get<Notification[]>("/notifications/");
      return response.data;
    } catch (error) {
      console.error("Error fetching notifications:", error);
      throw error;
    }
  }

  async markAsRead(notificationId: string | number): Promise<void> {
    try {
      await API.post(`/notifications/${notificationId}/mark_as_read/`);
    } catch (error) {
      console.error("Error marking notification as read:", error);
      throw error;
    }
  }

  async reportIssueAndNotify(data: ReportIssueData): Promise<void> {
    try {
      // POST to the Django notifications endpoint to create a notification
      await API.post("/notifications/", data); 
    } catch (error) {
      console.error("خطأ في إرسال إشعار المشكلة:", error);
      throw error;
    }
  }


  async getNotification(notificationId: number): Promise<void> {
    try {
      // Use the custom action endpoint defined in Django ViewSet
      await API.post(`/notifications/${notificationId}`); 
    } catch (error) {
      console.error("خطأ في تحديد الإشعار كمقروء:", error);
      throw error;
    }
  }

}

const notificationService = new NotificationService();
export default notificationService;