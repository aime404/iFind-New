import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { mobileTheme } from "../../theme";

const { colors, spacing, radii } = mobileTheme;

export function MobileCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function MobileButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === "primary" ? styles.btnPrimary : styles.btnSecondary,
        pressed && { opacity: 0.85 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={variant === "primary" ? styles.btnPrimaryText : styles.btnSecondaryText}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MobileStatusBadge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

export function MobileLoadingState({ message }: { message: string }) {
  return (
    <View style={styles.stateRow}>
      <ActivityIndicator color={colors.electric[600]} />
      <Text style={styles.mutedText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    padding: spacing.base,
    marginBottom: spacing.md,
  },
  button: {
    minHeight: 44,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.base,
  },
  btnPrimary: { backgroundColor: colors.electric[600] },
  btnSecondary: {
    backgroundColor: colors.surface.white,
    borderWidth: 1,
    borderColor: colors.border.strong,
  },
  btnPrimaryText: { color: colors.text.inverse, fontWeight: "600", fontSize: 14 },
  btnSecondaryText: { color: colors.text.primary, fontWeight: "600", fontSize: 14 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.surface.tint,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  badgeText: { color: colors.electric[700], fontSize: 12, fontWeight: "600" },
  stateRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  mutedText: { color: colors.text.muted, fontSize: 13 },
});
