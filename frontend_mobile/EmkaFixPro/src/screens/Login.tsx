import { useEffect, useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Eye, EyeOff, Play, Settings2, Sparkles } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import type { ApiError } from "../api";
import api, { DEFAULT_SERVER } from "../client";
import DemoRoles, { useDemoRoles } from "../components/DemoRoles";
import Logo from "../components/Logo";
import ServerSheet from "../components/ServerSheet";
import SignupScreen from "./Signup";
import Waking from "../components/Waking";
import { LANGUAGES, setLanguage } from "../i18n";
import { useSession } from "../session";
import { useTheme } from "../theme";
import { Button, Chips, Field, IconButton, Notice, Row, Sheet, T } from "../ui";

export default function LoginScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { login } = useSession();
  const [server, setServer] = useState(DEFAULT_SERVER);
  const { roles, waiting } = useDemoRoles(server);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"demo" | "server" | null>(null);
  const [signingUp, setSigningUp] = useState(false);
  const [registered, setRegistered] = useState(false);

  useEffect(() => { api.server().then(setServer); }, []);

  const submit = async () => {
    if (!email.trim() || !password) return setError(t("login.error"));
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      const status = (err as ApiError).status;
      setError(t(status === 429 ? "login.too_many" : [400, 401, 403].includes(status) ? "login.error" : "login.unreachable"));
      setBusy(false);
    }
  };

  const demoSheet = sheet === "demo" && (
    <Sheet title={t("demo.title")} onClose={() => setSheet(null)}>
      <T muted>{t("demo.text")}</T>
      <DemoRoles roles={roles} />
    </Sheet>
  );

  if (signingUp) {
    return (
      <>
        <SignupScreen
          onBack={() => setSigningUp(false)}
          onDone={() => { setSigningUp(false); setRegistered(true); setError(null); }}
          onDemo={() => setSheet("demo")}
        />
        {demoSheet}
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, gap: 16, padding: 24, paddingTop: 16 + insets.top, paddingBottom: 24 + insets.bottom }}
      >
        <Row between>
          <Chips options={LANGUAGES} value={i18n.language} onChange={setLanguage} />
          <IconButton icon={Settings2} label={t("mobile.server")} onPress={() => setSheet("server")} />
        </Row>
        <View style={{ flexGrow: 1, justifyContent: "center", gap: 16, maxWidth: 480, width: "100%", alignSelf: "center" }}>
          <View style={{ marginVertical: 20, alignSelf: "flex-start" }}><Logo width={170} color={colors.text} /></View>
          <View>
            <T variant="title">{t("login.title")}</T>
            <T muted>{t("login.subtitle")}</T>
          </View>
          {registered && !error && <Notice tone="ok">{t("login.registered")}</Notice>}
          {error && <Notice tone="danger">{error}</Notice>}
          {error === t("login.unreachable") && (
            <Button small variant="ghost" icon={Settings2} label={`${t("mobile.server")} : ${server}`} onPress={() => setSheet("server")} />
          )}
          {!error && <Waking waiting={waiting || busy} />}
          <Field label={t("login.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} />
          <View>
            <Field label={t("login.password")} value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none" autoComplete="password" onSubmitEditing={submit} style={{ paddingEnd: 52 }} />
            <IconButton
              icon={visible ? EyeOff : Eye}
              label={t(visible ? "login.hide_password" : "login.show_password")}
              onPress={() => setVisible(!visible)}
              style={{ position: "absolute", end: 2, bottom: 2 }}
            />
          </View>
          <Button label={t("login.submit")} busy={busy} onPress={submit} />
          <Row gap={6} style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <T muted>{t("login.no_account")}</T>
            <Button small variant="ghost" label={t("home.signup")} onPress={() => { setRegistered(false); setSigningUp(true); }} />
          </Row>
          {roles.length > 0 && (
            <>
              <Row gap={12} style={{ marginTop: 8 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                <T variant="small" muted>{t("login.or")}</T>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              </Row>
              {/* the way in for visitors */}
              <View style={{ gap: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSoft }}>
                <Row gap={8}>
                  <Sparkles size={18} color={colors.accentText} />
                  <T variant="strong" color={colors.accentText}>{t("demo.title")}</T>
                </Row>
                <T variant="small" muted>{t("demo.callout")}</T>
                <Button icon={Play} label={t("demo.start")} onPress={() => setSheet("demo")} />
              </View>
            </>
          )}
        </View>
      </ScrollView>
      {demoSheet}
      {sheet === "server" && <ServerSheet onClose={() => setSheet(null)} onSaved={async () => setServer(await api.server())} />}
    </KeyboardAvoidingView>
  );
}
