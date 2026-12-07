"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, Package, Play, Sparkles } from "lucide-react";
import DemoModal from "./components/DemoModal";
import { useDemoRoles } from "./components/DemoRoles";
import LanguageSwitch from "./components/LanguageSwitch";
import LoadingPage from "./components/LoadingPage";
import Logo from "./components/logo";
import Waking from "./components/Waking";
import ProductPreview from "./components/ProductPreview";
import { buttonClass, cx } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import useClientTranslation from "./hooks/useClientTranslation";
import useSlow from "./hooks/useSlow";
import styles from "./styles/home.module.css";

const FEATURES = [
  { id: "ai", icon: Sparkles },
  { id: "plan", icon: CalendarCheck },
  { id: "stock", icon: Package },
];

export default function HomeClient() {
  const { user } = useAuth();
  const router = useRouter();
  const { t, ready } = useClientTranslation();
  const { roles, waiting } = useDemoRoles();
  const slow = useSlow(waiting);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    if (user) router.replace("/pages/dashboard");
  }, [user, router]);

  if (user || !ready) return <LoadingPage />;

  return (
    <main className={styles.home}>
      <header className={styles.top}>
        <span className={styles.logo}><Logo /></span>
        <LanguageSwitch />
      </header>
      <section className={styles.hero}>
        <div className={styles.pitch}>
          <h1>{t("home.title")}</h1>
          <p>{t("home.description")}</p>
          <div className={styles.buttons}>
            {roles.length > 0 && (
              <button type="button" className={cx(buttonClass(), styles.cta)} onClick={() => setChoosing(true)}>
                <Play size={18} aria-hidden /> {t("demo.try")}
              </button>
            )}
            <Link href="/pages/login" className={cx(buttonClass(), styles.cta, roles.length > 0 && styles.second)}>{t("home.login")}</Link>
            <Link href="/pages/signupRegister" className={cx(buttonClass("secondary"), styles.cta, styles.second)}>{t("home.signup")}</Link>
          </div>
          {slow && <Waking />}
        </div>
        <ProductPreview />
      </section>
      <section className={styles.features}>
        {FEATURES.map(({ id, icon: Icon }) => (
          <article key={id}>
            <Icon size={24} aria-hidden />
            <h2>{t(`home.feature_${id}_title`)}</h2>
            <p>{t(`home.feature_${id}_text`)}</p>
          </article>
        ))}
      </section>
      {choosing && <DemoModal roles={roles} onClose={() => setChoosing(false)} />}
    </main>
  );
}
