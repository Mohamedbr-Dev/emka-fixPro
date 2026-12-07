"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, CalendarClock, CircleCheck, CirclePlus, Cog, Repeat, TrendingDown } from "lucide-react";
import ProblemModal from "@/app/components/ProblemModal";
import { BarList, ColumnChart, LineChart } from "@/app/components/charts";
import { MACHINE_STATUS, MachineStatus, ProblemStatus, Severity } from "@/app/components/status";
import { Alert, EmptyState, PageHeader, Skeleton, buttonClass, cx, ui } from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import dashboardService, { Dashboard, DashboardAlert } from "@/app/services/dashboardService";
import machineService, { Machine } from "@/app/services/machineService";
import problemeService, { Probleme } from "@/app/services/problemeService";
import styles from "@/app/styles/dashboard.module.css";

const ALERTS: Record<DashboardAlert["kind"], { icon: typeof Repeat; tone: string; title: string }> = {
  repeated_failures: { icon: Repeat, tone: ui.toneDanger, title: "dashboard.alertRepeatedFailures" },
  availability_drop: { icon: TrendingDown, tone: ui.toneWarn, title: "dashboard.alertAvailabilityDrop" },
  maintenance_due: { icon: CalendarClock, tone: ui.toneInfo, title: "dashboard.alertMaintenanceRecommendation" },
};
const MAX_ALERTS = 5;
const MAX_PROBLEMS = 5;
const OPEN = ["ouvert", "en_cours"];
const SEVERITY_ORDER = ["high", "medium", "low"];
const rank = (p: Probleme) => (p.ai_severity ? SEVERITY_ORDER.indexOf(p.ai_severity) : SEVERITY_ORDER.length);

