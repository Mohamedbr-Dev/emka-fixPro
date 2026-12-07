import type { ApiError } from "./api";

// Written out in full: the locale sync only copies the texts it finds in the code.
const FIELDS: Record<string, string> = {
  first_name: "signup.error.first_name",
  last_name: "signup.error.last_name",
  email: "signup.error.email",
  numidentif: "signup.error.numidentif",
  numtel: "signup.error.numtel",
  password: "signup.error.password",
  role: "signup.error.role",
};
const PASSWORD: Record<string, string> = {
  password_too_short: "signup.error.password_too_short",
  password_too_common: "signup.error.password_too_common",
  password_entirely_numeric: "signup.error.password_entirely_numeric",
  password_too_similar: "signup.error.password_too_similar",
};

// What the API refused, per field, in the reader's language. "form" is for what belongs to no field.
export default function accountErrors(error: unknown, t: (key: string) => string): Record<string, string> {
  const { status, data } = error as ApiError;
  if (status === 0) return { form: t("login.unreachable") };
  if (data?.code === "demo") return { form: t("demo.refused") };
  if (data?.code === "not_registered") return { form: t("signup.error.not_registered") };
  const errors: Record<string, string> = {};
  for (const [field, key] of Object.entries(FIELDS)) {
    if (data?.[field]) errors[field] = t(key);
  }
  if (data?.password_codes) {
    errors.password = data.password_codes.map((code: string) => t(PASSWORD[code] ?? "signup.error.password")).join(" ");
  }
  return Object.keys(errors).length ? errors : { form: t("signup.error.failed") };
}
