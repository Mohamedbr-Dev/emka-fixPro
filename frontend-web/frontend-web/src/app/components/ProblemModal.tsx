"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import useProbleme from "../hooks/useProbleme";
import problemeService from "../services/problemeService";
import personName from "../utils/personName";
import AIAnalysis, { Analyzing, splitSteps } from "./AIAnalysis";
import { ProblemStatus } from "./status";
import { Alert, Button, Modal, Skeleton, ui } from "./ui";
import styles from "../styles/details.module.css";

const TEAM = ["Admin", "Responsable", "Technicien"]; // same policy as the API

export default function ProblemModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const { probleme, error, refresh } = useProbleme(id);
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const isTeam = TEAM.includes(user?.role ?? "");

  const start = async (request: typeof problemeService.retryAnalysis) => {
    setBusy(true);
    setFailed(null);
    try {
      await request(id, i18n.language);
      setStartedAt(new Date().toISOString());
    } catch (err: any) {
      const status = err.response?.status;
      if (status !== 409) setFailed(t(status === 429 ? "demo.too_many" : "common.action_failed")); // 409: already running, just follow it
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <Modal title={t("problem_details.title", { id })} onClose={onClose} wide>
      {Boolean(error) && !probleme && <Alert tone="danger">{t("notification_modal.fetch_error")}</Alert>}
      {!probleme && !error && <Skeleton height={240} />}
      {failed && <Alert tone="danger">{failed}</Alert>}
      {probleme && (
        <>
          <dl className={styles.facts}>
            <div><dt>{t("problem_list.machine")}</dt><dd>{probleme.machine.nom} <span className={ui.muted}>{probleme.machine.type}</span></dd></div>
            <div><dt>{t("operator_form.status_label")}</dt><dd><ProblemStatus value={probleme.status} /></dd></div>
            <div>
              <dt>{t("problem_list.reported")}</dt>
              <dd>{date(probleme.dateSignalement)}{probleme.operateur && <span className={ui.sub}>{personName(probleme.operateur)}</span>}</dd>
            </div>
            <div><dt>{t("problem_list.technician")}</dt><dd>{probleme.technicien ? personName(probleme.technicien) : t("problem_list.unassigned")}</dd></div>
            {probleme.dateResolution && <div><dt>{t("problem_details.resolved")}</dt><dd>{date(probleme.dateResolution)}</dd></div>}
          </dl>

          <section className={styles.section}>
            <h3>{t("operator_form.description_label")}</h3>
            <p className={styles.text} dir="auto">{probleme.description}</p>
            {probleme.images.length > 0 && (
              <div className={styles.photos}>
                {probleme.images.map((img) => (
                  <a key={img.id} href={img.url} target="_blank" rel="noreferrer">
                    <img src={img.url} alt={t("problem_details.photo")} />
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className={styles.section}>
            <h3><Sparkles size={18} aria-hidden /> {t("ai.title")}</h3>
            <AIAnalysis
              probleme={probleme}
              since={startedAt}
              busy={busy}
              onStart={isTeam || probleme.operateur?.id === user?.id ? () => start(problemeService.retryAnalysis) : undefined}
            />
          </section>

          {isTeam && probleme.ai_status !== "pending" && (
            <section className={styles.section}>
              <h3><Sparkles size={18} aria-hidden /> {t("ai.technician_title")}</h3>
              {probleme.ai_technician_status === "done" ? (
                <div className={styles.analysis}>
                  {(["analysis", "solutions", "precautions"] as const).map((part) => (
                    <section key={part}>
                      <h4>{t(`ai.technician_${part}`)}</h4>
                      <p className={styles.text} dir="auto">{splitSteps(probleme[`ai_technician_${part}`] || t("common.not_available"))}</p>
                    </section>
                  ))}
                </div>
              ) : probleme.ai_technician_status === "pending" ? (
                <Analyzing since={startedAt} text={t("ai.technician_running")} />
              ) : (
                <div className={styles.analysis}>
                  {probleme.ai_technician_status === "failed" && <Alert tone="danger">{t("notification_modal.technician_analysis_error")}</Alert>}
                  <p className={ui.muted}>{t("ai.technician_none")}</p>
                  <div>
                    <Button variant="secondary" busy={busy} onClick={() => start(problemeService.requestTechnicianAnalysis)}>
                      <Sparkles size={18} aria-hidden /> {t("notification_modal.request_technician_analysis")}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Modal>
  );
}
