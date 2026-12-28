import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LocaleProvider } from "./src/i18n/LocaleContext";
import { RootNavigator } from "./src/navigation/RootNavigator";

export default function App() {
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
