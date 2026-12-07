"use client";

import { Clock, Cog, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import styles from "../styles/preview.module.css";
import { Severity } from "./status";

// A still of the real thing: what the app answers to a reported failure. Decorative.
export default function ProductPreview() {
  const { t } = useTranslation("common");
  return (
    <div className={styles.preview} aria-hidden>
      <div className={styles.card}>
        <div className={styles.machine}>
          <span className={styles.icon}><Cog size={22} strokeWidth={1.5} /></span>
          <span>
            <strong>{t("preview.machine")}</strong>
            <small>{t("preview.problem")}</small>
          </span>
        </div>
        <div className={styles.facts}>
          <Severity value="high" />
          <span><Clock size={15} /> {t("preview.time")}</span>
        </div>
        <div className={styles.diagnosis}>
          <span className={styles.title}><Sparkles size={16} /> {t("ai.title")}</span>
          <ol>
            <li>{t("preview.step1")}</li>
            <li>{t("preview.step2")}</li>
            <li>{t("preview.step3")}</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
