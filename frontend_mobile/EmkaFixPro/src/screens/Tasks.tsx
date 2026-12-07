import { useState } from "react";
import { Pressable, View } from "react-native";
import { Check, CirclePlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import AddTask from "../components/AddTask";
import { useLoad } from "../hooks";
import { useUser } from "../session";
import { useTheme } from "../theme";
import { Person, TEAM, Task, personName } from "../types";
import { Badge, Card, Chips, IconButton, ListState, Notice, Row, Screen, T } from "../ui";

const DONE = "Terminé";
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function TasksScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const user = useUser();
  const canEdit = TEAM.includes(user.role);
  const { data, setData, failed, refreshing, refresh, reload } = useLoad(async () => {
    const [tasks, people] = await Promise.all([api.get<Task[]>("/taches/"), api.get<Person[]>("/techniciens/")]);
    return { tasks, people };
  });
  const [filter, setFilter] = useState(user.role === "Technicien" ? "mine" : "todo");
  const [error, setError] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const today = dayOf(new Date());

  const visible = data?.tasks
    .filter((x) => (filter === "done" ? x.statut === DONE : x.statut !== DONE && (filter !== "mine" || x.technicien === user.id)))
    .sort((a, b) => (filter === "done" ? -1 : 1) * a.date_debut.localeCompare(b.date_debut));

  const days: [string, Task[]][] = [];
  for (const task of visible ?? []) {
    const day = dayOf(new Date(task.date_debut));
    if (days.at(-1)?.[0] !== day) days.push([day, []]);
    days.at(-1)![1].push(task);
  }

  const toggle = async (task: Task) => {
    const done = task.statut !== DONE;
    const set = (statut: string) =>
      setData((old) => old && { ...old, tasks: old.tasks.map((x) => (x.id === task.id ? { ...x, statut } : x)) });
    setError(false);
    set(done ? DONE : "En attente");
    try {
      if (done) await api.post(`/taches/${task.id}/accomplir/`);
      else await api.patch(`/taches/${task.id}/`, { statut: "En attente", date_fin: null });
    } catch {
      set(task.statut);
      setError(true);
    }
  };

  const technician = (id: number | null) => {
    const person = data?.people.find((p) => p.id === id);
    return person ? personName(person) : t("problem_list.unassigned");
  };

  return (
    <Screen
      title={t("tasks.title")}
      refreshing={refreshing}
      onRefresh={refresh}
      action={canEdit && data ? <IconButton icon={CirclePlus} label={t("tasks.new")} onPress={() => { setAdded(false); setAdding(true); }} /> : undefined}
    >
      {added && <Notice tone="ok">{t("tasks.saved")}</Notice>}
      <Chips
        value={filter}
        onChange={setFilter}
        options={[
          ...(user.role === "Technicien" ? [{ value: "mine", label: t("mobile.mine") }] : []),
          { value: "todo", label: t("tasks.upcoming") },
          { value: "done", label: t("mobile.done_tasks") },
        ]}
      />
      {error && <Notice tone="danger">{t("common.action_failed")}</Notice>}
      <ListState data={visible} failed={failed} empty={t("tasks.nothing_left")} onRetry={reload} />
      {days.map(([day, tasks]) => (
        <View key={day} style={{ gap: 10 }}>
          <T variant="heading">
            {day === today ? t("tasks.today") : new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" })}
          </T>
          {tasks.map((task) => {
            const done = task.statut === DONE;
            return (
              <Card key={task.id}>
                <Row gap={14} style={{ alignItems: "flex-start" }}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done, disabled: !canEdit }}
                    accessibilityLabel={t("tasks.mark_done", { task: task.description })}
                    disabled={!canEdit}
                    hitSlop={12}
                    onPress={() => toggle(task)}
                    style={{
                      width: 26, height: 26, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center",
                      borderColor: done ? colors.accent : colors.borderStrong, backgroundColor: done ? colors.accent : "transparent", opacity: canEdit ? 1 : 0.5,
                    }}
                  >
                    {done && <Check size={18} color={colors.onAccent} strokeWidth={3} />}
                  </Pressable>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T variant="strong" muted={done} style={done && { textDecorationLine: "line-through" }}>{task.description}</T>
                    <T variant="small" muted>{technician(task.technicien)}</T>
                    <Row wrap gap={6}>
                      {task.priority === "urgent" && !done && <Badge tone="danger" label={t("tasks.urgent")} />}
                      {day < today && !done && <Badge tone="warn" label={t("tasks.late")} />}
                      {task.isAI && <Badge tone="info" label={t("tasks.from_ai")} />}
                    </Row>
                  </View>
                </Row>
              </Card>
            );
          })}
        </View>
      ))}
      {adding && data && (
        <AddTask people={data.people} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); setAdded(true); setFilter("todo"); reload(); }} />
      )}
    </Screen>
  );
}
