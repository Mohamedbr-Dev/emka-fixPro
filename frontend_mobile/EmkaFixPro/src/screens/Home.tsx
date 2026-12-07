import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Activity, ArrowDown, ArrowUp, CirclePlus, Coins, LucideIcon, Timer, TriangleAlert } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import BellButton from "../components/BellButton";
import ProblemCard from "../components/ProblemCard";
import { useLoad } from "../hooks";
import { useUser } from "../session";
import { MACHINE, Status } from "../status";
import { useTheme } from "../theme";
import type { Dashboard, Machine, Problem } from "../types";
import { Avatar, Button, Card, Loading, Notice, Row, Screen, T } from "../ui";

const ALERTS = {
  repeated_failures: "dashboard.alertRepeatedFailuresDesc",
  availability_drop: "dashboard.alertAvailabilityDropDesc",
  maintenance_due: "dashboard.alertMaintenanceRecommendationDesc",
} as const;
const ORDER = ["high", "medium", "low"];
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1); // "jeudi 26 novembre"
const rank = (p: Problem) => (p.ai_severity ? ORDER.indexOf(p.ai_severity) : ORDER.length);

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const user = useUser();
  const navigation = useNavigation();
  const { data, failed, refreshing, refresh, reload } = useLoad(async () => {
    const [dashboard, problems, machines] = await Promise.all([
      api.get<Dashboard>("/dashboard/"), api.get<Problem[]>("/problemes/"), api.get<Machine[]>("/machines/"),
    ]);
    return { dashboard, problems, machines };
  });

  const number = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);

  const kpi = (name: keyof Dashboard["kpis"], title: string, unit: string, lowerIsBetter: boolean, Icon: LucideIcon) => {
    const { value, previous } = data!.dashboard.kpis[name];
    const change = value !== null && previous !== null ? Math.round((value - previous) * 10) / 10 : 0;
    const ink = change < 0 === lowerIsBetter ? colors.ok : colors.danger;
    const Arrow = change > 0 ? ArrowUp : ArrowDown;
    return (
      <Card style={{ flexBasis: "46%", flexGrow: 1, gap: 2 }}>
        <View style={{ width: 32, height: 32, marginBottom: 6, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft }}>
          <Icon size={18} color={colors.accentText} />
        </View>
        <T variant="small" muted>{title}</T>
        <T variant="value">{value === null ? "—" : `${number(value)}${unit && ` ${unit}`}`}</T>
        {change !== 0 && <Row gap={4}><Arrow size={14} color={ink} /><T variant="small" color={ink}>{number(Math.abs(change))} {unit}</T></Row>}
      </Card>
    );
  };

  const open = data?.problems.filter((p) => p.status === "ouvert" || p.status === "en_cours").sort((a, b) => rank(a) - rank(b));

  return (
    <Screen title={t("mobile.home")} action={<BellButton />} refreshing={refreshing} onRefresh={refresh}>
      <Row gap={14}>
        <Avatar person={user} size={52} />
        <View style={{ flex: 1 }}>
          <T variant="title" lines={1}>{t("dashboard.greeting", { name: user.first_name || user.username })}</T>
          <T muted>{capitalize(new Date().toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" }))}</T>
        </View>
      </Row>
      <Button icon={CirclePlus} label={t("header.report_problem")} onPress={() => navigation.navigate("ReportProblem")} />
      {failed && !data && (
        <>
          <Notice tone="danger">{t("dashboard.loadError")}</Notice>
          <Button variant="secondary" label={t("mobile.retry")} onPress={reload} />
        </>
      )}
      {!data && !failed && <Loading />}
      {data && open && (
        <>
          <Row wrap gap={12} style={{ alignItems: "stretch" }}>
            {kpi("availability", t("dashboard.availability"), "%", false, Activity)}
            {kpi("failures", t("dashboard.failuresThisMonth"), "", true, TriangleAlert)}
            {kpi("mttr", t("dashboard.mttr"), "h", true, Timer)}
            {kpi("parts_cost", t("dashboard.maintenanceCost"), "DT", true, Coins)}
          </Row>

          <T variant="heading">{t("dashboard.toHandle")}</T>
          {open.length === 0 ? <Notice tone="ok">{t("dashboard.nothingOpen")}</Notice> : open.slice(0, 4).map((p) => <ProblemCard key={p.id} problem={p} />)}

          <T variant="heading">{t("dashboard.machineStatus")}</T>
          <Card>
            {Object.keys(MACHINE).map((status) => (
              <Row key={status} between>
                <Status of={MACHINE} value={status} />
                <T variant="heading">{data.machines.filter((m) => m.statut === status).length}</T>
              </Row>
            ))}
          </Card>

          {data.dashboard.alerts.length > 0 && <T variant="heading">{t("dashboard.alerts")}</T>}
          <View style={{ gap: 10 }}>
            {data.dashboard.alerts.slice(0, 4).map((alert) => (
              <Notice key={JSON.stringify(alert)} tone={alert.kind === "maintenance_due" ? "info" : "warn"}>{t(ALERTS[alert.kind], { ...alert })}</Notice>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
