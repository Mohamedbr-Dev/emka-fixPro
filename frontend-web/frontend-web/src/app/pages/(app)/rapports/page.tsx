"use client";

import { FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FilePlus2, FileText, Printer, Share2, Trash2 } from "lucide-react";
import {
  Alert, Button, ConfirmModal, EmptyState, Field, IconButton, Modal, PageHeader, SearchInput, Skeleton, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import rapportService, { Rapport } from "@/app/services/rapportService";
import styles from "@/app/styles/reports.module.css";
import personName from "@/app/utils/personName";

const MANAGERS = ["Admin", "Responsable"]; // same policy as the API

function ReportForm({ types, onSaved, onClose }: { types: string[]; onSaved: (r: Rapport) => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  const [type, setType] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const saved = await rapportService.ajouterRapport({ type, contenu: text });
    if (!saved) {
      setFailed(true);
      return setBusy(false);
    }
    onSaved(saved);
    onClose();
  };

  return (
    <Modal title={t("rapport_list.new")} onClose={onClose} wide>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("rapport_form.error")}</Alert>}
        <Field label={t("rapport_form.type")}>
          <input value={type} maxLength={255} list="report-types" onChange={(e) => setType(e.target.value)} placeholder={t("rapport_form.type_placeholder")} />
        </Field>
        <datalist id="report-types">{types.map((x) => <option key={x} value={x} />)}</datalist>
        <Field label={t("rapport_form.content")}>
          <textarea required rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("rapport_form.description_placeholder")} />
        </Field>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("rapport_form.send")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function ReportsPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const isManager = MANAGERS.includes(user?.role ?? "");

  const [reports, setReports] = useState<Rapport[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [deleting, setDeleting] = useState<Rapport | null>(null);

  useEffect(() => {
    rapportService.list().then(setReports, () => setFailed(true));
  }, []);

  const author = (r: Rapport) => (r.auteur ? personName(r.auteur) : t("rapport_list.unknown_author"));
  // a date without time: keep it in UTC or it may shift by a day
  // The phone's share sheet where there is one, else the clipboard.
  const share = async (r: Rapport) => {
    const text = [r.type, `${date(r)} · ${author(r)}`, "", r.contenu].filter((x) => x !== null).join("\n");
    if (navigator.share) {
      await navigator.share({ title: r.type ?? "", text }).catch(() => {}); // closed without sharing
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t("rapport_list.copied"));
    } catch {
      toast(t("common.action_failed"), "danger");
    }
  };
  const date = (r: Rapport) => new Date(r.date_creation).toLocaleDateString(i18n.language, { dateStyle: "long", timeZone: "UTC" });

  const needle = query.trim().toLowerCase();
  const visible = reports?.filter((r) => !needle || `${r.type ?? ""} ${r.contenu} ${author(r)}`.toLowerCase().includes(needle));
  const selected = visible?.find((r) => r.id === selectedId) ?? visible?.[0];
  const types = [...new Set(reports?.map((r) => r.type).filter((x): x is string => Boolean(x)))];

  return (
    <>
      <div className="no-print">
        <PageHeader title={t(isManager ? "rapport_list.title_all" : "rapport_list.title_mine")}>
          <Button onClick={() => setWriting(true)}><FilePlus2 size={18} aria-hidden /> {t("rapport_list.new")}</Button>
        </PageHeader>
        <div className={ui.toolbar}><SearchInput value={query} onChange={setQuery} /></div>
      </div>
      {failed && <Alert tone="danger">{t("rapport_list.load_error")}</Alert>}
      {!visible && !failed && <Skeleton height={320} />}
      {visible?.length === 0 && <EmptyState icon={<FileText size={40} strokeWidth={1.5} />} title={t("rapport_list.empty")} />}

      {visible && selected && (
        <div className={styles.layout}>
          <ul className={`${styles.list} no-print`}>
            {visible.map((r) => (
              <li key={r.id}>
                <button type="button" aria-pressed={r.id === selected.id} onClick={() => setSelectedId(r.id)}>
                  <strong>{r.type || t("rapport_list.no_type")}</strong>
                  <span className={ui.sub}>{date(r)} · {author(r)}</span>
                </button>
              </li>
            ))}
          </ul>
          <article className={`${ui.card} ${styles.report}`}>
            <header>
              <div>
                <h2>{selected.type || t("rapport_list.no_type")}</h2>
                <span className={ui.sub}>{date(selected)} · {author(selected)}</span>
              </div>
              <div className={`${ui.cellActions} no-print`}>
                <IconButton label={t("rapport_list.print")} onClick={() => window.print()}><Printer size={18} /></IconButton>
                <IconButton label={t("rapport_list.share")} onClick={() => share(selected)}><Share2 size={18} /></IconButton>
                {isManager && <IconButton label={t("rapport_list.delete")} danger onClick={() => setDeleting(selected)}><Trash2 size={18} /></IconButton>}
              </div>
            </header>
            <p dir="auto">{selected.contenu}</p>
          </article>
        </div>
      )}

      {writing && (
        <ReportForm
          types={types}
          onSaved={(r) => { setReports([r, ...(reports ?? [])]); setSelectedId(r.id); toast(t("rapport_form.success")); }}
          onClose={() => setWriting(false)}
        />
      )}
      {deleting && (
        <ConfirmModal
          title={t("rapport_list.delete")}
          message={t("rapport_list.confirm_delete")}
          confirmLabel={t("rapport_list.delete")}
          onConfirm={async () => {
            await rapportService.remove(deleting.id);
            setReports((list) => list?.filter((r) => r.id !== deleting.id) ?? null);
            toast(t("common.deleted"));
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
