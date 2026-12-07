"use client";

import { useEffect, useState } from "react";
import { Clock, ListChecks, Search, Sparkles, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Probleme } from "../services/problemeService";
import { Severity } from "./status";
import { Alert, Button, Spinner, ui } from "./ui";
import styles from "../styles/details.module.css";

// Models often write "1. ... 2. ..." or "- ... - ..." on one line: give each step its own.
export const splitSteps = (text: string) => text.replace(/([.;:!?])\s+(?=(?:\d{1,2}[.)]|[-–•])\s)/g, "$1\n");

// The fallback model can take minutes: show that it is still working.
export function Analyzing({ since, text }: { since: string; text: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return (
    <div className={styles.analyzing} role="status">
      <Spinner />
      <span>{text}</span>
      <span className={ui.num}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
    </div>
  );
}

// The first analysis: for the person who reported the problem.
export default function AIAnalysis({ probleme, since, onStart, busy }: {
  probleme: Probleme;
  since: string;
  onStart?: () => void; // absent: this person may not start one
  busy?: boolean;
}) {
  const { t } = useTranslation("common");

  if (probleme.ai_status === "pending") return <Analyzing since={since} text={t("ai.running")} />;

  if (probleme.ai_status !== "done") {
    return (
      <div className={styles.analysis}>
        {probleme.ai_status === "failed"
          ? <Alert tone="danger">{t("operator_form.ai_error")}</Alert>
          : <p className={ui.muted}>{t("ai.none")}</p>}
        {onStart && (
          <div>
            <Button busy={busy} onClick={onStart}>
              <Sparkles size={18} aria-hidden /> {t(probleme.ai_status === "failed" ? "operator_form.retry_analysis" : "ai.start")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const list = (items: string[] | null) =>
    items?.length ? <ul className={styles.bullets}>{items.map((x) => <li key={x}>{x}</li>)}</ul> : <p>{t("common.not_available")}</p>;

  return (
    <div className={styles.analysis}>
      <div className={styles.headline}>
        <div><span className={ui.sub}>{t("operator_form.ai_severity")}</span><Severity value={probleme.ai_severity} /></div>
        <div>
          <span className={ui.sub}>{t("operator_form.ai_estimated_time")}</span>
          <strong className={styles.time}><Clock size={16} aria-hidden /> {probleme.ai_estimated_time || "—"}</strong>
        </div>
      </div>
      <section>
        <h4><ListChecks size={18} aria-hidden /> {t("operator_form.ai_recommendations")}</h4>
        <p className={styles.text} dir="auto">{probleme.ai_recommendations ? splitSteps(probleme.ai_recommendations) : t("common.not_available")}</p>
      </section>
      <section>
        <h4><Search size={18} aria-hidden /> {t("operator_form.ai_technical_analysis")}</h4>
        <p className={styles.text} dir="auto">{probleme.ai_analysis || t("common.not_available")}</p>
      </section>
      <div className={ui.row}>
        <section>
          <h4>{t("operator_form.ai_potential_causes")}</h4>
          {list(probleme.ai_potential_causes)}
        </section>
        <section>
          <h4><Wrench size={18} aria-hidden /> {t("operator_form.ai_required_tools")}</h4>
          {list(probleme.ai_required_tools)}
        </section>
      </div>
      <p className={ui.hint}>{t("ai.disclaimer")}</p>
    </div>
  );
}
