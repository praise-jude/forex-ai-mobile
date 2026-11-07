import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { formatPrice } from "@/lib/api/format";
import { DashboardColors } from "@/constants/dashboardColors";
import type { Pair } from "@/lib/api/types";

// Mirrors forex-ai's /api/london-range (lib/market/londonRange.ts).
type LondonStatus = "building" | "waiting" | "broke_up" | "broke_down" | "closed";
interface LondonPlan {
  direction: "long" | "short";
  entry: number;
  stopLoss: number;
  takeProfit: number;
}
interface LondonPair {
  pair: Pair;
  status: LondonStatus;
  high: number | null;
  low: number | null;
  breakoutAt: number | null;
  autopilotTook: boolean;
  plan: LondonPlan | null;
  lots: number | null;
  sizingNote: string | null;
  /** Set when the plan is too big: the broker minimum, and what it would risk. */
  minLot: { lots: number; riskUsd: number; riskPct: number } | null;
}

const POLL_MS = 30_000;
const time = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const STATUS_TEXT: Record<LondonStatus, string> = {
  building: "Range still forming (until 8am)",
  waiting: "Waiting for a break",
  broke_up: "Broke UP",
  broke_down: "Broke DOWN",
  closed: "No break today",
};

/** RN port of forex-ai's LondonRangeCard: the Asian range, its break, and the tested plan
 * loaded into Manual trade in one tap -- or a plain note that the autopilot already took it. */
export function LondonRangeCard({ onUsePlan }: { onUsePlan: (pair: Pair, plan: LondonPlan) => void }) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<{ pairs: LondonPair[]; riskPct: number }>("/api/london-range"), POLL_MS, isFocused);
  if (!data) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🇬🇧 London breakout · tested plan</Text>
      <Text style={styles.note}>
        The overnight range, and the first break of it from 8am to noon. Stop at the other side, target 1.5× the stop, {data.riskPct}% risk.
      </Text>
      {data.pairs.map((row) => (
        <View key={row.pair} style={styles.row}>
          <Text style={styles.pair}>
            {row.pair}{" "}
            <Text style={{ color: row.status === "broke_up" ? DashboardColors.emerald : row.status === "broke_down" ? DashboardColors.rose : DashboardColors.textMuted }}>
              {STATUS_TEXT[row.status]}
              {row.breakoutAt !== null ? ` at ${time(row.breakoutAt + 15 * 60_000)}` : ""}
            </Text>
          </Text>
          {row.high !== null && row.low !== null && (
            <Text style={styles.meta}>
              Range {formatPrice(row.pair, row.low)} – {formatPrice(row.pair, row.high)}
            </Text>
          )}
          {row.autopilotTook && <Text style={styles.took}>✓ Autopilot already took this break — don&apos;t double it by hand</Text>}
          {!row.autopilotTook && row.plan && row.sizingNote && <Text style={styles.warn}>Too big for autopilot: {row.sizingNote}</Text>}
          {!row.autopilotTook && row.plan && row.sizingNote && row.minLot && (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert(
                  "Too big for your account",
                  `Even ${row.minLot!.lots} lots risks $${row.minLot!.riskUsd.toFixed(2)} (${row.minLot!.riskPct.toFixed(1)}% of your account) if the stop is hit. Load it anyway?`,
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Load anyway", style: "destructive", onPress: () => onUsePlan(row.pair, row.plan!) },
                  ]
                )
              }
              style={[styles.button, styles.riskyButton]}
            >
              <Text style={[styles.buttonText, styles.riskyText]}>
                ⚠ Use anyway ({row.plan.direction === "long" ? "BUY" : "SELL"} {row.minLot.lots} lots · risks {row.minLot.riskPct.toFixed(1)}%)
              </Text>
            </Pressable>
          )}
          {!row.autopilotTook && row.plan && !row.sizingNote && (
            <Pressable accessibilityRole="button" onPress={() => onUsePlan(row.pair, row.plan!)} style={styles.button}>
              <Text style={styles.buttonText}>
                Use tested plan ({row.plan.direction === "long" ? "BUY" : "SELL"} {row.lots} lots)
              </Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(14,165,233,0.35)", backgroundColor: "rgba(14,165,233,0.06)", padding: 14, gap: 8 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#7dd3fc" },
  note: { fontSize: 12, color: DashboardColors.textSecondary },
  row: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, padding: 10, gap: 3 },
  pair: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  took: { fontSize: 12, fontWeight: "700", color: "#7dd3fc" },
  warn: { fontSize: 12, color: DashboardColors.amber },
  button: { alignSelf: "flex-start", marginTop: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(14,165,233,0.45)", backgroundColor: "rgba(14,165,233,0.12)", paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { fontSize: 13, fontWeight: "700", color: "#bae6fd" },
  riskyButton: { borderColor: "rgba(245,158,11,0.5)", backgroundColor: "rgba(245,158,11,0.1)" },
  riskyText: { color: DashboardColors.amber },
});
