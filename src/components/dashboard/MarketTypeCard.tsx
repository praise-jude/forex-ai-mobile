import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { REGIME_LABEL } from "@/lib/api/noTradeReason";
import { DashboardColors } from "@/constants/dashboardColors";
import type { HigherTimeframeTrends, MarketRegime, Pair } from "@/lib/api/types";

const POLL_MS = 60_000;

interface MarketTypeRow {
  pair: Pair;
  regime: MarketRegime | null;
  trends: Pick<HigherTimeframeTrends, "h1" | "h4" | "d1">;
}

// Same reading as the Market signs check: a clear trend is good, sideways is bad,
// anything jumpy or quiet is a caution.
const REGIME_COLOR: Record<MarketRegime, string> = {
  strong_uptrend: DashboardColors.emerald,
  strong_downtrend: DashboardColors.emerald,
  range: DashboardColors.rose,
  consolidation: DashboardColors.rose,
  breakout: DashboardColors.amber,
  high_volatility: DashboardColors.amber,
  news_driven: DashboardColors.amber,
  low_volatility: DashboardColors.amber,
};

const ARROW: Record<"bullish" | "bearish" | "neutral", { icon: string; color: string }> = {
  bullish: { icon: "▲", color: DashboardColors.emerald },
  bearish: { icon: "▼", color: DashboardColors.rose },
  neutral: { icon: "–", color: DashboardColors.textMuted },
};

const TF_LABEL = { h1: "1h", h4: "4h", d1: "1d" } as const;

/** RN port of forex-ai's MarketTypePanel.tsx: every pair's market type (trending /
 * sideways / ...) and 1h/4h/1d trend. Was only inside SMC's prediction card, so it
 * vanished when SMC was switched off. */
export function MarketTypeCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<{ pairs?: MarketTypeRow[] }>("/api/market-types"), POLL_MS, isFocused);
  if (!data?.pairs) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Market type</Text>
      {data.pairs.map((row) => (
        <View key={row.pair} style={styles.row}>
          <Text style={styles.pair}>{row.pair}</Text>
          <Text style={[styles.regime, { color: row.regime ? REGIME_COLOR[row.regime] : DashboardColors.textMuted }]}>
            {row.regime ? REGIME_LABEL[row.regime] : "Not known yet"}
          </Text>
          <Text style={styles.trends}>
            {(["h1", "h4", "d1"] as const).map((tf) => (
              <Text key={tf}>
                {TF_LABEL[tf]} <Text style={{ color: ARROW[row.trends[tf]].color }}>{ARROW[row.trends[tf]].icon}</Text>{"  "}
              </Text>
            ))}
          </Text>
        </View>
      ))}
      <Text style={styles.note}>
        From the 15-minute candles. Sideways means no clear direction, so stops get hit more easily. Arrows: ▲ up, ▼ down, – no clear trend.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surfaceAlt, padding: 10, gap: 6 },
  title: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  pair: { fontSize: 13, fontWeight: "700", color: DashboardColors.textPrimary, width: 72 },
  regime: { fontSize: 13, fontWeight: "600", flex: 1 },
  trends: { fontSize: 11, color: DashboardColors.textMuted },
  note: { fontSize: 11, color: DashboardColors.textMuted },
});
