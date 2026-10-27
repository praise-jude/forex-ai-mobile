import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import type { Candle, HigherTimeframeTrends, Pair, Timeframe } from "@/lib/api/types";
import { lastHourMove, type ShortTermDirection } from "@/lib/market/shortTermMove";
import { DashboardColors } from "@/constants/dashboardColors";

type BigDirection = "up" | "down" | "mixed";

// Mirrors forex-ai's web TrendDirectionBadge.tsx. Majority of the same D1/H4/H1
// EMA50/200 reads -- 2-of-3 agreeing wins; anything else (a genuine split, or any
// "neutral" reads pulling it apart) is honestly shown as MIXED rather than picking a
// side arbitrarily.
function bigDirection(trends: HigherTimeframeTrends): BigDirection {
  const values = [trends.d1, trends.h4, trends.h1];
  const bullish = values.filter((v) => v === "bullish").length;
  const bearish = values.filter((v) => v === "bearish").length;
  if (bullish >= 2) return "up";
  if (bearish >= 2) return "down";
  return "mixed";
}

const CONFIG: Record<BigDirection, { arrow: string; label: string; color: string; background: string; border: string }> = {
  up: { arrow: "▲", label: "UP", color: DashboardColors.emerald, background: DashboardColors.emeraldBg, border: DashboardColors.emeraldStrong },
  down: { arrow: "▼", label: "DOWN", color: DashboardColors.rose, background: DashboardColors.roseBg, border: DashboardColors.roseStrong },
  mixed: { arrow: "—", label: "MIXED", color: DashboardColors.textSecondary, background: DashboardColors.surfaceAlt, border: DashboardColors.border },
};

const SHORT_TERM: Record<ShortTermDirection, { arrow: string; label: string; color: string }> = {
  rising: { arrow: "▲", label: "rising", color: DashboardColors.emerald },
  falling: { arrow: "▼", label: "falling", color: DashboardColors.rose },
  flat: { arrow: "—", label: "flat", color: DashboardColors.textSecondary },
};

const CANDLE_POLL_MS = 30_000;

/**
 * A single big, always-visible verdict for the currently selected pair -- mirrors
 * forex-ai's web TrendDirectionBadge.tsx. Purely a re-summary of real data this app
 * already computes and receives elsewhere (D1/H4/H1 trend), never a new signal or a
 * reason to trade on its own. Labeled "Big trend" with a separate last-hour line since
 * 2026-10-27, so a short-term bounce inside a bigger downtrend doesn't read as the badge
 * contradicting the chart.
 */
export function TrendDirectionBadge({ pair, trends }: { pair: Pair; trends: HigherTimeframeTrends | undefined }) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(
    () => api.get<{ pair: Pair; timeframe: Timeframe; candles: Candle[] }>(`/api/candles?pair=${encodeURIComponent(pair)}&timeframe=15m`),
    CANDLE_POLL_MS,
    isFocused
  );
  const move = data?.pair === pair && data.candles ? lastHourMove(data.candles) : null;
  if (!trends && !move) return null;
  const config = trends ? CONFIG[bigDirection(trends)] : null;
  const shortTerm = move ? SHORT_TERM[move.direction] : null;

  return (
    <View style={styles.row}>
      {config && (
        <View style={[styles.badge, { backgroundColor: config.background, borderColor: config.border }]}>
          <Text style={[styles.caption, { color: config.color }]}>BIG TREND</Text>
          <Text style={[styles.arrow, { color: config.color }]}>{config.arrow}</Text>
          <Text style={[styles.label, { color: config.color }]}>{config.label}</Text>
        </View>
      )}
      {move && shortTerm && (
        <Text style={[styles.shortTerm, { color: shortTerm.color }]}>
          Last hour {shortTerm.arrow} {shortTerm.label} ({move.pct >= 0 ? "+" : ""}
          {move.pct.toFixed(2)}%)
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  caption: { fontSize: 9, fontWeight: "700", letterSpacing: 0.5, opacity: 0.8 },
  shortTerm: { fontSize: 11, fontWeight: "600" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  arrow: { fontSize: 20, lineHeight: 22 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
});
