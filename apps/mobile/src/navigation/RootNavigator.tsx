import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { useLocale } from "../i18n/LocaleContext";
import { mobileTheme } from "../theme";
import {
  DashboardScreen,
  MessagesScreen,
  ProfileScreen,
  ReportScreen,
  SearchScreen,
} from "../screens/CoreScreens";

const Tab = createBottomTabNavigator();
const { colors } = mobileTheme;

export function RootNavigator() {
  const { t } = useLocale();
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy[900] },
          headerTintColor: colors.text.inverse,
          tabBarActiveTintColor: colors.electric[600],
          tabBarInactiveTintColor: colors.text.muted,
        }}
      >
        <Tab.Screen name="Home" component={DashboardScreen} options={{ title: t("nav.dashboard") }} />
        <Tab.Screen name="Search" component={SearchScreen} options={{ title: t("nav.discover") }} />
        <Tab.Screen name="Report" component={ReportScreen} options={{ title: t("nav.report") }} />
        <Tab.Screen name="Messages" component={MessagesScreen} options={{ title: "Messages" }} />
        <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t("nav.account") }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
