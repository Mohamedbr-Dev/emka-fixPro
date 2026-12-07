"use client";

import i18n, { LANGUAGES } from "@/i18n";
import { useTranslation } from "react-i18next";
import { Chips } from "./ui";

export default function LanguageSwitch() {
  const { t, i18n: current } = useTranslation("common");
  return (
    <Chips
      label={t("settings.language")}
      options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
      value={current.language}
      onChange={(code) => i18n.changeLanguage(code)}
    />
  );
}
