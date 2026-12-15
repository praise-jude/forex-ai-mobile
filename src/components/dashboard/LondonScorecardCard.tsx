import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
  engineOn?: boolean;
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
  return <ScorecardCard path="/api/london-scorecard" title="📊 London breakout scorecard" />;
}

/** The same card for the 4h breakout. */
export function Breakout4hScorecardCard() {
  return <ScorecardCard path="/api/breakout-4h-scorecard" title="📊 4H breakout scorecard" />;
}

/** The same card for SMC, Range or Trend. It hides until the engine is on or has traded. */
export function EngineScorecardCard({ engine, name }: { engine: "smc" | "mean_reversion" | "trend_continuation"; name: string }) {
  return <ScorecardCard path={`/api/engine-scorecard?engine=${engine}`} title={`📊 ${name} scorecard`} hideWhenOff />;
}

function ScorecardCard({ path, title, hideWhenOff = false }: { path: string; title: string; hideWhenOff?: boolean }) {
  const [account, setAccount] = useState<"live" | "demo">("live");
  return <ScorecardView key={account} path={path} title={title} account={account} onAccount={setAccount} hideWhenOff={hideWhenOff} />;
}

function ScorecardView({ path, title, account, onAccount, hideWhenOff }: { path: string; title: string; account: "live" | "demo"; onAccount: (a: "live" | "demo") => void; hideWhenOff: boolean }) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<Scorecard>(`${path}${path.includes("?") ? "&" : "?"}account=${account}`), POLL_MS, isFocused);
  // Before the first answer the card still shows its switch, so you can always go back to Live.
  if (!data && account === "live") return null;
  // An engine that is off and has never traded keeps its card out of the way.
  if (hideWhenOff && data && data.engineOn === false && data.sinceStart.trades === 0 && account === "live") return null;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.toggle}>
          {(["live", "demo"] as const).map((key) => (
            <Pressable key={key} onPress={() => onAccount(key)} style={[styles.toggleBtn, account === key && styles.toggleOn]}>
              <Text style={[styles.toggleText, account === key && styles.toggleTextOn]}>{key === "live" ? "Live" : "Demo"}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {!data ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : (
        <>
          <Row label="This week" stats={data.week} />
          <Row label="Since start" stats={data.sinceStart} />
          <Text style={styles.meta}>
            The honest test expects about {data.test.winRatePct}% wins and a profit factor of {data.test.profitFactor}. Judged after {data.minTrades} trades.
          </Text>
          <Text style={[styles.advice, { color: VERDICT_COLOR[data.verdict] }]}>{data.advice}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 6 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  toggle: { flexDirection: "row", borderRadius: 6, borderWidth: 1, borderColor: DashboardColors.border, padding: 2 },
  toggleBtn: { borderRadius: 4, paddingHorizontal: 10, paddingVertical: 3 },
  toggleOn: { backgroundColor: DashboardColors.border },
  toggleText: { fontSize: 11, fontWeight: "700", color: DashboardColors.textMuted },
  toggleTextOn: { color: DashboardColors.textPrimary },
  title: { flexShrink: 1, fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  line: { fontSize: 14, color: DashboardColors.textSecondary },
  strong: { fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  advice: { fontSize: 14, fontWeight: "700" },
});
