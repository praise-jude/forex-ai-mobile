import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Timeframe } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

// 15m/30m/1h have their own always-on LIVE SMC signal engine (see SIGNAL_TIMEFRAMES in
// forex-ai's metaApiConnection.ts) -- the only timeframes predictions ever arrive for,
// so this stays the default. Exported so PredictionCard can tell "genuinely no signal
// right now" apart from "this timeframe never streams a live signal at all" -- see its
// own doc comment. Mirrors web's TimeframeSelector.tsx.
export const LIVE_TIMEFRAMES: Timeframe[] = ["15m", "30m", "1h"];

// 4h/1d don't run live (a 2026-09-01 production incident removed their live streaming --
// see forex-ai web's higherTimeframeRefresh.ts), but a one-off ON-DEMAND analysis
// ("Check a pair") can still run its real evaluation on them -- candleStore already
// keeps 4h/1d fresh via periodic REST polling. Deliberately not the default; only a
// caller that triggers a fresh on-demand job per selection should pass this. Mirrors
// web's ON_DEMAND_TIMEFRAMES exactly. Operator request, 2026-09-19.
export const ON_DEMAND_TIMEFRAMES: Timeframe[] = ["15m", "30m", "1h", "4h", "1d"];

export function TimeframeSelector({
  value,
  onChange,
  timeframes = LIVE_TIMEFRAMES,
}: {
  value: Timeframe;
  onChange: (timeframe: Timeframe) => void;
  timeframes?: Timeframe[];
}) {
  return (
    <View style={styles.container}>
      {timeframes.map((timeframe) => {
        const selected = timeframe === value;
        return (
          <Pressable key={timeframe} onPress={() => onChange(timeframe)} style={[styles.pill, selected && styles.pillSelected]}>
            <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{timeframe}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 8, backgroundColor: DashboardColors.surfaceAlt, padding: 2 },
  pill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  pillSelected: { backgroundColor: DashboardColors.skyBg },
  pillText: { fontSize: 11, fontWeight: "700", color: DashboardColors.textMuted },
  pillTextSelected: { color: DashboardColors.sky },
});
