import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface ProfitGuard {
  alertUsd: number;
  autoCloseUsd: number;
  step: number;
  max: number;
}

/** RN port of forex-ai's ProfitGuardControl.tsx (profit alert + optional auto-close). */
export function ProfitGuardControl() {
  const api = useApi();
  const [data, setData] = useState<ProfitGuard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ProfitGuard>("/api/profit-guard")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function save(key: "alertUsd" | "autoCloseUsd", next: number) {
    setError(null);
    try {
      setData(await api.post<ProfitGuard>("/api/profit-guard", { [key]: next }));
    } catch {
      setError("Couldn't save");
    }
  }

  function change(key: "alertUsd" | "autoCloseUsd", delta: number) {
    if (!data) return;
    const next = Math.min(data.max, Math.max(0, data[key] + delta));
    if (key === "autoCloseUsd" && next > 0 && data.autoCloseUsd === 0) {
      Alert.alert(
        `Turn on auto-close at +$${next.toFixed(2)}?`,
        "Every trade (autopilot and manual) will be closed as soon as it's up that much — small wins are banked, but bigger winners are cut short while losers still run to their stop.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Turn on", onPress: () => void save(key, next) },
        ]
      );
      return;
    }
    void save(key, next);
  }

  const label = (v: number | undefined) => (v === undefined ? "…" : v === 0 ? "Off" : `+$${v.toFixed(2)}`);
  const row = (key: "alertUsd" | "autoCloseUsd", title: string, hint: string, color: string) => (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <View style={styles.stepper}>
        <Pressable style={styles.button} disabled={!data || data[key] === 0} onPress={() => change(key, -(data?.step ?? 0.5))}>
          <Text style={styles.buttonText}>−</Text>
        </Pressable>
        <Text style={[styles.value, { color }]}>{label(data?.[key])}</Text>
        <Pressable style={styles.button} disabled={!data} onPress={() => change(key, data?.step ?? 0.5)}>
          <Text style={styles.buttonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      {row("alertUsd", "Profit alert", "Rings once when an open trade is up this much.", DashboardColors.emerald)}
      {row("autoCloseUsd", "Auto-close at profit", "Closes trades automatically at this profit. Off by default.", data?.autoCloseUsd ? DashboardColors.amber : DashboardColors.textSecondary)}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  hint: { fontSize: 11, color: DashboardColors.textMuted },
  error: { fontSize: 11, color: DashboardColors.rose },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary },
  value: { width: 64, textAlign: "center", fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
