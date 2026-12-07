"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { BellRing, Send, Sparkles, TriangleAlert } from "lucide-react";
import AIAnalysis from "@/app/components/AIAnalysis";
import { MACHINE_STATUS } from "@/app/components/status";
import { Alert, Button, Field, ImagePicker, PageHeader, buttonClass, ui, useToast } from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import useProbleme from "@/app/hooks/useProbleme";
import machineService, { Machine } from "@/app/services/machineService";
import notificationService from "@/app/services/notificationService";
import problemeService from "@/app/services/problemeService";
import styles from "@/app/styles/problems.module.css";
import personName from "@/app/utils/personName";

export default function ReportPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const wanted = useSearchParams().get("machine") ?? "";

  const [machines, setMachines] = useState<Machine[] | null>(null);
  const [machineId, setMachineId] = useState(wanted);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reportedId, setReportedId] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState("");
  const [answered, setAnswered] = useState(false);
  const { probleme, refresh } = useProbleme(reportedId);
  const result = useRef<HTMLElement>(null);

  useEffect(() => {
    machineService.list().then(setMachines, () => setError(t("machine.loadError")));
  }, [t]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return setError(t("operator_form.description_required"));
    const data = new FormData();
    data.append("machine_id", machineId);
    data.append("description", description.trim());
    data.append("language", i18n.language);
    photos.forEach((file) => data.append("images", file, file.name));

    setBusy(true);
    setError(null);
    try {
      const created = await problemeService.create(data);
      // The report is saved: telling the technicians must neither delay nor fail it.
      notificationService.reportIssueAndNotify({
        message: `${user ? personName(user) : ""} : ${created.machine.nom} - ${created.description}`,
        probleme_id: created.id,
      }).catch(() => {});
      setReportedId(created.id);
      setStartedAt(new Date().toISOString());
      setAnswered(false);
      setDescription("");
      setPhotos([]);
      setMachineId("");
      toast(t("operator_form.report_saved", { id: created.id }));
      result.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err: any) {
      setError(t(err.response?.status === 429 ? "demo.too_many" : "operator_form.submit_error"));
    } finally {
      setBusy(false);
    }
  };

  const retry = async () => {
    if (!reportedId) return;
    await problemeService.retryAnalysis(reportedId, i18n.language).catch(() => {});
    setStartedAt(new Date().toISOString());
    refresh();
  };

  const answer = async (accepted: boolean) => {
    if (!reportedId) return;
    try {
      await problemeService.recordAcceptance(reportedId, accepted);
      setAnswered(true);
      toast(t(accepted ? "operator_form.acceptance_recorded" : "operator_form.rejection_recorded"));
    } catch {
      toast(t("operator_form.acceptance_error"), "danger");
    }
  };

  return (
    <>
      <PageHeader title={t("header.report_problem")} subtitle={t("operator_form.subtitle")} />
      <div className={styles.report}>
        <form className={`${ui.card} ${ui.form}`} onSubmit={submit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label={t("problem_list.machine")} hint={machines?.length === 0 ? t("operator_form.no_machines") : undefined}>
            <select required value={machineId} onChange={(e) => setMachineId(e.target.value)}>
              <option value="">{t("operator_form.select_machine_placeholder")}</option>
              {machines?.map((m) => (
                <option key={m.id} value={m.id}>{m.nom} ({MACHINE_STATUS[m.statut] ? t(MACHINE_STATUS[m.statut].key) : m.statut})</option>
              ))}
            </select>
          </Field>
          <Field label={t("operator_form.description_label")} hint={t("operator_form.description_hint")}>
            <textarea
              required
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("operator_form.description_placeholder")}
            />
          </Field>
          <div className={ui.field}>
            <strong>{t("operator_form.attach_file")}</strong>
            <ImagePicker files={photos} onChange={setPhotos} />
          </div>
          <div className={ui.formActions}>
            <Button type="submit" busy={busy}><Send size={18} aria-hidden /> {t("operator_form.submit_report")}</Button>
          </div>
        </form>

        <section className={`${ui.card} ${styles.side}`} ref={result} aria-live="polite">
          {reportedId === null ? (
            <>
              <h2 className={ui.cardTitle}>{t("operator_form.what_next")}</h2>
              <ol className={styles.steps}>
                <li><TriangleAlert size={22} aria-hidden /><div><strong>{t("operator_form.step_report")}</strong><span className={ui.sub}>{t("operator_form.step_report_text")}</span></div></li>
                <li><Sparkles size={22} aria-hidden /><div><strong>{t("operator_form.step_ai")}</strong><span className={ui.sub}>{t("operator_form.step_ai_text")}</span></div></li>
                <li><BellRing size={22} aria-hidden /><div><strong>{t("operator_form.step_technician")}</strong><span className={ui.sub}>{t("operator_form.step_technician_text")}</span></div></li>
              </ol>
            </>
          ) : (
            <>
              <h2 className={ui.cardTitle}>
                {t("ai.title")} · #{reportedId}
                <Link href="/pages/problemes" className={buttonClass("ghost", true)}>{t("dashboard.seeAll")}</Link>
              </h2>
              {probleme && <AIAnalysis probleme={probleme} since={startedAt} onStart={retry} />}
              {probleme?.ai_status === "pending" && <p className={ui.hint}>{t("ai.may_leave")}</p>}
              {probleme?.ai_status === "done" && !answered && (
                <div className={styles.answer}>
                  <p>{t("ai.useful")}</p>
                  <Button variant="secondary" small onClick={() => answer(false)}>{t("common.no")}</Button>
                  <Button small onClick={() => answer(true)}>{t("common.yes")}</Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
