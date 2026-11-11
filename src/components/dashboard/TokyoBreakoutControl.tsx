import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface TokyoBreakout {
  enabled: boolean;
  riskPerTradePct: number;
  source: "dashboard" | "railway";
}

/**
 * RN port of forex-ai's TokyoBreakoutControl.tsx: "Tokyo breakout" on/off (forex-ai's
 * /api/tokyo-breakout). Each press saves straight away and applies from the next 15m bar.
 */
export function TokyoBreakoutControl() {
  const api = useApi();
  const [data, setData] = useState<TokyoBreakout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<TokyoBreakout>("/api/tokyo-breakout")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function toggle() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<TokyoBreakout>("/api/tokyo-breakout", { enabled: !data.enabled }));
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
        <Text style={styles.label}>Tokyo breakout (night)</Text>
        <Text style={styles.hint}>
          ON: also trades 1am–5am Nigeria time on weekdays, at {data?.riskPerTradePct ?? 0.25}% risk. OFF: London breakout only.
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
