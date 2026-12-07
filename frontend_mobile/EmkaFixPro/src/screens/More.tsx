import { useState } from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Bell, ChevronLeft, ChevronRight, Cog, FileText, LogOut, Settings, UserCog, UsersRound } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import DemoRoles, { useDemoRoles } from "../components/DemoRoles";
import { useNotifications } from "../notifications";
import { useSession, useUser } from "../session";
import { ROLE } from "../status";
import { useTheme } from "../theme";
import { personName } from "../types";
import { Avatar, Badge, Card, Notice, Option, Row, Screen, Section, Sheet, T, useDirection } from "../ui";

export default function MoreScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const user = useUser();
  const { logout } = useSession();
  const { unread } = useNotifications();
  const navigation = useNavigation();
  const { roles } = useDemoRoles();
  const [switching, setSwitching] = useState(false);
  const Chevron = useDirection() === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <Screen title={t("mobile.more")}>
      <Card onPress={() => navigation.navigate("Profile")}>
        <Row gap={14}>
          <Avatar person={user} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading" lines={1}>{personName(user)}</T>
            <Badge tone="info" label={ROLE[user.role] ? t(ROLE[user.role]) : user.role} />
            <T variant="small" muted lines={1}>{user.email}</T>
          </View>
          <Chevron size={20} color={colors.muted} />
        </Row>
      </Card>
      {user.demo && <Notice tone="info">{t("demo.banner")}</Notice>}
      {user.demo && roles.length > 1 && <Option icon={UsersRound} label={t("demo.change_role")} onPress={() => setSwitching(true)} chevron />}

      <Section>{t("mobile.workspace")}</Section>
      <Option icon={Cog} label={t("header.machine")} onPress={() => navigation.navigate("Machines")} chevron />
      <Option icon={FileText} label={t("header.rapport")} onPress={() => navigation.navigate("Reports")} chevron />
      <Option icon={Bell} label={t("header.notifications_title")} count={unread} onPress={() => navigation.navigate("Notifications")} chevron />
      {user.role === "Admin" && <Option icon={UserCog} label={t("header.users")} onPress={() => navigation.navigate("Users")} chevron />}

      <Section>{t("mobile.account")}</Section>
      <Option icon={Settings} label={t("header.setting")} onPress={() => navigation.navigate("Settings")} chevron />
      <Option icon={LogOut} label={t("header.logout")} onPress={logout} />
      {switching && (
        <Sheet title={t("demo.change_role")} onClose={() => setSwitching(false)}>
          <DemoRoles roles={roles} />
        </Sheet>
      )}
    </Screen>
  );
}
