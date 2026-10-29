import { Fragment, memo, useMemo, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Polyline, Rect } from "react-native-svg";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { formatDurationRange, formatPrice } from "@/lib/api/format";
import type { Candle, DurationStats, OpenPosition, Pair, PositionsResponse, PredictionUpdate, Signal, Timeframe } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";
import { analysedCandles, estimateBarsToTarget, estimateNextMove } from "@/lib/market/tradeExplainer";
import type { ManualPlan } from "@/lib/market/manualPlan";

const POLL_INTERVAL_MS = 5000;
// Real closed-trade duration data changes only when a trade closes -- far rarer than
// candles ticking, so this gets its own slower interval instead of piggybacking on
// POLL_INTERVAL_MS. Mirrors forex-ai's own PriceChart.tsx DURATION_STATS_POLL_MS.
const DURATION_POLL_INTERVAL_MS = 5 * 60_000;

/** Mirrors forex-ai's PriceChart.tsx describeDurationStats -- see that function's own
 * doc comment for why this is a historical read on similar past trades, never a timing
 * claim about the specific signal currently shown. */
function describeDurationStats(stats: DurationStats | null): string {
  const parts: string[] = [];
  if (stats?.takeProfit.status === "calibrated" && stats.takeProfit.p25Ms !== null && stats.takeProfit.p75Ms !== null) {
    parts.push(`TP in ${formatDurationRange(stats.takeProfit.p25Ms, stats.takeProfit.p75Ms)} (${stats.takeProfit.sampleSize} trades)`);
  }
  if (stats?.stopLoss.status === "calibrated" && stats.stopLoss.p25Ms !== null && stats.stopLoss.p75Ms !== null) {
    parts.push(`SL in ${formatDurationRange(stats.stopLoss.p25Ms, stats.stopLoss.p75Ms)} (${stats.stopLoss.sampleSize} trades)`);
  }
  if (parts.length > 0) return `Similar past trades: ${parts.join(" · ")}`;
  return "Similar-trade timing: not enough closed trades on this pair yet";
}
const CHART_HEIGHT = 220;
const MAX_CANDLES = 60;
// Smaller than the web dashboard's forecast spacing (8 bars) -- this chart has a fixed
// canvas with no panning/scrolling, unlike lightweight-charts, so the projected curve
// has to stay inside the same right-edge margin reserved for axis labels rather than
// extending far past the last visible candle. Purely illustrative either way -- see
// forex-ai's PriceChart.tsx comment on FORECAST_BAR_SPACING for why the spacing itself
// carries no time-prediction meaning.
const FORECAST_BAR_SPACING = 3;
// Cap on how many empty future slots the A -> B path may reserve, so a far target can't
// squeeze the real candles into slivers.
const MAX_FUTURE_SLOTS = 20;
const ANALYSED_DOT_COLOR = "#fbbf24";

