import { useEffect, useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import app from "../../app.json";
import api from "../client";
import ServerSheet from "../components/ServerSheet";
import { LANGUAGES, setLanguage } from "../i18n";
import { useSession } from "../session";
import { ThemeChoice, useTheme } from "../theme";
import { Card, Chips, Option, Screen, T } from "../ui";

const THEMES: { value: ThemeChoice; key: string }[] = [
  { value: "light", key: "settings.theme_options.light" },
  { value: "dark", key: "settings.theme_options.dark" },
  { value: "system", key: "settings.theme_options.system" },
];

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { choice, setChoice } = useTheme();
  const { logout } = useSession();
  const [server, setServer] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { api.server().then(setServer); }, []);

  return (
    <Screen title={t("settings.title")} back>
      <Card style={{ gap: 12 }}>
        <T variant="strong">{t("settings.theme")}</T>
        <Chips options={THEMES.map(({ value, key }) => ({ value, label: t(key) }))} value={choice} onChange={setChoice} />
      </Card>
      <Card style={{ gap: 12 }}>
        <T variant="strong">{t("settings.language")}</T>
        <Chips options={LANGUAGES} value={i18n.language} onChange={setLanguage} />
      </Card>
      <Option label={t("mobile.server")} detail={server} onPress={() => setEditing(true)} />
      <View><T variant="small" muted style={{ textAlign: "center" }}>Emka FixPro · {t("mobile.version")} {app.expo.version}</T></View>
      {/* the session belongs to the old server */}
      {editing && <ServerSheet onClose={() => setEditing(false)} onSaved={logout} />}
    </Screen>
  );
}
