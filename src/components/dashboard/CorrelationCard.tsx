import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import type { CorrelationResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

const POLL_INTERVAL_MS = 30000;

function formatAge(ms: number | null): string {
  if (ms === null) return "not yet computed";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  return `${(minutes / 60).toFixed(1)}h ago`;
}

// forex-ai's rollingCorrelation.ts defaults, used only if the server doesn't send them.
const STRONG_FALLBACK = 0.8;
const EXTREME_FALLBACK = 0.9;

/** Same bands and wording as forex-ai's CorrelationPanel.tsx tierLabel. */
function tierLabel(magnitude: number, thresholds: { base: number; strong: number; extreme: number }): { label: string; color: string } | null {
  if (magnitude >= thresholds.extreme) return { label: "extreme — new trades blocked", color: DashboardColors.rose };
  if (magnitude >= thresholds.strong) return { label: "strong — size cut to 60%", color: DashboardColors.orange };
  if (magnitude >= thresholds.base) return { label: "moderate — size cut to 70%", color: DashboardColors.amber };
  return null;
}

/**
 * "What's actually correlated right now" -- the real rolling Pearson correlation
 * matrix the correlated-exposure risk gate uses (see forex-ai's riskManager.ts /
 * rollingCorrelation.ts). Diagnostic only -- never itself blocks or alters execution.
 * Sign matters: positive correlation means two pairs move together (same-direction
 * positions compound risk), negative means they move oppositely (opposite-direction
 * positions compound risk instead). RN port of forex-ai's CorrelationPanel.tsx.
 * Memoized (zero props) and gated on tab focus -- Settings stays mounted under
 * NativeTabs even while another tab is active.
 */
export const CorrelationCard = memo(function CorrelationCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<CorrelationResponse>("/api/correlation"), POLL_INTERVAL_MS, isFocused);

  if (!data) return null;

  const thresholds = {
    base: data.threshold,
    strong: data.strongThreshold ?? STRONG_FALLBACK,
    extreme: data.extremeThreshold ?? EXTREME_FALLBACK,
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Pair correlation</Text>
      <Text style={styles.subtitle}>What the correlated-exposure risk gate is using right now.</Text>

      {data.entries.length === 0 ? (
        <Text style={styles.emptyText}>
          Not enough daily candle history yet — the risk gate falls back to the static USD-direction/commodity-complex
          grouping in the meantime.
        </Text>
      ) : (
        <>
          <Text style={styles.meta}>
            Computed {formatAge(data.computedAtAgeMs)} from {data.entries[0]?.sampleSize ?? "?"}-day daily returns
          </Text>
          <View style={styles.table}>
            {data.entries.map((entry, index) => {
              const tier = tierLabel(Math.abs(entry.correlation), thresholds);
              return (
                <View key={`${entry.pairA}-${entry.pairB}`} style={[styles.row, index > 0 && styles.rowDivider]}>
                  <View style={styles.line}>
                    <Text style={styles.pairText}>
                      {entry.pairA} / {entry.pairB}
                    </Text>
                    <Text style={[styles.value, tier ? [styles.flaggedValue, { color: tier.color }] : styles.cellText]}>
                      {entry.correlation >= 0 ? "+" : ""}
                      {entry.correlation.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.line}>
                    <Text style={[styles.tierText, { color: tier ? tier.color : DashboardColors.textMuted }]}>
                      {tier ? tier.label : "normal size"}
                    </Text>
                    <Text style={styles.sampleText}>{entry.sampleSize}d</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { gap: 8 },
  title: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: DashboardColors.textMuted },
  subtitle: { fontSize: 11, color: DashboardColors.textMuted, lineHeight: 15 },
  emptyText: { fontSize: 12, color: DashboardColors.textMuted, lineHeight: 16 },
  meta: { fontSize: 10, color: DashboardColors.textMuted },
  table: { borderRadius: 10, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, overflow: "hidden" },
  // Two stacked lines per pair instead of columns, so it fits any phone width and the
  // larger accessibility font sizes without clipping.
  row: { paddingHorizontal: 10, paddingVertical: 8, gap: 3 },
  rowDivider: { borderTopWidth: 1, borderTopColor: DashboardColors.border },
  line: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  pairText: { flexShrink: 1, fontSize: 12, color: DashboardColors.textPrimary, fontWeight: "600" },
  value: { flexShrink: 0, fontSize: 12, fontVariant: ["tabular-nums"] },
  cellText: { color: DashboardColors.textSecondary },
  flaggedValue: { fontWeight: "700" },
  tierText: { flexShrink: 1, fontSize: 11 },
  sampleText: { flexShrink: 0, fontSize: 10, color: DashboardColors.textMuted, fontVariant: ["tabular-nums"] },
});
