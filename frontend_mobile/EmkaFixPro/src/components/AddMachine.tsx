import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../client";
import { MACHINE } from "../status";
import { Button, Chips, Field, Sheet, T } from "../ui";
import FormError from "./FormError";

export default function AddMachine({ types, onClose, onAdded }: { types: string[]; onClose: () => void; onAdded: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("Fonctionnel");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async () => {
    if (!name.trim() || !type.trim()) return setError(new Error());
    setBusy(true);
    setError(null);
    try {
      await api.post("/machines/", { nom: name.trim(), type: type.trim(), statut: status });
      onAdded();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("machine.addMachine")} onClose={onClose}>
      <FormError error={error} />
      <Field label={t("machine.machineName")} value={name} onChangeText={(v) => { setName(v); setError(null); }} maxLength={255} />
      <Field label={t("machine.type")} value={type} onChangeText={(v) => { setType(v); setError(null); }} maxLength={100} />
      {types.length > 0 && <Chips options={types.map((x) => ({ value: x, label: x }))} value={type} onChange={(v) => { setType(v); setError(null); }} />}
      <T variant="strong">{t("machine.status")}</T>
      <Chips options={Object.entries(MACHINE).map(([value, { key }]) => ({ value, label: t(key) }))} value={status} onChange={(v) => { setStatus(v); setError(null); }} />
      <Button busy={busy} label={t("common.save")} onPress={submit} />
    </Sheet>
  );
}
