import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SUPPORTED_LOCALES } from "@ifind/shared";
import { useLocale } from "../i18n/LocaleContext";
import { mobileTheme } from "../theme";
import { MobileButton, MobileCard, MobileStatusBadge } from "../components/ui/MobilePrimitives";

const { colors, spacing } = mobileTheme;

export function DashboardScreen() {
  const { t } = useLocale();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <MobileStatusBadge label={t("app.institution")} />
        <Text style={styles.heading}>{t("nav.dashboard")}</Text>
        <Text style={styles.body}>{t("rule.noSms")}</Text>
      </MobileCard>
      <MobileCard>
        <Text style={styles.subheading}>{t("rule.matchAdvisory")}</Text>
      </MobileCard>
    </ScrollView>
  );
}

export function SearchScreen() {
  const { t } = useLocale();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>{t("nav.discover")}</Text>
        <Text style={styles.body}>{t("rule.publicRedaction")}</Text>
        <Text style={styles.muted}>{t("state.empty")}</Text>
      </MobileCard>
    </ScrollView>
  );
}

export function ReportScreen() {
  const { t } = useLocale();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>{t("nav.report")}</Text>
        <Text style={styles.body}>
          Expo Camera &amp; Gallery upload foundation ready (Milestones 5 implementation).
        </Text>
      </MobileCard>
    </ScrollView>
  );
}

export function MessagesScreen() {
  const { t } = useLocale();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>Messages</Text>
        <Text style={styles.body}>{t("state.empty")}</Text>
      </MobileCard>
    </ScrollView>
  );
}

export function ProfileScreen() {
  const { locale, setLocale, t } = useLocale();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>{t("nav.account")}</Text>
        <Text style={styles.body}>Active Language: {locale.toUpperCase()}</Text>
        <View style={styles.localeRow}>
          {SUPPORTED_LOCALES.map((loc) => (
            <View key={loc} style={{ flex: 1 }}>
              <MobileButton
                label={loc.toUpperCase()}
                variant={loc === locale ? "primary" : "secondary"}
                onPress={() => setLocale(loc)}
              />
            </View>
          ))}
        </View>
      </MobileCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface.soft },
  container: { padding: spacing.base },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text.primary, marginTop: spacing.sm },
  subheading: { fontSize: 14, fontWeight: "600", color: colors.text.primary },
  body: { fontSize: 14, color: colors.text.muted, marginTop: spacing.sm },
  muted: { fontSize: 13, color: colors.text.muted, marginTop: spacing.md },
  localeRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.base },
});
