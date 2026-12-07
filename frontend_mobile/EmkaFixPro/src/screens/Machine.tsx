import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { TriangleAlert } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import ProblemCard from "../components/ProblemCard";
import { useLoad } from "../hooks";
import type { Routes } from "../navigation";
import { MACHINE, Status } from "../status";
import type { Machine, Problem } from "../types";
import { Button, Card, Fact, ListState, Row, Screen, T } from "../ui";

export default function MachineScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useRoute<RouteProp<Routes, "Machine">>().params;
  const navigation = useNavigation();
  const { data, failed, refreshing, refresh, reload } = useLoad(async () => {
    const [machine, problems] = await Promise.all([api.get<Machine>(`/machines/${id}/`), api.get<Problem[]>("/problemes/")]);
    return { machine, problems: problems.filter((p) => p.machine.id === id) };
  });

  return (
    <Screen title={data?.machine.nom ?? t("problem_list.machine")} back refreshing={refreshing} onRefresh={refresh}>
      {!data ? <ListState data={null} failed={failed} empty="" onRetry={reload} /> : (
        <>
          <Card>
            <Row wrap gap={12}>
              <Fact label={t("machine.status")}><Status of={MACHINE} value={data.machine.statut} /></Fact>
              <Fact label={t("machine.type")}>{data.machine.type}</Fact>
              <Fact label={t("machine.lastMaintenance")}>{new Date(data.machine.dateDerniereMaintenance).toLocaleDateString(i18n.language, { dateStyle: "medium" })}</Fact>
              <Fact label={t("machine.failureCount")}>{String(data.problems.length)}</Fact>
            </Row>
          </Card>
          <Button icon={TriangleAlert} label={t("header.report_problem")} onPress={() => navigation.navigate("ReportProblem", { machineId: id })} />
          <T variant="heading">{t("machine.history")}</T>
          <ListState data={data.problems} failed={false} empty={t("machine.noHistory")} onRetry={reload} />
          {data.problems.slice(0, 15).map((p) => <ProblemCard key={p.id} problem={p} />)}
        </>
      )}
    </Screen>
  );
}
