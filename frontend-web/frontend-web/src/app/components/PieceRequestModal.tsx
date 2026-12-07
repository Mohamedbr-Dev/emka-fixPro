"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import stockService, { PieceRequest } from "../services/stockService";
import { RequestStatus } from "./status";
import { Alert, Button, Modal, Skeleton, ui, useToast } from "./ui";
import styles from "../styles/details.module.css";

export const STOCK_MANAGERS = ["Admin", "Magasinier"]; // same policy as the API

export default function PieceRequestModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const [request, setRequest] = useState<PieceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    stockService.request(id).then(setRequest, () => setError(t("notification_modal.fetch_error")));
  }, [id, t]);

  const answer = async (action: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    try {
      await stockService.answerRequest(id, action);
      toast(t(`requests.${action}d`));
      onClose();
    } catch {
      setError(t(`notification_modal.action_error_${action}`));
      setBusy(false);
    }
  };

  return (
    <Modal title={`${t("notification_modal.piece_request_title")} #${id}`} onClose={onClose}>
      {error && <Alert tone="danger">{error}</Alert>}
      {!request && !error && <Skeleton height={160} />}
      {request && (
        <>
          <dl className={styles.facts}>
            <div><dt>{t("notification_modal.piece_name")}</dt><dd>{request.piece.name} <span className={ui.muted}>{request.piece.reference}</span></dd></div>
            <div><dt>{t("notification_modal.stock_name")}</dt><dd>{request.stock.name}</dd></div>
            <div><dt>{t("notification_modal.quantity")}</dt><dd>{request.quantite}</dd></div>
            <div><dt>{t("notification_modal.requester")}</dt><dd>{request.requester?.username ?? t("common.not_available")}</dd></div>
            <div><dt>{t("notification_modal.created_at")}</dt><dd>{new Date(request.created_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}</dd></div>
            <div><dt>{t("notification_modal.status")}</dt><dd><RequestStatus value={request.status} /></dd></div>
          </dl>
          {request.comment && <p className={styles.text} dir="auto">{request.comment}</p>}
          {request.status === "pending" && STOCK_MANAGERS.includes(user?.role ?? "") && (
            <div className={ui.formActions}>
              <Button variant="danger" disabled={busy} onClick={() => answer("reject")}>{t("notification_modal.reject_request")}</Button>
              <Button busy={busy} onClick={() => answer("approve")}>{t("notification_modal.approve_request")}</Button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
