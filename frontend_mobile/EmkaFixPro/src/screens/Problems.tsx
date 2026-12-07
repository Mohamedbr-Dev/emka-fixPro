import { useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { CirclePlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import ProblemCard from "../components/ProblemCard";
import { useLoad } from "../hooks";
import { useUser } from "../session";
import type { Problem } from "../types";
import { Button, Chips, IconButton, ListState, Screen, SearchField } from "../ui";

const PAGE = 20;
const FILTERS: Record<string, (p: Problem) => boolean> = {
  open: (p) => p.status === "ouvert" || p.status === "en_cours",
  closed: (p) => p.status === "resolu" || p.status === "ferme",
  all: () => true,
};

export default function ProblemsScreen() {
  const { t } = useTranslation();
  const user = useUser();
  const navigation = useNavigation();
  const { data, failed, refreshing, refresh, reload } = useLoad(() => api.get<Problem[]>("/problemes/"));
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  const needle = query.trim().toLowerCase();
  const visible = data?.filter((p) =>
    (filter === "mine" ? p.technicien?.id === user.id && FILTERS.open(p) : FILTERS[filter](p)) &&
    (!needle || `${p.id} ${p.machine.nom} ${p.description}`.toLowerCase().includes(needle)));

  return (
    <Screen
      title={t("problem_list.title")}
      action={<IconButton icon={CirclePlus} label={t("header.report_problem")} onPress={() => navigation.navigate("ReportProblem")} />}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <SearchField value={query} onChange={setQuery} placeholder={t("problem_list.search")} />
      <Chips
        value={filter}
        onChange={(value) => { setFilter(value); setShown(PAGE); }}
        options={[
          { value: "open", label: t("problem_list.to_handle") },
          ...(user.role === "Technicien" ? [{ value: "mine", label: t("mobile.mine") }] : []),
          { value: "closed", label: t("operator_form.status_resolved") },
          { value: "all", label: t("common.all") },
        ]}
      />
      <ListState data={visible} failed={failed} empty={t("problem_list.empty")} onRetry={reload} />
      {visible?.slice(0, shown).map((p) => <ProblemCard key={p.id} problem={p} />)}
      {visible && visible.length > shown && (
        <Button variant="secondary" label={`${t("mobile.more")} (${visible.length - shown})`} onPress={() => setShown(shown + PAGE)} />
      )}
    </Screen>
  );
}
