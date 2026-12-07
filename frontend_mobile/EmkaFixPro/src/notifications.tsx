import { ReactNode, createContext, useCallback, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import { socketUrl } from "./api";
import api from "./client";
import { useSession } from "./session";
import type { Notification } from "./types";

interface Notifications {
  list: Notification[];
  unread: number;
  reload: () => Promise<void>;
  markRead: (ids: number[]) => Promise<void>;
}

const NotificationContext = createContext<Notifications>({
  list: [], unread: 0, reload: async () => {}, markRead: async () => {},
});
export const useNotifications = () => useContext(NotificationContext);

const FIRST_RETRY = 5000;
const LAST_RETRY = 60_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const userId = useSession().user?.id;
  const [list, setList] = useState<Notification[]>([]);

  const reload = useCallback(async () => {
    setList(await api.get<Notification[]>("/notifications/"));
  }, []);

  // Live while the app is in front; what was missed is loaded when it comes back.
  useEffect(() => {
    if (!userId) return;
    setList([]);
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let stopped = true;

    const connect = async () => {
      try {
        const { ticket } = await api.get<{ ticket: string }>("/api/ws-ticket/");
        const url = socketUrl(await api.server(), userId, ticket);
        if (stopped) return;
        socket = new WebSocket(url);
        socket.onopen = () => { failures = 0; };
        socket.onmessage = (event) => {
          const { type, message } = JSON.parse(String(event.data));
          if (type === "notification_message") {
            setList((old) => (old.some((n) => n.id === message.id) ? old : [message, ...old]));
          }
        };
        socket.onclose = retry;
      } catch {
        retry();
      }
    };
    const retry = () => {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(connect, Math.min(LAST_RETRY, FIRST_RETRY * 2 ** failures++));
    };
    const start = () => {
      if (!stopped) return;
      stopped = false;
      reload().catch(() => {});
      connect();
    };
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      if (socket) {
        socket.onclose = null;
        socket.close();
        socket = null;
      }
    };

    start();
    const subscription = AppState.addEventListener("change", (state) => (state === "active" ? start() : state === "background" && stop()));
    return () => {
      subscription.remove();
      stop();
    };
  }, [userId, reload]);

  const markRead = useCallback(async (ids: number[]) => {
    const set = (read: boolean) => setList((old) => old.map((n) => (ids.includes(n.id) ? { ...n, read } : n)));
    set(true);
    try {
      await Promise.all(ids.map((id) => api.post(`/notifications/${id}/mark_as_read/`)));
    } catch {
      set(false);
    }
  }, []);

  return (
    <NotificationContext.Provider value={{ list, unread: list.filter((n) => !n.read).length, reload, markRead }}>
      {children}
    </NotificationContext.Provider>
  );
}
