import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolledResource } from "@/lib/api/usePolledResource";
import type { Pair, PredictionUpdate } from "@/lib/api/types";
import { DEFAULT_MANUAL_IDEA_MIN_CONFIDENCE, selectManualIdeas } from "@/lib/market/manualIdeas";
import { DashboardColors } from "@/constants/dashboardColors";

const POLICY_POLL_MS = 30_000;

/**
 * Mirrors forex-ai's web ManualIdeasPanel.tsx -- SMC setups from 65% up to the autopilot's
 * own floor, which the autopilot will not trade. "Load" hands the pair/direction to the
 * Manual trade section (via onLoad); nothing is placed until the operator taps Place.
 */
export function ManualIdeasPanel({
  predictions,
  onLoad,
}: {
  predictions: PredictionUpdate[];
  onLoad: (pair: Pair, direction: "long" | "short") => void;
}) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data: policy } = usePolledResource(
    "execution-policy",
    () => api.get<{ watchMinConfidence?: number }>("/api/execution-policy"),
    POLICY_POLL_MS,
    isFocused
  );
  const autopilotFloor = policy?.watchMinConfidence ?? 80;
  const ideas = useMemo(() => selectManualIdeas(predictions, autopilotFloor), [predictions, autopilotFloor]);

  return (
    <View style={styles.box}>
      <Text style={styles.title}>
        MANUAL IDEAS {DEFAULT_MANUAL_IDEA_MIN_CONFIDENCE}–{autopilotFloor - 1}%
      </Text>
      <Text style={styles.subtitle}>Autopilot won&apos;t take these -- your call, keep them small</Text>
      {ideas.length === 0 ? (
        <Text style={styles.empty}>Nothing in this range right now -- updates every 15 minutes.</Text>
      ) : (
        ideas.map((idea) => (
          <View key={idea.pair} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.pair}>{idea.pair}</Text>
              <Text style={[styles.side, { color: idea.direction === "long" ? DashboardColors.emerald : DashboardColors.rose }]}>
                {idea.direction === "long" ? "BUY" : "SELL"}
              </Text>
              <Text style={styles.conf}>{idea.confidence.toFixed(0)}%</Text>
              <Text style={styles.meta}>
                {idea.timeframe} · {idea.kind === "signal" ? "watch signal" : "near setup"}
              </Text>
            </View>
            <Pressable onPress={() => onLoad(idea.pair, idea.direction)} style={styles.button}>
              <Text style={styles.buttonText}>Load</Text>
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, borderWidth: 1, borderColor: "#b45309", backgroundColor: "rgba(180,83,9,0.15)", padding: 12, gap: 6 },
  title: { fontSize: 12, fontWeight: "800", color: DashboardColors.amber, letterSpacing: 0.5 },
  subtitle: { fontSize: 11, color: DashboardColors.textMuted },
  empty: { fontSize: 12, color: DashboardColors.textMuted },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowText: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, flex: 1 },
  pair: { fontSize: 13, fontWeight: "700", color: DashboardColors.textPrimary },
  side: { fontSize: 12, fontWeight: "800" },
  conf: { fontSize: 12, color: DashboardColors.textSecondary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  button: { borderRadius: 8, borderWidth: 1, borderColor: "#b45309", backgroundColor: "rgba(146,64,14,0.6)", paddingHorizontal: 10, paddingVertical: 6 },
  buttonText: { fontSize: 11, fontWeight: "700", color: DashboardColors.amber },
});
