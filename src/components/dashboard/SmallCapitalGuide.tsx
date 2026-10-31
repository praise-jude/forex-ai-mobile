import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import type { SystemHealthResponse } from "@/lib/api/types";
import { AUTOPILOT_FX_BALANCE, capitalGuide, LOWER_RISK_BALANCE } from "@/lib/market/capitalGuide";
import { DashboardColors } from "@/constants/dashboardColors";

const POLL_MS = 60_000;

/** RN port of forex-ai's SmallCapitalGuide.tsx: which pairs to trade at the live balance. */
export function SmallCapitalGuide() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<SystemHealthResponse>("/api/system-health"), POLL_MS, isFocused);
  const balance = data?.live?.accountInfo?.balance ?? null;
  const g = capitalGuide(balance);
  const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>📌 Small capital reminder</Text>
        <Text style={styles.balance}>Balance: {balance === null ? "…" : money(balance)}</Text>
      </View>
      {g.unlocked.map((t) => (
        <View key={t.minBalance} style={{ gap: 1 }}>
          <Text style={styles.unlocked}>✅ Trade now: {t.pairs.join(", ")}</Text>
          <Text style={styles.note}>{t.note}</Text>
        </View>
      ))}
      {g.locked.map((t) => (
        <View key={t.minBalance} style={{ gap: 1 }}>
          <Text style={styles.locked}>
            🔒 From {money(t.minBalance)}: {t.pairs.join(", ")}
          </Text>
          <Text style={styles.noteMuted}>{t.note}</Text>
        </View>
      ))}
      {g.next && balance !== null && (
        <View style={{ gap: 4 }}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(g.progress * 100)}%` }]} />
          </View>
          <Text style={styles.note}>
            {money(Math.max(0, g.next.minBalance - balance))} more to unlock {g.next.pairs.join(", ")}.
          </Text>
        </View>
      )}
      <Text style={styles.noteMuted}>
        Always keep the stop loss. At about {money(AUTOPILOT_FX_BALANCE)} the autopilot starts placing EUR/USD, GBP/USD and USD/CAD by
        itself; from about {money(LOWER_RISK_BALANCE)}, consider lowering Risk per trade to 1%.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(52,211,153,0.35)", backgroundColor: "rgba(52,211,153,0.06)", padding: 14, gap: 8 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.emerald },
  balance: { fontSize: 12, color: DashboardColors.textSecondary },
  unlocked: { fontSize: 14, fontWeight: "700", color: DashboardColors.emerald },
  locked: { fontSize: 14, fontWeight: "700", color: DashboardColors.textSecondary },
  note: { fontSize: 12, color: DashboardColors.textSecondary },
  noteMuted: { fontSize: 12, color: DashboardColors.textMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: DashboardColors.surfaceAlt, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: DashboardColors.emerald },
});
