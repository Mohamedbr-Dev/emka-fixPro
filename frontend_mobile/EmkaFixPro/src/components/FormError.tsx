import { useTranslation } from "react-i18next";
import type { ApiError } from "../api";
import { Notice } from "../ui";

// Why the API refused a form, as precisely as it says.
export function formError(error: unknown, t: (key: string) => string) {
  const { status, data } = error as ApiError;
  if (status === 0) return t("login.unreachable");
  if (data?.code === "demo") return t("demo.refused");
  if (data?.reference) return t("piece_form.error_reference");
  if (data?.quantite) return t("piece_form.error_quantite");
  return t("common.action_failed");
}

export default function FormError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return error ? <Notice tone="danger">{formError(error, t)}</Notice> : null;
}
