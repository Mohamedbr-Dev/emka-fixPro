import { useState } from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { CirclePlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import api from "../client";
import AddMachine from "../components/AddMachine";
import { useUser } from "../session";
import { useLoad } from "../hooks";
import { MACHINE, Status, machineIcon } from "../status";
import { useTheme } from "../theme";
import { MANAGERS, Machine } from "../types";
import { Card, Chips, IconButton, ListState, Notice, Row, Screen, SearchField, T } from "../ui";

export default function MachinesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { data, failed, refreshing, refresh, reload } = useLoad(() => api.get<Machine[]>("/machines/"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const canAdd = MANAGERS.includes(useUser().role);

  const needle = query.trim().toLowerCase();
  const visible = data?.filter((m) => (!status || m.statut === status) && (!needle || `${m.nom} ${m.type}`.toLowerCase().includes(needle)));

  return (
    <Screen
      title={t("header.machine")}
      back
      refreshing={refreshing}
      onRefresh={refresh}
      action={canAdd ? <IconButton icon={CirclePlus} label={t("machine.addMachine")} onPress={() => { setAdded(false); setAdding(true); }} /> : undefined}
    >
      {added && <Notice tone="ok">{t("machine.addedSuccessfully")}</Notice>}
      <SearchField value={query} onChange={setQuery} placeholder={t("machine.search")} />
      <Chips
        value={status}
        onChange={setStatus}
        options={[{ value: "", label: t("common.all") }, ...Object.entries(MACHINE).map(([value, { key }]) => ({ value, label: t(key) }))]}
      />
      <ListState data={visible} failed={failed} empty={t("machine.no_machines")} onRetry={reload} />
      {visible?.map((m) => {
        const Icon = machineIcon(m.type);
        return (
          <Card key={m.id} onPress={() => navigation.navigate("Machine", { id: m.id })}>
            <Row gap={14}>
              <View style={{ width: 46, height: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 }}>
                <Icon size={24} color={colors.muted} strokeWidth={1.6} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T variant="strong">{m.nom}</T>
                <Row wrap gap={8}><Status of={MACHINE} value={m.statut} /><T variant="small" muted>{m.type}</T></Row>
              </View>
            </Row>
          </Card>
        );
      })}
      {adding && (
        <AddMachine
          types={[...new Set(data?.map((m) => m.type))].sort()}
          onClose={() => setAdding(false)}
          onAdded={() => { setAdding(false); setAdded(true); reload(); }}
        />
      )}
    </Screen>
  );
}
