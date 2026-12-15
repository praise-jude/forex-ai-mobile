import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

type Cfg = Record<string, unknown>;
const onOff = (v: unknown) => (v ? "ON" : "OFF");
const FIELDS: { key: string; label: string; show?: (v: unknown) => string }[] = [
  { key: "riskPerTradePct", label: "Risk per trade", show: (v) => `${v}%` },
  { key: "breakoutCorrelationCapEnabled", label: "Same-bet guard", show: onOff },
  { key: "breakoutSameBetStrict", label: "Strict same-bet block", show: onOff },
  { key: "growthLadderEnabled", label: "Growth ladder", show: onOff },
  { key: "londonStopMultiple", label: "London stop width", show: (v) => `${v}x` },
  { key: "maxConcurrentPositions", label: "Max open trades" },
  { key: "maxCorrelatedPositions", label: "Max same-bet trades" },
  { key: "maxDailyLossPct", label: "Daily loss limit", show: (v) => `${v}%` },
  { key: "maxConsecutiveLosses", label: "Losses before cooldown" },
  { key: "cooldownMinutes", label: "Cooldown (minutes)" },
  { key: "equityBrakeEnabled", label: "Equity brake", show: onOff },
  { key: "spreadGateEnabled", label: "Spread ceiling per pair", show: onOff },
  { key: "breakoutProtectionEnabled", label: "Partial / break-even", show: onOff },
  { key: "positionManagementEnabled", label: "Position management", show: onOff },
  { key: "tokyoRiskPerTradePct", label: "Tokyo risk", show: (v) => `${v}%` },
  { key: "autopilotSources", label: "Trades allowed", show: (v) => (Array.isArray(v) && v.length ? v.join(", ") : "all") },
];

/** RN port of forex-ai's ParityCard: live and demo settings side by side, with the differences marked. */
export function ParityCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const [open, setOpen] = useState(false);
  const { data } = usePolling(() => api.get<{ live: Cfg; demo: Cfg | null }>("/api/execution-config"), 5 * 60_000, isFocused);
  if (!data?.demo) return null;
  const { live, demo } = data;
  const differs = (f: (typeof FIELDS)[number]) => JSON.stringify(live[f.key]) !== JSON.stringify(demo[f.key]);
  const count = FIELDS.filter(differs).length;
  const fmt = (f: (typeof FIELDS)[number], cfg: Cfg) => (f.show ? f.show(cfg[f.key]) : String(cfg[f.key]));
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen(!open)}>
        <Text style={styles.title}>
          {open ? "▼" : "▶"} Live vs demo settings:{" "}
          <Text style={{ color: count === 0 ? DashboardColors.emerald : DashboardColors.amber }}>
            {count === 0 ? `all ${FIELDS.length} the same ✓` : `${count} different`}
          </Text>
        </Text>
      </Pressable>
      {open && (
        <View style={{ gap: 2, marginTop: 6 }}>
          {count > 0 && <Text style={[styles.row, { color: DashboardColors.amber }]}>Demo is not trading exactly like live. Differences are marked.</Text>}
          <View style={styles.line}>
            <Text style={[styles.cell, styles.head, { flex: 2 }]}>Setting</Text>
            <Text style={[styles.cell, styles.head]}>Live</Text>
            <Text style={[styles.cell, styles.head]}>Demo</Text>
          </View>
          {FIELDS.map((f) => (
            <View key={f.key} style={[styles.line, differs(f) && { backgroundColor: "rgba(245,158,11,0.12)" }]}>
              <Text style={[styles.cell, { flex: 2 }, differs(f) && { color: DashboardColors.amber }]}>{f.label}</Text>
              <Text style={[styles.cell, differs(f) && { color: DashboardColors.amber }]}>{fmt(f, live)}</Text>
              <Text style={[styles.cell, differs(f) && { color: DashboardColors.amber }]}>{fmt(f, demo)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 12 },
  title: { fontSize: 13, fontWeight: "700", color: DashboardColors.textPrimary },
  row: { fontSize: 11 },
  line: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  cell: { flex: 1, fontSize: 11, color: DashboardColors.textSecondary },
  head: { color: DashboardColors.textMuted, fontWeight: "700" },
});