export function PriceChart({
  pair,
  timeframe,
  prediction,
  plan = null,
}: {
  pair: Pair;
  timeframe: Timeframe;
  prediction: PredictionUpdate | null;
  /** ManualTradeCheck's in-progress plan -- drawn as A -> B with SL when it's for this pair. */
  plan?: ManualPlan | null;
}) {
  const api = useApi();
  const [width, setWidth] = useState(0);
  // Gated on tab focus -- the Dashboard tab stays mounted under NativeTabs even while
  // another tab is active.
  const isFocused = useIsFocused();

  const { data, error } = usePolling(
    () => api.get<{ pair: Pair; timeframe: Timeframe; candles: Candle[] }>(`/api/candles?pair=${encodeURIComponent(pair)}&timeframe=${timeframe}`),
    POLL_INTERVAL_MS,
    isFocused
  );
  const { data: durationStats } = usePolling(
    () => api.get<DurationStats>(`/api/trade-journal/duration?pair=${encodeURIComponent(pair)}&timeframe=${timeframe}`),
    DURATION_POLL_INTERVAL_MS,
    isFocused
  );
  // Same 1s cadence PositionsList.tsx already polls at -- cheap read of MetaApi's
  // already-synced local terminal state, never a live broker round-trip (see
  // metaApiConnection.ts's own doc comment on terminalState.positions).
  const { data: positionsData } = usePolling(() => api.get<PositionsResponse>("/api/positions"), 1000, isFocused);
  // Only ever the FIRST open position for this pair -- a real account could
  // theoretically hold more than one, and drawing a path per position would just be
  // visual noise. Mirrors forex-ai's web PriceChart.tsx.
  const openPosition = positionsData?.positions.find((p) => p.pair === pair && p.openedAt !== undefined && p.takeProfit !== undefined);

  function onLayout(e: LayoutChangeEvent) {
    setWidth(e.nativeEvent.layout.width);
  }

  const rawCandles = data?.candles ?? [];
  const lastRaw = rawCandles[rawCandles.length - 1];
  // Every poll tick (every 5s) hands back a freshly-parsed array/object even when the
  // underlying candles/signal haven't actually changed since M15/M30/1H candles close far
  // less often than that -- keyed on a cheap fingerprint (not the array/object reference
  // itself) so CandleChart's React.memo below can actually skip re-rendering the whole SVG
  // on the many ticks where nothing visible changed.
  const candles = useMemo(
    () => rawCandles.slice(-MAX_CANDLES),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately fingerprinted on length + last candle's time/OHLC instead of rawCandles itself, which is a new array reference every poll regardless of content. high/low included (not just close) so a wick-only move within the still-forming last candle (price spikes and reverts back to the same close) still triggers a redraw.
    [rawCandles.length, lastRaw?.time, lastRaw?.close, lastRaw?.high, lastRaw?.low]
  );
  const matchesSelection = prediction?.pair === pair && prediction?.timeframe === timeframe;
  const rawSignal = matchesSelection && prediction?.evaluation.status === "signal" ? prediction.evaluation.signal : null;
  // Signal records are immutable once created (signalStore.ts never mutates one in
  // place) -- same id means same content, so this is safe to key on id alone.
  const signal = useMemo(
    () => rawSignal,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately keyed on id only, for the same reference-stability reason as `candles` above.
    [rawSignal?.id]
  );

  // A manual plan reuses the solid A -> B position path (a real open position always wins).
  // Only the fields CandleChart reads are filled in (openedAt is unused: this chart's
  // x-axis is index-based, A always sits on the last candle); a stable key keeps
  // CandleChart's memo from redrawing on every parent render.
  const planForPair = !openPosition && plan && plan.pair === pair ? plan : null;
  const planKey = planForPair ? `${planForPair.direction}:${planForPair.entry}:${planForPair.stopLoss}:${planForPair.takeProfit}` : null;
  const planPosition = useMemo(
    () =>
      planForPair
        ? ({ pair, direction: planForPair.direction, openPrice: planForPair.entry, stopLoss: planForPair.stopLoss, takeProfit: planForPair.takeProfit, openedAt: 0 } as OpenPosition)
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on planKey on purpose (see above).
    [planKey, pair]
  );

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.pairLabel}>{pair}</Text>
        <Text style={styles.timeframeLabel}>{timeframe} · SMC signal timeframe</Text>
      </View>
      <View style={styles.chartBox} onLayout={onLayout}>
        {candles.length === 0 || width === 0 ? (
          <Text style={styles.placeholder}>{error ? error : "Loading candles…"}</Text>
        ) : (
          <CandleChart candles={candles} pair={pair} width={width} height={CHART_HEIGHT} signal={signal} openPosition={openPosition ?? planPosition} />
        )}
      </View>
      {/* An open position for this pair always wins over the prediction-based forecast
       * -- once a trade is actually placed, its real entry/SL/TP are the meaningful
       * thing to show, not an illustrative projection for a setup that may have
       * already moved on. Mirrors forex-ai's web PriceChart.tsx. */}
      {openPosition ? (
        <>
          <Text style={styles.forecastBadge}>LIVE POSITION &middot; ENTRY &rarr; TARGET</Text>
          <Text style={styles.forecastBadge}>{describeDurationStats(durationStats)}</Text>
        </>
      ) : planPosition ? (
        <Text style={[styles.forecastBadge, { color: "#7dd3fc" }]}>MANUAL PLAN &middot; A &rarr; B &middot; NOT PLACED YET</Text>
      ) : (
        signal && (
          <>
            <Text style={styles.forecastBadge}>AI FORECAST &middot; PROJECTED PATH (illustrative, not a price prediction)</Text>
            <Text style={styles.forecastBadge}>{describeDurationStats(durationStats)}</Text>
          </>
        )
      )}
    </View>
  );
}