export default function DashboardPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [problems, setProblems] = useState<Probleme[] | null>(null);
  const [machines, setMachines] = useState<Machine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      dashboardService.get().then(setData),
      problemeService.list().then(setProblems),
      machineService.list().then(setMachines),
    ]).catch(() => setFailed(true));
  }, []);

  const number = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const hours = (value: number) => `${number(value)} h`;
  const percent = (value: number) => `${number(value)} %`;

  // Value and change since last month; `lowerIsBetter` only decides the colour.
  const kpi = (name: keyof Dashboard["kpis"], unit: string, lowerIsBetter: boolean, title: string, hint: string) => {
    const value = data?.kpis[name].value ?? null;
    const previous = data?.kpis[name].previous ?? null;
    const change = value !== null && previous !== null ? Math.round((value - previous) * 10) / 10 : 0;
    const good = change < 0 === lowerIsBetter;
    const Arrow = change > 0 ? ArrowUp : ArrowDown;
    return (
      <article className={cx(ui.card, styles.kpi)}>
        <h2>{title}</h2>
        <p className={styles.value}>{value === null ? "—" : number(value)}{value !== null && unit && <small> {unit}</small>}</p>
        {change ? (
          <p className={cx(styles.trend, good ? styles.good : styles.bad)}>
            <Arrow size={15} aria-hidden /> {number(Math.abs(change))} {unit} <span>{t("dashboard.vsLastMonth")}</span>
          </p>
        ) : <p className={styles.trend}><span>{hint}</span></p>}
      </article>
    );
  };

  const month = new Intl.DateTimeFormat(i18n.language, { month: "short", timeZone: "UTC" });
  const series = (name: "failures" | "mttr" | "availability") =>
    data?.months.map((m) => ({ label: month.format(new Date(`${m.month}-01T00:00:00Z`)), value: m[name] })) ?? [];

  const availability = series("availability");
  const lowest = Math.min(100, ...availability.map((p) => p.value ?? 100));
  const openProblems = problems?.filter((p) => OPEN.includes(p.status)).sort((a, b) => rank(a) - rank(b));

  return (
    <>
      <PageHeader
        title={t("dashboard.greeting", { name: user?.first_name || user?.username })}
        subtitle={new Date().toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      />
      {failed && <Alert tone="danger" className={styles.error}>{t("dashboard.loadError")}</Alert>}

      {machines?.length === 0 ? (
        <EmptyState icon={<Cog size={40} strokeWidth={1.5} />} title={t("dashboard.emptyTitle")} text={t("dashboard.emptyText")}>
          {["Admin", "Responsable"].includes(user?.role ?? "") && (
            <Link href="/pages/machine" className={buttonClass()}><CirclePlus size={18} aria-hidden /> {t("machine.addMachine")}</Link>
          )}
        </EmptyState>
      ) : (
        <div className={styles.grid}>
          <section className={styles.kpis}>
            {data ? (
              <>
                {kpi("availability", "%", false, t("dashboard.availability"), t("dashboard.stable"))}
                {kpi("failures", "", true, t("dashboard.failuresThisMonth"), t("dashboard.stable"))}
                {kpi("mttr", "h", true, t("dashboard.mttr"), t("dashboard.mttrHint"))}
                {kpi("mtbf", "h", false, t("dashboard.mtbf"), t("dashboard.mtbfHint"))}
                {kpi("parts_cost", "DT", true, t("dashboard.maintenanceCost"), t("dashboard.stable"))}
              </>
            ) : [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={116} />)}
          </section>

          <section className={cx(ui.card, styles.wide)}>
            <h2 className={ui.cardTitle}>
              {t("dashboard.toHandle")}
              <Link href="/pages/problemes" className={buttonClass("ghost", true)}>{t("dashboard.seeAll")}</Link>
            </h2>
            {!openProblems ? <Skeleton height={160} /> : openProblems.length === 0 ? (
              <p className={styles.calm}><CircleCheck size={20} aria-hidden /> {t("dashboard.nothingOpen")}</p>
            ) : (
              <ul className={styles.problems}>
                {openProblems.slice(0, MAX_PROBLEMS).map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setOpenId(p.id)}>
                      <span className={styles.problemText}>
                        <strong>{p.machine.nom}</strong>
                        <span className={ui.muted} dir="auto">{p.description}</span>
                      </span>
                      <span className={styles.badges}><Severity value={p.ai_severity} /><ProblemStatus value={p.status} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={ui.card}>
            <h2 className={ui.cardTitle}>{t("dashboard.machineStatus")}</h2>
            {!machines ? <Skeleton height={160} /> : (
              <ul className={styles.states}>
                {Object.keys(MACHINE_STATUS).map((status) => (
                  <li key={status}>
                    <MachineStatus value={status} />
                    <b>{machines.filter((m) => m.statut === status).length}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={ui.card}>
            <h2 className={ui.cardTitle}>{t("dashboard.failuresOverMonths")}</h2>
            {data ? <ColumnChart points={series("failures")} format={number} label={t("dashboard.failuresOverMonths")} /> : <Skeleton height={220} />}
          </section>
          <section className={ui.card}>
            <h2 className={ui.cardTitle}>{t("dashboard.mttrOverMonths")}</h2>
            {data ? <ColumnChart points={series("mttr")} format={hours} label={t("dashboard.mttrOverMonths")} /> : <Skeleton height={220} />}
          </section>
          <section className={ui.card}>
            <h2 className={ui.cardTitle}>{t("dashboard.availabilityOverMonths")}</h2>
            {data ? (
              <LineChart
                points={availability}
                format={percent}
                label={t("dashboard.availabilityOverMonths")}
                min={lowest >= 96 ? 96 : lowest >= 90 ? 90 : lowest >= 50 ? 50 : 0}
                max={100}
              />
            ) : <Skeleton height={220} />}
          </section>

          <section className={cx(ui.card, styles.wide)}>
            <h2 className={ui.cardTitle}>{t("dashboard.alerts")}</h2>
            {!data ? <Skeleton height={120} /> : data.alerts.length === 0 ? (
              <p className={styles.calm}><CircleCheck size={20} aria-hidden /> {t("dashboard.noAlerts")}</p>
            ) : (
              <ul className={styles.alerts}>
                {data.alerts.slice(0, MAX_ALERTS).map((alert) => {
                  const { icon: Icon, tone, title } = ALERTS[alert.kind];
                  return (
                    <li key={JSON.stringify(alert)}>
                      <span className={cx(styles.alertIcon, tone)}><Icon size={18} aria-hidden /></span>
                      <div><strong>{t(title)}</strong><span className={ui.sub}>{t(`${title}Desc`, { ...alert })}</span></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className={ui.card}>
            <h2 className={ui.cardTitle}>{t("dashboard.failureTypes")}</h2>
            {!data ? <Skeleton height={120} /> : data.failures_by_type.length ? (
              <BarList points={data.failures_by_type.map((f) => ({ label: f.type, value: f.count }))} format={number} label={t("dashboard.failureTypes")} />
            ) : <p className={ui.muted}>{t("dashboard.noData")}</p>}
          </section>
        </div>
      )}
      {openId !== null && <ProblemModal id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
