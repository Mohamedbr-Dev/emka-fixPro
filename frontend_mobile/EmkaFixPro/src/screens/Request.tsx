import { useState } from "react";
import { RouteProp, useRoute } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import api from "../client";
import { useLoad } from "../hooks";
import type { Routes } from "../navigation";
import { useUser } from "../session";
import { REQUEST, Status } from "../status";
import { PieceRequest, STOREKEEPERS } from "../types";
import { Button, Card, Fact, ListState, Notice, Row, Screen, T } from "../ui";

export default function RequestScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useRoute<RouteProp<Routes, "Request">>().params;
  const user = useUser();
  const { data, failed, refreshing, refresh, reload } = useLoad(() => api.get<PieceRequest>(`/request-piece/${id}/`));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answer = async (action: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/request-piece/${id}/${action}/`);
    } catch {
      setError(t(action === "approve" ? "notification_modal.action_error_approve" : "notification_modal.action_error_reject"));
    }
    await reload();
    setBusy(false);
  };

  return (
    <Screen title={`${t("notification_modal.piece_request_title")} #${id}`} back refreshing={refreshing} onRefresh={refresh}>
      {error && <Notice tone="danger">{error}</Notice>}
      {!data ? <ListState data={null} failed={failed} empty="" onRetry={reload} /> : (
        <>
          <Card>
            <Row between><T variant="heading" style={{ flex: 1 }}>{data.quantite} × {data.piece.name}</T><Status of={REQUEST} value={data.status} /></Row>
            {data.comment ? <T>{data.comment}</T> : null}
            <Row wrap gap={12} style={{ marginTop: 6 }}>
              <Fact label={t("add_stock_piece_modal.reference")}>{data.piece.reference}</Fact>
              <Fact label={t("notification_modal.stock_name")}>{data.stock.name}</Fact>
              <Fact label={t("notification_modal.requester")}>{data.requester?.username ?? "—"}</Fact>
              <Fact label={t("notification_modal.created_at")}>{new Date(data.created_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}</Fact>
            </Row>
          </Card>
          {data.status === "pending" && STOREKEEPERS.includes(user.role) && (
            <>
              <Button busy={busy} label={t("notification_modal.approve_request")} onPress={() => answer("approve")} />
              <Button variant="danger" disabled={busy} label={t("notification_modal.reject_request")} onPress={() => answer("reject")} />
            </>
          )}
        </>
      )}
    </Screen>
  );
}
