import { useEffect, useState } from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { startI18n } from "./src/i18n";
import Navigation from "./src/navigation";
import { NotificationProvider } from "./src/notifications";
import LoginScreen from "./src/screens/Login";
import { SessionProvider, useSession } from "./src/session";
import { ThemeProvider, useTheme } from "./src/theme";
import { Button, Loading, Notice, useDirection } from "./src/ui";
import Waking from "./src/components/Waking";

function Root() {
  const { colors, isDark } = useTheme();
  const { user, starting, unreachable, retry, logout } = useSession();
  const { t } = useTranslation();
  const direction = useDirection();
  return (
    <View style={{ flex: 1, direction, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {user ? (
        // a new person starts from the first screen
        <NotificationProvider><Navigation key={user.id} /></NotificationProvider>
      ) : starting ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 24 }}><Loading /><Waking waiting /></View>
      ) : unreachable ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
          <Notice tone="danger">{t("mobile.session_unreachable")}</Notice>
          <Button label={t("mobile.retry")} onPress={retry} />
          <Button variant="ghost" label={t("header.logout")} onPress={logout} />
        </View>
      ) : <LoginScreen />}
    </View>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  useEffect(() => { startI18n().finally(() => setReady(true)); }, []);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider><Root /></SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
