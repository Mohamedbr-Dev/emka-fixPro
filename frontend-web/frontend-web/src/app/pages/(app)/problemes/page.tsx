"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { CircleCheck, CirclePlus, Sparkles } from "lucide-react";
import ProblemModal from "@/app/components/ProblemModal";
import { PROBLEM_STATUS, ProblemStatus, Severity } from "@/app/components/status";
import {
  Alert, Button, Chips, EmptyState, PageHeader, SearchInput, Skeleton, buttonClass, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import problemeService, { Probleme } from "@/app/services/problemeService";
import taskService, { Technicien } from "@/app/services/taskService";
import styles from "@/app/styles/problems.module.css";
import personName from "@/app/utils/personName";

const TEAM = ["Admin", "Responsable", "Technicien"]; // same policy as the API
const PAGE = 25;

export default function ProblemListPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = TEAM.includes(user?.role ?? "");

  const [problemes, setProblemes] = useState<Probleme[] | null>(null);
  const [techniciens, setTechniciens] = useState<Technicien[]>([]);
  const [status, setStatus] = useState("open");
  const [onlyMine, setOnlyMine] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(() => {
    problemeService.list().then((list) => { setProblemes(list); setFailed(false); }, () => setFailed(true));
  }, []);
  useEffect(() => {
    load();
    taskService.techniciens().then(setTechniciens, () => {});
  }, [load]);
  useEffect(() => setShown(PAGE), [status, onlyMine, query]);

  const update = async (id: number, changes: Parameters<typeof problemeService.update>[1]) => {
    setSavingId(id);
    try {
      const saved = await problemeService.update(id, changes);
      setProblemes((list) => list?.map((p) => (p.id === id ? saved : p)) ?? null);
      toast(t("problem_list.saved", { id }));
    } catch {
      toast(t("problem_list.save_error"), "danger");
    } finally {
      setSavingId(null);
    }
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return problemes?.filter((p) =>
      (!status || (status === "open" ? p.status === "ouvert" || p.status === "en_cours" : p.status === status)) &&
      (!onlyMine || p.technicien?.id === user?.id) &&
      (!needle || `${p.id} ${p.machine.nom} ${p.description}`.toLowerCase().includes(needle)));
  }, [problemes, status, onlyMine, query, user]);

  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: "short", timeStyle: "short" });

  return (
    <>
      <PageHeader title={t("problem_list.title")} subtitle={visible ? t("problem_list.count", { count: visible.length }) : undefined}>
        <Link href="/pages/probleme" className={buttonClass()}><CirclePlus size={18} aria-hidden /> {t("header.report_problem")}</Link>
      </PageHeader>

      <div className={ui.toolbar}>
        <SearchInput value={query} onChange={setQuery} placeholder={t("problem_list.search")} />
        <Chips
          label={t("operator_form.status_label")}
          options={[
            { value: "open", label: t("problem_list.to_handle") },
            ...Object.entries(PROBLEM_STATUS).map(([value, { key }]) => ({ value, label: t(key) })),
            { value: "", label: t("common.all") },
          ]}
          value={status}
          onChange={setStatus}
        />
        {user?.role === "Technicien" && (
          <label className={styles.mine}>
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
            {t("problem_list.only_mine")}
          </label>
        )}
      </div>

      {failed && <Alert tone="danger">{t("problem_list.load_error")}</Alert>}
      {!visible && !failed && <Skeleton height={320} />}
      {visible?.length === 0 && <EmptyState icon={<CircleCheck size={40} strokeWidth={1.5} />} title={t("problem_list.empty")} />}

      {visible && visible.length > 0 && (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>{t("problem_list.problem")}</th>
                <th>{t("operator_form.ai_severity")}</th>
                <th>{t("problem_list.reported")}</th>
                <th>{t("operator_form.status_label")}</th>
                <th>{t("problem_list.technician")}</th>
                <th><span className="sr-only">{t("problem_list.details")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, shown).map((p) => (
                <tr key={p.id} aria-busy={savingId === p.id}>
                  <td className={styles.problem}>
                    <button type="button" className={styles.open} onClick={() => setOpenId(p.id)}>
                      <strong>{p.machine.nom}</strong> <span className={ui.muted}>#{p.id}</span>
                      <span className={styles.description} dir="auto">{p.description}</span>
                    </button>
                  </td>
                  <td data-label={t("operator_form.ai_severity")}><Severity value={p.ai_severity} /></td>
                  <td data-label={t("problem_list.reported")}>
                    <span>
                      {date(p.dateSignalement)}
                      {p.operateur && <span className={ui.sub}>{personName(p.operateur)}</span>}
                      {p.dateResolution && <span className={ui.sub}>{t("problem_list.resolved_on", { date: date(p.dateResolution) })}</span>}
                    </span>
                  </td>
                  <td data-label={t("operator_form.status_label")}>
                    {canEdit ? (
                      <select
                        value={p.status}
                        disabled={savingId === p.id}
                        onChange={(e) => update(p.id, { status: e.target.value })}
                        aria-label={t("operator_form.status_label")}
                      >
                        {Object.entries(PROBLEM_STATUS).map(([value, { key }]) => <option key={value} value={value}>{t(key)}</option>)}
                      </select>
                    ) : <span><ProblemStatus value={p.status} /></span>}
                  </td>
                  <td data-label={t("problem_list.technician")}>
                    {canEdit ? (
                      <select
                        value={p.technicien?.id ?? ""}
                        disabled={savingId === p.id}
                        onChange={(e) => update(p.id, { technicien_id: e.target.value ? Number(e.target.value) : null })}
                        aria-label={t("problem_list.technician")}
                      >
                        <option value="">{t("problem_list.unassigned")}</option>
                        {techniciens.map((person) => <option key={person.id} value={person.id}>{personName(person)}</option>)}
                      </select>
                    ) : p.technicien ? personName(p.technicien) : t("problem_list.unassigned")}
                  </td>
                  <td>
                    <div className={ui.cellActions}>
                      <Button variant="ghost" small onClick={() => setOpenId(p.id)}>
                        {p.ai_status === "done" && <Sparkles size={15} aria-hidden />} {t("problem_list.details")}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visible && visible.length > shown && (
        <div className={styles.more}>
          <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>{t("problem_list.more", { count: visible.length - shown })}</Button>
        </div>
      )}

      {openId !== null && (
        <ProblemModal
          id={openId}
          onClose={() => {
            setOpenId(null);
            load(); // an analysis may have finished meanwhile
          }}
        />
      )}
    </>
  );
}
