"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { ArrowLeft, CirclePlus, Package, PackagePlus, Pencil, Trash2 } from "lucide-react";
import { STOCK_MANAGERS } from "@/app/components/PieceRequestModal";
import {
  Alert, Badge, Button, ConfirmModal, EmptyState, Field, IconButton, ImagePicker, Modal, PageHeader, SearchInput,
  Skeleton, buttonClass, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import stockService, { Stock, StockPiece } from "@/app/services/stockService";
import styles from "@/app/styles/stock.module.css";
import apiError from "@/app/utils/apiError";

const LOW = 5;
const SORTS: Record<string, (a: StockPiece, b: StockPiece) => number> = {
  name: (a, b) => a.piece.name.localeCompare(b.piece.name),
  quantity_asc: (a, b) => a.quantite - b.quantite,
  quantity_desc: (a, b) => b.quantite - a.quantite,
  price_asc: (a, b) => a.piece.prxUnitaire - b.piece.prxUnitaire,
  price_desc: (a, b) => b.piece.prxUnitaire - a.piece.prxUnitaire,
};

function PieceForm({ item, stock, categories, onSaved, onClose }: {
  item: StockPiece | null;
  stock: Stock;
  categories: string[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: string } | null>(null);
  const fieldError = (name: string) => (error?.field === name ? t(`piece_form.error_${name}`) : null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!item) data.append("stock_id", String(stock.id));
    photos.forEach((file) => data.append("images", file, file.name));
    setBusy(true);
    setError(null);
    try {
      await (item ? stockService.updatePiece(item.piece.id, data) : stockService.createPiece(data));
      onSaved();
      onClose();
    } catch (err) {
      setError(apiError(err) ?? { field: "form" });
      setBusy(false);
    }
  };

  return (
    <Modal title={t(item ? "edit_stock_piece_modal.title" : "add_stock_piece_modal.title")} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {error && !["reference", "quantite"].includes(error.field) && <Alert tone="danger">{t("common.action_failed")}</Alert>}
        <div className={ui.row}>
          <Field label={t("add_stock_piece_modal.name")}><input name="name" required maxLength={255} defaultValue={item?.piece.name} /></Field>
          <Field label={t("add_stock_piece_modal.reference")} error={fieldError("reference")}>
            <input name="reference" required maxLength={255} defaultValue={item?.piece.reference} />
          </Field>
          <Field label={t("add_stock_piece_modal.category")}>
            <input name="categorie" required maxLength={255} list="piece-categories" defaultValue={item?.piece.categorie} />
          </Field>
          <Field label={t("stock_piece_page.condition")}>
            <select name="condition" defaultValue={item?.piece.condition ?? "New"}>
              <option value="New">{t("piece_form.new")}</option>
              <option value="Used">{t("piece_form.used")}</option>
            </select>
          </Field>
          <Field label={`${t("add_stock_piece_modal.unit_price")} (DT)`}>
            <input name="prxUnitaire" type="number" required min="0.01" step="0.01" defaultValue={item?.piece.prxUnitaire} />
          </Field>
          <Field label={t("add_stock_piece_modal.quantity")} error={fieldError("quantite")}>
            <input name="quantite" type="number" required min={item ? 0 : 1} defaultValue={item?.piece.quantite} />
          </Field>
        </div>
        <datalist id="piece-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <ImagePicker files={photos} onChange={setPhotos} />
        <p className={ui.hint}>{t("add_stock_piece_modal.image_note")}</p>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RequestForm({ item, stock, onSent, onClose }: { item: StockPiece; stock: Stock; onSent: () => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  const [quantity, setQuantity] = useState(1);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await stockService.requestPiece({ piece: item.piece.id, stock: stock.id, quantite: quantity, comment });
      onSent();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={t("request_stock_piece_modal.title", { pieceName: item.piece.name })} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("common.action_failed")}</Alert>}
        <Field label={t("request_stock_piece_modal.quantity")} hint={t("requests.available", { count: item.quantite })}>
          <input type="number" required min={1} max={item.quantite} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
        </Field>
        <Field label={t("request_stock_piece_modal.comment")}>
          <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("request_stock_piece_modal.comment_placeholder")} />
        </Field>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("requests.send")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Picture({ item }: { item: StockPiece }) {
  const [broken, setBroken] = useState(false);
  const image = item.piece.image_list[0]?.image;
  return (
    <span className={styles.picture}>
      {image && !broken ? <img src={image} alt="" onError={() => setBroken(true)} /> : <Package size={20} strokeWidth={1.5} aria-hidden />}
    </span>
  );
}

export default function PiecesPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const stockId = useSearchParams().get("stock") ?? "";
  const canManage = STOCK_MANAGERS.includes(user?.role ?? "");
  const canRequest = user?.role === "Technicien";

  const [stock, setStock] = useState<Stock | null>(null);
  const [items, setItems] = useState<StockPiece[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [sort, setSort] = useState("name");
  const [editing, setEditing] = useState<StockPiece | "new" | null>(null);
  const [deleting, setDeleting] = useState<StockPiece | null>(null);
  const [requesting, setRequesting] = useState<StockPiece | null>(null);

  const load = useCallback(() => {
    if (!stockId) return setFailed(true);
    Promise.all([stockService.list(), stockService.pieces(stockId)]).then(([stocks, pieces]) => {
      const found = stocks.find((s) => String(s.id) === stockId) ?? null;
      setStock(found);
      setItems(pieces);
      setFailed(!found);
    }, () => setFailed(true));
  }, [stockId]);
  useEffect(load, [load]);

  const categories = useMemo(() => [...new Set(items?.map((x) => x.piece.categorie))].sort(), [items]);
  const needle = query.trim().toLowerCase();
  const visible = items
    ?.filter((x) =>
      (!category || x.piece.categorie === category) && (!onlyLow || x.quantite <= LOW) &&
      (!needle || `${x.piece.name} ${x.piece.reference}`.toLowerCase().includes(needle)))
    .sort(SORTS[sort]);
  const price = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <>
      <Link href="/pages/stock" className={`${buttonClass("ghost", true)} ${styles.back}`}><ArrowLeft size={16} aria-hidden /> {t("header.stock")}</Link>
      <PageHeader
        title={stock?.name ?? t("header.stock")}
        subtitle={stock ? `${stock.content} · ${t("stock.free", { free: stock.capacite_libre, total: stock.capacite })}` : undefined}
      >
        {canManage && stock && <Button onClick={() => setEditing("new")}><CirclePlus size={18} aria-hidden /> {t("add_stock_piece_modal.title")}</Button>}
      </PageHeader>

      {failed && <Alert tone="danger">{t("stock_piece_page.error_fetch")}</Alert>}
      {!items && !failed && <Skeleton height={320} />}
      {items && !failed && (
        <div className={ui.toolbar}>
          <SearchInput value={query} onChange={setQuery} placeholder={t("piece_form.search")} />
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("stock_piece_page.filter_category")}>
            <option value="">{t("piece_form.all_categories")}</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t("stock_piece_page.sort_by")}>
            <option value="name">{t("piece_form.sort_name")}</option>
            {["quantity_asc", "quantity_desc", "price_asc", "price_desc"].map((x) => <option key={x} value={x}>{t(`stock_piece_page.sort_${x}`)}</option>)}
          </select>
          <button type="button" className={ui.chip} aria-pressed={onlyLow} onClick={() => setOnlyLow(!onlyLow)}>{t("piece_form.only_low")}</button>
        </div>
      )}
      {visible?.length === 0 && !failed && <EmptyState icon={<Package size={40} strokeWidth={1.5} />} title={t("stock_piece_page.no_pieces")} />}

      {visible && visible.length > 0 && (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>{t("add_stock_piece_modal.name")}</th>
                <th>{t("stock_piece_page.category")}</th>
                <th>{t("stock_piece_page.condition")}</th>
                <th>{t("stock_piece_page.unit_price")}</th>
                <th>{t("stock_piece_page.quantity")}</th>
                <th><span className="sr-only">{t("stock.actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((x) => (
                <tr key={x.id}>
                  <td>
                    <div className={ui.person}>
                      <Picture item={x} />
                      <div><strong>{x.piece.name}</strong><span className={ui.sub}>{x.piece.reference}</span></div>
                    </div>
                  </td>
                  <td data-label={t("stock_piece_page.category")}>{x.piece.categorie}</td>
                  <td data-label={t("stock_piece_page.condition")}>{t(x.piece.condition === "Used" ? "piece_form.used" : "piece_form.new")}</td>
                  <td data-label={t("stock_piece_page.unit_price")} className={ui.num}>{price.format(x.piece.prxUnitaire)} DT</td>
                  <td data-label={t("stock_piece_page.quantity")}>
                    <span className={styles.quantity}>
                      <b className={ui.num}>{x.quantite}</b>
                      {x.quantite === 0 ? <Badge tone="danger">{t("piece_form.out")}</Badge> : x.quantite <= LOW && <Badge tone="warn">{t("piece_form.low")}</Badge>}
                    </span>
                  </td>
                  <td>
                    <div className={ui.cellActions}>
                      {canRequest && (
                        <Button variant="secondary" small disabled={x.quantite === 0} onClick={() => setRequesting(x)}>
                          <PackagePlus size={16} aria-hidden /> {t("requests.ask")}
                        </Button>
                      )}
                      {canManage && (
                        <>
                          <IconButton label={t("edit_stock_piece_modal.title")} onClick={() => setEditing(x)}><Pencil size={17} /></IconButton>
                          <IconButton label={t("machine.delete")} danger onClick={() => setDeleting(x)}><Trash2 size={17} /></IconButton>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && stock && (
        <PieceForm
          item={editing === "new" ? null : editing}
          stock={stock}
          categories={categories}
          onSaved={() => { load(); toast(t("common.saved")); }}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmModal
          title={t("piece_form.delete")}
          message={t("piece_form.delete_warning", { name: deleting.piece.name })}
          confirmLabel={t("machine.delete")}
          onConfirm={async () => { await stockService.removePiece(deleting.piece.id); load(); toast(t("common.deleted")); }}
          onClose={() => setDeleting(null)}
        />
      )}
      {requesting && stock && (
        <RequestForm item={requesting} stock={stock} onSent={() => toast(t("requests.sent"))} onClose={() => setRequesting(null)} />
      )}
    </>
  );
}
