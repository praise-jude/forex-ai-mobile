import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";
import { TradingWordsCard } from "./TradingWords";

export type BeginnerTool = "marketSigns" | "tradeLight" | "tradeCheck" | "habits" | "stopWarnings" | "words";
export type BeginnerTools = Record<BeginnerTool, boolean>;

// Mirrors forex-ai's tradingHabits.ts.
const TOOL_KEYS: BeginnerTool[] = ["marketSigns", "tradeLight", "tradeCheck", "habits", "stopWarnings", "words"];
const TOOL_LABEL: Record<BeginnerTool, string> = { marketSigns: "Market signs", tradeLight: "Trade light", tradeCheck: "Trade check", habits: "My habits", stopWarnings: "Stop warnings", words: "Trading words" };
const ALL_ON: BeginnerTools = { marketSigns: true, tradeLight: true, tradeCheck: true, habits: true, stopWarnings: true, words: true };

export interface TradingHabits {
  manualToday: number;
  manualPerDay: number;
  lossesInRow?: number;
  warning: string | null;
  equity?: number | null;
  /** Missing only until the server update: every tool then reads as on. */
  tools?: BeginnerTools;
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
// Mirrors forex-ai's tradingHabits.ts: the range the daily plan can be set to.
const PER_DAY_MIN = 1;
const PER_DAY_MAX = 20;

const money = (value: number | null) => (value === null ? "—" : `$${value.toFixed(2)}`);

/** RN port of forex-ai's BeginnerToolsPanel: the on/off switches, always shown so a tool
 * that's off can be turned back on, then whichever cards are on. */
export function BeginnerToolsPanel() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data, setData } = usePolling(() => api.get<TradingHabits>("/api/habits"), HABITS_POLL_MS, isFocused);
  if (!data) return null;
  const tools = data.tools ?? ALL_ON;

  async function save(change: { tool: BeginnerTool; enabled: boolean } | { manualPerDay: number }) {
    try {
      setData(await api.post<TradingHabits>("/api/habits", change));
    } catch {
      Alert.alert("Couldn't save", "Check your connection and try again.");
    }
  }

  return (
    <>
      <View style={styles.toolsCard}>
        <Text style={styles.toolsTitle}>🧰 Beginner tools</Text>
        <View style={styles.toolRow}>
          {TOOL_KEYS.map((tool) => (
            <Pressable
              key={tool}
              accessibilityRole="switch"
              accessibilityState={{ checked: tools[tool] }}
              onPress={() => void save({ tool, enabled: !tools[tool] })}
              style={[styles.toolChip, tools[tool] && styles.toolChipOn]}
            >
              <Text style={[styles.toolChipText, tools[tool] && styles.toolChipTextOn]}>
                {TOOL_LABEL[tool]}: {tools[tool] ? "ON" : "OFF"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {tools.habits && <HabitsCard habits={data} onSetPerDay={(manualPerDay) => void save({ manualPerDay })} />}
      {tools.words && <TradingWordsCard />}
    </>
  );
}

/** RN port of forex-ai's HabitsCard: manual trades today, and wins against losses. */
function HabitsCard({ habits, onSetPerDay }: { habits: TradingHabits; onSetPerDay: (perDay: number) => void }) {
  const { manualToday, manualPerDay, warning, results } = habits;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🧭 My habits</Text>
      <Text style={styles.line}>
        Manual trades today: <Text style={styles.strong}>{manualToday}</Text> of {manualPerDay}
      </Text>
      <View style={styles.planRow}>
        <Text style={styles.line}>My plan: trades per day</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fewer trades per day"
          disabled={manualPerDay <= PER_DAY_MIN}
          onPress={() => onSetPerDay(manualPerDay - 1)}
          style={[styles.step, manualPerDay <= PER_DAY_MIN && styles.stepDisabled]}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={[styles.strong, styles.planValue]}>{manualPerDay}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More trades per day"
          disabled={manualPerDay >= PER_DAY_MAX}
          onPress={() => onSetPerDay(manualPerDay + 1)}
          style={[styles.step, manualPerDay >= PER_DAY_MAX && styles.stepDisabled]}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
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
  toolsCard: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 8 },
  toolsTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  toolRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  toolChip: { borderRadius: 6, borderWidth: 1, borderColor: DashboardColors.border, paddingHorizontal: 10, paddingVertical: 8 },
  toolChipOn: { borderColor: "rgba(16,185,129,0.45)", backgroundColor: "rgba(16,185,129,0.1)" },
  toolChipText: { fontSize: 12, fontWeight: "700", color: DashboardColors.textMuted },
  toolChipTextOn: { color: DashboardColors.emerald },
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(139,92,246,0.35)", backgroundColor: "rgba(139,92,246,0.06)", padding: 14, gap: 8 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#c4b5fd" },
  line: { fontSize: 14, color: DashboardColors.textSecondary },
  strong: { fontWeight: "700", color: DashboardColors.textPrimary },
  planRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  planValue: { minWidth: 22, textAlign: "center", fontSize: 15 },
  step: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center" },
  stepDisabled: { opacity: 0.4 },
  stepText: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary },
  win: { fontWeight: "700", color: DashboardColors.emerald },
  loss: { fontWeight: "700", color: DashboardColors.rose },
  warning: { borderRadius: 8, backgroundColor: "rgba(245,158,11,0.12)", padding: 10, fontSize: 14, fontWeight: "700", color: DashboardColors.amber },
  advice: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
});
