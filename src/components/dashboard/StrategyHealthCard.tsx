import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

// Mirrors forex-ai's /api/strategy-health (lib/market/strategyHealth.ts). Warns only; it never switches anything off.
type Status = "too_early" | "healthy" | "weak" | "warning";
interface EngineHealth {
  engine: string;
  trades: number;
  winRatePct: number;
  netR: number;
  profitFactor: number | null;
  lossStreak: number;
  status: Status;
  note: string;
}
interface Response {
  window: number;
  engines: EngineHealth[];
}

const COLOR: Record<Status, string> = { too_early: DashboardColors.textSecondary, healthy: DashboardColors.emerald, weak: DashboardColors.amber, warning: DashboardColors.rose };
const WORD: Record<Status, string> = { too_early: "Too early", healthy: "Healthy", weak: "Weak", warning: "Warning" };

export function StrategyHealthCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const [account, setAccount] = useState<"live" | "demo">("demo");
  const { data } = usePolling(() => api.get<Response>(`/api/strategy-health?account=${account}`), 5 * 60_000, isFocused);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Strategy health (last {data?.window ?? 20} trades)</Text>
        <View style={styles.toggle}>
          {(["demo", "live"] as const).map((key) => (
            <Pressable key={key} onPress={() => setAccount(key)} style={[styles.toggleBtn, account === key && styles.toggleOn]}>
              <Text style={[styles.toggleText, account === key && styles.toggleTextOn]}>{key === "demo" ? "Demo" : "Live"}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {!data ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : data.engines.length === 0 ? (
        <Text style={styles.meta}>No closed autopilot trades on {account} yet.</Text>
      ) : (
        data.engines.map((e) => (
          <View key={e.engine} style={{ gap: 1 }}>
            <Text style={styles.line}>
              <Text style={styles.strong}>{e.engine}:</Text> <Text style={{ color: COLOR[e.status], fontWeight: "800" }}>{WORD[e.status]}</Text> · {e.trades} trades · {e.winRatePct}% win ·{" "}
              <Text style={{ color: e.netR >= 0 ? DashboardColors.emerald : DashboardColors.rose }}>
                {e.netR >= 0 ? "+" : ""}
                {e.netR}R
              </Text>
              {e.profitFactor !== null ? ` · PF ${e.profitFactor}` : ""}
              {e.lossStreak >= 3 ? ` · ${e.lossStreak} losses in a row` : ""}
            </Text>
            <Text style={styles.meta}>{e.note}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 8 },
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
});
