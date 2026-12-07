import type { TFunction } from "i18next";

const FIELDS = ["first_name", "last_name", "email", "numidentif", "numtel", "password", "image", "role"];

// What the API refused, per field, in the reader's language. "form" is for errors that belong to no field.
export default function accountErrors(data: any, t: TFunction): Record<string, string> {
  if (data?.code === "not_registered") return { form: t("signup.error.not_registered") };
  const errors: Record<string, string> = {};
  for (const field of FIELDS) {
    if (data?.[field]) errors[field] = t(`signup.error.${field}`);
  }
  if (data?.password_codes) {
    errors.password = data.password_codes.map((code: string) => t(`signup.error.${code}`)).join(" ");
  }
  return Object.keys(errors).length ? errors : { form: t("signup.error.failed") };
}
