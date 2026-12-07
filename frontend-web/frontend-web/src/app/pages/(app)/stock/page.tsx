"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { CirclePlus, Package, Pencil, Trash2 } from "lucide-react";
import PieceRequestModal, { STOCK_MANAGERS } from "@/app/components/PieceRequestModal";
import { RequestStatus } from "@/app/components/status";
import {
  Alert, Button, ConfirmModal, EmptyState, Field, IconButton, Modal, PageHeader, SearchInput, Skeleton, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import stockService, { PieceRequest, Stock } from "@/app/services/stockService";
import styles from "@/app/styles/stock.module.css";

function StockForm({ stock, onSaved, onClose }: { stock: Stock | null; onSaved: () => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fields = { name: String(data.get("name")), content: String(data.get("content")), capacite: Number(data.get("capacite")) };
    setBusy(true);
    try {
      await (stock ? stockService.update(stock.id, fields) : stockService.create(fields));
      onSaved();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={t(stock ? "edit_store_modal.title" : "add_store_modal.title")} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("common.action_failed")}</Alert>}
        <Field label={t("add_store_modal.store_name")}><input name="name" required maxLength={255} defaultValue={stock?.name} /></Field>
        <Field label={t("add_store_modal.store_content")}><input name="content" required maxLength={255} defaultValue={stock?.content} /></Field>
        <Field label={t("stock.capacity")} hint={stock ? t("stock.capacity_min", { count: stock.capacite_utilisee }) : undefined}>
          <input name="capacite" type="number" required min={Math.max(1, stock?.capacite_utilisee ?? 1)} defaultValue={stock?.capacite} />
        </Field>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function StockPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const canManage = STOCK_MANAGERS.includes(user?.role ?? "");

  const [stocks, setStocks] = useState<Stock[] | null>(null);
  const [requests, setRequests] = useState<PieceRequest[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Stock | "new" | null>(null);
  const [deleting, setDeleting] = useState<Stock | null>(null);
  const [requestId, setRequestId] = useState<number | null>(null);

  const load = useCallback(() => {
    stockService.list().then((list) => { setStocks(list); setFailed(false); }, () => setFailed(true));
    stockService.requests().then(setRequests, () => {});
  }, []);
  useEffect(load, [load]);

  const needle = query.trim().toLowerCase();
  const visible = stocks?.filter((s) => !needle || `${s.name} ${s.content}`.toLowerCase().includes(needle));
  const mine = canManage || user?.role === "Responsable" ? requests : requests.filter((r) => r.requester?.id === user?.id);
  const pending = mine.filter((r) => r.status === "pending");
  const shownRequests = [...pending, ...mine.filter((r) => r.status !== "pending")].slice(0, Math.max(8, pending.length));

  return (
    <>
      <PageHeader title={t("header.stock")} subtitle={t("stock.subtitle")}>
        {canManage && <Button onClick={() => setEditing("new")}><CirclePlus size={18} aria-hidden /> {t("add_store_modal.title")}</Button>}
      </PageHeader>
      {(stocks?.length ?? 0) > 3 && <div className={ui.toolbar}><SearchInput value={query} onChange={setQuery} /></div>}
      {failed && <Alert tone="danger">{t("stock.load_error")}</Alert>}
      {!visible && !failed && <div className={styles.grid}>{[0, 1, 2].map((i) => <Skeleton key={i} height={170} />)}</div>}
      {visible?.length === 0 && <EmptyState icon={<Package size={40} strokeWidth={1.5} />} title={t("stock.empty")} />}

      <div className={styles.grid}>
        {visible?.map((s) => {
          const used = s.capacite ? Math.min(100, Math.round((s.capacite_utilisee / s.capacite) * 100)) : 0;
          return (
            <article key={s.id} className={styles.card}>
              <Link href={`/pages/piece?stock=${s.id}`} className={styles.link}>
                <strong>{s.name}</strong>
                <span className={ui.muted}>{s.content}</span>
                <span className={styles.meter} role="img" aria-label={t("stock.used", { percent: used })}>
                  <span className={used >= 90 ? styles.full : undefined} style={{ width: `${used}%` }} />
                </span>
                <span className={styles.numbers}>
                  <span>{t("stock.used", { percent: used })}</span>
                  <span className={ui.muted}>{t("stock.free", { free: s.capacite_libre, total: s.capacite })}</span>
                </span>
              </Link>
              {canManage && (
                <div className={styles.tools}>
                  <IconButton label={t("warehouse.edit_title")} onClick={() => setEditing(s)}><Pencil size={17} /></IconButton>
                  <IconButton label={t("warehouse.delete_title")} danger onClick={() => setDeleting(s)}><Trash2 size={17} /></IconButton>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <section className={styles.requests}>
        <h2>{t("requests.title")}{pending.length > 0 && <span className={styles.count}>{pending.length}</span>}</h2>
        {shownRequests.length === 0 ? <p className={ui.muted}>{t("requests.empty")}</p> : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>{t("notification_modal.piece_name")}</th>
                  <th>{t("notification_modal.quantity")}</th>
                  <th>{t("notification_modal.requester")}</th>
                  <th>{t("notification_modal.created_at")}</th>
                  <th>{t("notification_modal.status")}</th>
                  <th><span className="sr-only">{t("problem_list.details")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shownRequests.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.piece.name}</strong><span className={ui.sub}>{r.piece.reference} · {r.stock.name}</span></td>
                    <td data-label={t("notification_modal.quantity")} className={ui.num}>{r.quantite}</td>
                    <td data-label={t("notification_modal.requester")}>{r.requester?.username ?? "—"}</td>
                    <td data-label={t("notification_modal.created_at")}>{new Date(r.created_at).toLocaleString(i18n.language, { dateStyle: "short", timeStyle: "short" })}</td>
                    <td data-label={t("notification_modal.status")}><span><RequestStatus value={r.status} /></span></td>
                    <td>
                      <div className={ui.cellActions}>
                        <Button variant={canManage && r.status === "pending" ? "primary" : "ghost"} small onClick={() => setRequestId(r.id)}>
                          {t(canManage && r.status === "pending" ? "requests.answer" : "problem_list.details")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <StockForm
          stock={editing === "new" ? null : editing}
          onSaved={() => { load(); toast(t("common.saved")); }}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmModal
          title={t("warehouse.delete_title")}
          message={t("stock.delete_warning", { name: deleting.name })}
          confirmLabel={t("warehouse.delete_title")}
          onConfirm={async () => { await stockService.remove(deleting.id); load(); toast(t("common.deleted")); }}
          onClose={() => setDeleting(null)}
        />
      )}
      {requestId !== null && <PieceRequestModal id={requestId} onClose={() => { setRequestId(null); load(); }} />}
    </>
  );
}
