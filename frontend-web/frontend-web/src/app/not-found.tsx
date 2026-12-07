"use client";

import Link from "next/link";
import { EmptyState, buttonClass } from "./components/ui";
import useClientTranslation from "./hooks/useClientTranslation";

export default function NotFound() {
  const { t, ready } = useClientTranslation();
  if (!ready) return null;
  return (
    <main style={{ maxWidth: 560, margin: "15vh auto", padding: 16 }}>
      <EmptyState title={t("not_found.title")} text={t("not_found.text")}>
        <Link href="/" className={buttonClass()}>{t("not_found.home")}</Link>
      </EmptyState>
    </main>
  );
}
