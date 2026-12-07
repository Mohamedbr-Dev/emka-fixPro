import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../client";
import { Button, Chips, Field, Row, Sheet, T } from "../ui";
import FormError from "./FormError";

export default function AddPiece({ storeId, free, total, categories, onClose, onAdded }: {
  storeId: number;
  free: number;
  total: number;
  categories: string[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState({ name: "", reference: "", categorie: "", prxUnitaire: "", quantite: "" });
  const [condition, setCondition] = useState("New");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const field = (name: keyof typeof values) => ({
    value: values[name],
    onChangeText: (text: string) => { setValues({ ...values, [name]: text }); setError(null); },
  });

  const submit = async () => {
    const price = Number(values.prxUnitaire.replace(",", "."));
    const quantity = Number(values.quantite);
    if (!values.name.trim() || !values.reference.trim() || !values.categorie.trim() || !(price > 0)
        || !Number.isInteger(quantity) || quantity < 1) {
      return setError(new Error());
    }
    setBusy(true);
    try {
      await api.post("/pieces/", {
        name: values.name.trim(), reference: values.reference.trim(), categorie: values.categorie.trim(),
        prxUnitaire: price, quantite: quantity, condition, stock_id: storeId,
      });
      onAdded();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("add_stock_piece_modal.title")} onClose={onClose}>
      <FormError error={error} />
      <Field label={t("add_stock_piece_modal.name")} {...field("name")} maxLength={255} />
      <Field label={t("add_stock_piece_modal.reference")} {...field("reference")} maxLength={255} autoCapitalize="characters" />
      <Field label={t("add_stock_piece_modal.category")} {...field("categorie")} maxLength={255} />
      {categories.length > 0 && (
        <Chips options={categories.map((x) => ({ value: x, label: x }))} value={values.categorie} onChange={(x) => setValues({ ...values, categorie: x })} />
      )}
      <Row gap={12} style={{ alignItems: "flex-start" }}>
        <Field label={`${t("add_stock_piece_modal.unit_price")} (DT)`} {...field("prxUnitaire")} keyboardType="decimal-pad" style={{ minWidth: 120 }} />
        <Field label={t("add_stock_piece_modal.quantity")} hint={t("stock.free", { free, total })} {...field("quantite")} keyboardType="number-pad" style={{ minWidth: 120 }} />
      </Row>
      <T variant="strong">{t("stock_piece_page.condition")}</T>
      <Chips options={[{ value: "New", label: t("piece_form.new") }, { value: "Used", label: t("piece_form.used") }]} value={condition} onChange={setCondition} />
      <Button busy={busy} label={t("common.save")} onPress={submit} />
    </Sheet>
  );
}
