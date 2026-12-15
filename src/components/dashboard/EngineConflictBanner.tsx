import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { PredictionUpdate } from "@/lib/api/types";
import { detectEngineConflicts } from "@/lib/market/engineConflict";
import { DashboardColors } from "@/constants/dashboardColors";

const SOURCE_LABEL: Record<string, string> = { smc: "SMC", mean_reversion: "Range" };

/** RN port of forex-ai's EngineConflictBanner: two engines fired opposite signals on the same pair right now. */
export function EngineConflictBanner({ predictions }: { predictions: PredictionUpdate[] }) {
  const conflicts = useMemo(() => detectEngineConflicts(predictions), [predictions]);
  if (conflicts.length === 0) return null;
  return (
    <View style={styles.banner}>
      {conflicts.map((c) => (
        <Text key={`${c.pair}:${c.timeframe}`} style={styles.text}>
          <Text style={styles.strong}>⚠️ ENGINE CONFLICT </Text>
          {c.pair} {c.timeframe} --{" "}
          {c.sides.map((s, i) => `${i > 0 ? " vs " : ""}${SOURCE_LABEL[s.source] ?? s.source} says ${s.direction === "long" ? "BUY" : "SELL"}`).join("")}. Wait for one to resolve before acting on either.
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 12, borderWidth: 1, borderColor: "#92400e", backgroundColor: "rgba(146,64,14,0.25)", padding: 12, gap: 6 },
  text: { fontSize: 13, color: DashboardColors.amber },
  strong: { fontWeight: "800" },
});
