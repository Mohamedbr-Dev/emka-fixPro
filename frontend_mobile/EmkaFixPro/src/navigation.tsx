import { NavigationContainer } from "@react-navigation/native";
import { BottomTabBarProps, createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, House, LucideIcon, Menu, Package, TriangleAlert } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import HomeScreen from "./screens/Home";
import MachineScreen from "./screens/Machine";
import MachinesScreen from "./screens/Machines";
import MoreScreen from "./screens/More";
import NotificationsScreen from "./screens/Notifications";
import ProblemScreen from "./screens/Problem";
import ProfileScreen from "./screens/Profile";
import ProblemsScreen from "./screens/Problems";
import ReportProblemScreen from "./screens/ReportProblem";
import ReportsScreen from "./screens/Reports";
import RequestScreen from "./screens/Request";
import SettingsScreen from "./screens/Settings";
import StockScreen from "./screens/Stock";
import StoreScreen from "./screens/Store";
import TasksScreen from "./screens/Tasks";
import UsersScreen from "./screens/Users";
import { useUser } from "./session";
import { useTheme } from "./theme";
import { useDirection } from "./ui";

export type Routes = {
  Tabs: undefined;
  Problem: { id: number };
  ReportProblem: { machineId?: number } | undefined;
  Machines: undefined;
  Machine: { id: number };
  Store: { id: number };
  Request: { id: number };
  Reports: undefined;
  Notifications: undefined;
  Settings: undefined;
  Users: undefined;
  Profile: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends Routes {}
  }
}

const Stack = createNativeStackNavigator<Routes>();
const Tabs = createBottomTabNavigator();

const TABS: { name: string; label: string; icon: LucideIcon; screen: React.ComponentType; roles?: string[] }[] = [
  { name: "Home", label: "mobile.home", icon: House, screen: HomeScreen },
  { name: "Problems", label: "header.problem_list", icon: TriangleAlert, screen: ProblemsScreen },
  { name: "Tasks", label: "header.maintenance", icon: CalendarDays, screen: TasksScreen, roles: ["Admin", "Responsable", "Technicien", "Operateur"] },
  { name: "Stock", label: "header.stock", icon: Package, screen: StockScreen, roles: ["Admin", "Responsable", "Technicien", "Magasinier"] },
  { name: "More", label: "mobile.more", icon: Menu, screen: MoreScreen },
];

// Follows the language's direction, unlike the native one.
function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: "row", paddingBottom: insets.bottom, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border }}>
      {state.routes.map((route, index) => {
        const tab = TABS.find((x) => x.name === route.name)!;
        const on = state.index === index;
        const ink = on ? colors.accentText : colors.muted;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(tab.label)}
            onPress={() => navigation.navigate(route.name)}
            style={{ flex: 1, alignItems: "center", gap: 2, paddingTop: 8, paddingBottom: 6 }}
          >
            <View style={{ paddingHorizontal: 16, paddingVertical: 3, borderRadius: 999, backgroundColor: on ? colors.accentSoft : "transparent" }}>
              <tab.icon size={22} color={ink} strokeWidth={on ? 2.4 : 2} />
            </View>
            <Text numberOfLines={1} style={{ color: ink, fontSize: 12, fontWeight: on ? "700" : "500" }}>{t(tab.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TabScreens() {
  const { role } = useUser();
  return (
    <Tabs.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      {TABS.filter((x) => !x.roles || x.roles.includes(role)).map((x) => <Tabs.Screen key={x.name} name={x.name} component={x.screen} />)}
    </Tabs.Navigator>
  );
}

export default function Navigation() {
  const { colors } = useTheme();
  const rtl = useDirection() === "rtl";
  return (
    <NavigationContainer documentTitle={{ enabled: false }}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: rtl ? "slide_from_left" : "slide_from_right",
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="Tabs" component={TabScreens} />
        <Stack.Screen name="Problem" component={ProblemScreen} />
        <Stack.Screen name="ReportProblem" component={ReportProblemScreen} />
        <Stack.Screen name="Machines" component={MachinesScreen} />
        <Stack.Screen name="Machine" component={MachineScreen} />
        <Stack.Screen name="Store" component={StoreScreen} />
        <Stack.Screen name="Request" component={RequestScreen} />
        <Stack.Screen name="Reports" component={ReportsScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Users" component={UsersScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
