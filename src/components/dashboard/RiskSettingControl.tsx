import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface RiskSetting {
  riskPerTradePct: number;
  source: "dashboard" | "railway";
  min: number;
  max: number;
  step: number;
}

/**
 * RN port of forex-ai's RiskSettingControl.tsx: "Risk per trade" − / + (forex-ai's
 * /api/risk-setting). Each press saves straight away and applies to the next trade --
 * no Railway, no restart.
 */
export function RiskSettingControl() {
  const api = useApi();
  const [data, setData] = useState<RiskSetting | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<RiskSetting>("/api/risk-setting")
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api]);

  async function change(delta: number) {
    if (!data) return;
    const next = Math.min(data.max, Math.max(data.min, Number((data.riskPerTradePct + delta).toFixed(2))));
    if (next === data.riskPerTradePct) return;
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<RiskSetting>("/api/risk-setting", { riskPerTradePct: next }));
    } catch {
      setError("Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  const pct = data?.riskPerTradePct;
  const color = pct === undefined ? DashboardColors.textSecondary : pct > 2 ? DashboardColors.rose : pct > 1 ? DashboardColors.amber : DashboardColors.emerald;

  return (
    <View style={styles.container}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>Risk per trade</Text>
        <Text style={styles.hint}>% of balance lost if the stop loss hits. Applies to the next trade.</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <View style={styles.stepper}>
        <Pressable style={styles.button} disabled={!data || busy || pct === data?.min} onPress={() => void change(-(data?.step ?? 0.25))}>
          <Text style={styles.buttonText}>−</Text>
        </Pressable>
        <Text style={[styles.value, { color }]}>{pct === undefined ? "…" : `${pct}%`}</Text>
        <Pressable style={styles.button} disabled={!data || busy || pct === data?.max} onPress={() => void change(data?.step ?? 0.25)}>
          <Text style={styles.buttonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  label: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  hint: { fontSize: 11, color: DashboardColors.textMuted },
  error: { fontSize: 11, color: DashboardColors.rose },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary },
  value: { width: 52, textAlign: "center", fontSize: 16, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
