import { useTranslation } from "react-i18next";
import { useSlow } from "../hooks";
import { Notice } from "../ui";

// The free server sleeps when nobody uses it.
export default function Waking({ waiting }: { waiting: boolean }) {
  const { t } = useTranslation();
  return useSlow(waiting) ? <Notice tone="info">{t("common.waking")}</Notice> : null;
}
