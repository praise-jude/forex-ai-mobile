import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

// Mirrors forex-ai's /api/london-scorecard (lib/market/londonScorecard.ts).
interface ScorecardStats {
  trades: number;
  wins: number;
  winRatePct: number;
  netUsd: number;
  averageR: number | null;
  profitFactor: number | null;
}
interface Scorecard {
  week: ScorecardStats;
  sinceStart: ScorecardStats;
  verdict: "too_early" | "on_track" | "below_test" | "well_below_test";
  advice: string;
  test: { winRatePct: number; averageR: number; profitFactor: number };
  minTrades: number;
}

const POLL_MS = 5 * 60_000;
const VERDICT_COLOR: Record<Scorecard["verdict"], string> = {
  too_early: DashboardColors.textSecondary,
  on_track: DashboardColors.emerald,
  below_test: DashboardColors.amber,
  well_below_test: DashboardColors.rose,
};

function Row({ label, stats }: { label: string; stats: ScorecardStats }) {
  return (
    <Text style={styles.line}>
      <Text style={styles.strong}>{label}:</Text> {stats.trades} trade{stats.trades === 1 ? "" : "s"} · {stats.wins} win{stats.wins === 1 ? "" : "s"} ·{" "}
      <Text style={{ color: stats.netUsd >= 0 ? DashboardColors.emerald : DashboardColors.rose }}>
        {stats.netUsd >= 0 ? "+" : ""}${stats.netUsd.toFixed(2)}
      </Text>
      {stats.profitFactor !== null ? ` · profit factor ${stats.profitFactor}` : ""}
    </Text>
  );
}

/** RN port of forex-ai's LondonScorecardCard: live London breakout results against the test. */
export function LondonScorecardCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<Scorecard>("/api/london-scorecard"), POLL_MS, isFocused);
  if (!data) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>📊 London breakout scorecard</Text>
      <Row label="This week" stats={data.week} />
      <Row label="Since start" stats={data.sinceStart} />
      <Text style={styles.meta}>
        The honest test expects about {data.test.winRatePct}% wins and a profit factor of {data.test.profitFactor}. Judged after {data.minTrades} trades.
      </Text>
      <Text style={[styles.advice, { color: VERDICT_COLOR[data.verdict] }]}>{data.advice}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 6 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  line: { fontSize: 14, color: DashboardColors.textSecondary },
  strong: { fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  advice: { fontSize: 14, fontWeight: "700" },
});
