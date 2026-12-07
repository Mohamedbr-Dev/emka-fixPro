"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Circle, CircleCheck, CircleX, ClipboardList, Package, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import PasswordInput from "@/app/components/PasswordInput";
import { Alert, Button, Field, ImagePicker, NO_UPLOADS, cx, ui } from "@/app/components/ui";
import styles from "@/app/styles/auth.module.css";
import accountErrors from "@/app/utils/accountError";
import csrfHeader from "@/app/utils/csrfHeader";

const ROLES = [
  { id: "Operateur", icon: ClipboardList },
  { id: "Technicien", icon: Wrench },
  { id: "Magasinier", icon: Package },
];
const EMPTY = { first_name: "", last_name: "", numidentif: "", numtel: "", email: "", password: "", confirmPassword: "" };

// What can be checked while typing; the API also refuses common passwords.
const RULES: { key: string; met: (v: typeof EMPTY) => boolean }[] = [
  { key: "signup.rule_length", met: (v) => v.password.length >= 8 },
  { key: "signup.rule_not_numeric", met: (v) => v.password !== "" && !/^\d+$/.test(v.password) },
  {
    key: "signup.rule_not_name",
    met: (v) => v.password !== "" && ![v.first_name, v.last_name, v.email.split("@")[0]].some(
      (x) => x.trim().length > 2 && v.password.toLowerCase().includes(x.trim().toLowerCase())),
  },
];

export default function SignupRegister() {
  const { t } = useTranslation("common");
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [role, setRole] = useState("");
  const [photo, setPhoto] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const field = (name: keyof typeof EMPTY) => ({
    name,
    value: values[name],
    required: true,
    onChange: (e: { target: { value: string } }) => {
      setValues({ ...values, [name]: e.target.value });
      setErrors(({ [name]: _fixed, form: _form, ...others }) => others);
    },
  });

  const fail = (found: Record<string, string>) => {
    setErrors(found);
    setBusy(false);
    // the message must be seen even when the form is longer than the screen
    requestAnimationFrame(() => document.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!role) return fail({ role: t("signup.error.role_required") });
    if (!RULES.every((rule) => rule.met(values))) return fail({ password: t("signup.error.password_rules_unmet") });
    if (values.password !== values.confirmPassword) return fail({ confirmPassword: t("signup.error.password_mismatch") });

    const { confirmPassword: _confirm, ...account } = values;
    const data = new FormData();
    Object.entries({ ...account, role }).forEach(([key, value]) => data.append(key, value.trim() || value));
    if (photo[0]) data.append("image", photo[0]);

    setBusy(true);
    try {
      const response = await fetch("/django/utilisateurs/", {
        method: "POST", headers: csrfHeader(), body: data, credentials: "include",
      });
      if (response.status === 429) return fail({ form: t("login.too_many") });
      if (!response.ok) return fail(accountErrors(await response.json().catch(() => null), t));
      router.push("/pages/login?registered=1");
    } catch {
      fail({ form: t("login.unreachable") });
    }
  };

  return (
    <>
      <h1 className={styles.title}>{t("signup.title")}</h1>
      <p className={styles.subtitle}>{t("signup.subtitle")}</p>
      <p className={styles.visitor}>
        {t("signup.visitor")} <Link href="/pages/login?demo=1">{t("demo.title")} →</Link>
      </p>
      <form className={ui.form} onSubmit={submit}>
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}

        <fieldset className={styles.roles}>
          <legend>{t("role_selection.select_role_title")}</legend>
          {ROLES.map(({ id, icon: Icon }) => (
            <label key={id} className={styles.role}>
              <input
                type="radio"
                name="role"
                value={id}
                className="sr-only"
                checked={role === id}
                onChange={() => { setRole(id); setErrors(({ role: _fixed, ...others }) => others); }}
              />
              <Icon size={20} aria-hidden />
              <strong>{t(`role_selection.role_${id.toLowerCase()}`)}</strong>
              <small>{t(`signup.role_${id.toLowerCase()}`)}</small>
            </label>
          ))}
        </fieldset>
        {errors.role && <p className={ui.fieldError} role="alert">{errors.role}</p>}

        <p className={styles.section}>{t("signup.section_identity")}</p>
        <div className={ui.row}>
          <Field label={t("signup.first_name")} error={errors.first_name}><input autoComplete="given-name" {...field("first_name")} /></Field>
          <Field label={t("signup.last_name")} error={errors.last_name}><input autoComplete="family-name" {...field("last_name")} /></Field>
          <Field label={t("signup.numidentif")} error={errors.numidentif} hint={t("signup.numidentif_hint")}>
            <input inputMode="numeric" pattern="[0-9]+" {...field("numidentif")} />
          </Field>
          <Field label={t("signup.numtel")} error={errors.numtel}><input type="tel" autoComplete="tel" {...field("numtel")} /></Field>
        </div>
        <p className={styles.section}>{t("signup.section_access")}</p>
        <Field label={t("signup.email")} error={errors.email}><input type="email" autoComplete="email" {...field("email")} /></Field>
        <div className={ui.row}>
          <Field label={t("signup.password")} error={errors.password}><PasswordInput autoComplete="new-password" {...field("password")} /></Field>
          <Field label={t("signup.confirmPassword")} error={errors.confirmPassword}><PasswordInput autoComplete="new-password" {...field("confirmPassword")} /></Field>
        </div>
        <ul className={styles.rules}>
          {RULES.map(({ key, met }) => {
            const ok = met(values);
            const Icon = ok ? CircleCheck : values.password ? CircleX : Circle;
            return (
              <li key={key} className={cx(ok && styles.met, !ok && values.password && styles.unmet)}>
                <Icon size={16} aria-hidden /> {t(key)}
              </li>
            );
          })}
        </ul>

        {!NO_UPLOADS && (
          <div className={ui.field}>
            <strong>{t("signup.choose_photo")}</strong>
            <ImagePicker files={photo} onChange={setPhoto} max={1} />
            {errors.image && <p className={ui.fieldError} role="alert">{errors.image}</p>}
          </div>
        )}
        <Button type="submit" busy={busy}>{t("signup.submit")}</Button>
      </form>
      <p className={styles.switch}>{t("signup.have_account")} <Link href="/pages/login">{t("home.login")}</Link></p>
    </>
  );
}
