import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from "react-native-svg";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { formatPrice } from "@/lib/api/format";
import { describeNoTradeReason } from "@/lib/api/noTradeReason";
import { explainTrade, type ExplainCandle, type ExplainTrade } from "@/lib/market/tradeExplainer";
import type { DurationStats, Pair, PositionsResponse, PredictionUpdate, Timeframe } from "@/lib/api/types";
import { TIMEFRAME_MS } from "@/lib/api/timeframes";
import { DashboardColors } from "@/constants/dashboardColors";
import type { ManualPlan } from "@/lib/market/manualPlan";

// Only CLOSED candles are read, so a slow poll is enough.
const CANDLES_POLL_MS = 15_000;
const DAILY_POLL_MS = 5 * 60_000;

/**
 * RN port of forex-ai's ExplainTradePanel.tsx -- the same beginner, mentor-style read
 * (A/B/SL, risk:reward, confidence with the <70% warning, trend, support/resistance,
 * candles, structure, who's in control, next-candle lean, candle-by-candle lessons,
 * yesterday) from the shared tradeExplainer.ts (copied verbatim from forex-ai). Purely
 * explanatory -- autopilot is unaffected. An open position on the pair wins over a
 * fresh signal, same as the chart.
 */
export function ExplainTradeCard({
  pair,
  timeframe,
  prediction,
  plan = null,
  onTryManual,
}: {
  pair: Pair;
  timeframe: Timeframe;
  prediction: PredictionUpdate | null;
  /** ManualTradeCheck's in-progress plan -- explained when it's for this pair. */
  plan?: ManualPlan | null;
  /** "Try this in Manual trade" on the possible next move -- loads pair/direction into ManualTradeCheck. */
  onTryManual?: (pair: Pair, direction: "long" | "short") => void;
}) {
  const api = useApi();
  const isFocused = useIsFocused();
  const [modes, setModes] = useState({ explain: true, learning: false, yesterday: false });

  const { data: candleData } = usePolling(
    () => api.get<{ candles: ExplainCandle[] }>(`/api/candles?pair=${encodeURIComponent(pair)}&timeframe=${timeframe}`),
    CANDLES_POLL_MS,
    isFocused
  );
  const { data: dailyData } = usePolling(
    () => api.get<{ candles: ExplainCandle[] }>(`/api/candles?pair=${encodeURIComponent(pair)}&timeframe=1d`),
    DAILY_POLL_MS,
    isFocused && modes.yesterday
  );
  const { data: positionsData } = usePolling(() => api.get<PositionsResponse>("/api/positions"), 5000, isFocused);
  const { data: durationStats } = usePolling(
    () => api.get<DurationStats>(`/api/trade-journal/duration?pair=${encodeURIComponent(pair)}&timeframe=${timeframe}`),
    DAILY_POLL_MS,
    isFocused
  );
  const tp = durationStats?.takeProfit;
  const pastTargetDuration =
    tp?.status === "calibrated" && tp.p25Ms !== null && tp.p75Ms !== null ? { loMs: tp.p25Ms, hiMs: tp.p75Ms, sampleSize: tp.sampleSize } : null;

  const matching = prediction && prediction.pair === pair && prediction.timeframe === timeframe ? prediction : null;
  const position = positionsData?.positions.find((p) => p.pair === pair && p.takeProfit !== undefined);

  const trade: ExplainTrade | null = useMemo(() => {
    if (position && position.takeProfit !== undefined) {
      return { kind: "position", direction: position.direction, entry: position.openPrice, stopLoss: position.stopLoss ?? null, takeProfit: position.takeProfit, confidence: null, confluences: [] };
    }
    // The operator's own plan beats a passive signal: it's what they're about to place.
    if (plan && plan.pair === pair) {
      return { kind: "plan", direction: plan.direction, entry: plan.entry, stopLoss: plan.stopLoss, takeProfit: plan.takeProfit, confidence: plan.confidence, confluences: [] };
    }
    if (matching?.evaluation.status === "signal") {
      const s = matching.evaluation.signal;
      return { kind: "signal", direction: s.direction, entry: s.entry, stopLoss: s.stopLoss, takeProfit: s.takeProfit, confidence: s.confidence, confluences: s.confluences };
    }
    return null;
  }, [position, plan, pair, matching]);

  const noTradeReason = matching?.evaluation.status === "no_trade" ? describeNoTradeReason(matching.evaluation.reason, matching.regime) : null;

  const e = useMemo(
    () =>
      candleData?.candles
        ? explainTrade({
            candles: candleData.candles,
            trade,
            trends: matching?.trends ?? null,
            noTradeReason,
            dailyCandles: modes.yesterday ? (dailyData?.candles ?? null) : null,
            format: (p) => formatPrice(pair, p),
            barMs: TIMEFRAME_MS[timeframe],
            pastTargetDuration,
          })
        : null,
    // pastTargetDuration is rebuilt each render from durationStats, so key on that instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candleData, trade, matching, noTradeReason, dailyData, modes.yesterday, pair, timeframe, durationStats]
  );

  const t = e?.trade ?? null;
  const isLong = t?.direction === "long";

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Explain trade · {pair} {timeframe}</Text>
      <View style={styles.toggles}>
        {(["explain", "learning", "yesterday"] as const).map((key) => (
          <Pressable key={key} onPress={() => setModes((m) => ({ ...m, [key]: !m[key] }))} style={[styles.toggle, modes[key] && styles.toggleOn]}>
            <Text style={[styles.toggleText, modes[key] && styles.toggleTextOn]}>
              {key === "explain" ? "Explain" : key === "learning" ? "Learning" : "Yesterday"} {modes[key] ? "ON" : "OFF"}
            </Text>
          </Pressable>
        ))}
      </View>

      {!e ? (
        <Text style={styles.muted}>Loading candles…</Text>
      ) : (
        <>
          {t ? (
            <View style={{ gap: 6 }}>
              {t.lowConfidence && (
                <Text style={styles.warning}>
                  ⚠ LOW CONFIDENCE {t.confidence === null ? "" : `(${t.confidence}%) `}— NO TRADE RECOMMENDED
                </Text>
              )}
              <Text style={[styles.direction, { color: isLong ? DashboardColors.emerald : DashboardColors.rose }]}>
                {isLong ? "BUY" : "SELL"} {t.kind === "position" ? "(open position)" : t.kind === "plan" ? "(your manual plan — not placed yet)" : "(signal)"}
              </Text>
              <Text style={styles.levels}>
                A · Entry <Text style={styles.value}>{t.a}</Text>   B · TP <Text style={[styles.value, { color: DashboardColors.emerald }]}>{t.b}</Text>   SL{" "}
                <Text style={[styles.value, { color: DashboardColors.rose }]}>{t.sl ?? "none"}</Text>
              </Text>
              <Text style={styles.levels}>
                Risk/Reward <Text style={styles.value}>{t.riskReward ?? "—"}</Text>   Confidence{" "}
                <Text style={styles.value}>{t.confidence === null ? "not scored (open)" : `${t.confidence}%`}</Text>
              </Text>
              {modes.explain && trade && <PathSketch trade={trade} format={(p) => formatPrice(pair, p)} />}
              {modes.explain && e.timing && <Section title="Path from A to B (estimate)" text={e.timing.text} />}
              {modes.explain && e.afterTarget && <Section title="After B" text={e.afterTarget} />}
            </View>
          ) : (
            <View style={styles.noTrade}>
              <Text style={styles.noTradeTitle}>No trade right now</Text>
              <Text style={styles.muted}>{noTradeReason ?? "The engine hasn't found a setup on this pair/timeframe."}</Text>
            </View>
          )}

          {modes.explain && e.nextMove && (
            <View style={styles.nextMove}>
              <Text style={styles.nextMoveTitle}>
                Possible next move{e.nextMove.lean === "up" ? ": UP ▲" : e.nextMove.lean === "down" ? ": DOWN ▼" : ""} (candle read, not a signal)
              </Text>
              {e.nextMove.lean !== "unclear" && (
                <PathSketch
                  trade={{
                    kind: "plan",
                    direction: e.nextMove.lean === "up" ? "long" : "short",
                    entry: e.nextMove.entry,
                    stopLoss: e.nextMove.stop,
                    takeProfit: e.nextMove.target,
                    confidence: null,
                    confluences: [],
                  }}
                  format={(p) => formatPrice(pair, p)}
                />
              )}
              <Text style={styles.body}>{e.nextMove.text}</Text>
              {e.nextMove.lean !== "unclear" && onTryManual && (
                <Pressable style={styles.tryButton} onPress={() => onTryManual(pair, e.nextMove!.lean === "up" ? "long" : "short")}>
                  <Text style={styles.tryButtonText}>
                    Try this in Manual trade ({e.nextMove.lean === "up" ? "BUY" : "SELL"} {pair})
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {modes.explain && (
            <View style={{ gap: 8 }}>
              <Section title="Trend direction" text={e.trend} />
              <Section title="Support & resistance" text={e.supportResistance} />
              <Section title="Bullish or bearish candles" text={e.candles} />
              <Section title="Market structure" text={e.structure} />
              <Section title="Who's in control" text={e.control} />
              <Section
                title="Next candle"
                text={e.nextCandle.text}
                color={e.nextCandle.lean === "up" ? DashboardColors.emerald : e.nextCandle.lean === "down" ? DashboardColors.rose : undefined}
              />
              {e.setupReasons.length > 0 && <Section title="Why the engine took this setup" text={e.setupReasons.map((r) => `• ${r}`).join("\n")} />}
            </View>
          )}

          {modes.learning && (
            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>Candle by candle (oldest first)</Text>
              {e.lessons.map((l) => (
                <View key={l.time} style={styles.lesson}>
                  <View
                    style={[
                      styles.lessonDot,
                      { backgroundColor: l.color === "green" ? DashboardColors.emerald : l.color === "red" ? DashboardColors.rose : DashboardColors.textMuted },
                    ]}
                  >
                    <Text style={styles.lessonNum}>{l.index}</Text>
                  </View>
                  <Text style={[styles.body, { flex: 1 }]}>{l.text}</Text>
                </View>
              ))}
            </View>
          )}

          {modes.yesterday && <Section title="Yesterday analysis" text={e.yesterday ?? "Yesterday's daily candle isn't loaded yet."} />}

          <Text style={styles.footnote}>
            Explanations describe what the engine and candles already show — they don&apos;t change what autopilot trades, and no setup is guaranteed to win.
          </Text>
        </>
      )}
    </View>
  );
}

function Section({ title, text, color }: { title: string; text: string; color?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={[styles.body, color ? { color } : null]}>{text}</Text>
    </View>
  );
}

/** Scale-correct A -> B sketch with SL, same idea as web's TradeDiagram. */
/** Scale-correct A -> B sketch with SL and labelled levels, same as web's TradeDiagram. */
function PathSketch({ trade, format }: { trade: ExplainTrade; format: (p: number) => string }) {
  const w = 300;
  const h = 100;
  const pathEnd = 170;
  const levels = [trade.entry, trade.takeProfit, ...(trade.stopLoss !== null ? [trade.stopLoss] : [])];
  const hi = Math.max(...levels);
  const lo = Math.min(...levels);
  const y = (p: number) => (hi === lo ? h / 2 : 12 + ((hi - p) / (hi - lo)) * (h - 24));
  const color = trade.direction === "long" ? DashboardColors.emerald : DashboardColors.rose;
  const ay = y(trade.entry);
  const by = y(trade.takeProfit);
  const ax = 22;
  const points = [
    [ax, ay],
    [ax + 40, ay + (by - ay) * 0.35],
    [ax + 70, ay + (by - ay) * 0.25],
    [ax + 110, ay + (by - ay) * 0.7],
    [ax + 128, ay + (by - ay) * 0.6],
    [pathEnd - 6, by],
  ]
    .map(([px, py]) => `${px},${py}`)
    .join(" ");
  // Small arrowhead at B pointing the way the trade moves.
  const tip = by > ay ? `${pathEnd},${by} ${pathEnd - 9},${by - 7} ${pathEnd - 3},${by - 9}` : `${pathEnd},${by} ${pathEnd - 9},${by + 7} ${pathEnd - 3},${by + 9}`;
  const label = { fontSize: 10, fontWeight: "600" as const };
  return (
    <Svg width={w} height={h}>
      <Line x1={10} x2={pathEnd + 10} y1={ay} y2={ay} stroke={DashboardColors.textMuted} strokeDasharray="4 3" />
      <Line x1={10} x2={pathEnd + 10} y1={by} y2={by} stroke={DashboardColors.emerald} strokeDasharray="4 3" opacity={0.6} />
      {trade.stopLoss !== null && (
        <Line x1={10} x2={pathEnd + 10} y1={y(trade.stopLoss)} y2={y(trade.stopLoss)} stroke={DashboardColors.rose} strokeDasharray="4 3" opacity={0.7} />
      )}
      <Polyline points={points} fill="none" stroke={color} strokeWidth={2} />
      <Polygon points={tip} fill={color} />
      <Circle cx={ax} cy={ay} r={4} fill={DashboardColors.textSecondary} />
      <SvgText x={4} y={ay + 4} fill={DashboardColors.textPrimary} {...label} fontWeight="800">
        A
      </SvgText>
      <SvgText x={pathEnd + 4} y={by - 6} fill={color} {...label} fontWeight="800">
        B
      </SvgText>
      <SvgText x={pathEnd + 16} y={ay + 4} fill={DashboardColors.textSecondary} {...label}>
        Entry {format(trade.entry)}
      </SvgText>
      <SvgText x={pathEnd + 16} y={by + 4} fill={DashboardColors.emerald} {...label}>
        TP {format(trade.takeProfit)}
      </SvgText>
      {trade.stopLoss !== null && (
        <SvgText x={pathEnd + 16} y={y(trade.stopLoss) + 4} fill={DashboardColors.rose} {...label}>
          SL {format(trade.stopLoss)}
        </SvgText>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  title: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: DashboardColors.textMuted },
  toggles: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  toggle: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, paddingHorizontal: 8, paddingVertical: 5 },
  toggleOn: { borderColor: "#0ea5e9", backgroundColor: "rgba(14,165,233,0.15)" },
  toggleText: { fontSize: 11, fontWeight: "600", color: DashboardColors.textMuted },
  toggleTextOn: { color: "#7dd3fc" },
  muted: { fontSize: 12, color: DashboardColors.textMuted },
  warning: { fontSize: 12, fontWeight: "800", color: DashboardColors.amber, borderWidth: 1, borderColor: DashboardColors.amber, borderRadius: 8, padding: 8 },
  direction: { fontSize: 14, fontWeight: "800" },
  levels: { fontSize: 12, color: DashboardColors.textMuted },
  value: { fontWeight: "700", color: DashboardColors.textPrimary, fontVariant: ["tabular-nums"] },
  noTrade: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, padding: 10, gap: 2 },
  noTradeTitle: { fontSize: 13, fontWeight: "700", color: DashboardColors.textPrimary },
  sectionTitle: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textMuted },
  body: { fontSize: 13, lineHeight: 18, color: DashboardColors.textSecondary },
  lesson: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  lessonDot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 1 },
  lessonNum: { fontSize: 11, fontWeight: "800", color: "#09090b" },
  nextMove: { borderRadius: 8, borderWidth: 1, borderColor: "rgba(245,158,11,0.35)", backgroundColor: DashboardColors.amberBg, padding: 10, gap: 6 },
  tryButton: { alignSelf: "flex-start", borderRadius: 8, borderWidth: 1, borderColor: "rgba(245,158,11,0.45)", paddingHorizontal: 12, paddingVertical: 7 },
  tryButtonText: { fontSize: 12, fontWeight: "700", color: DashboardColors.amber },
  nextMoveTitle: { fontSize: 13, fontWeight: "700", color: DashboardColors.amber },
  footnote: { fontSize: 10, color: DashboardColors.textMuted },
});
