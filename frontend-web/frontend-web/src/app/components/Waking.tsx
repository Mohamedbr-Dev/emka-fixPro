"use client";

import { useTranslation } from "react-i18next";
import { Alert } from "./ui";

// The free server sleeps when nobody uses it.
export default function Waking() {
  const { t } = useTranslation("common");
  return <Alert tone="info">{t("common.waking")}</Alert>;
}
