import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { DashboardColors } from "@/constants/dashboardColors";

/**
 * Each screen's crash guard (expo-router's per-route ErrorBoundary export): one bad piece of
 * data -- like MetaApi's empty price bar at the 2026-11-01 Sunday open, which crash-looped the
 * whole app -- now shows this screen with a retry instead of closing the app. The other tabs
 * keep working.
 */
export function ScreenErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Something went wrong on this screen</Text>
      <Text style={styles.body}>Your trades are safe — this is only the app&apos;s display. Tap to try again.</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={styles.button}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
      <Text style={styles.detail} numberOfLines={3}>
        {error.message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: DashboardColors.background },
  title: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary, textAlign: "center" },
  body: { fontSize: 14, color: DashboardColors.textSecondary, textAlign: "center" },
  button: { borderRadius: 10, borderWidth: 1, borderColor: "rgba(14,165,233,0.45)", backgroundColor: "rgba(14,165,233,0.12)", paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { fontSize: 15, fontWeight: "700", color: "#bae6fd" },
  detail: { fontSize: 11, color: DashboardColors.textMuted, textAlign: "center" },
});
