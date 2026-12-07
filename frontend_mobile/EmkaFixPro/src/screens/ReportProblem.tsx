import { useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { Camera, Images, Send, X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import type { ApiError } from "../api";
import api from "../client";
import AIAnalysis from "../components/AIAnalysis";
import { useProblem } from "../hooks";
import type { Routes } from "../navigation";
import { MAX_PHOTOS, appendPhotos } from "../photos";
import { useUser } from "../session";
import { MACHINE, machineIcon } from "../status";
import { useTheme } from "../theme";
import { Machine, Problem, personName } from "../types";
import { Button, Field, ListState, Notice, Option, Row, Screen, SearchField, Sheet, T } from "../ui";

export default function ReportProblemScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const user = useUser();
  const navigation = useNavigation();
  const wanted = useRoute<RouteProp<Routes, "ReportProblem">>().params?.machineId;

  const [machines, setMachines] = useState<Machine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [machine, setMachine] = useState<Machine | null>(null);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportedId, setReportedId] = useState<number | null>(null);
  const { problem, reload } = useProblem(reportedId);

  const load = () => {
    api.get<Machine[]>("/machines/").then((list) => {
      setMachines(list);
      setFailed(false);
      if (wanted) setMachine(list.find((m) => m.id === wanted) ?? null);
    }, () => setFailed(true));
  };
  useEffect(load, [wanted]);

  const add = async (from: "camera" | "gallery") => {
    setError(null);
    if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError(t("mobile.camera_refused"));
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6 };
    const result = from === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length });
    if (!result.canceled) setPhotos((old) => [...old, ...result.assets].slice(0, MAX_PHOTOS));
  };

  const submit = async () => {
    if (!machine) return setError(t("operator_form.select_machine_placeholder"));
    if (!description.trim()) return setError(t("operator_form.description_required"));
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("machine_id", String(machine.id));
      form.append("description", description.trim());
      form.append("language", i18n.language);
      await appendPhotos(form, photos);
      const created = await api.post<Problem>("/problemes/", form);
      // The report is saved: telling the technicians must neither delay nor fail it.
      api.post("/notifications/", {
        message: `${personName(user)} : ${created.machine.nom} - ${created.description}`, probleme_id: created.id,
      }).catch(() => {});
      setReportedId(created.id);
    } catch (err) {
      setError(t((err as ApiError).status === 429 ? "demo.too_many" : "operator_form.submit_error"));
    } finally {
      setBusy(false);
    }
  };

  if (reportedId !== null) {
    return (
      <Screen title={t("header.report_problem")} back>
        <Notice tone="ok">{t("operator_form.report_saved", { id: reportedId })}</Notice>
        {problem && <AIAnalysis problem={problem} onStart={() => api.post(`/problemes/${reportedId}/analyze/`, { language: i18n.language }).catch(() => {}).then(reload)} />}
        {problem?.ai_status === "pending" && <T variant="small" muted>{t("ai.may_leave")}</T>}
        <Button variant="secondary" label={t("mobile.see_problem")} onPress={() => navigation.navigate("Problem", { id: reportedId })} />
        <Button
          variant="ghost"
          label={t("mobile.new_report")}
          onPress={() => { setReportedId(null); setDescription(""); setPhotos([]); setMachine(null); }}
        />
      </Screen>
    );
  }

  const needle = query.trim().toLowerCase();
  return (
    <Screen title={t("header.report_problem")} back footer={<Button icon={Send} busy={busy} label={t("operator_form.submit_report")} onPress={submit} />}>
      {error && <Notice tone="danger">{error}</Notice>}
      <View style={{ gap: 6 }}>
        <T variant="strong">{t("problem_list.machine")}</T>
        <Option
          icon={machine ? machineIcon(machine.type) : undefined}
          label={machine?.nom ?? t("operator_form.select_machine_placeholder")}
          detail={machine?.type}
          selected={Boolean(machine)}
          onPress={() => setChoosing(true)}
        />
      </View>
      <Field
        label={t("operator_form.description_label")}
        hint={t("operator_form.description_hint")}
        value={description}
        onChangeText={(text) => { setDescription(text); setError(null); }}
        placeholder={t("operator_form.description_placeholder")}
        multiline
      />
      <View style={{ gap: 8 }}>
        <T variant="strong">{t("operator_form.attach_file")}</T>
        {!user.uploads ? <T variant="small" muted>{t(user.demo ? "demo.no_upload" : "mobile.no_photo")}</T> : (
          <>
            <Row wrap>
              <Button small variant="secondary" icon={Camera} label={t("mobile.camera")} disabled={photos.length >= MAX_PHOTOS} onPress={() => add("camera")} />
              <Button small variant="secondary" icon={Images} label={t("mobile.gallery")} disabled={photos.length >= MAX_PHOTOS} onPress={() => add("gallery")} />
            </Row>
            <Row wrap>
              {photos.map((photo, i) => (
                <View key={photo.uri}>
                  <Image source={{ uri: photo.uri }} style={{ width: 88, height: 88, borderRadius: 10, backgroundColor: colors.surface2 }} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("files.remove")}
                    hitSlop={8}
                    onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                    style={{ position: "absolute", top: 4, end: 4, padding: 4, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.7)" }}
                  >
                    <X size={16} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </Row>
          </>
        )}
      </View>

      {choosing && (
        <Sheet title={t("problem_list.machine")} onClose={() => setChoosing(false)}>
          {(machines?.length ?? 0) > 6 && <SearchField value={query} onChange={setQuery} placeholder={t("machine.search")} />}
          <ListState data={machines} failed={failed} empty={t("operator_form.no_machines")} onRetry={load} />
          {machines?.filter((m) => !needle || `${m.nom} ${m.type}`.toLowerCase().includes(needle)).map((m) => (
            <Option
              key={m.id}
              icon={machineIcon(m.type)}
              label={m.nom}
              detail={`${m.type} · ${MACHINE[m.statut] ? t(MACHINE[m.statut].key) : m.statut}`}
              selected={machine?.id === m.id}
              onPress={() => { setMachine(m); setChoosing(false); setError(null); }}
            />
          ))}
        </Sheet>
      )}
    </Screen>
  );
}
