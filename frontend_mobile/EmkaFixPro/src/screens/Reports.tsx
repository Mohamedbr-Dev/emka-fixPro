import { useState } from "react";
import { Share } from "react-native";
import * as Print from "expo-print";
import { CirclePlus, Printer, Share2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import { useLoad } from "../hooks";
import { reportHtml } from "../reportHtml";
import { useUser } from "../session";
import { MANAGERS, Report, personName } from "../types";
import { Button, Card, Field, IconButton, ListState, Notice, Row, Screen, Sheet, T } from "../ui";

export default function ReportsScreen() {
  const { t, i18n } = useTranslation();
  const user = useUser();
  const { data, failed, refreshing, refresh, reload } = useLoad(() => api.get<Report[]>("/rapports/"));
  const [openId, setOpenId] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [type, setType] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);

  // a date without time: keep it in UTC or it may shift by a day
  const dateOf = (r: Report) => new Date(r.date_creation).toLocaleDateString(i18n.language, { dateStyle: "long", timeZone: "UTC" });
  const authorOf = (r: Report) => (r.auteur ? personName(r.auteur) : t("rapport_list.unknown_author"));
  const print = (r: Report) =>
    Print.printAsync({ html: reportHtml(r, { author: authorOf(r), date: dateOf(r), rtl: i18n.language === "ar" }) }).catch(() => {}); // closed without printing
  const share = (r: Report) =>
    Share.share({ title: r.type ?? "", message: [r.type, `${dateOf(r)} · ${authorOf(r)}`, "", r.contenu].filter((x) => x !== null).join("\n") });

  const submit = async () => {
    if (!text.trim()) return setError(true);
    setBusy(true);
    setError(false);
    try {
      await api.post("/rapports/", { type: type.trim(), contenu: text.trim() });
      setWriting(false);
      setType("");
      setText("");
      setSaved(true);
      reload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t(MANAGERS.includes(user.role) ? "rapport_list.title_all" : "rapport_list.title_mine")}
      back
      refreshing={refreshing}
      onRefresh={refresh}
      action={<IconButton icon={CirclePlus} label={t("rapport_list.new")} onPress={() => { setSaved(false); setWriting(true); }} />}
    >
      {saved && <Notice tone="ok">{t("rapport_form.success")}</Notice>}
      <ListState data={data} failed={failed} empty={t("rapport_list.empty")} onRetry={reload} />
      {data?.map((r) => (
        <Card key={r.id} onPress={() => setOpenId(openId === r.id ? null : r.id)}>
          <T variant="strong">{r.type || t("rapport_list.no_type")}</T>
          <T variant="small" muted>
            {dateOf(r)} · {authorOf(r)}
          </T>
          <T lines={openId === r.id ? undefined : 2}>{r.contenu}</T>
          {openId === r.id && (
            <Row wrap>
              <Button small variant="secondary" icon={Printer} label={t("rapport_list.print")} onPress={() => print(r)} />
              <Button small variant="secondary" icon={Share2} label={t("mobile.share")} onPress={() => share(r)} />
            </Row>
          )}
        </Card>
      ))}
      {writing && (
        <Sheet title={t("rapport_list.new")} onClose={() => setWriting(false)}>
          {error && <Notice tone="danger">{t("rapport_form.error")}</Notice>}
          <Field label={t("rapport_form.type")} value={type} onChangeText={setType} placeholder={t("rapport_form.type_placeholder")} maxLength={255} />
          <Field label={t("rapport_form.content")} value={text} onChangeText={setText} placeholder={t("rapport_form.description_placeholder")} multiline />
          <Button busy={busy} label={t("rapport_form.send")} onPress={submit} />
        </Sheet>
      )}
    </Screen>
  );
}
