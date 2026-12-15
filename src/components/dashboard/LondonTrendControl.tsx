import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface LondonTrend {
  enabled: boolean;
}

/**
 * RN port of forex-ai's LondonTrendControl.tsx: the London daily-trend filter on/off (forex-ai's /api/london-trend). Covers live and demo; applies from the next 15m bar.
 */
export function LondonTrendControl() {
  const api = useApi();
  const [data, setData] = useState<LondonTrend | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<LondonTrend>("/api/london-trend")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function toggle() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<LondonTrend>("/api/london-trend", { enabled: !data.enabled }));
    } catch {
      setError("Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  const on = data?.enabled;
  return (
    <View style={styles.container}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>London trend filter</Text>
        <Text style={styles.hint}>
          ON: London only buys when the daily trend is up and sells when it is down (about half as many trades). OFF: both directions.
        </Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <Pressable style={[styles.button, on && { borderColor: DashboardColors.emerald }]} disabled={!data || busy} onPress={() => void toggle()}>
        <Text style={[styles.buttonText, { color: on ? DashboardColors.emerald : DashboardColors.textSecondary }]}>
          {on === undefined ? "…" : on ? "ON" : "OFF"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  label: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  hint: { fontSize: 11, color: DashboardColors.textMuted },
  error: { fontSize: 11, color: DashboardColors.rose },
  button: { minWidth: 64, height: 36, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  buttonText: { fontSize: 14, fontWeight: "800" },
});
