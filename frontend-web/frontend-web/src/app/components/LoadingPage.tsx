"use client";

import { Cog } from "lucide-react";
import styles from "../styles/loading.module.css";

// Shown before the translations are there: no text.
export default function LoadingPage() {
  return (
    <div className={styles.loading} role="status" aria-label="Emka FixPro">
      <Cog size={48} strokeWidth={1.25} aria-hidden />
    </div>
  );
}
