import { useEffect, useState } from "react";
import { ClipboardList, LucideIcon, Package, ShieldCheck, Wrench } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import type { ApiError } from "../api";
import api from "../client";
import { useSession } from "../session";
import { ROLE } from "../status";
import { Notice, Option } from "../ui";
import Waking from "./Waking";

const ROLES: Record<string, { icon: LucideIcon; text: string }> = {
  Responsable: { icon: ShieldCheck, text: "demo.role_responsable" },
  Technicien: { icon: Wrench, text: "demo.role_technicien" },
  Magasinier: { icon: Package, text: "demo.role_magasinier" },
  Operateur: { icon: ClipboardList, text: "demo.role_operateur" },
};
const RETRY_MS = 4000;
const ATTEMPTS = 25;

// The roles on offer, and whether the server is still being waited for.
export function useDemoRoles(server?: string) {
  const [state, setState] = useState<{ roles: string[]; waiting: boolean }>({ roles: [], waiting: true });
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setState({ roles: [], waiting: true });
    const ask = (attempt: number) => {
      api.demoRoles().then(
        (roles) => { if (!cancelled) setState({ roles, waiting: false }); },
        (error: ApiError) => {
          if (cancelled) return;
          const asleep = error.status === 0 || error.status >= 500;
          if (asleep && attempt < ATTEMPTS) timer = setTimeout(() => ask(attempt + 1), RETRY_MS);
          else setState({ roles: [], waiting: false });
        },
      );
    };
    ask(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [server]);
  return state;
}

export default function DemoRoles({ roles }: { roles: string[] }) {
  const { t } = useTranslation();
  const { enterDemo } = useSession();
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enter = async (role: string) => {
    if (entering) return;
    setEntering(true);
    setError(null);
    try {
      await enterDemo(role);
    } catch (err) {
      setError(t((err as ApiError).status === 429 ? "demo.too_many" : "login.unreachable"));
      setEntering(false);
    }
  };

  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      <Waking waiting={entering} />
      {roles.filter((r) => ROLES[r]).map((role) => (
        <Option key={role} icon={ROLES[role].icon} label={t(ROLE[role])} detail={t(ROLES[role].text)} onPress={() => enter(role)} />
      ))}
    </>
  );
}
