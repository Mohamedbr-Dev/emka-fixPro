"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import {
  Bell, CalendarDays, CirclePlus, Cog, FileText, LayoutDashboard, LogOut, LucideIcon, Menu, Package, Settings,
  TriangleAlert, UserRound, Users, X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import notificationService from "../services/notificationService";
import type { Notification } from "../types/notification";
import useSlow from "../hooks/useSlow";
import personName from "../utils/personName";
import DemoModal from "./DemoModal";
import { useDemoRoles } from "./DemoRoles";
import LoadingPage from "./LoadingPage";
import Logo from "./logo";
import PieceRequestModal from "./PieceRequestModal";
import ProblemModal from "./ProblemModal";
import ProfileModal from "./ProfileModal";
import Waking from "./Waking";
import SettingModal from "./SettingModal";
import { RoleName } from "./status";
import { Avatar, IconButton, buttonClass, cx, ui } from "./ui";
import demo from "../styles/demo.module.css";
import styles from "../styles/shell.module.css";

const ALL = ["Admin", "Responsable", "Technicien", "Magasinier", "Operateur"];
const NAV: { id: string; label: string; icon: LucideIcon; roles: string[] }[] = [
  { id: "dashboard", label: "header.dashboard", icon: LayoutDashboard, roles: ALL },
  { id: "problemes", label: "header.problem_list", icon: TriangleAlert, roles: ALL },
  { id: "machine", label: "header.machine", icon: Cog, roles: ALL },
  { id: "maintenance", label: "header.maintenance", icon: CalendarDays, roles: ["Admin", "Responsable", "Technicien", "Operateur"] },
  { id: "stock", label: "header.stock", icon: Package, roles: ["Admin", "Responsable", "Technicien", "Magasinier"] },
  { id: "rapports", label: "header.rapport", icon: FileText, roles: ALL },
  { id: "user", label: "header.users", icon: Users, roles: ["Admin"] },
];
const PARENT: Record<string, string> = { piece: "stock", rapport: "rapports" };
const MAX_NOTIFICATIONS = 30;

