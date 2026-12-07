import { View } from "react-native";
import { Clock, ListChecks, LucideIcon, Search, Sparkles, Wrench } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { SEVERITY, Status } from "../status";
import { useTheme } from "../theme";
import type { Problem } from "../types";
import { Button, Card, Loading, Notice, Row, T } from "../ui";

// Models often write "1. ... 2. ..." on one line: give each step its own.
export const splitSteps = (text: string) => text.replace(/([.;:!?])\s+(?=(?:\d{1,2}[.)]|[-–•])\s)/g, "$1\n");

export function Part({ icon: Icon, title, text }: { icon?: LucideIcon; title: string; text: string | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ gap: 4 }}>
      <Row gap={8}>
        {Icon && <Icon size={17} color={colors.accentText} />}
        <T variant="strong" muted>{title}</T>
      </Row>
      <T>{text ? splitSteps(text) : t("common.not_available")}</T>
    </View>
  );
}

export function Running({ text }: { text: string }) {
  return <View style={{ alignItems: "center" }}><Loading /><T muted style={{ marginTop: -24 }}>{text}</T></View>;
}

// The first analysis: for the person who reported the problem.
export default function AIAnalysis({ problem, onStart, busy }: { problem: Problem; onStart?: () => void; busy?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const list = (items: string[] | null) => items?.map((x) => `•  ${x}`).join("\n") || null;

  return (
    <Card style={{ gap: 16 }}>
      <Row gap={8}><Sparkles size={20} color={colors.accentText} /><T variant="heading">{t("ai.title")}</T></Row>
      {problem.ai_status === "pending" ? <Running text={t("ai.running")} /> : problem.ai_status !== "done" ? (
        <>
          {problem.ai_status === "failed" ? <Notice tone="danger">{t("operator_form.ai_error")}</Notice> : <T muted>{t("ai.none")}</T>}
          {onStart && <Button icon={Sparkles} busy={busy} label={t(problem.ai_status === "failed" ? "operator_form.retry_analysis" : "ai.start")} onPress={onStart} />}
        </>
      ) : (
        <>
          <Row wrap gap={16}>
            <Status of={SEVERITY} value={problem.ai_severity} />
            <Row gap={6}><Clock size={16} color={colors.muted} /><T variant="strong">{problem.ai_estimated_time || "—"}</T></Row>
          </Row>
          <Part icon={ListChecks} title={t("operator_form.ai_recommendations")} text={problem.ai_recommendations} />
          <Part icon={Search} title={t("operator_form.ai_technical_analysis")} text={problem.ai_analysis} />
          <Part title={t("operator_form.ai_potential_causes")} text={list(problem.ai_potential_causes)} />
          <Part icon={Wrench} title={t("operator_form.ai_required_tools")} text={list(problem.ai_required_tools)} />
          <T variant="small" muted>{t("ai.disclaimer")}</T>
        </>
      )}
    </Card>
  );
}
