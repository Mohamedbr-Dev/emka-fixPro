import { useState } from "react";
import { View } from "react-native";
import { RouteProp, useRoute } from "@react-navigation/native";
import { CirclePlus, PackagePlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import AddPiece from "../components/AddPiece";
import { useLoad } from "../hooks";
import type { Routes } from "../navigation";
import { useUser } from "../session";
import { STOREKEEPERS, Store, StoredPiece } from "../types";
import { Badge, Button, Card, Chips, Field, IconButton, ListState, Notice, Row, Screen, SearchField, Sheet, T } from "../ui";

const LOW = 5;

function RequestSheet({ item, storeId, onClose, onSent }: { item: StoredPiece; storeId: number; onClose: () => void; onSent: () => void }) {
  const { t } = useTranslation();
  const [quantity, setQuantity] = useState("1");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const submit = async () => {
    const quantite = Number(quantity);
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > item.quantite) return setError(true);
    setBusy(true);
    setError(false);
    try {
      await api.post("/request-piece/", { piece: item.piece.id, stock: storeId, quantite, comment });
      onSent();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t("request_stock_piece_modal.title", { pieceName: item.piece.name })} onClose={onClose}>
      <Field
        label={t("request_stock_piece_modal.quantity")}
        hint={t("requests.available", { count: item.quantite })}
        error={error ? `${t("common.action_failed")} ${t("requests.available", { count: item.quantite })}` : null}
        value={quantity}
        onChangeText={(text) => { setQuantity(text); setError(false); }}
        keyboardType="number-pad"
      />
      <Field label={t("request_stock_piece_modal.comment")} value={comment} onChangeText={setComment} multiline style={{ minHeight: 90 }} />
      <Button busy={busy} label={t("requests.send")} onPress={submit} />
    </Sheet>
  );
}

export default function StoreScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useRoute<RouteProp<Routes, "Store">>().params;
  const user = useUser();
  const { data, failed, refreshing, refresh, reload } = useLoad(async () => {
    const [store, pieces] = await Promise.all([api.get<Store>(`/stocks/${id}/`), api.get<StoredPiece[]>(`/stockpieces/?stock=${id}`)]);
    return { store, pieces };
  });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [requested, setRequested] = useState<StoredPiece | null>(null);
  const [sent, setSent] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const needle = query.trim().toLowerCase();
  const visible = data?.pieces
    .filter((x) => (filter === "all" || x.quantite <= LOW) && (!needle || `${x.piece.name} ${x.piece.reference}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.piece.name.localeCompare(b.piece.name));
  const price = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <Screen
      title={data?.store.name ?? t("header.stock")}
      back
      refreshing={refreshing}
      onRefresh={refresh}
      action={STOREKEEPERS.includes(user.role) && data ? <IconButton icon={CirclePlus} label={t("add_stock_piece_modal.title")} onPress={() => { setAdded(false); setAdding(true); }} /> : undefined}
    >
      {added && <Notice tone="ok">{t("common.saved")}</Notice>}
      {sent && <Notice tone="ok">{t("requests.sent")}</Notice>}
      <SearchField value={query} onChange={setQuery} placeholder={t("piece_form.search")} />
      <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: t("mobile.all_day") }, { value: "low", label: t("piece_form.only_low") }]} />
      <ListState data={visible} failed={failed} empty={t("stock_piece_page.no_pieces")} onRetry={reload} />
      {visible?.map((x) => (
        <Card key={x.id}>
          <Row between style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <T variant="strong">{x.piece.name}</T>
              <T variant="small" muted>{x.piece.reference} · {price.format(x.piece.prxUnitaire)} DT</T>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <T variant="heading">{x.quantite}</T>
              {x.quantite === 0 ? <Badge tone="danger" label={t("piece_form.out")} /> : x.quantite <= LOW && <Badge tone="warn" label={t("piece_form.low")} />}
            </View>
          </Row>
          {user.role === "Technicien" && (
            <Row><Button small variant="secondary" icon={PackagePlus} disabled={x.quantite === 0} label={t("requests.ask")} onPress={() => { setSent(false); setRequested(x); }} /></Row>
          )}
        </Card>
      ))}
      {adding && data && (
        <AddPiece
          storeId={id}
          free={data.store.capacite_libre}
          total={data.store.capacite}
          categories={[...new Set(data.pieces.map((x) => x.piece.categorie))].sort()}
          onClose={() => setAdding(false)}
          onAdded={() => { setAdding(false); setAdded(true); reload(); }}
        />
      )}
      {requested && (
        <RequestSheet item={requested} storeId={id} onClose={() => setRequested(null)} onSent={() => { setRequested(null); setSent(true); }} />
      )}
    </Screen>
  );
}
