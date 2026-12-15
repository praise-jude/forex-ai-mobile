import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface Breakout4h {
  enabled: boolean;
}

/**
 * RN port of forex-ai's Breakout4hControl.tsx: the 4h breakout on/off (forex-ai's /api/breakout-4h). Covers live and demo.
 */
export function Breakout4hControl() {
  const api = useApi();
  const [data, setData] = useState<Breakout4h | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Breakout4h>("/api/breakout-4h")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function toggle() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<Breakout4h>("/api/breakout-4h", { enabled: !data.enabled }));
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
        <Text style={styles.label}>4-hour breakout</Text>
        <Text style={styles.hint}>
          ON: the autopilot also trades the 4-hour breakout, on live and demo. Trades can last days. OFF: no new 4-hour trades.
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
