import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { decimals, formatDurationRange, formatPrice } from "@/lib/api/format";
import type { DurationStats, OpenPosition, Pair, PositionRiskAssessment, PositionsResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";
import { HABITS_POLL_MS, type TradingHabits } from "./HabitsCard";
import { TradeLightBadge } from "./TradeLightBadge";

// "Xm Ys" while under an hour (feels like it's actually counting, matching the 1s poll
// below), "Xh Ym" beyond that -- no days tier, since a position open that long is
// already well past where minute precision matters. Mirrors forex-ai's own
// PositionsPanel.tsx formatDuration.
function formatDuration(openedAt: number, now: number): string {
  const totalSeconds = Math.max(0, Math.floor((now - openedAt) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

// Real closed-trade duration data changes only when a trade actually closes -- far
// rarer than POLL_INTERVAL_MS's 1s cadence, so this gets its own slower interval.
const DURATION_POLL_INTERVAL_MS = 5 * 60_000;

// Quick nudge for the Adjust panel's +/- buttons below -- mirrors forex-ai web's own
// PositionsPanel.tsx (see its own doc comment): 0.1% of the position's live current
// price per click, pair-agnostic so it scales sensibly across wildly different price
// magnitudes without a per-instrument-tuned step size. Operator request, 2026-09-24.
const NUDGE_FRACTION = 0.001;

function nudgeValue(currentInput: string, currentPrice: number, pair: Pair, direction: 1 | -1): string {
  const parsed = Number(currentInput);
  const base = currentInput.trim() !== "" && Number.isFinite(parsed) ? parsed : currentPrice;
  const step = currentPrice * NUDGE_FRACTION;
  return (base + direction * step).toFixed(decimals(pair));
}

// Real dollar P/L the CURRENT text in an SL/TP field would produce if hit, measured from
// the position's own real entry (openPrice). Mirrors forex-ai web's own PositionsPanel.tsx
// (see its own doc comment) -- operator request, 2026-09-24: "counting in USD... when
// adjusting or adding". Returns null (never a fabricated number) when it can't be
// computed honestly -- empty/invalid input, or contractSize not yet available.
function dollarIfHit(input: string, position: OpenPosition): number | null {
  const target = Number(input);
  if (input.trim() === "" || !Number.isFinite(target) || position.contractSize === undefined) return null;
  const diff = position.direction === "long" ? target - position.openPrice : position.openPrice - target;
  return diff * position.contractSize * position.lots;
}

/** Whether an open, currently-losing position has already run longer than 75% of past
 * trades on this pair took to hit their own stop -- a real, data-grounded "this is
 * taking longer than usual to turn around" cue, never an automated close. The app
 * surfaces the signal; the human decides whether to close manually. */
function isRunningLongForALoss(position: OpenPosition, stats: DurationStats | null): boolean {
  if (position.profit >= 0 || position.openedAt === undefined) return false;
  if (stats?.stopLoss.status !== "calibrated" || stats.stopLoss.p75Ms === null) return false;
  return Date.now() - position.openedAt > stats.stopLoss.p75Ms;
}

// Same fix as forex-ai's own PositionsPanel.tsx tonight: 1s instead of 7s so the P/L
// number feels like it's actually counting, matching Exness's own platform -- safe to
// poll this fast since getOpenPositions is a cheap read of MetaApi's already-synced
// local terminal state, never a live broker round-trip. Already gated on `isFocused`
// below, so this only runs while the screen is actually visible.
const POLL_INTERVAL_MS = 1000;

const RISK_BADGE_COLOR: Record<PositionRiskAssessment["level"], string> = {
  aligned: DashboardColors.textMuted,
  caution: DashboardColors.amber,
  warning: DashboardColors.rose,
};

const RISK_BADGE_LABEL: Record<PositionRiskAssessment["level"], string> = {
  aligned: "Aligned",
  caution: "Caution",
  warning: "Warning",
};

function PositionRow({
  position,
  risk,
  showLight,
  isFocused,
  now,
}: {
  position: OpenPosition;
  risk: PositionRiskAssessment | undefined;
  showLight: boolean;
  isFocused: boolean;
  now: number;
}) {
  const api = useApi();
  const isLong = position.direction === "long";
  const inProfit = position.profit >= 0;
  const { data: durationStats } = usePolling(
    () => api.get<DurationStats>(`/api/trade-journal/duration?pair=${encodeURIComponent(position.pair as Pair)}`),
    DURATION_POLL_INTERVAL_MS,
    isFocused
  );
  const runningLong = isRunningLongForALoss(position, durationStats);
  const [closing, setClosing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [savingLevels, setSavingLevels] = useState(false);
  const [stopLossInput, setStopLossInput] = useState("");
  const [takeProfitInput, setTakeProfitInput] = useState("");

  // Real operator request, 2026-09-23: "always adjust on a trade that's on -- adjust my
  // position on trade", separate from ManualTradeCheck's own SL/TP fields (those only
  // ever apply before Place Buy/Sell, never to a position already running). Re-syncs
  // from the position's own live broker-side levels every time the panel is opened,
  // matching forex-ai's own PositionsPanel.tsx.
  function openAdjustPanel() {
    setStopLossInput(position.stopLoss !== undefined ? String(position.stopLoss) : "");
    setTakeProfitInput(position.takeProfit !== undefined ? String(position.takeProfit) : "");
    setAdjusting(true);
  }

  async function saveLevels() {
    const stopLoss = stopLossInput.trim() === "" ? undefined : Number(stopLossInput);
    const takeProfit = takeProfitInput.trim() === "" ? undefined : Number(takeProfitInput);
    if (stopLoss === undefined && takeProfit === undefined) {
      Alert.alert("Nothing to save", "Enter a stop-loss and/or take-profit price first.");
      return;
    }
    if ((stopLoss !== undefined && !Number.isFinite(stopLoss)) || (takeProfit !== undefined && !Number.isFinite(takeProfit))) {
      Alert.alert("Invalid price", "Stop-loss and take-profit must be numbers.");
      return;
    }
    setSavingLevels(true);
    try {
      const result = await api.post<{ success: boolean; error?: string; message?: string; trailingArmed?: boolean }>(
        `/api/positions/${encodeURIComponent(position.id)}/modify`,
        { stopLoss, takeProfit }
      );
      if (result.success === false) {
        Alert.alert(`Couldn't adjust ${position.pair}`, result.error ?? result.message ?? "unknown error");
        return;
      }
      if (result.trailingArmed) {
        Alert.alert(
          `${position.pair} adjusted`,
          "A trailing stop is already active on this position -- the broker may move the stop again on its own from here."
        );
      }
      setAdjusting(false);
      // No local state mutation on success -- PositionsList's own 1s poll picks up the
      // real new levels within a second, same as closeThisPosition's own comment above.
    } catch (err) {
      Alert.alert(`Couldn't adjust ${position.pair}`, err instanceof Error ? err.message : "Network error — try again");
    } finally {
      setSavingLevels(false);
    }
  }

  // Real operator request: bank a winning trade's profit right now rather than wait for
  // its take-profit to be hit (or reverse first) -- a genuine early-exit decision, not
  // an emergency stop, so this is deliberately separate from EmergencyStopControl.tsx's
  // "close ALL positions" panic button. Confirmed the same way that one is, since this
  // is equally irreversible once sent. Mirrors forex-ai's own PositionsPanel.tsx.
  async function closeThisPosition() {
    setClosing(true);
    try {
      await api.post(`/api/positions/${encodeURIComponent(position.id)}/close`);
      // No local state mutation on success -- PositionsList's own 1s poll picks up the
      // real closed state within a second, the same source of truth every other field
      // on this row already reads from.
    } catch (err) {
      Alert.alert("Couldn't close position", err instanceof Error ? err.message : "Network error — try again");
    } finally {
      setClosing(false);
    }
  }

  // "Lock profit" (forex-ai's lib/market/profitGuard.ts): moves the stop loss to lock in
  // half of the current open profit so the trade can't turn into a loss; TP untouched.
  const [locking, setLocking] = useState(false);
  async function lockProfit() {
    setLocking(true);
    try {
      await api.post(`/api/positions/${encodeURIComponent(position.id)}/lock-profit`);
      Alert.alert("Profit locked 🔒", `${position.pair}'s stop loss now locks in part of your profit — this trade can no longer turn into a loss.`);
    } catch (err) {
      Alert.alert(`Couldn't lock profit on ${position.pair}`, err instanceof Error ? err.message : "Network error — try again");
    } finally {
      setLocking(false);
    }
  }

  function confirmClose() {
    Alert.alert(
      `Close this ${position.pair} ${isLong ? "long" : "short"} now?`,
      `Current P/L: ${inProfit ? "+" : ""}${position.profit.toFixed(2)}. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Close now", style: "destructive", onPress: () => void closeThisPosition() },
      ]
    );
  }
  // Whichever side is actually relevant right now -- a losing position wants the
  // typical time-to-stop window, a winning one wants time-to-target instead. See
  // forex-ai's own PositionsPanel.tsx for the same reasoning.
  const relevantBucket = inProfit ? durationStats?.takeProfit : durationStats?.stopLoss;
  const stopLossDollar = adjusting ? dollarIfHit(stopLossInput, position) : null;
  const takeProfitDollar = adjusting ? dollarIfHit(takeProfitInput, position) : null;

  return (
    <View style={styles.row}>
      <View style={styles.topLine}>
        <View style={styles.leftGroup}>
          <Text style={[styles.direction, { color: isLong ? DashboardColors.emerald : DashboardColors.rose }]}>
            {isLong ? "LONG" : "SHORT"}
          </Text>
          <Text style={styles.pair}>{position.pair}</Text>
        </View>
        <Text style={[styles.profit, { color: inProfit ? DashboardColors.emerald : DashboardColors.rose }]}>
          {inProfit ? "+" : ""}
          {position.profit.toFixed(2)}
        </Text>
      </View>
      {showLight && risk && <TradeLightBadge risk={risk} />}
      {position.stopLoss !== undefined && position.takeProfit !== undefined && (
        <Text style={styles.meta}>
          {position.placedBy === "autopilot" ? "Autopilot's tested plan" : "Tested plan"}: let it reach its stop or its target. Closing early is what cut wins short before.
        </Text>
      )}
      <View style={styles.bottomLine}>
        <Text style={styles.meta}>{position.lots} lots</Text>
        <Text style={styles.meta}>
          {formatPrice(position.pair, position.openPrice)} → {formatPrice(position.pair, position.currentPrice)}
        </Text>
      </View>
      <View style={styles.closeRow}>
        {inProfit && (
          <Pressable disabled={locking} onPress={() => void lockProfit()} style={[styles.closeButton, styles.lockButton, locking && styles.disabled]}>
            <Text style={[styles.closeButtonText, styles.lockButtonText]}>{locking ? "Locking…" : "🔒 Lock profit"}</Text>
          </Pressable>
        )}
        <Pressable onPress={adjusting ? () => setAdjusting(false) : openAdjustPanel} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>{adjusting ? "Cancel" : "Adjust"}</Text>
        </Pressable>
        <Pressable disabled={closing} onPress={confirmClose} style={[styles.closeButton, closing && styles.disabled]}>
          <Text style={styles.closeButtonText}>{closing ? "Closing…" : "Close now"}</Text>
        </Pressable>
      </View>
      {adjusting && (
        <View style={styles.adjustPanel}>
          <View style={styles.adjustField}>
            <Text style={styles.adjustLabel}>Stop-loss</Text>
            <View style={styles.nudgeRow}>
              <Pressable
                onPress={() => setStopLossInput(nudgeValue(stopLossInput, position.currentPrice, position.pair, -1))}
                style={styles.nudgeButton}
              >
                <Text style={styles.nudgeButtonText}>−</Text>
              </Pressable>
              <TextInput
                value={stopLossInput}
                onChangeText={setStopLossInput}
                keyboardType="numeric"
                placeholder="price"
                style={styles.adjustInput}
                placeholderTextColor={DashboardColors.textMuted}
              />
              <Pressable
                onPress={() => setStopLossInput(nudgeValue(stopLossInput, position.currentPrice, position.pair, 1))}
                style={styles.nudgeButton}
              >
                <Text style={styles.nudgeButtonText}>+</Text>
              </Pressable>
            </View>
            {stopLossDollar !== null && (
              <Text style={[styles.dollarHint, { color: stopLossDollar < 0 ? DashboardColors.rose : DashboardColors.emerald }]}>
                If hit: {stopLossDollar >= 0 ? "+" : ""}
                {stopLossDollar.toFixed(2)}
              </Text>
            )}
          </View>
          <View style={styles.adjustField}>
            <Text style={styles.adjustLabel}>Take-profit</Text>
            <View style={styles.nudgeRow}>
              <Pressable
                onPress={() => setTakeProfitInput(nudgeValue(takeProfitInput, position.currentPrice, position.pair, -1))}
                style={styles.nudgeButton}
              >
                <Text style={styles.nudgeButtonText}>−</Text>
              </Pressable>
              <TextInput
                value={takeProfitInput}
                onChangeText={setTakeProfitInput}
                keyboardType="numeric"
                placeholder="price"
                style={styles.adjustInput}
                placeholderTextColor={DashboardColors.textMuted}
              />
              <Pressable
                onPress={() => setTakeProfitInput(nudgeValue(takeProfitInput, position.currentPrice, position.pair, 1))}
                style={styles.nudgeButton}
              >
                <Text style={styles.nudgeButtonText}>+</Text>
              </Pressable>
            </View>
            {takeProfitDollar !== null && (
              <Text style={[styles.dollarHint, { color: takeProfitDollar < 0 ? DashboardColors.rose : DashboardColors.emerald }]}>
                If hit: {takeProfitDollar >= 0 ? "+" : ""}
                {takeProfitDollar.toFixed(2)}
              </Text>
            )}
          </View>
          <Pressable disabled={savingLevels} onPress={saveLevels} style={[styles.saveButton, savingLevels && styles.disabled]}>
            <Text style={styles.saveButtonText}>{savingLevels ? "Saving…" : "Save"}</Text>
          </Pressable>
        </View>
      )}
      {/* Only for a trade this app itself placed -- openedAt is undefined for a position
          opened directly on the broker outside the app, and there's no real "when" to
          count from for those. Mirrors forex-ai's web PositionsPanel.tsx. */}
      {position.openedAt !== undefined && (
        <View style={styles.bottomLine}>
          <Text style={styles.meta}>Open for</Text>
          <Text style={styles.meta}>{formatDuration(position.openedAt, now)}</Text>
        </View>
      )}
      {/* A real, historically-grounded read on this pair's own past trades -- never a
          timing prediction for THIS position. Reassuring context on a winner, an
          explicit caution cue on a loser running past the typical time-to-stop window. */}
      {relevantBucket?.status === "calibrated" && relevantBucket.p25Ms !== null && relevantBucket.p75Ms !== null && (
        <View style={styles.bottomLine}>
          <Text style={styles.meta}>Typical {inProfit ? "time to target" : "time to stop"}</Text>
          <Text style={styles.meta}>{formatDurationRange(relevantBucket.p25Ms, relevantBucket.p75Ms)}</Text>
        </View>
      )}
      {runningLong && (
        <View style={styles.cautionBanner}>
          <Text style={styles.cautionText}>Open longer than 75% of past losses on this pair took to hit stop — worth a manual look.</Text>
        </View>
      )}
      {risk && (
        <View style={styles.riskLine}>
          <View style={[styles.riskBadge, { backgroundColor: `${RISK_BADGE_COLOR[risk.level]}26` }]}>
            <Text style={[styles.riskBadgeText, { color: RISK_BADGE_COLOR[risk.level] }]}>{RISK_BADGE_LABEL[risk.level]}</Text>
          </View>
          {risk.level !== "aligned" && (
            <View style={styles.riskTextGroup}>
              <Text style={styles.riskReason}>{risk.reason}</Text>
              {/* Mirrors forex-ai's web PositionsPanel.tsx -- only ever set for
                  "caution", a real current distance, never a time estimate. */}
              {risk.distancePct !== null && (
                <Text style={styles.riskDistance}>Gap: {risk.distancePct.toFixed(2)}% (smaller = closer to clearing)</Text>
              )}
            </View>
          )}
        </View>
      )}
      {/* A second, more precise read alongside the HTF-based badge above -- re-runs the
       * exact SMC + Signer B pipeline that originally justified this trade (see
       * positionRiskNarration.ts's assessSetupValidity on the web backend), not just the
       * broad regime/trend check risk.level already covers. Only shown when it's
       * actually available (a position this app itself placed, with current candle
       * history to re-check against) -- never a fabricated status for one opened
       * outside the app. Mirrors forex-ai's web PositionsPanel.tsx. */}
      {risk?.setup?.status === "invalidated" && (
        <View style={styles.invalidatedBanner}>
          <Text style={styles.invalidatedText}>🔴 Setup invalidated — {risk.setup.reason}</Text>
        </View>
      )}
      {risk?.setup?.status === "weakened" && (
        <View style={styles.weakenedBanner}>
          <Text style={styles.weakenedText}>🟡 Setup weakening — {risk.setup.reason}</Text>
        </View>
      )}
    </View>
  );
}

export function PositionsList() {
  const api = useApi();
  // Gated on tab focus -- the Dashboard tab stays mounted under NativeTabs even while
  // another tab is active.
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<PositionsResponse>("/api/positions"), POLL_INTERVAL_MS, isFocused);
  const { data: habits } = usePolling(() => api.get<TradingHabits>("/api/habits"), HABITS_POLL_MS, isFocused);

  // Drives the "Open for" duration above -- a real ticking clock, not just a value read
  // fresh on every poll-driven re-render (which would freeze between polls instead of
  // counting). Mirrors forex-ai's web PositionsPanel.tsx.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isFocused) return;
    const tickId = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tickId);
  }, [isFocused]);

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.heading}>Open positions {data ? `(${data.account})` : ""}</Text>
        <Text style={styles.tradesToday}>{data ? `${data.tradesToday} trades today` : ""}</Text>
      </View>
      {!data || data.positions.length === 0 ? (
        <Text style={styles.empty}>{data ? "No open positions." : "Loading positions…"}</Text>
      ) : (
        <View style={styles.list}>
          {data.positions.map((position) => (
            <PositionRow key={position.id} position={position} risk={data.risk[position.id]} showLight={habits?.tools?.tradeLight !== false} isFocused={isFocused} now={now} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lockButton: { borderColor: "rgba(52,211,153,0.45)", backgroundColor: "rgba(52,211,153,0.12)" },
  lockButtonText: { color: DashboardColors.emerald },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  heading: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: DashboardColors.textMuted },
  tradesToday: { fontSize: 10, color: DashboardColors.textMuted },
  empty: { textAlign: "center", paddingVertical: 24, color: DashboardColors.textMuted, fontSize: 13 },
  list: { gap: 8 },
  row: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 10 },
  topLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  leftGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  direction: { fontSize: 11, fontWeight: "800" },
  pair: { fontSize: 12, fontWeight: "700", color: DashboardColors.textPrimary },
  profit: { fontSize: 12, fontWeight: "700" },
  bottomLine: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  riskLine: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: DashboardColors.border },
  riskBadge: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  riskBadgeText: { fontSize: 9, fontWeight: "700" },
  riskTextGroup: { flex: 1, gap: 2 },
  riskReason: { fontSize: 10.5, lineHeight: 14, color: DashboardColors.textMuted },
  riskDistance: { fontSize: 9.5, lineHeight: 13, color: DashboardColors.textMuted, opacity: 0.75 },
  cautionBanner: {
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${DashboardColors.amber}4d`,
    backgroundColor: `${DashboardColors.amber}1a`,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  cautionText: { fontSize: 10.5, lineHeight: 14, color: DashboardColors.amber },
  invalidatedBanner: {
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${DashboardColors.rose}4d`,
    backgroundColor: `${DashboardColors.rose}1a`,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  invalidatedText: { fontSize: 10.5, lineHeight: 14, color: DashboardColors.rose },
  weakenedBanner: {
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${DashboardColors.amber}4d`,
    backgroundColor: `${DashboardColors.amber}1a`,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  weakenedText: { fontSize: 10.5, lineHeight: 14, color: DashboardColors.amber },
  closeRow: { marginTop: 6, flexDirection: "row", justifyContent: "flex-end", gap: 6 },
  closeButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  closeButtonText: { fontSize: 10.5, fontWeight: "700", color: DashboardColors.textPrimary },
  disabled: { opacity: 0.6 },
  adjustPanel: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surface,
    padding: 8,
  },
  adjustField: { gap: 2 },
  adjustLabel: { fontSize: 9.5, color: DashboardColors.textMuted },
  nudgeRow: { flexDirection: "row", alignItems: "stretch", gap: 3 },
  adjustInput: {
    width: 64,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 6,
    paddingVertical: 5,
    fontSize: 12,
    color: DashboardColors.textPrimary,
  },
  nudgeButton: {
    width: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
  },
  nudgeButtonText: { fontSize: 13, fontWeight: "700", color: DashboardColors.textPrimary },
  dollarHint: { fontSize: 9.5, fontWeight: "700", marginTop: 2 },
  saveButton: { borderRadius: 8, backgroundColor: DashboardColors.sky, paddingHorizontal: 12, paddingVertical: 7 },
  saveButtonText: { fontSize: 11, fontWeight: "700", color: "#fff" },
});
