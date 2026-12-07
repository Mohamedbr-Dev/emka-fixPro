"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { BellRing, Package, Sparkles } from "lucide-react";
import useClientTranslation from "../hooks/useClientTranslation";
import LanguageSwitch from "./LanguageSwitch";
import LoadingPage from "./LoadingPage";
import Logo from "./logo";
import ProductPreview from "./ProductPreview";
import styles from "../styles/auth.module.css";

const FEATURES = [
  { key: "ai", icon: Sparkles },
  { key: "plan", icon: BellRing },
  { key: "stock", icon: Package },
];

export default function AuthShell({ children }: { children: ReactNode }) {
  const { t, ready } = useClientTranslation();
  // Does not wait for the session check: the form must work even if the API is slow.
  if (!ready) return <LoadingPage />;
  return (
    <div className={styles.page}>
      <aside className={styles.side}>
        <div className={styles.sideInner}>
          <Link href="/" className={styles.logo} aria-label="Emka FixPro"><Logo /></Link>
          <div className={styles.pitch}>
            <h2>{t("home.tagline")}</h2>
            <ul className={styles.features}>
              {FEATURES.map(({ key, icon: Icon }) => (
                <li key={key}>
                  <span><Icon size={18} aria-hidden /></span>
                  <div>
                    <strong>{t(`home.feature_${key}_title`)}</strong>
                    <small>{t(`home.feature_${key}_text`)}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <ProductPreview />
        </div>
      </aside>
      <main className={styles.main}>
        <div className={styles.top}>
          <Link href="/" className={styles.smallLogo} aria-label="Emka FixPro"><Logo /></Link>
          <LanguageSwitch />
        </div>
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
