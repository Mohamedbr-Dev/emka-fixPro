import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../client";
import { Button, Field, Sheet } from "../ui";
import FormError from "./FormError";

export default function AddStore({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [capacity, setCapacity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async () => {
    const capacite = Number(capacity);
    if (!name.trim() || !content.trim() || !Number.isInteger(capacite) || capacite < 1) return setError(new Error());
    setBusy(true);
    setError(null);
    try {
      await api.post("/stocks/", { name: name.trim(), content: content.trim(), capacite });
      onAdded();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("add_store_modal.title")} onClose={onClose}>
      <FormError error={error} />
      <Field label={t("add_store_modal.store_name")} value={name} onChangeText={(v) => { setName(v); setError(null); }} maxLength={255} />
      <Field label={t("add_store_modal.store_content")} value={content} onChangeText={(v) => { setContent(v); setError(null); }} maxLength={255} />
      <Field label={t("stock.capacity")} value={capacity} onChangeText={(v) => { setCapacity(v); setError(null); }} keyboardType="number-pad" />
      <Button busy={busy} label={t("common.save")} onPress={submit} />
    </Sheet>
  );
}
