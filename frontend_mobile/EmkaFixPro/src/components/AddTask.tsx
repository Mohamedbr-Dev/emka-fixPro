import { useState } from "react";
import { ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import { Person, personName } from "../types";
import { Button, Chips, Field, Option, Sheet, T } from "../ui";
import FormError from "./FormError";

const DAYS = 14;

export default function AddTask({ people, onClose, onAdded }: { people: Person[]; onClose: () => void; onAdded: () => void }) {
  const { t, i18n } = useTranslation();
  const [description, setDescription] = useState("");
  const [day, setDay] = useState("0");
  const [priority, setPriority] = useState<"normal" | "urgent">("normal");
  const [technicien, setTechnicien] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const dateOf = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    d.setHours(9, 0, 0, 0);
    return d;
  };
  const label = (offset: number) =>
    offset === 0 ? t("tasks.today") : dateOf(offset).toLocaleDateString(i18n.language, { weekday: "short", day: "numeric" });

  const submit = async () => {
    if (!description.trim()) return setError(new Error());
    setBusy(true);
    setError(null);
    try {
      await api.post("/taches/", {
        description: description.trim(), date_debut: dateOf(Number(day)).toISOString(), priority, technicien, isAI: false,
      });
      onAdded();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("tasks.new")} onClose={onClose}>
      <FormError error={error} />
      <Field label={t("tasks.description")} value={description} onChangeText={(v) => { setDescription(v); setError(null); }} multiline style={{ minHeight: 90 }} />
      <T variant="strong">{t("tasks.date")}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chips options={Array.from({ length: DAYS }, (_, i) => ({ value: String(i), label: label(i) }))} value={day} onChange={setDay} wrap={false} />
      </ScrollView>
      <T variant="strong">{t("tasks.priority")}</T>
      <Chips options={[{ value: "normal", label: t("tasks.normal") }, { value: "urgent", label: t("tasks.urgent") }]} value={priority} onChange={setPriority} />
      <T variant="strong">{t("problem_list.technician")}</T>
      <Option label={t("problem_list.unassigned")} selected={technicien === null} onPress={() => setTechnicien(null)} />
      {people.map((p) => <Option key={p.id} label={personName(p)} selected={technicien === p.id} onPress={() => setTechnicien(p.id)} />)}
      <Button busy={busy} label={t("common.save")} onPress={submit} />
    </Sheet>
  );
}
