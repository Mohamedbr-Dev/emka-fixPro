"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Play, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import DemoModal from "@/app/components/DemoModal";
import { useDemoRoles } from "@/app/components/DemoRoles";
import PasswordInput from "@/app/components/PasswordInput";
import { Alert, Button, Field, ui } from "@/app/components/ui";
import Waking from "@/app/components/Waking";
import useSlow from "@/app/hooks/useSlow";
import { useAuth } from "@/app/context/AuthContext";
import styles from "@/app/styles/auth.module.css";

export default function LoginClient() {
  const { t } = useTranslation("common");
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const registered = params.has("registered");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { roles, waiting } = useDemoRoles();
  const slow = useSlow(waiting || busy);
  const [choosing, setChoosing] = useState(params.has("demo")); // from the sign-up page's link

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.push("/pages/dashboard");
    } catch (err: any) {
      // Only a refusal means wrong credentials; anything else is a server or network problem.
      setError(t(err.status === 429 ? "login.too_many" : [400, 401, 403].includes(err.status) ? "login.error" : "login.unreachable"));
      setBusy(false);
    }
  };

  return (
    <div className={styles.narrow}>
      <h1 className={styles.title}>{t("login.title")}</h1>
      <p className={styles.subtitle}>{t("login.subtitle")}</p>
      <form className={ui.form} onSubmit={submit}>
        {registered && !error && <Alert tone="ok">{t("login.registered")}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {slow && !error && <Waking />}
        <Field label={t("login.email")}>
          <input type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t("login.password")}>
          <PasswordInput name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" busy={busy}>{t("login.submit")}</Button>
      </form>
      <p className={styles.switch}>{t("login.no_account")} <Link href="/pages/signupRegister">{t("home.signup")}</Link></p>
      {roles.length > 0 && (
        <>
          <div className={styles.or}>{t("login.or")}</div>
          <div className={styles.demo}>
            <div>
              <strong><Sparkles size={18} aria-hidden /> {t("demo.title")}</strong>
              <p>{t("demo.callout")}</p>
            </div>
            <Button onClick={() => setChoosing(true)}><Play size={18} aria-hidden /> {t("demo.start")}</Button>
          </div>
        </>
      )}
      {choosing && roles.length > 0 && <DemoModal roles={roles} onClose={() => setChoosing(false)} />}
    </div>
  );
}
