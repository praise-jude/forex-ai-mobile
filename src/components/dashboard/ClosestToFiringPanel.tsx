import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PAIRS, type PredictionUpdate } from "@/lib/api/types";
import { rankNoTradeCloseness } from "@/lib/market/noTradeCloseness";
import { DashboardColors } from "@/constants/dashboardColors";

/** RN port of forex-ai's ClosestToFiringPanel: which quiet pair is closest to a real signal (SMC, M15). */
export function ClosestToFiringPanel({ predictions }: { predictions: PredictionUpdate[] }) {
  const ranked = useMemo(() => {
    const rows: ({ pair: PredictionUpdate["pair"] } & ReturnType<typeof rankNoTradeCloseness>)[] = [];
    for (const p of predictions) {
      if (p.timeframe !== "15m" || p.evaluation.status !== "no_trade") continue;
      rows.push({ pair: p.pair, ...rankNoTradeCloseness(p.evaluation.reason) });
    }
    return rows.sort((a, b) => a.tier - b.tier).slice(0, PAIRS.length);
  }, [predictions]);

  if (ranked.length === 0) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Closest to firing (SMC, M15)</Text>
      {ranked.map((row) => (
        <View key={row.pair} style={styles.row}>
          <Text style={styles.pair}>{row.pair}</Text>
          <Text style={styles.label}>{row.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 6 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  pair: { fontSize: 12, fontWeight: "700", color: DashboardColors.textPrimary },
  label: { flex: 1, fontSize: 12, textAlign: "right", color: DashboardColors.textMuted },
});
