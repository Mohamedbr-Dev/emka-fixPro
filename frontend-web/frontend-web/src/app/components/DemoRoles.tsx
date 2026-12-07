"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, LucideIcon, Package, ShieldCheck, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { demoRoles } from "../services/authService";
import styles from "../styles/demo.module.css";
import { Alert, Spinner, cx } from "./ui";

const ICONS: Record<string, LucideIcon> = {
  Responsable: ShieldCheck, Technicien: Wrench, Magasinier: Package, Operateur: ClipboardList,
};

const RETRY_MS = 4000;
const ATTEMPTS = 30;

// The roles on offer, and whether the server is still being waited for.
export function useDemoRoles() {
  const [state, setState] = useState<{ roles: string[]; waiting: boolean }>({ roles: [], waiting: true });
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = (attempt: number) => {
      demoRoles().then(
        (roles) => { if (!cancelled) setState({ roles, waiting: false }); },
        () => {
          if (cancelled) return;
          if (attempt < ATTEMPTS) timer = setTimeout(() => ask(attempt + 1), RETRY_MS);
          else setState({ roles: [], waiting: false });
        },
      );
    };
    ask(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  return state;
}

// One button per role: a visitor enters the app without an account.
export default function DemoRoles({ roles }: { roles: string[] }) {
  const { t } = useTranslation("common");
  const { loginDemo } = useAuth();
  const router = useRouter();
  const [entering, setEntering] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enter = async (role: string) => {
    setEntering(role);
    setError(null);
    try {
      await loginDemo(role);
      router.push("/pages/dashboard");
    } catch (err: any) {
      setError(t(err.status === 429 ? "demo.too_many" : "login.unreachable"));
      setEntering(null);
    }
  };

  return (
    <>
      {error && <Alert tone="danger">{error}</Alert>}
      <ul className={styles.roles}>
        {roles.map((role) => {
          const Icon = ICONS[role] ?? ClipboardList;
          const id = role.toLowerCase();
          return (
            <li key={role}>
              <button type="button" className={cx(styles.role)} disabled={entering !== null} onClick={() => enter(role)}>
                {entering === role ? <Spinner /> : <Icon size={22} aria-hidden />}
                <span>
                  <strong>{t(`role_selection.role_${id}`)}</strong>
                  <small>{t(`demo.role_${id}`)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
