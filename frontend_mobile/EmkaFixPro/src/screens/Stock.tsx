import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { CirclePlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import AddStore from "../components/AddStore";
import { useLoad } from "../hooks";
import { useUser } from "../session";
import { REQUEST, Status } from "../status";
import { useTheme } from "../theme";
import { MANAGERS, PieceRequest, STOREKEEPERS, Store } from "../types";
import { Card, IconButton, ListState, Notice, Row, Screen, T } from "../ui";

export default function StockScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const user = useUser();
  const navigation = useNavigation();
  const { data, failed, refreshing, refresh, reload } = useLoad(async () => {
    const [stores, requests] = await Promise.all([api.get<Store[]>("/stocks/"), api.get<PieceRequest[]>("/request-piece/")]);
    return { stores, requests };
  });

  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const seesAll = [...STOREKEEPERS, ...MANAGERS].includes(user.role);
  const mine = data?.requests.filter((r) => seesAll || r.requester?.id === user.id) ?? [];
  const pending = mine.filter((r) => r.status === "pending");
  const requests = [...pending, ...mine.filter((r) => r.status !== "pending")].slice(0, Math.max(10, pending.length));

  return (
    <Screen
      title={t("header.stock")}
      refreshing={refreshing}
      onRefresh={refresh}
      action={STOREKEEPERS.includes(user.role) ? <IconButton icon={CirclePlus} label={t("add_store_modal.title")} onPress={() => { setAdded(false); setAdding(true); }} /> : undefined}
    >
      {added && <Notice tone="ok">{t("common.saved")}</Notice>}
      <ListState data={data?.stores} failed={failed} empty={t("stock.empty")} onRetry={reload} />
      {data?.stores.map((s) => {
        const percent = s.capacite ? Math.min(100, Math.round((s.capacite_utilisee / s.capacite) * 100)) : 0;
        return (
          <Card key={s.id} onPress={() => navigation.navigate("Store", { id: s.id })}>
            <T variant="strong">{s.name}</T>
            <T variant="small" muted>{s.content}</T>
            <View style={{ height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: colors.surface2, flexDirection: "row" }}>
              <View style={{ width: `${percent}%`, backgroundColor: percent >= 90 ? colors.danger : colors.chart }} />
            </View>
            <Row between>
              <T variant="small">{t("stock.used", { percent })}</T>
              <T variant="small" muted>{t("stock.free", { free: s.capacite_libre, total: s.capacite })}</T>
            </Row>
          </Card>
        );
      })}

      {data && (
        <>
          <T variant="heading">{t("requests.title")}{pending.length > 0 ? ` (${pending.length})` : ""}</T>
          {requests.length === 0 && <T muted>{t("requests.empty")}</T>}
          {requests.map((r) => (
            <Card key={r.id} onPress={() => navigation.navigate("Request", { id: r.id })}>
              <Row between>
                <T variant="strong" style={{ flex: 1 }}>{r.quantite} × {r.piece.name}</T>
                <Status of={REQUEST} value={r.status} />
              </Row>
              <T variant="small" muted>
                {r.requester?.username ?? "—"} · {new Date(r.created_at).toLocaleDateString(i18n.language, { day: "numeric", month: "short" })}
              </T>
            </Card>
          ))}
        </>
      )}
      {adding && <AddStore onClose={() => setAdding(false)} onAdded={() => { setAdding(false); setAdded(true); reload(); }} />}
    </Screen>
  );
}
