import { useNavigation } from "@react-navigation/native";
import { Bell } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useNotifications } from "../notifications";
import { IconButton } from "../ui";

export default function BellButton() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { unread } = useNotifications();
  return <IconButton icon={Bell} badge={unread} label={t("header.notifications_title")} onPress={() => navigation.navigate("Notifications")} />;
}
