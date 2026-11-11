import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface SameBetGuard {
  enabled: boolean;
  source: "dashboard" | "railway";
}

/**
 * RN port of forex-ai's SameBetGuardControl.tsx: "Same-bet guard" on/off (forex-ai's
 * /api/same-bet-guard). Each press saves straight away and applies to the next trade --
 * no Railway, no restart.
 */
export function SameBetGuardControl() {
  const api = useApi();
  const [data, setData] = useState<SameBetGuard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<SameBetGuard>("/api/same-bet-guard")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function toggle() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<SameBetGuard>("/api/same-bet-guard", { enabled: !data.enabled }));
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
        <Text style={styles.label}>Same-bet guard</Text>
        <Text style={styles.hint}>
          ON: skips a London trade that repeats one already open (e.g. EUR/USD short beside GBP/USD short). OFF: every signal fires.
        </Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <Pressable
        style={[styles.button, on && { borderColor: DashboardColors.emerald }]}
        disabled={!data || busy}
        onPress={() => void toggle()}
      >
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
