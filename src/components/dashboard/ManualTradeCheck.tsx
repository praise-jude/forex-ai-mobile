import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused } from "expo-router";
import {
  PAIRS,
  type EngineModeResponse,
  type ExecuteResponse,
  type JournalEntry,
  type MarketRegime,
  type Pair,
  type PerformanceStats,
  type Signal,
} from "@/lib/api/types";
import { ApiError, useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { MARKET_NEWS_POLL_MS, type MarketNews } from "./MarketNewsCard";
import { HABITS_POLL_MS, type TradingHabits } from "./HabitsCard";
import { TermHelp } from "./TradingWords";
import { MarketSigns } from "./MarketSigns";
import { checkTrade } from "@/lib/market/tradeCheck";
import { useSettings } from "@/lib/api/SettingsContext";
import { executeSignalRequest } from "@/lib/api/executionClient";
import { formatPrice } from "@/lib/api/format";
import { describeExecuteResponse } from "./TradeProposalCard";
import { buildConfirmPhrase } from "@/lib/voice/grammar";
import { DashboardColors } from "@/constants/dashboardColors";
import type { ManualPlan } from "@/lib/market/manualPlan";

interface ManualSignalResponse {
  signal?: Signal;
  error?: string;
}

interface SuggestResponse {
  entry?: number;
  regime?: MarketRegime;
  confidence?: number | null;
  suggestionSource?: "structure" | "atr";
  stopLoss?: number;
  takeProfit?: number;
  error?: string;
}

interface ManualPairStat {
  pair: Pair;
  count: number;
  winRate: number;
  averageR: number | null;
}

interface ManualPerformance {
  overall: { count: number; winRate: number; averageR: number | null };
  byPair: ManualPairStat[];
}

/** Mirrors forex-ai web's own summarizeManualPerformance exactly -- real win rate/R for
 * the operator's OWN manual trades, broken down by pair, built from the same raw
 * journal entries the rest of the dashboard already fetches. */
function summarizeManualPerformance(entries: JournalEntry[]): ManualPerformance {
  const manual = entries.filter((e) => e.context?.source === "manual");
  const byPairMap = new Map<Pair, JournalEntry[]>();
  for (const e of manual) {
    const bucket = byPairMap.get(e.pair);
    if (bucket) bucket.push(e);
    else byPairMap.set(e.pair, [e]);
  }
  const statsFor = (group: JournalEntry[]): { count: number; winRate: number; averageR: number | null } => {
    const count = group.length;
    const wins = group.filter((e) => e.profit > 0).length;
    const winRate = count === 0 ? 0 : (wins / count) * 100;
    const rValues = group.map((e) => e.rMultiple).filter((r): r is number => r !== null);
    const averageR = rValues.length === 0 ? null : rValues.reduce((sum, r) => sum + r, 0) / rValues.length;
    return { count, winRate, averageR };
  };
  const byPair = [...byPairMap.entries()]
    .map(([p, group]) => ({ pair: p, ...statsFor(group) }))
    .sort((a, b) => b.count - a.count);
  return { overall: statsFor(manual), byPair };
}

// Mirrors forex-ai web's own MIN_CONFIDENCE_TO_PLACE_MANUAL / lib/market/manualConfidenceCheck.ts
// -- purely informational here (operator request, 2026-09-23: this panel is for placing
// a trade on the operator's own read of the market, so it never blocks on this number --
// only "Check a pair" enforces it server-side). Shown so there's still a real number in
// front of the operator before they tap, never a reason the button is disabled.
const MIN_CONFIDENCE_TO_PLACE_MANUAL = 70;

/** One plain sentence covering exactly what will happen at each price level -- mirrors
 * forex-ai's web manualTradeSuggestion.ts's describeManualTradePlan exactly (see that
 * file's own doc comment); hand-copied here for the same reason every other type/helper
 * in this app is (see lib/api/types.ts's own top-of-file note) -- this app isn't set up
 * as a monorepo-shared library with the web app. */
function describeManualTradePlan(pair: Pair, direction: "long" | "short", entry: number, stopLoss: number, takeProfit: number): string {
  const action = direction === "long" ? "Buy" : "Sell";
  const worseWord = direction === "long" ? "falls" : "rises";
  const betterWord = direction === "long" ? "rises" : "falls";
  return (
    `${action} ${pair} now, around ${formatPrice(pair, entry)}. ` +
    `If price ${worseWord} to ${formatPrice(pair, stopLoss)}, this trade exits automatically to limit the loss. ` +
    `If price ${betterWord} to ${formatPrice(pair, takeProfit)}, this trade exits automatically to lock in the profit.`
  );
}

type RangePerformanceTone = "warning" | "neutral" | "positive";

// Same thresholds/reasoning as forex-ai's web manualTradeSuggestion.ts's
// describeRangePerformance -- hand-copied here for the same reason describeManualTradePlan
// above is. Below 1.0, gross losses genuinely exceed gross profit in this regime; 1.0-1.5
// is real but thin.
const LOSING_PROFIT_FACTOR = 1.0;
const MARGINAL_PROFIT_FACTOR = 1.5;

/**
 * Fixes a real bug: this banner used to hardcode "occasional losses... have outweighed
 * the many small wins" for every profitFactor value, because that was true when the
 * warning was first written but the text was never made to actually depend on the
 * number -- so a genuinely great profit factor (e.g. 17.77) still rendered the same
 * "losses outweigh wins" claim, the opposite of what that number means (grossProfit /
 * grossLoss > 1 means profitable). Never a block either way.
 */
function describeRangePerformance(pair: Pair, performance: { count: number; winRate: number; profitFactor: number | null }): { tone: RangePerformanceTone; text: string } {
  const { count, winRate, profitFactor } = performance;
  const track = `${winRate.toFixed(0)}% win rate across ${count} trades`;
  const intro = `${pair} is currently in a range regime. Your own history trading range conditions:`;

  if (profitFactor === null) {
    return { tone: "neutral", text: `${intro} ${track}, with no losing range-regime trades on record yet to measure a profit factor against.` };
  }
  if (profitFactor < LOSING_PROFIT_FACTOR) {
    return {
      tone: "warning",
      text: `${intro} ${track}, but a ${profitFactor.toFixed(2)} profit factor -- occasional losses in this regime have outweighed the many small wins. Not a block, just the real number before you place it.`,
    };
  }
  if (profitFactor < MARGINAL_PROFIT_FACTOR) {
    return { tone: "neutral", text: `${intro} ${track} and a ${profitFactor.toFixed(2)} profit factor -- roughly breaking even here once losses are weighed against the wins.` };
  }
  return {
    tone: "positive",
    text: `${intro} ${track} and a ${profitFactor.toFixed(2)} profit factor -- this regime has actually been solidly profitable for you. Still the real number before you place it, not a recommendation.`,
  };
}

// Overrides regimeWarningText's own default amber styling below for the neutral/positive
// tones -- warning keeps that default (an empty override), so this map only needs an
// entry for the two tones that actually differ from it.
const RANGE_PERFORMANCE_STYLE: Record<RangePerformanceTone, { color?: string; backgroundColor?: string }> = {
  warning: {},
  neutral: { color: DashboardColors.textSecondary, backgroundColor: DashboardColors.surfaceAlt },
  positive: { color: DashboardColors.emerald, backgroundColor: DashboardColors.emeraldBg },
};
const RANGE_PERFORMANCE_ICON: Record<RangePerformanceTone, string> = { warning: "⚠️", neutral: "ℹ️", positive: "✅" };

/**
 * Mirrors forex-ai's web ManualTradeWidget.tsx. Pick a pair and Buy/Sell, the AI fills in
 * a suggested stop-loss/take-profit from that pair's own real recent volatility (the same
 * /api/signals/manual/suggest endpoint the web widget calls), review or edit, then place --
 * entirely the operator's own call, independent of whether the SMC/range engines currently
 * see a qualifying setup. Two-step, same as every other manual execution path in this app:
 * registers the hand-built trade as a real signal (/api/signals/manual), then executes it
 * through the exact same /api/signals/{id}/execute route (and all its risk checks) every
 * other signal uses. No embedded chart here (unlike the web version originally had) --
 * confirmed real cause of extra background load/page-load issues there, and the
 * AI-suggested price already covers what the chart was for.
 */
/** Set by ManualIdeasPanel's "Load" -- a new `nonce` re-applies even the same pair/direction. */
export interface ManualTradePrefill {
  pair: Pair;
  direction: "long" | "short";
  nonce: number;
  /** The London card's tested plan pins these instead of the usual suggestion. */
  stopLoss?: number;
  takeProfit?: number;
}

export function ManualTradeCheck({
  prefill,
  onPlanChange,
  onShowOnChart,
}: {
  prefill?: ManualTradePrefill | null;
  /** Receives the complete plan (or null) so the chart and Explain card can show it before placing. */
  onPlanChange?: (plan: ManualPlan | null) => void;
  /** "Show on chart (A -> B)" -- the dashboard selects the pair and scrolls to the chart. */
  onShowOnChart?: (pair: Pair) => void;
} = {}) {
  const api = useApi();
  const { serverUrl, authHeader } = useSettings();
  const [pair, setPair] = useState<Pair>(PAIRS[0]);
  const isFocused = useIsFocused();
  const { data: news } = usePolling(() => api.get<MarketNews>("/api/market-news"), MARKET_NEWS_POLL_MS, isFocused);
  const newsWarning = news?.warnings?.[pair];
  const { data: habits } = usePolling(() => api.get<TradingHabits>("/api/habits"), HABITS_POLL_MS, isFocused);
  const showWords = habits?.tools?.words !== false;
  const [direction, setDirection] = useState<"long" | "short">("long");
  // Applied during render (React's "adjust state when a prop changes" pattern) rather than
  // in an effect, so the suggestion fetch below re-runs for the loaded pair/direction.
  const [appliedPrefillNonce, setAppliedPrefillNonce] = useState<number | null>(null);
  const [entry, setEntry] = useState<number | null>(null);
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  // Levels pinned by the London card's tested plan: the SL/TP suggestion below leaves them alone.
  const [pinned, setPinned] = useState<{ pair: Pair; direction: "long" | "short" } | null>(null);
  if (prefill && prefill.nonce !== appliedPrefillNonce && PAIRS.includes(prefill.pair)) {
    setAppliedPrefillNonce(prefill.nonce);
    setPair(prefill.pair);
    setDirection(prefill.direction);
    if (prefill.stopLoss !== undefined && prefill.takeProfit !== undefined) {
      setPinned({ pair: prefill.pair, direction: prefill.direction });
      setStopLoss(formatPrice(prefill.pair, prefill.stopLoss));
      setTakeProfit(formatPrice(prefill.pair, prefill.takeProfit));
    } else {
      setPinned(null);
    }
  }
  const [riskPct, setRiskPct] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placeResult, setPlaceResult] = useState<ExecuteResponse | null>(null);
  const [regime, setRegime] = useState<MarketRegime | undefined>(undefined);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [suggestionSource, setSuggestionSource] = useState<"structure" | "atr" | null>(null);
  const [rangePerformance, setRangePerformance] = useState<PerformanceStats | null>(null);
  const [manualPerformance, setManualPerformance] = useState<ManualPerformance | null>(null);
  const [defaultRiskPct, setDefaultRiskPct] = useState<number | null>(null);

  useEffect(() => {
    api
      .get<EngineModeResponse>("/api/engine-mode")
      .then((body) => {
        setRiskPct(body.riskPerTradePct);
        setDefaultRiskPct(body.riskPerTradePct);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirrors forex-ai's web ManualTradeWidget.tsx -- the operator's OWN whole-account
  // track record trading during a "range" regime, confirmed from a direct journal review
  // (2026-09-08): every significant loss on record was "range"-tagged, several times
  // larger than the many small range-regime wins around them. Never a block -- just the
  // real risk made visible before the click. Also computes the operator's own manual-
  // trade-specific performance by pair (see summarizeManualPerformance above) from the
  // same fetch, same reasoning: real evidence before the click, operator request 2026-09-19.
  useEffect(() => {
    api
      .get<{ breakdownByRegime?: Record<string, PerformanceStats>; entries?: JournalEntry[] }>("/api/trade-journal")
      .then((body) => {
        const range = body.breakdownByRegime?.range;
        if (range && range.count > 0) setRangePerformance(range);
        if (body.entries) setManualPerformance(summarizeManualPerformance(body.entries));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-fills a starting stop-loss/take-profit whenever the pair or direction changes --
  // see the web widget's own doc comment on why (the operator's job is then just to
  // glance and place, not compute levels from scratch). Never overwrites a value while a
  // request is in flight for a pair/direction combo that's already been superseded.
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the old pair's reading while the new one loads, the external fetch below.
    setConfidence(null);
    setSuggestionSource(null);
    api
      .get<SuggestResponse>(`/api/signals/manual/suggest?pair=${encodeURIComponent(pair)}&direction=${direction}`)
      .then((body) => {
        if (cancelled) return;
        if (typeof body.entry === "number") setEntry(body.entry);
        setRegime(body.regime);
        setConfidence(typeof body.confidence === "number" ? body.confidence : null);
        setSuggestionSource(body.suggestionSource ?? null);
        if (pinned && pinned.pair === pair && pinned.direction === direction) return;
        if (typeof body.stopLoss === "number" && typeof body.takeProfit === "number") {
          setStopLoss(formatPrice(pair, body.stopLoss));
          setTakeProfit(formatPrice(pair, body.takeProfit));
        }
      })
      .catch(() => {
        // Best-effort -- the operator can still type their own levels if this fails.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair, direction]);

  async function placeTrade() {
    setError(null);
    setPlaceResult(null);
    const stopLossNum = Number(stopLoss);
    const takeProfitNum = Number(takeProfit);
    if (!stopLoss || !Number.isFinite(stopLossNum)) {
      setError("Enter a stop-loss price.");
      return;
    }
    if (!takeProfit || !Number.isFinite(takeProfitNum)) {
      setError("Enter a take-profit price.");
      return;
    }

    setSubmitting(true);
    try {
      const body = await api.post<ManualSignalResponse>("/api/signals/manual", {
        pair,
        direction,
        stopLoss: stopLossNum,
        takeProfit: takeProfitNum,
      });
      if (!body.signal) {
        setError(body.error ?? "Couldn't place that trade.");
        return;
      }
      const execResult = await executeSignalRequest(serverUrl, authHeader, body.signal.id, buildConfirmPhrase(body.signal), riskPct);
      setPlaceResult(execResult);
      if (execResult.status === "filled") {
        setStopLoss("");
        setTakeProfit("");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach the server -- check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const planText =
    entry !== null && Number.isFinite(Number(stopLoss)) && Number.isFinite(Number(takeProfit))
      ? describeManualTradePlan(pair, direction, entry, Number(stopLoss), Number(takeProfit))
      : null;

  // Publishes the plan for the chart (A -> B with SL) and the Explain card, mirroring
  // web ManualTradeWidget's MANUAL_PLAN_EVENT. Cleared whenever it isn't complete.
  const stopLossNum = Number(stopLoss);
  const takeProfitNum = Number(takeProfit);
  const planComplete = entry !== null && stopLoss !== "" && takeProfit !== "" && Number.isFinite(stopLossNum) && Number.isFinite(takeProfitNum);
  useEffect(() => {
    onPlanChange?.(planComplete ? { pair, direction, entry: entry as number, stopLoss: stopLossNum, takeProfit: takeProfitNum, confidence } : null);
  }, [onPlanChange, planComplete, pair, direction, entry, stopLossNum, takeProfitNum, confidence]);
  useEffect(() => () => onPlanChange?.(null), [onPlanChange]);

  // Real, live confidence for this exact pair/direction -- informational only, never
  // disables the button (see MIN_CONFIDENCE_TO_PLACE_MANUAL's own comment above). Null
  // means no engine currently has a qualifying signal this direction at all.
  const lowConfidence = confidence === null || confidence < MIN_CONFIDENCE_TO_PLACE_MANUAL;

  // Mirrors lib/market/riskOverride.ts's own ceiling exactly (web's forex-ai
  // ManualTradeWidget.tsx has the identical constants) -- the server enforces this
  // regardless, this is purely so the operator sees why a value gets capped.
  const RISK_MAX_OVERRIDE_MULTIPLE = 3;
  const RISK_ABSOLUTE_CEILING_PCT = 2;
  const riskCeiling =
    defaultRiskPct !== null ? Math.min(defaultRiskPct * RISK_MAX_OVERRIDE_MULTIPLE, RISK_ABSOLUTE_CEILING_PCT) : RISK_ABSOLUTE_CEILING_PCT;
  const riskExceedsCeiling = riskPct > riskCeiling;
  const tradeCheck =
    habits?.tools?.tradeCheck !== false && entry !== null && stopLoss !== "" && takeProfit !== ""
      ? checkTrade({ direction, entry, stopLoss: Number(stopLoss), takeProfit: Number(takeProfit), equity: habits?.equity ?? null, riskPct: Math.min(riskPct, riskCeiling) })
      : null;
  const thisPairPerformance = manualPerformance?.byPair.find((p) => p.pair === pair);

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Manual trade</Text>
      <Text style={styles.subtext}>
        Place a trade you decide on yourself, whether or not the AI currently sees a qualifying setup. Pick a pair and Buy/Sell --
        the AI fills in a suggested stop-loss and take-profit for you, which you can leave as-is or edit before placing.
      </Text>

      {manualPerformance && manualPerformance.overall.count > 0 && (
        <View style={styles.performancePanel}>
          <Text style={styles.performanceLabel}>Your manual trade record</Text>
          <Text style={styles.performanceText}>
            {manualPerformance.overall.count} trade{manualPerformance.overall.count === 1 ? "" : "s"} · {manualPerformance.overall.winRate.toFixed(0)}% win
            {manualPerformance.overall.averageR !== null &&
              ` · ${manualPerformance.overall.averageR >= 0 ? "+" : ""}${manualPerformance.overall.averageR.toFixed(2)}R avg`}
          </Text>
          {thisPairPerformance && thisPairPerformance.count > 0 && (
            <Text style={styles.performanceSubtext}>
              {pair} specifically: {thisPairPerformance.count} trade{thisPairPerformance.count === 1 ? "" : "s"},{" "}
              {thisPairPerformance.winRate.toFixed(0)}% win
              {thisPairPerformance.averageR !== null &&
                `, ${thisPairPerformance.averageR >= 0 ? "+" : ""}${thisPairPerformance.averageR.toFixed(2)}R avg`}
            </Text>
          )}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pairRow}>
        {PAIRS.map((p) => {
          const selected = p === pair;
          return (
            <Pressable
              key={p}
              onPress={() => setPair(p)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${p}`}
              accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{p}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.directionRow}>
        <Pressable
          onPress={() => setDirection("long")}
          style={[styles.directionButton, styles.directionButtonLeft, direction === "long" && styles.buyButtonSelected]}
        >
          <Text style={[styles.directionButtonText, direction === "long" && styles.directionButtonTextSelected]}>Buy</Text>
        </Pressable>
        <Pressable
          onPress={() => setDirection("short")}
          style={[styles.directionButton, styles.directionButtonRight, direction === "short" && styles.sellButtonSelected]}
        >
          <Text style={[styles.directionButtonText, direction === "short" && styles.directionButtonTextSelected]}>Sell</Text>
        </Pressable>
      </View>

      {entry !== null && (
        <Text style={styles.priceText}>
          Current price: <Text style={styles.priceValue}>{formatPrice(pair, entry)}</Text>
        </Text>
      )}

      {regime === "range" && rangePerformance && (() => {
        const narrative = describeRangePerformance(pair, rangePerformance);
        return (
          <Text style={[styles.regimeWarningText, RANGE_PERFORMANCE_STYLE[narrative.tone]]}>
            {RANGE_PERFORMANCE_ICON[narrative.tone]} {narrative.text}
          </Text>
        );
      })()}

      {planText ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.planText}>{planText}</Text>
          {onShowOnChart && (
            <Pressable style={styles.showOnChart} onPress={() => onShowOnChart(pair)}>
              <Text style={styles.showOnChartText}>Show on chart (A → B)</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <Text style={styles.hintText}>Stop-loss and take-profit below are AI-suggested from this pair&rsquo;s recent volatility.</Text>
      )}
      <Text style={styles.hintText}>
        {suggestionSource === "structure"
          ? "Suggested levels are the real detected setup's own stop/target, not a generic estimate."
          : "Suggested levels are a volatility-based estimate (no live setup detected yet in this direction)."}
      </Text>

      <View style={styles.fieldsRow}>
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Stop-loss</Text>
            {showWords && <TermHelp term="stopLoss" />}
          </View>
          <TextInput value={stopLoss} onChangeText={setStopLoss} keyboardType="numeric" placeholder="price" style={styles.fieldInput} />
        </View>
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Take-profit</Text>
            {showWords && <TermHelp term="takeProfit" />}
          </View>
          <TextInput value={takeProfit} onChangeText={setTakeProfit} keyboardType="numeric" placeholder="price" style={styles.fieldInput} />
          {/* Quick TP: target at the same distance as the stop (1:1) -- reached far more
              often, smaller wins. Mirrors forex-ai's ManualTradeWidget. */}
          <Pressable
            disabled={entry === null || stopLoss === "" || !Number.isFinite(Number(stopLoss))}
            onPress={() => {
              if (entry === null) return;
              const distance = Math.abs(entry - Number(stopLoss));
              if (!(distance > 0)) return;
              setTakeProfit(formatPrice(pair, direction === "long" ? entry + distance : entry - distance));
            }}
            style={styles.quickTp}
          >
            <Text style={styles.quickTpText}>⚡ Quick TP 1:1</Text>
          </Pressable>
        </View>
        <View style={styles.riskField}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Risk %</Text>
            {showWords && <TermHelp term="riskPercent" />}
          </View>
          <TextInput
            value={String(riskPct)}
            onChangeText={(text) => {
              // Number(text) || riskPct previously discarded "0" (falsy) and reverted to
              // the stale value instead of accepting it -- Number.isFinite lets a real 0%
              // through while still rejecting non-numeric input.
              const parsed = Number(text);
              if (Number.isFinite(parsed)) setRiskPct(parsed);
            }}
            keyboardType="numeric"
            style={[styles.riskInput, riskExceedsCeiling && styles.riskInputExceeded]}
          />
          {riskExceedsCeiling && <Text style={styles.riskCeilingText}>Capped to {riskCeiling.toFixed(2)}% when placed.</Text>}
        </View>
      </View>

      {habits?.tools?.marketSigns !== false && <MarketSigns key={`${pair}:${direction}`} pair={pair} direction={direction} />}
      {tradeCheck && (
        <View style={[styles.tradeCheck, tradeCheck.tone === "good" ? styles.tradeCheckGood : tradeCheck.tone === "warning" ? styles.tradeCheckWarning : styles.tradeCheckProblem]}>
          <View style={styles.tradeCheckHeader}>
            <Text style={styles.tradeCheckMessage}>{tradeCheck.message}</Text>
            {showWords && <TermHelp term="rewardToRisk" />}
          </View>
          {tradeCheck.money && (
            <>
              <Text style={styles.tradeCheckMoney}>{tradeCheck.money}</Text>
              <Text style={styles.tradeCheckNote}>Before spread. A wide stop can risk more, because the broker has a smallest trade size.</Text>
            </>
          )}
        </View>
      )}
      {newsWarning && <Text style={styles.newsWarning}>{newsWarning}</Text>}
      {habits?.warning && <Text style={styles.habitWarning}>{habits.warning}</Text>}

      <Pressable
        onPress={placeTrade}
        disabled={submitting}
        style={[
          styles.placeButton,
          direction === "long" ? styles.placeButtonBuy : styles.placeButtonSell,
          submitting && styles.placeButtonDisabled,
        ]}
      >
        {submitting ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Text style={styles.placeButtonText}>{direction === "long" ? "🟢 Place Buy" : "🔴 Place Sell"}</Text>
        )}
      </Pressable>

      {lowConfidence && (
        <Text style={styles.lowConfidenceText}>
          {confidence === null
            ? `No engine currently has a qualifying ${direction} setup on ${pair} right now -- your own call.`
            : `Live confidence for this ${direction} setup is ${confidence.toFixed(0)}%, below the ${MIN_CONFIDENCE_TO_PLACE_MANUAL}% floor -- your own call.`}
        </Text>
      )}
      {!lowConfidence && confidence !== null && <Text style={styles.confidenceText}>Live confidence: {confidence.toFixed(0)}%</Text>}

      {error && <Text style={styles.errorText}>{error}</Text>}
      {placeResult && <Text style={styles.placeResultText}>{describeExecuteResponse(placeResult)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  newsWarning: { borderRadius: 8, backgroundColor: DashboardColors.roseBg, padding: 10, fontSize: 14, fontWeight: "700", color: DashboardColors.rose },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  tradeCheck: { borderRadius: 8, borderWidth: 1, padding: 10, gap: 3 },
  tradeCheckGood: { borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.1)" },
  tradeCheckWarning: { borderColor: "rgba(245,158,11,0.35)", backgroundColor: "rgba(245,158,11,0.12)" },
  tradeCheckProblem: { borderColor: "rgba(244,63,94,0.35)", backgroundColor: DashboardColors.roseBg },
  tradeCheckHeader: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  tradeCheckMessage: { flex: 1, fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  tradeCheckMoney: { fontSize: 14, color: DashboardColors.textPrimary },
  tradeCheckNote: { fontSize: 11, color: DashboardColors.textMuted },
  habitWarning: { borderRadius: 8, backgroundColor: "rgba(245,158,11,0.12)", padding: 10, fontSize: 14, fontWeight: "700", color: DashboardColors.amber },
  quickTp: { marginTop: 6, alignSelf: "flex-start", borderRadius: 6, borderWidth: 1, borderColor: "rgba(245,158,11,0.45)", paddingHorizontal: 8, paddingVertical: 4 },
  quickTpText: { fontSize: 11, fontWeight: "700", color: DashboardColors.amber },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surface,
    padding: 12,
    gap: 10,
  },
  heading: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: DashboardColors.textMuted },
  subtext: { fontSize: 11, color: DashboardColors.textMuted, lineHeight: 16 },
  pairRow: { gap: 6, paddingRight: 8 },
  chip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipSelected: { borderColor: DashboardColors.sky, backgroundColor: DashboardColors.skyBg },
  chipText: { fontSize: 11, fontWeight: "600", color: DashboardColors.textSecondary },
  chipTextSelected: { color: DashboardColors.sky },
  directionRow: { flexDirection: "row", borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: DashboardColors.border },
  directionButton: { flex: 1, paddingVertical: 8, alignItems: "center", backgroundColor: DashboardColors.surfaceAlt },
  directionButtonLeft: {},
  directionButtonRight: {},
  buyButtonSelected: { backgroundColor: DashboardColors.emeraldStrong },
  sellButtonSelected: { backgroundColor: DashboardColors.roseStrong },
  directionButtonText: { fontSize: 13, fontWeight: "700", color: DashboardColors.textSecondary },
  directionButtonTextSelected: { color: "#fff" },
  priceText: { fontSize: 12, color: DashboardColors.textMuted },
  priceValue: { fontWeight: "700", color: DashboardColors.textPrimary },
  showOnChart: { alignSelf: "flex-start", borderRadius: 8, borderWidth: 1, borderColor: "rgba(14,165,233,0.45)", backgroundColor: "rgba(14,165,233,0.12)", paddingHorizontal: 12, paddingVertical: 7 },
  showOnChartText: { fontSize: 12, fontWeight: "700", color: "#7dd3fc" },
  planText: {
    fontSize: 13,
    color: DashboardColors.sky,
    backgroundColor: DashboardColors.skyBg,
    borderRadius: 8,
    padding: 10,
    lineHeight: 18,
  },
  hintText: { fontSize: 11, color: DashboardColors.textMuted },
  regimeWarningText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: DashboardColors.amber,
    backgroundColor: DashboardColors.amberBg,
    borderRadius: 8,
    padding: 10,
  },
  fieldsRow: { flexDirection: "row", gap: 8 },
  field: { flex: 1 },
  fieldLabel: { fontSize: 11, color: DashboardColors.textMuted, marginBottom: 4 },
  fieldInput: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 6,
    color: DashboardColors.textPrimary,
    fontSize: 13,
  },
  riskField: { width: 64 },
  riskInput: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 6,
    color: DashboardColors.textPrimary,
    fontSize: 13,
  },
  riskInputExceeded: { borderColor: DashboardColors.amber },
  riskCeilingText: { fontSize: 10, fontWeight: "600", color: DashboardColors.amber, marginTop: 4 },
  performancePanel: {
    marginBottom: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  performanceLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textMuted },
  performanceText: { marginTop: 2, fontSize: 12, color: DashboardColors.textSecondary },
  performanceSubtext: { marginTop: 4, fontSize: 11, color: DashboardColors.textMuted },
  placeButton: { borderRadius: 8, paddingVertical: 10, alignItems: "center" },
  placeButtonBuy: { backgroundColor: DashboardColors.emeraldStrong },
  placeButtonSell: { backgroundColor: DashboardColors.roseStrong },
  placeButtonDisabled: { opacity: 0.6 },
  placeButtonText: { fontSize: 13, fontWeight: "700", color: "#fff" },
  errorText: { fontSize: 12, fontWeight: "600", color: DashboardColors.amber },
  lowConfidenceText: { fontSize: 11, fontWeight: "600", color: DashboardColors.amber, marginTop: 6 },
  confidenceText: { fontSize: 11, fontWeight: "600", color: DashboardColors.emerald, marginTop: 6 },
  placeResultText: { fontSize: 12, fontWeight: "600", color: DashboardColors.textSecondary },
});
