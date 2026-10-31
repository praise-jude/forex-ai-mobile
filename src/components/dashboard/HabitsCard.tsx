import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

export interface TradingHabits {
  manualToday: number;
  manualPerDay: number;
  warning: string | null;
  results: {
    trades: number;
    winRatePct: number;
    averageWin: number | null;
    averageLoss: number | null;
    winsToCoverLoss: number | null;
    winRateNeededPct: number | null;
    takeProfitHits: number;
    advice: string;
  } | null;
}

export const HABITS_POLL_MS = 60_000;
const MIN_TRADES = 5;

const money = (value: number | null) => (value === null ? "—" : `$${value.toFixed(2)}`);

/** RN port of forex-ai's HabitsCard.tsx: manual trades today, and wins against losses. */
export function HabitsCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<TradingHabits>("/api/habits"), HABITS_POLL_MS, isFocused);
  if (!data) return null;
  const { manualToday, manualPerDay, warning, results } = data;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🧭 My habits</Text>
      <Text style={styles.line}>
        Manual trades today: <Text style={styles.strong}>{manualToday}</Text> of {manualPerDay}
      </Text>
      {warning && <Text style={styles.warning}>{warning}</Text>}

      {results ? (
        <>
          <Text style={styles.line}>
            Last {results.trades} manual trades: average win <Text style={styles.win}>{money(results.averageWin)}</Text>, average loss{" "}
            <Text style={styles.loss}>{money(results.averageLoss)}</Text>
          </Text>
          {results.winsToCoverLoss !== null && results.winRateNeededPct !== null && (
            <Text style={styles.line}>
              One loss takes back {results.winsToCoverLoss.toFixed(1)} wins. You win {results.winRatePct}% and need about {results.winRateNeededPct}% to break even.
            </Text>
          )}
          <Text style={styles.line}>
            Reached take profit: {results.takeProfitHits} of {results.trades}
          </Text>
          <Text style={styles.advice}>{results.advice}</Text>
        </>
      ) : (
        <Text style={styles.meta}>Your results appear here after {MIN_TRADES} closed manual trades.</Text>
      )}
      <Text style={styles.meta}>This only informs you. It never blocks or changes a trade.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(139,92,246,0.35)", backgroundColor: "rgba(139,92,246,0.06)", padding: 14, gap: 8 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#c4b5fd" },
  line: { fontSize: 14, color: DashboardColors.textSecondary },
  strong: { fontWeight: "700", color: DashboardColors.textPrimary },
  win: { fontWeight: "700", color: DashboardColors.emerald },
  loss: { fontWeight: "700", color: DashboardColors.rose },
  warning: { borderRadius: 8, backgroundColor: "rgba(245,158,11,0.12)", padding: 10, fontSize: 14, fontWeight: "700", color: DashboardColors.amber },
  advice: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
});
