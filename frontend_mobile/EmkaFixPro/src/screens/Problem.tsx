import { useState } from "react";
import { Image, Linking, Pressable } from "react-native";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { Sparkles } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import type { ApiError } from "../api";
import api from "../client";
import AIAnalysis, { Part, Running } from "../components/AIAnalysis";
import { useProblem } from "../hooks";
import type { Routes } from "../navigation";
import { useUser } from "../session";
import { PROBLEM, Status } from "../status";
import { useTheme } from "../theme";
import { Person, Problem, TEAM, personName } from "../types";
import { Button, Card, Fact, ListState, Notice, Option, Row, Screen, Sheet, T } from "../ui";

export default function ProblemScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { id } = useRoute<RouteProp<Routes, "Problem">>().params;
  const navigation = useNavigation();
  const user = useUser();
  const isTeam = TEAM.includes(user.role);
  const { problem, setProblem, failed, reload } = useProblem(id);
  const [sheet, setSheet] = useState<"status" | "technician" | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  const update = async (changes: object) => {
    setSheet(null);
    setError(null);
    try {
      setProblem(await api.patch<Problem>(`/problemes/${id}/`, changes));
    } catch {
      setError(t("problem_list.save_error"));
    }
  };

  const start = async (path: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/problemes/${id}/${path}/`, { language: i18n.language });
    } catch (err) {
      const status = (err as ApiError).status;
      if (status !== 409) setError(t(status === 429 ? "demo.too_many" : "common.action_failed")); // 409: already running
    } finally {
      setBusy(false);
      reload();
    }
  };

  const chooseTechnician = () => {
    setSheet("technician");
    if (!people) api.get<Person[]>("/techniciens/").then(setPeople, () => setPeople([]));
  };

  return (
    <Screen title={t("problem_details.title", { id })} back>
      {!problem && <ListState data={null} failed={failed} empty="" onRetry={reload} />}
      {error && <Notice tone="danger">{error}</Notice>}
      {problem && (
        <>
          <Card onPress={() => navigation.navigate("Machine", { id: problem.machine.id })}>
            <Row between><T variant="heading" style={{ flex: 1 }}>{problem.machine.nom}</T><Status of={PROBLEM} value={problem.status} /></Row>
            <T>{problem.description}</T>
            {problem.images.map((img) => (
              <Pressable key={img.id} accessibilityLabel={t("problem_details.photo")} onPress={() => Linking.openURL(img.url)}>
                <Image source={{ uri: img.url }} style={{ width: "100%", height: 200, borderRadius: 10, backgroundColor: colors.surface2 }} resizeMode="cover" />
              </Pressable>
            ))}
            <Row wrap gap={12} style={{ marginTop: 6 }}>
              <Fact label={t("problem_list.reported")}>{date(problem.dateSignalement)}</Fact>
              <Fact label={t("mobile.reporter")}>{problem.operateur ? personName(problem.operateur) : "—"}</Fact>
              <Fact label={t("problem_list.technician")}>{problem.technicien ? personName(problem.technicien) : t("problem_list.unassigned")}</Fact>
              {problem.dateResolution && <Fact label={t("problem_details.resolved")}>{date(problem.dateResolution)}</Fact>}
            </Row>
          </Card>

          {isTeam && (
            <Row gap={10} wrap>
              <Button small variant="secondary" label={t("mobile.change_status")} onPress={() => setSheet("status")} />
              <Button small variant="secondary" label={t("mobile.assign")} onPress={chooseTechnician} />
            </Row>
          )}

          <AIAnalysis
            problem={problem}
            busy={busy}
            onStart={isTeam || problem.operateur?.id === user.id ? () => start("analyze") : undefined}
          />

          {isTeam && problem.ai_status !== "pending" && (
            <Card style={{ gap: 16 }}>
              <Row gap={8}><Sparkles size={20} color={colors.accentText} /><T variant="heading" style={{ flex: 1 }}>{t("ai.technician_title")}</T></Row>
              {problem.ai_technician_status === "done" ? (
                <>
                  <Part title={t("ai.technician_analysis")} text={problem.ai_technician_analysis} />
                  <Part title={t("ai.technician_solutions")} text={problem.ai_technician_solutions} />
                  <Part title={t("ai.technician_precautions")} text={problem.ai_technician_precautions} />
                </>
              ) : problem.ai_technician_status === "pending" ? <Running text={t("ai.technician_running")} /> : (
                <>
                  {problem.ai_technician_status === "failed" && <Notice tone="danger">{t("notification_modal.technician_analysis_error")}</Notice>}
                  <T muted>{t("ai.technician_none")}</T>
                  <Button variant="secondary" icon={Sparkles} busy={busy} label={t("notification_modal.request_technician_analysis")} onPress={() => start("analyze-technician")} />
                </>
              )}
            </Card>
          )}
        </>
      )}

      {sheet === "status" && problem && (
        <Sheet title={t("mobile.change_status")} onClose={() => setSheet(null)}>
          {Object.entries(PROBLEM).map(([value, { key }]) => (
            <Option key={value} label={t(key)} selected={problem.status === value} onPress={() => update({ status: value })} />
          ))}
        </Sheet>
      )}
      {sheet === "technician" && problem && (
        <Sheet title={t("mobile.assign")} onClose={() => setSheet(null)}>
          <Option label={t("problem_list.unassigned")} selected={!problem.technicien} onPress={() => update({ technicien_id: null })} />
          {people?.map((p) => (
            <Option key={p.id} label={personName(p)} selected={problem.technicien?.id === p.id} onPress={() => update({ technicien_id: p.id })} />
          ))}
        </Sheet>
      )}
    </Screen>
  );
}