// Memoized so the many poll ticks that hand back an unchanged (but referentially fresh)
// candles/signal fingerprint -- see PriceChart's own useMemo calls above -- skip
// re-rendering the whole SVG (~60 candles + annotation lines) entirely.
const CandleChart = memo(function CandleChart({
  candles,
  pair,
  width,
  height,
  signal,
  openPosition,
}: {
  candles: Candle[];
  pair: Pair;
  width: number;
  height: number;
  signal: Signal | null;
  openPosition: OpenPosition | undefined;
}) {
  const padding = { top: 8, bottom: 8, left: 4, right: 56 };
  const plotWidth = Math.max(width - padding.left - padding.right, 1);
  const plotHeight = Math.max(height - padding.top - padding.bottom, 1);

  // An open position for this pair always wins over the prediction-based forecast --
  // once a trade is actually placed, its real entry/SL/TP are the meaningful thing to
  // show, not an illustrative projection for a setup that may have already moved on.
  // Mirrors forex-ai's web PriceChart.tsx.
  const showingPosition = openPosition !== undefined;

  // The real entry/SL/TP/zone levels are folded into the visible price range so the
  // annotation lines and forecast curve are never clipped above/below the candles --
  // never fabricated, just widening the same real high/low the candles already set.
  // No position or signal: the candles' own possible next move (tradeExplainer's
  // estimateNextMove -- the same one the Explain card describes), drawn dotted as A? -> B?.
  const nextMove = !showingPosition && !signal ? estimateNextMove(candles) : null;
  const move = nextMove && nextMove.lean !== "unclear" ? nextMove : null;

  const annotationPrices = showingPosition
    ? [openPosition.openPrice, openPosition.stopLoss, openPosition.takeProfit].filter((p): p is number => p !== undefined)
    : signal
      ? [signal.entry, signal.stopLoss, signal.takeProfit, signal.takeProfit2, signal.zoneTop, signal.zoneBottom].filter(
          (p): p is number => p !== undefined
        )
      : move
        ? [move.target, move.stop]
        : [];
  const high = Math.max(...candles.map((c) => c.high), ...annotationPrices);
  const low = Math.min(...candles.map((c) => c.low), ...annotationPrices);
  const range = Math.max(high - low, 1e-9);

  // Mirrors forex-ai's web chart with Explain on: B sits at the estimated time to reach it
  // (tradeExplainer's estimateBarsToTarget -- the same figure the Explain card states), and
  // empty slots are reserved to the right so the path never runs over the price labels.
  const futureBars = (from: number, to: number) =>
    Math.min(MAX_FUTURE_SLOTS, Math.max(1, estimateBarsToTarget(candles, from, to) ?? FORECAST_BAR_SPACING));
  const pathEnd = showingPosition
    ? openPosition.takeProfit !== undefined
      ? futureBars(candles[candles.length - 1].close, openPosition.takeProfit)
      : 0
    : signal
      ? futureBars(candles[candles.length - 1].close, signal.takeProfit)
      : move
        ? Math.min(MAX_FUTURE_SLOTS, move.bars)
        : 0;
  const tp2Bars = !showingPosition && signal ? Math.min(MAX_FUTURE_SLOTS, Math.max(pathEnd + 1, futureBars(candles[candles.length - 1].close, signal.takeProfit2))) : pathEnd;
  const slotWidth = plotWidth / (candles.length + tp2Bars);
  const bodyWidth = Math.max(slotWidth * 0.6, 1);

  function y(price: number): number {
    return padding.top + (1 - (price - low) / range) * plotHeight;
  }

  // Named (not inline) so the forecast curve below can also compute positions at
  // synthetic indices past the last real candle.
  function x(i: number): number {
    return padding.left + i * slotWidth + slotWidth / 2;
  }

  const last = candles[candles.length - 1];
  const lastIndex = candles.length - 1;

  const annotations: { price: number; color: string; label: string }[] = showingPosition
    ? [
        { price: openPosition.openPrice, color: DashboardColors.textSecondary, label: "A Entry" },
        ...(openPosition.stopLoss !== undefined ? [{ price: openPosition.stopLoss, color: DashboardColors.rose, label: "SL" }] : []),
        ...(openPosition.takeProfit !== undefined ? [{ price: openPosition.takeProfit, color: DashboardColors.emerald, label: "B TP" }] : []),
      ]
    : signal
      ? [
          { price: signal.entry, color: DashboardColors.textSecondary, label: "A Entry" },
          { price: signal.stopLoss, color: DashboardColors.rose, label: "SL" },
          { price: signal.takeProfit, color: DashboardColors.emerald, label: "B TP1" },
          { price: signal.takeProfit2, color: DashboardColors.emerald, label: "TP2" },
          ...(signal.zoneTop !== undefined ? [{ price: signal.zoneTop, color: DashboardColors.sky, label: "Zone" }] : []),
          ...(signal.zoneBottom !== undefined ? [{ price: signal.zoneBottom, color: DashboardColors.sky, label: "Zone" }] : []),
        ]
      : move
        ? [
            { price: move.target, color: DashboardColors.emerald, label: "B? next" },
            { price: move.stop, color: DashboardColors.rose, label: "SL?" },
          ]
        : [];

  // Unlike forex-ai's web PriceChart.tsx (which plots Point A at the position's real
  // openedAt timestamp on a genuine time axis), this chart's x-axis is index-based, not
  // time-based -- there's no real "when" to place Point A at, so it's always anchored to
  // the last loaded candle's slot, same as the AI forecast curve below already is. Point
  // B is the same illustrative distance past that -- same visual language, just solid
  // (real trade) instead of dotted (not yet real).
  const positionPathColor = openPosition?.direction === "long" ? DashboardColors.emerald : DashboardColors.rose;
  const positionPoints =
    showingPosition && openPosition.takeProfit !== undefined
      ? [
          `${x(lastIndex)},${y(openPosition.openPrice)}`,
          `${x(lastIndex + pathEnd)},${y(openPosition.takeProfit)}`,
        ].join(" ")
      : null;

  const forecastColor = signal?.direction === "long" ? DashboardColors.emerald : DashboardColors.rose;
  const forecastPoints =
    !showingPosition && signal
      ? [
          `${x(lastIndex)},${y(last.close)}`,
          `${x(lastIndex + pathEnd)},${y(signal.takeProfit)}`,
          `${x(lastIndex + tp2Bars)},${y(signal.takeProfit2)}`,
        ].join(" ")
      : null;

  const entryPrice = showingPosition ? openPosition.openPrice : (signal?.entry ?? move?.entry);
  const targetPrice = showingPosition ? openPosition.takeProfit : (signal?.takeProfit ?? move?.target);
  const pathColor = showingPosition ? positionPathColor : signal ? forecastColor : DashboardColors.amber;
  const pointA = entryPrice !== undefined && targetPrice !== undefined ? { x: x(lastIndex), y: y(entryPrice) } : null;
  const pointB = pointA && targetPrice !== undefined ? { x: x(lastIndex + pathEnd), y: y(targetPrice) } : null;
  // Same numbered candles as the web chart / Explain card's lessons (1 = oldest).
  const firstAnalysed = candles.length - 1 - analysedCandles(candles).length;
  const numbered = analysedCandles(candles).map((c, i) => ({ n: i + 1, x: x(firstAnalysed + i), y: y(c.high) - 9 }));

  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height}>
        {candles.map((candle, i) => {
          const cx = x(i);
          const bullish = candle.close >= candle.open;
          const color = bullish ? DashboardColors.emerald : DashboardColors.rose;
          const bodyTop = y(Math.max(candle.open, candle.close));
          const bodyBottom = y(Math.min(candle.open, candle.close));
          const bodyHeight = Math.max(bodyBottom - bodyTop, 1);

          return (
            <Fragment key={candle.time}>
              <Line x1={cx} x2={cx} y1={y(candle.high)} y2={y(candle.low)} stroke={color} strokeWidth={1} />
              <Rect x={cx - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} />
            </Fragment>
          );
        })}
        <Line
          x1={padding.left}
          x2={width - padding.right}
          y1={y(last.close)}
          y2={y(last.close)}
          stroke={DashboardColors.textMuted}
          strokeWidth={1}
          strokeDasharray="4,4"
        />
        {annotations.map((a, i) => (
          <Line
            key={`${a.label}-${i}`}
            x1={padding.left}
            x2={width - padding.right}
            y1={y(a.price)}
            y2={y(a.price)}
            stroke={a.color}
            strokeWidth={1}
            strokeDasharray="2,3"
          />
        ))}
        {positionPoints && <Polyline points={positionPoints} fill="none" stroke={positionPathColor} strokeWidth={2} />}
        {forecastPoints && <Polyline points={forecastPoints} fill="none" stroke={forecastColor} strokeWidth={2} strokeDasharray="1,3" />}
        {move && (
          <Polyline
            points={`${x(lastIndex)},${y(move.entry)} ${x(lastIndex + pathEnd)},${y(move.target)}`}
            fill="none"
            stroke={DashboardColors.amber}
            strokeWidth={2}
            strokeDasharray="4,3"
          />
        )}
        {numbered.map((d) => (
          <Circle key={`n${d.n}`} cx={d.x} cy={d.y} r={Math.min(5, Math.max(3, slotWidth * 0.35))} fill={ANALYSED_DOT_COLOR} />
        ))}
        {pointA && <Circle cx={pointA.x} cy={pointA.y} r={4} fill={DashboardColors.textSecondary} />}
        {pointB && <Circle cx={pointB.x} cy={pointB.y} r={4} fill={pathColor} />}
      </Svg>
      {numbered.map((d) => (
        <PointLabel key={`nl${d.n}`} x={d.x} y={d.y - 16} text={String(d.n)} color={ANALYSED_DOT_COLOR} />
      ))}
      {pointA && <PointLabel x={pointA.x} y={pointA.y + 5} text="A" color={DashboardColors.textPrimary} />}
      {pointB && <PointLabel x={pointB.x} y={pointB.y - 18} text="B" color={pathColor} />}
      {/* Plain RN <Text> overlay for axis labels -- react-native-svg's own <Text> needs
          its own font-loading path, which these small price labels don't need. */}
      <SvgLabel x={width - padding.right + 4} y={y(high)} text={formatPrice(pair, high)} />
      <SvgLabel x={width - padding.right + 4} y={y(low)} text={formatPrice(pair, low)} />
      <SvgLabel x={width - padding.right + 4} y={y(last.close)} text={formatPrice(pair, last.close)} highlight />
      {annotations.map((a, i) => (
        <SvgLabel key={`${a.label}-label-${i}`} x={width - padding.right + 4} y={y(a.price)} text={a.label} />
      ))}
    </View>
  );
});

/** A small centered letter/number over a chart point (A, B, candle numbers). */
function PointLabel({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  return <Text style={[styles.pointLabel, { position: "absolute", left: x - 6, top: y, color }]}>{text}</Text>;
}

function SvgLabel({ x, y, text, highlight }: { x: number; y: number; text: string; highlight?: boolean }) {
  return (
    <Text
      style={[
        styles.axisLabel,
        { position: "absolute", left: x, top: y - 7 },
        highlight && { color: DashboardColors.sky, fontWeight: "700" },
      ]}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  pairLabel: { fontSize: 15, fontWeight: "700", color: DashboardColors.textPrimary },
  timeframeLabel: { fontSize: 11, color: DashboardColors.textMuted },
  chartBox: {
    height: CHART_HEIGHT,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surface,
    justifyContent: "center",
    alignItems: "center",
  },
  placeholder: { color: DashboardColors.textMuted, fontSize: 12 },
  axisLabel: { fontSize: 10, color: DashboardColors.textSecondary },
  pointLabel: { width: 12, textAlign: "center", fontSize: 10, fontWeight: "800" },
  forecastBadge: { marginTop: 6, fontSize: 10, color: DashboardColors.textMuted },
});
