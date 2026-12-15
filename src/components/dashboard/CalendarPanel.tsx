import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DashboardColors } from "@/constants/dashboardColors";
import { useApi } from "@/lib/api/client";
import { useSettings } from "@/lib/api/SettingsContext";

interface CalendarEvent {
  id: string;
  currency: string;
  title: string;
  impact: "high" | "medium" | "low" | "holiday";
  timeMs: number;
  forecast: string | null;
  previous: string | null;
}

const DAY = 24 * 60 * 60 * 1000;
const DOT: Record<CalendarEvent["impact"], string> = { high: "#f43f5e", medium: "#fbbf24", low: "#71717a", holiday: "#38bdf8" };

/** The app's own economic calendar (the server archives every event it reads), next 14 days. Lives inside the Journal tab. */
export function CalendarPanel() {
  const { isConfigured } = useSettings();
  const api = useApi();
  const [impact, setImpact] = useState<"high" | "medium">("high");
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const now = Date.now();
      const res = await api.get<{ events: CalendarEvent[] }>(`/api/calendar?from=${now - DAY}&to=${now + 14 * DAY}&impact=${impact}`);
      setEvents(res.events);
      setError(null);
    } catch {
      setError("Could not load the calendar.");
    }
  }, [api, impact]);

  useEffect(() => {
    if (!isConfigured) return;
    setEvents(null);
    void load();
  }, [isConfigured, load]);

  const days = new Map<string, CalendarEvent[]>();
  for (const e of events ?? []) {
    const key = new Date(e.timeMs).toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
    days.set(key, [...(days.get(key) ?? []), e]);
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Economic calendar</Text>
        <View style={styles.switchRow}>
          {(["high", "medium"] as const).map((key) => (
            <Pressable key={key} onPress={() => setImpact(key)} style={[styles.chip, impact === key && styles.chipOn]} accessibilityRole="button">
              <Text style={[styles.chipText, impact === key && styles.chipTextOn]}>{key === "high" ? "High impact" : "Medium impact"}</Text>
            </Pressable>
          ))}
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        {!events && !error && <ActivityIndicator color={DashboardColors.sky} style={{ marginTop: 24 }} />}
        {events && events.length === 0 && <Text style={styles.muted}>No events in this window yet. It fills as the weekly calendar is read.</Text>}
        {[...days].map(([day, list]) => (
          <View key={day} style={{ gap: 6 }}>
            <Text style={styles.section}>{day}</Text>
            {list.map((e) => (
              <View key={e.id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: DOT[e.impact] }]} />
                <Text style={styles.time}>{new Date(e.timeMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
                <Text style={styles.cur}>{e.currency}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.evTitle}>{e.title}</Text>
                  {(e.forecast || e.previous) && (
                    <Text style={styles.muted}>
                      {e.forecast ? `Forecast ${e.forecast}  ` : ""}
                      {e.previous ? `Previous ${e.previous}` : ""}
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: DashboardColors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  content: { padding: 16, gap: 12, paddingBottom: 100 },
  title: { fontSize: 22, fontWeight: "800", color: DashboardColors.textPrimary },
  muted: { fontSize: 12, color: DashboardColors.textMuted },
  error: { color: DashboardColors.rose, fontSize: 13 },
  switchRow: { flexDirection: "row", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: DashboardColors.border },
  chipOn: { backgroundColor: "rgba(255,255,255,0.14)" },
  chipText: { fontSize: 12, fontWeight: "700", color: DashboardColors.textMuted },
  chipTextOn: { color: "#fff" },
  section: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: DashboardColors.textMuted, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DashboardColors.surface, borderRadius: 8, padding: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  time: { width: 46, fontSize: 12, color: DashboardColors.textSecondary },
  cur: { width: 34, fontSize: 12, fontWeight: "800", color: DashboardColors.textPrimary },
  evTitle: { fontSize: 13, color: DashboardColors.textPrimary },
});
