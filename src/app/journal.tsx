import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DashboardColors } from "@/constants/dashboardColors";
import { JournalPanel } from "@/components/dashboard/JournalPanel";
import { CalendarPanel } from "@/components/dashboard/CalendarPanel";
import { useSettings } from "@/lib/api/SettingsContext";

export default function JournalScreen() {
  const { isConfigured, loaded } = useSettings();
  const [view, setView] = useState<"journal" | "calendar">("journal");

  if (!loaded) return null;

  if (!isConfigured) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>Not connected yet</Text>
          <Text style={styles.emptyBody}>Set the dashboard server URL and password in Settings to see your trade journal.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.viewSwitch}>
        {(["journal", "calendar"] as const).map((key) => (
          <Pressable key={key} onPress={() => setView(key)} style={[styles.viewTab, view === key && styles.viewTabOn]} accessibilityRole="button">
            <Text style={[styles.viewTabText, view === key && styles.viewTabTextOn]}>{key === "journal" ? "Journal" : "Calendar"}</Text>
          </Pressable>
        ))}
      </View>
      {view === "journal" ? <JournalPanel /> : <CalendarPanel />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  viewSwitch: { flexDirection: "row", alignSelf: "flex-start", marginLeft: 16, marginTop: 8, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", padding: 2 },
  viewTab: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 6 },
  viewTabOn: { backgroundColor: "rgba(255,255,255,0.14)" },
  viewTabText: { fontSize: 13, fontWeight: "700", color: DashboardColors.textMuted },
  viewTabTextOn: { color: "#fff" },
  safeArea: { flex: 1, backgroundColor: DashboardColors.background },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary },
  emptyBody: { fontSize: 13, color: DashboardColors.textSecondary, textAlign: "center" },
});

// Crash guard: a bad piece of data shows a retry on this screen instead of closing the app.
export { ScreenErrorBoundary as ErrorBoundary } from "@/components/ScreenErrorBoundary";
