import { useEffect, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { useNotifications } from "../notifications";
import { useTheme } from "../theme";
import type { Notification } from "../types";
import { Button, Card, Empty, Screen, T } from "../ui";

const MAX = 40;

// Known kinds are worded in the reader's language.
export function useNotificationText() {
  const { t } = useTranslation();
  return (n: Notification) => {
    const sender = n.sender_username ?? "";
    const problem = n.probleme_details && { id: n.probleme_details.id, machine: n.probleme_details.machine_name, sender };
    if (problem && n.kind === "assigned") return t("header.notification_assigned", problem);
    if (problem && n.kind === "reported") return t("header.notification_reported", problem);
    const request = n.piece_request_details && { sender, piece: n.piece_request_details.piece.name, count: n.piece_request_details.quantite };
    if (request && n.kind === "piece_request") return t("header.notification_piece_request", request);
    if (request && n.kind === "request_approved") return t("header.notification_request_approved", request);
    if (request && n.kind === "request_rejected") return t("header.notification_request_rejected", request);
    return n.message;
  };
}

export default function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { list, unread, reload, markRead } = useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const textOf = useNotificationText();

  useEffect(() => { reload().catch(() => {}); }, [reload]);

  const refresh = async () => {
    setRefreshing(true);
    await reload().catch(() => {});
    setRefreshing(false);
  };

  const open = (n: Notification) => {
    if (!n.read) markRead([n.id]);
    if (n.probleme_details) navigation.navigate("Problem", { id: n.probleme_details.id });
    else if (n.piece_request_details) navigation.navigate("Request", { id: n.piece_request_details.id });
  };

  return (
    <Screen title={t("header.notifications_title")} back refreshing={refreshing} onRefresh={refresh}>
      {unread > 0 && (
        <Button small variant="ghost" label={t("header.mark_all_read")} onPress={() => markRead(list.filter((n) => !n.read).map((n) => n.id))} />
      )}
      {list.length === 0 && <Empty text={t("header.noNotifications")} />}
      {list.slice(0, MAX).map((n) => (
        <Card key={n.id} onPress={() => open(n)} style={!n.read && { backgroundColor: colors.accentSoft, borderColor: colors.accent }}>
          <T variant={n.read ? "body" : "strong"}>{textOf(n)}</T>
          <T variant="small" muted>{new Date(n.created_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}</T>
        </Card>
      ))}
      <T variant="small" muted style={{ textAlign: "center" }}>{t("mobile.live_note")}</T>
    </Screen>
  );
}