// Closes a popup on an outside press or Escape.
function usePopup() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return { open, setOpen, ref };
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n, ready } = useTranslation("common");
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const section = usePathname().split("/")[2] ?? "";
  const current = PARENT[section] ?? section;

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [panel, setPanel] = useState<"profile" | "settings" | "demo" | null>(null);
  const [problemId, setProblemId] = useState<number | null>(null);
  const [requestId, setRequestId] = useState<number | null>(null);
  const { roles } = useDemoRoles();
  const slow = useSlow(loading);
  const bell = usePopup();
  const account = usePopup();

  useEffect(() => {
    if (!loading && !user) router.replace("/pages/login");
  }, [loading, user, router]);

  useEffect(() => setMenuOpen(false), [section]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    setPanel(null);
    setNotifications([]);
    const add = (n: Notification) =>
      setNotifications((list) => (list.some((x) => x.id === n.id) ? list : [n, ...list]));
    notificationService.addMessageHandler(add);
    notificationService.initializeWebSocket(userId);
    notificationService.getNotifications().then(setNotifications, () => {});
    return () => {
      notificationService.removeMessageHandler(add);
      notificationService.closeWebSocket(); // the next person's has another address
    };
  }, [userId]);

  const markRead = useCallback(async (ids: number[]) => {
    const set = (read: boolean) => setNotifications((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read } : n)));
    set(true);
    try {
      await Promise.all(ids.map((id) => notificationService.markAsRead(id)));
    } catch {
      set(false);
    }
  }, []);

  if (loading || !user || !ready) {
    return (
      <>
        <LoadingPage />
        {slow && ready && <div className={styles.waking}><Waking /></div>}
      </>
    );
  }

  const openNotification = (n: Notification) => {
    if (!n.read) markRead([n.id]);
    bell.setOpen(false);
    if (n.probleme_details) setProblemId(n.probleme_details.id);
    else if (n.piece_request_details) setRequestId(n.piece_request_details.id);
  };

  // Known kinds are worded in the reader's language.
  const notificationText = (n: Notification) => {
    const sender = n.sender_username ?? "";
    if (n.probleme_details && (n.kind === "assigned" || n.kind === "reported")) {
      return t(`header.notification_${n.kind}`, { id: n.probleme_details.id, machine: n.probleme_details.machine_name, sender });
    }
    if (n.piece_request_details && n.kind) {
      const { piece, quantite } = n.piece_request_details;
      return t(`header.notification_${n.kind}`, { sender, piece: piece.name, count: quantite });
    }
    return n.message;
  };

  const signOut = async () => {
    notificationService.closeWebSocket();
    await logout();
    window.location.replace("/pages/login");
  };

  const unread = notifications.filter((n) => !n.read);

  return (
    <div className={styles.shell}>
      {menuOpen && <div className={styles.scrim} onClick={() => setMenuOpen(false)} />}
      <aside className={cx("no-print", styles.sidebar, menuOpen && styles.sidebarOpen)}>
        <div className={styles.brand}>
          <Link href="/pages/dashboard" className={styles.logo} aria-label={t("header.dashboard")}><Logo /></Link>
          <IconButton label={t("common.close")} className={styles.menuButton} onClick={() => setMenuOpen(false)}>
            <X size={20} />
          </IconButton>
        </div>
        <Link href="/pages/probleme" className={cx(buttonClass(), styles.report)}>
          <CirclePlus size={18} aria-hidden /> {t("header.report_problem")}
        </Link>
        <nav className={styles.nav} aria-label={t("header.navigation")}>
          {NAV.filter((item) => item.roles.includes(user.role)).map(({ id, label, icon: Icon }) => (
            <Link key={id} href={`/pages/${id}`} className={styles.navItem} aria-current={current === id ? "page" : undefined}>
              <Icon size={19} aria-hidden /> {t(label)}
            </Link>
          ))}
        </nav>
      </aside>

      <header className={cx("no-print", styles.topbar)}>
        <IconButton label={t("header.openSidebar")} className={styles.menuButton} onClick={() => setMenuOpen(true)}>
          <Menu size={22} />
        </IconButton>
        <div className={styles.spacer} />

        <div className={styles.popupRoot} ref={bell.ref}>
          <IconButton
            label={t("header.notifications", { count: unread.length })}
            aria-expanded={bell.open}
            onClick={() => bell.setOpen(!bell.open)}
            data-testid="bell"
          >
            <Bell size={20} />
            {unread.length > 0 && <span className={styles.count}>{unread.length > 99 ? "99+" : unread.length}</span>}
          </IconButton>
          {bell.open && (
            <div className={cx(styles.popup, styles.notifications)}>
              <div className={styles.popupTitle}>
                <strong>{t("header.notifications_title")}</strong>
                {unread.length > 0 && (
                  <button type="button" className={styles.link} onClick={() => markRead(unread.map((n) => n.id))}>
                    {t("header.mark_all_read")}
                  </button>
                )}
              </div>
              {notifications.length === 0 && <p className={styles.none}>{t("header.noNotifications")}</p>}
              <ul>
                {notifications.slice(0, MAX_NOTIFICATIONS).map((n) => (
                  <li key={n.id}>
                    <button type="button" className={cx(styles.notification, !n.read && styles.unread)} onClick={() => openNotification(n)}>
                      <span>{notificationText(n)}</span>
                      <small className={ui.muted}>
                        {new Date(n.created_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className={styles.popupRoot} ref={account.ref}>
          <button
            type="button"
            className={styles.account}
            aria-expanded={account.open}
            onClick={() => account.setOpen(!account.open)}
          >
            <Avatar person={user} />
            <span className={styles.accountText}>
              <strong>{personName(user)}</strong>
              <small><RoleName role={user.role} /></small>
            </span>
          </button>
          {account.open && (
            <div className={styles.popup} onClick={() => account.setOpen(false)}>
              <button type="button" className={styles.menuItem} onClick={() => setPanel("profile")}>
                <UserRound size={18} aria-hidden /> {t("header.profile")}
              </button>
              <button type="button" className={styles.menuItem} onClick={() => setPanel("settings")}>
                <Settings size={18} aria-hidden /> {t("header.setting")}
              </button>
              <button type="button" className={styles.menuItem} onClick={signOut}>
                <LogOut size={18} aria-hidden /> {t("header.logout")}
              </button>
            </div>
          )}
        </div>
      </header>

      {user.demo && (
        <div className={cx("no-print", demo.banner)}>
          <span>{t("demo.banner")}</span>
          {roles.length > 1 && <button type="button" onClick={() => setPanel("demo")}>{t("demo.change_role")}</button>}
        </div>
      )}
      <main key={user.id} className={styles.main}>{children}</main>

      {panel === "profile" && <ProfileModal onClose={() => setPanel(null)} />}
      {panel === "demo" && <DemoModal roles={roles} onClose={() => setPanel(null)} />}
      {panel === "settings" && <SettingModal onClose={() => setPanel(null)} />}
      {problemId !== null && <ProblemModal id={problemId} onClose={() => setProblemId(null)} />}
      {requestId !== null && <PieceRequestModal id={requestId} onClose={() => setRequestId(null)} />}
    </div>
  );
}
