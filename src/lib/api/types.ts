// Mirrors the subset of forex-ai/lib/market/types.ts that the mobile client needs.
// Kept as a hand-copied, JSON-shaped mirror (not a shared package) since the web app
// isn't set up as a monorepo-shared library today.

export type Timeframe = "5m" | "15m" | "30m" | "1h" | "4h" | "1d";

export type Pair =
  | "EUR/USD"
  | "GBP/USD"
  | "USD/JPY"
  | "AUD/USD"
  | "USD/CAD"
  | "XAU/USD"
  | "XAG/USD"
  | "USOIL"
  | "BTC/USD"
  | "USD/CHF"
  | "NZD/USD"
  | "EUR/JPY"
  | "AUD/JPY"
  | "ETH/USD"
  | "VOL75"
  // Added 2026-09-23, mirrors forex-ai web's own addition -- real Deriv symbol "BCHUSD"
  // confirmed via a live getSymbolSpecification call, same crypto treatment as BTC/ETH.
  | "BCH/USD";

// Mirrors forex-ai/lib/market/types.ts's own PAIRS -- widened 9->13 then reverted back
// to 9 the same night (2026-08-28) after the 13-pair deploy caused a sustained live
// subscription-downgrade storm on the web side. See that file's own doc comment for
// the full incident.
//
// EUR/USD, USD/JPY, and AUD/USD dropped (and USOIL added) on 2026-09-02, mirroring the
// web app's own PAIRS change the same night (real, sustained MetaApi credit-limit
// throttling on BTC/USD and USOIL specifically -- see that file's doc comment). This
// list had drifted out of sync with the web app for a few hours after that change,
// which broke "Check a pair" -> Place Trade from this app for any of the three dropped
// pairs: the mobile client would build and submit a signal for a pair the web
// backend's own PAIRS no longer recognizes, and /api/signals/evaluate/publish's
// isPlausibleSignal check (PAIRS.includes(s.pair)) rejects it with a 400 -- confirmed
// as the real cause of a live "request fail 400" report, not a guess.
//
// USD/CAD and NZD/USD dropped down to today's 4, mirroring the web app's own follow-up
// PAIRS change -- same reasoning, same failure mode if this list is left to drift again
// (a mobile-built signal for an excluded pair gets rejected 400 by the web backend, and
// BacktestPanel's "all pairs" run would otherwise still include a pair the web app no
// longer tracks or has current subscriptions/candle history for).
//
// USD/CHF swapped back out for USOIL on 2026-09-04, mirroring the web app (operator's
// explicit request -- USOIL is a priority instrument, see the web types.ts comment).
//
// ETH/USD added on 2026-09-05, mirroring the web app -- a deliberate single-pair test
// step (not the 3 first asked for) after a day with no further throttling/downgrade
// events, given the above history of repeated reverts at higher pair counts. Same
// failure mode as every prior drift if this list isn't kept in sync: a mobile-built
// signal for a pair the web backend doesn't recognize gets rejected 400.
//
// UKOIL/NFLX/MSFT/SPCX dropped and VOL75 added on 2026-09-18, mirroring the web app's
// own PAIRS (UKOIL/NFLX/MSFT/SPCX removed 2026-09-17 commit 429d556; VOL75 activated
// live 2026-09-17 commit 1de3cd0). This mirror had drifted for about a day -- VOL75 was
// unselectable in this app's manual-trade/analyze/backtest UIs the whole time, same
// failure mode as every prior drift documented above.
//
// BCH/USD added 2026-09-23, then REMOVED again 2026-09-24 mirroring the web app's own
// revert -- a real, confirmed MetaApi subscription-downgrade storm (BCHUSD, ETHUSD, US
// Oil, and XAUUSD all repeatedly downgraded, 81 occurrences in one log window), same
// self-perpetuating pattern documented above. Reverted in the SAME pass as web, same
// drift-avoidance reasoning as every entry above -- BCH/USD's Pair type entry stays
// (see format.ts/pairNames.ts), only removed from the live-tracked list here.
//
// MOVED TO EBC 2026-09-25, mirroring forex-ai web's own PAIRS in the SAME pass (the drift
// failure mode documented above): ETH/USD and VOL75 removed -- EBC doesn't list them --
// leaving the four pairs confirmed on EBC. Their Pair type entries stay so historical
// journal rows still format.
//
// USD/CAD added 2026-09-26, mirroring forex-ai web in the SAME pass (two-window backtest on EBC
// history agreed: 90d 19 trades/68% win, 180d 43 trades/72% win -- see web types.ts).
//
// XAG/USD (silver) added 2026-09-26, mirroring forex-ai web in the same pass (two-window backtest
// agreed: 90d 11 trades/91% win, 180d 22 trades/91% win -- see web types.ts for the caveats).
//
// BTC/USD removed 2026-10-27, mirroring forex-ai web (the SMC engine lost on it in both backtest
// windows -- see web types.ts). Its Pair entry stays so past journal rows still format.
//
// EUR/USD added 2026-10-27 as its replacement, mirroring forex-ai web (two-window SMC backtest:
// 90d 39 trades/+1.33R, 180d 73 trades/+1.06R -- see web types.ts).
// Gold and silver swapped for AUD/USD and AUD/JPY 2026-11-07, mirroring forex-ai web (pair-by-pair
// London breakout backtest -- see web types.ts).
export const PAIRS: Pair[] = ["GBP/USD", "EUR/USD", "AUD/USD", "AUD/JPY", "USD/CAD", "USOIL"];

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  tickVolume: number;
}

export type Confluence =
  | "liquidity_sweep"
  | "bos"
  | "choch"
  | "fvg"
  | "order_block"
  | "killzone"
  | "ema_trend"
  | "rsi_momentum"
  | "macd_crossover"
  | "volume"
  | "trend_ema_stack"
  | "market_structure"
  | "adx"
  | "candlestick"
  | "multi_timeframe"
  | "supertrend"
  | "currency_strength"
  | "rsi_divergence"
  // rangeEngine.ts (mean-reversion) confluences below -- SMC never produces these.
  | "range_regime"
  | "boundary_touch"
  | "rsi_extreme"
  | "rejection_candle"
  // trendContinuationEngine.ts confluences below -- neither SMC nor Range Engine
  // produces these.
  | "trend_regime"
  | "higher_timeframe_confluence"
  | "pullback_reset";

export type ConfidenceTier = "strong_buy" | "buy" | "watch";
export type SignalSource =
  | "smc"
  | "tradingview"
  | "mean_reversion"
  | "trend_continuation"
  | "manual"
  | "manual_test";
export type Session = "asia" | "london" | "newyork" | "off-session";

export interface Signal {
  id: string;
  source: SignalSource;
  pair: Pair;
  direction: "long" | "short";
  entry: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2: number;
  riskReward: number;
  confidence: number;
  directionScore: number;
  entryScore: number;
  /** Raw ADX/RSI readings at the signal candle. NaN for TradingView-sourced signals
   * (no candle history to derive them from -- never fabricated). */
  adx: number;
  rsi: number;
  tier: ConfidenceTier;
  confluences: Confluence[];
  session: Session;
  timeframe: Timeframe;
  createdAt: number;
  /** The real SMC order-block/FVG zone bounds behind `entry`. Optional -- TradingView-
   * sourced signals have no zone concept. */
  zoneTop?: number;
  zoneBottom?: number;
  /** Signer B's own independent directional read (Trend + Momentum + Volatility +
   * Currency Strength + Session, computed without reference to this signal's own
   * `direction`, then combined via the backend's decisionMatrix.ts). "unavailable"
   * only for TradingView-sourced signals. */
  signerBDirection: "long" | "short" | "neutral" | "unavailable";
  signerBConfidence: number;
  signerBEmaTrend: "bullish" | "bearish" | "neutral" | "unavailable";
  rsiDivergence: "bullish" | "bearish" | "none" | "unavailable";
  /** Transparent confirmation-layer status, always present and honest about missing
   * data ("unavailable" is a real, distinct value -- never silently omitted or
   * fabricated as agreeing). */
  supertrendTrend: "up" | "down" | "unavailable";
  usdStrengthStatus: "supports" | "conflicts" | "unavailable";
  newsStatus: "clear" | "high_impact_soon" | "unavailable";
}

// Mirrors confidenceScore.ts's DimensionScore -- the two independently-bottlenecked
// 0-100 sub-scores (direction, entry) behind a Signal's confidence/tier.
export interface DimensionScore {
  total: number;
  tier: ConfidenceTier | "no_trade";
  reasons: Confluence[];
}

// Mirrors forex-ai's NoTradeReason/SignalEvaluation/PredictionUpdate -- why a given M15
// candle close did NOT produce a Signal, computed server-side from the same real gate
// data, never guessed client-side.
export type NoTradeReason =
  | { code: "outside_killzone" }
  | { code: "daily_trend_against"; impliedDirection: "long" | "short"; d1: string }
  | { code: "weekend_close_blackout"; impliedDirection: "long" | "short"; hoursUntilClose: number }
  | { code: "no_setup" }
  | {
      code: "trend_disagreement";
      impliedDirection: "long" | "short";
      d1: string;
      h4: string;
      h1: string;
    }
  | { code: "weak_trend_adx"; adx: number }
  | { code: "low_volatility"; atr: number; atrAverage: number }
  | {
      code: "below_threshold";
      direction: DimensionScore;
      entry: DimensionScore;
      /** Added 2026-10-27, mirroring web (optional -- older rows lack it). */
      impliedDirection?: "long" | "short";
    }
  // A decisive hold -- an SMC setup was found and would otherwise have qualified, but a
  // high-impact release for one of the pair's currencies is imminent. Never fires from
  // missing/unavailable news data -- only from a genuinely detected upcoming event.
  | {
      code: "news_blackout";
      impliedDirection: "long" | "short";
      event: string;
      currency: string;
      minutesUntil: number;
    }
  // SMC found a qualifying setup, but Signer B's independent read had no real lean
  // either way -- a genuine tie/insufficient-data read, not a fabricated agreement.
  // `confidence` is SMC's own real score.total for this setup -- it already cleared the
  // tier floor before Signer B held it, so this represents MORE progress than a
  // below_threshold near-miss, not a hard gate with nothing scored.
  | { code: "signer_b_neutral"; impliedDirection: "long" | "short"; confidence: number }
  // SMC found a qualifying setup, but Signer B's independent read points the opposite
  // direction -- a genuine conflict between the two independent signers, held rather
  // than forced. `confidence` is the same real score.total as signer_b_neutral above.
  | {
      code: "signer_conflict";
      impliedDirection: "long" | "short";
      signerBDirection: "long" | "short";
      signerBConfidence: number;
      confidence: number;
    }
  // Everything else passed but the most recently closed 5-minute candle didn't confirm
  // the setup's own direction -- an on-demand REST check at decision time, never a live
  // subscription (see forex-ai's m5Confirmation.ts).
  | { code: "m5_not_confirmed"; impliedDirection: "long" | "short" }
  // --- rangeEngine.ts (mean-reversion) reasons below -- SMC never produces these. ---
  | { code: "not_ranging"; regime: MarketRegime }
  // The regime read is "range"/"consolidation", but no real, tradeable range has been
  // established yet (too little history, invalid ATR, no swing points, or too narrow) --
  // distinct from no_boundary_touch below, where a real range DOES exist and just
  // hasn't been touched yet.
  | { code: "no_range_detected" }
  | { code: "no_boundary_touch" }
  | {
      code: "range_below_threshold";
      total: number;
      impliedDirection: "long" | "short";
    }
  // --- trendContinuationEngine.ts reasons below -- neither SMC nor Range Engine
  // produces these. A pure boolean gate cascade, not a graduated score -- every one of
  // these three gates must pass for a signal to fire at all. ---
  | { code: "not_trending"; regime: MarketRegime }
  | { code: "no_higher_timeframe_confluence"; impliedDirection: "long" | "short" }
  | { code: "no_pullback_reset"; impliedDirection: "long" | "short" };

export type SignalEvaluation =
  | { status: "signal"; signal: Signal }
  | { status: "no_trade"; reason: NoTradeReason };

export type MarketRegime =
  | "news_driven"
  | "breakout"
  | "strong_uptrend"
  | "strong_downtrend"
  | "high_volatility"
  | "low_volatility"
  | "consolidation"
  | "range";

export interface HigherTimeframeTrends {
  d1: "bullish" | "bearish" | "neutral";
  h4: "bullish" | "bearish" | "neutral";
  h1: "bullish" | "bearish" | "neutral";
}

// Mirrors forex-ai (web)'s lib/market/pairAnalysisJob.ts -- see that file's own doc
// comment for exactly what each stage/field computes. Every value here is real; nothing
// is invented client-side.
export type AnalysisStage =
  | "market_data"
  | "structure"
  | "smc_engine"
  | "range_engine"
  | "multi_timeframe"
  | "consensus"
  | "risk_validation"
  | "final";

export interface ExtendedTimeframeTrends {
  m15: "bullish" | "bearish" | "neutral";
  m30: "bullish" | "bearish" | "neutral";
  h1: "bullish" | "bearish" | "neutral";
  h4: "bullish" | "bearish" | "neutral";
  d1: "bullish" | "bearish" | "neutral";
}

export interface EngineVerdict {
  engine: "smc" | "signer_b" | "range_engine" | "timeframe_15m" | "timeframe_30m" | "timeframe_1h" | "timeframe_4h" | "timeframe_1d";
  direction: "long" | "short" | "neutral" | "unavailable";
}

export interface RiskValidationCheck {
  allowed: boolean;
  reason?: string;
}

export interface RiskValidationSummary {
  spread: RiskValidationCheck;
  priceDrift: RiskValidationCheck;
  correlatedExposure: RiskValidationCheck;
  executionPolicy: RiskValidationCheck;
}

export interface PairAnalysisResult {
  pair: Pair;
  timeframe: Timeframe;
  time: number;
  regime: MarketRegime;
  timeframeTrends: ExtendedTimeframeTrends;
  bullish: SignalEvaluation | null;
  bearish: SignalEvaluation | null;
  rangeEvaluation: SignalEvaluation;
  /** False hides Range while the operator has it switched off. */
  rangeEngineEnabled: boolean;
  buyPct: number;
  sellPct: number;
  noTradePct: number;
  conflicted: boolean;
  direction: "long" | "short" | "no_trade";
  engines: EngineVerdict[];
  riskValidation: RiskValidationSummary | null;
  /** A real preview of what a qualifying trade would risk in account currency, at the
   * account's own currently-configured riskPerTradePct. Null whenever no qualifying
   * direction exists yet or account balance isn't available. */
  moneyAtRisk: { balance: number; riskPct: number; amount: number } | null;
  /** Signer B's own real, independent confidence -- a deliberately SEPARATE reading from
   * buyPct/sellPct above. Those answer "did a genuine trade setup qualify" and correctly
   * collapse to 0/0/100 the moment SMC/Range Engine hit a hard gate (weak ADX, low
   * volatility, outside the killzone, no setup, trend disagreement) -- which happens on
   * most real checks, even during a clearly-trending market, since neither engine trades
   * a quiet trend continuation. marketBias runs the moment the killzone/data gates pass,
   * regardless of whether SMC's own additional structural gates found anything. Never a
   * trade signal on its own; "unavailable" only when the same gates blocking buyPct/
   * sellPct entirely also block this. See forex-ai's pairAnalysisJob.ts/types.ts. */
  marketBias: { direction: "long" | "short" | "neutral" | "unavailable"; confidence: number };
  /** SMC's own genuine progress toward a real setup -- `pct` is a real number wherever
   * SMC's own reason code has one to give (the real ADX-to-floor ratio for weak_trend_adx,
   * the real ATR-to-average ratio for low_volatility, or the same real score
   * below_threshold/signer_b_neutral/signer_conflict already carry), and null (rendered
   * label-only, no bar) for a reason with no natural continuous ratio -- never a
   * fabricated percentage. See forex-ai's pairAnalysisJob.ts's smcSetupProgress. */
  smcSetupProgress: { pct: number | null; label: string };
}

export interface AnalysisJob {
  id: string;
  pair: Pair;
  timeframe: Timeframe;
  createdAt: number;
  stage: AnalysisStage;
  stageStartedAt: number;
  status: "running" | "complete" | "failed";
  failReason?: "insufficient_data" | "stale_data";
  failMessage?: string;
  /** Built up incrementally, field by field, as each real stage completes on the server
   * (see forex-ai (web)'s lib/market/pairAnalysisJob.ts) -- only guaranteed to be a
   * complete PairAnalysisResult once `status === "complete"`. */
  result: Partial<PairAnalysisResult> | null;
}

/** Mirrors forex-ai (web)'s GET /api/signals/analyze/recheck response -- powers the
 * "Check a Pair" signal-weakening monitor (see SignalWeakeningMonitor.tsx). */
export interface SignalRecheckResponse {
  pair: Pair;
  timeframe: Timeframe;
  direction: "long" | "short";
  evaluation: SignalEvaluation;
  opposingSignal: boolean;
  time: number;
}

export interface PredictionUpdate {
  pair: Pair;
  timeframe: Timeframe;
  // Which engine produced this evaluation -- two independent engines (SMC,
  // rangeEngine.ts's mean-reversion engine) can evaluate the same pair/timeframe
  // without one shadowing the other's latest status server-side.
  source: SignalSource;
  evaluation: SignalEvaluation;
  time: number;
  // Already present in the backend's JSON response (predictionStore.ts) -- these two
  // fields were simply never declared on the mobile mirror. Needed by TradeProposalCard
  // for its D1/H4/H1 trend row, same data the web dashboard already shows.
  regime: MarketRegime;
  trends: HigherTimeframeTrends;
}

export type AccountKey = "live" | "demo";

export interface OpenPosition {
  id: string;
  pair: Pair;
  direction: "long" | "short";
  lots: number;
  openPrice: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  profit: number;
  clientId?: string;
  /** Mirrors forex-ai's OpenPosition.placedBy: who placed the trade. */
  placedBy?: "autopilot" | "manual" | "outside";
  /** Mirrors forex-ai's own OpenPosition.openedAt -- this field already comes back on
   * /api/positions today, it just wasn't declared here (a real drift in this hand-copied
   * mirror). Undefined for a position opened directly on the broker outside either app. */
  openedAt?: number;
  /** Mirrors forex-ai web's own OpenPosition.contractSize -- lets the Adjust panel show
   * a real dollar risk/reward for the SL/TP fields (operator request, 2026-09-24).
   * Undefined only if the broker spec genuinely isn't available yet. */
  contractSize?: number;
}

export type ExecutionStatus = "pending" | "filled" | "rejected";

export interface ExecutedTrade {
  id: string;
  signalId: string;
  account: AccountKey;
  pair: Pair;
  direction: "long" | "short";
  requestedLots: number;
  requestedEntry: number;
  filledEntry?: number;
  stopLoss: number;
  takeProfit: number;
  status: ExecutionStatus;
  brokerPositionId?: string;
  brokerOrderId?: string;
  rejectReason?: string;
  riskPct: number;
  attemptedAt: number;
  filledAt?: number;
}

export interface WatchlistEntry {
  pair: Pair;
  bid: number | null;
  ask: number | null;
  time: number | null;
}

export interface SignalsSnapshot {
  asOf: number;
  watchlist: WatchlistEntry[];
  signals: Signal[];
  executedTrades: ExecutedTrade[];
  predictions: PredictionUpdate[];
  /** False while SMC is switched off on the server -- its panels are hidden then. */
  smcOn?: boolean;
}

// Mirrors forex-ai's own types.ts -- "is the market still backing this open position,
// or has it turned against it" (see positionRiskNarration.ts on the server).
export type PositionRiskLevel = "aligned" | "caution" | "warning";

/** Mirrors forex-ai (web)'s SetupValidity -- a second, more precise read alongside
 * PositionRiskAssessment.level above, re-running the exact SMC + Signer B pipeline that
 * originally justified the trade (see positionRiskNarration.ts's assessSetupValidity on
 * the web backend). */
export type SetupValidityStatus = "holding" | "weakened" | "invalidated";

export interface SetupValidity {
  status: SetupValidityStatus;
  reason: string;
  /** True when a real opposite-direction signal is what ended the setup. */
  opposingSignal?: boolean;
}

export interface PositionRiskAssessment {
  level: PositionRiskLevel;
  reason: string;
  /** Mirrors forex-ai's web PositionRiskAssessment -- the single opposing timeframe's
   * EMA20/50 gap, only ever set for "caution" (a real distance to measure). Smaller
   * means closer to clearing; never a time estimate. */
  distancePct: number | null;
  /** Null for a position opened outside this app, or one this app placed but can't
   * re-check right now (e.g. insufficient candle history) -- never a fabricated status. */
  setup: SetupValidity | null;
}

export interface PositionsResponse {
  account: AccountKey;
  positions: OpenPosition[];
  risk: Record<string, PositionRiskAssessment>;
  tradesToday: number;
}

export type ConnectionStatusValue = "live" | "reconnecting" | "disconnected";

export interface ConnectionStatusResponse {
  status: ConnectionStatusValue;
  lastUpdateAt: number | null;
  /** Mirrors forex-ai web: which account supplies market data -- "demo" while the live account
   * is paused. Absent on an older server response (always meant the live account). */
  source?: "live" | "demo";
}

export interface RiskStatusResponse {
  account: AccountKey;
  haltedForToday: boolean;
  cooldownUntil: number | null;
  consecutiveLosses: number;
  maxConsecutiveLosses: number;
  maxDailyLossPct: number;
  // The halt/cooldown condition itself has cleared (day rolled over, timer expired), but
  // DEMO/LIVE auto-execution stays paused until a human deliberately reviews and resumes
  // it -- mirrors lib/market/riskState.ts's requiresAcknowledgement on the web side.
  requiresAcknowledgement: boolean;
}

export type EngineMode = "analysis" | "demo" | "live";

export interface EngineModeResponse {
  mode: EngineMode;
  demoConfigured: boolean;
  riskPerTradePct: number;
}

export type SystemAlertSeverity = "critical" | "warning" | "info";

export interface SystemAlert {
  id: string;
  severity: SystemAlertSeverity;
  title: string;
  detail: string;
}

// GET /api/system-alerts -- the aggregated "something worth knowing about is off"
// feed the dashboard bell renders: auto-trading inactive / LIVE recovery pending,
// MT5 connection down, a risk halt/cooldown, and recent qualified signals that
// never executed. Mirrors the web app's SystemAlertBell.
export interface SystemAlertsResponse {
  generatedAt: number;
  count: number;
  highestSeverity: SystemAlertSeverity | null;
  alerts: SystemAlert[];
}

export interface KillSwitchState {
  active: boolean;
  envControlled: boolean;
}

// Mirrors forex-ai/app/api/autopilot-lock/route.ts -- a dedicated switch for the
// autopilot specifically (blocks only auto-execution, not manual trading), distinct
// from KillSwitchState above.
export interface AutopilotLockState {
  locked: boolean;
}

// Mirrors lib/market/confirmationMode.ts on the web side -- "signal_only" shows no
// execute affordance at all, "confirm" is the default propose-then-approve flow.
export interface ConfirmationModeResponse {
  manualMode: "signal_only" | "confirm";
  proposalTtlSeconds: number;
}

export interface ExecutionPolicyResponse {
  minTier: "buy" | "strong_buy";
  minRiskReward: number;
}

export interface CloseAllResult {
  account: AccountKey;
  closed: string[];
  failed: { id: string; reason: string }[];
}

// Mirrors ExecutionResult from executionEngine.ts plus the client-only outcomes, same
// as lib/market/executionClient.ts on the web side. "expired"/"confirmation_required"
// are the two Confirmation Mode gate outcomes from the execute route.
export type ExecuteResponse =
  | { status: "duplicate" }
  | { status: "blocked"; code: string; reason: string }
  | { status: "skipped_sizing"; reason: string }
  | { status: "filled"; trade: ExecutedTrade }
  | { status: "rejected"; trade: ExecutedTrade }
  | { status: "not_found" }
  | { status: "network_error" }
  | { status: "expired" }
  | { status: "confirmation_required"; requiredPhrase: string };

export type CardStatus =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "done"; result: ExecuteResponse };

export function statusFromTrade(trade: ExecutedTrade): CardStatus | null {
  if (trade.status === "filled")
    return { state: "done", result: { status: "filled", trade } };
  if (trade.status === "rejected")
    return { state: "done", result: { status: "rejected", trade } };
  return null;
}

// --- Trade journal (mirrors forex-ai's lib/market/tradeJournal.ts JSON shapes) ---

export type JournalCloseReason =
  | "stop_loss"
  | "take_profit"
  | "invalidation"
  | "manual"
  | "other";

// Minimal mirror of SignalContext -- the Journal screen only ever reads
// setupQuality.total, regime, and (for confluence-edge analytics) confluences off this,
// never the rest of the breakdown.
export interface JournalSignalContext {
  regime: MarketRegime;
  /** Optional -- SMC-shaped, so the mean-reversion range engine's own context omits it
   * rather than computing a meaningless score. Entries recorded before this field
   * existed on the server also simply have it undefined. */
  setupQuality?: { total: number };
  /** Optional -- entries recorded before this field existed on the server have it
   * undefined, never a fabricated guess at which confluences were present. */
  confluences?: Confluence[];
  /** Which engine produced the signal -- optional, same reasoning as confluences above. */
  source?: SignalSource;
}

export interface JournalEntry {
  id: string;
  signalId: string;
  account: AccountKey;
  pair: Pair;
  timeframe: Timeframe | undefined;
  direction: "long" | "short";
  entryPrice: number;
  exitPrice: number;
  profit: number;
  riskDollars: number | null;
  rMultiple: number | null;
  reason: JournalCloseReason;
  closedAt: number;
  context: JournalSignalContext | null;
  /** The engine's plain name (London breakout, 4H breakout, SMC, Range, Trend, Manual), added by forex-ai's /api/trade-journal. */
  engine?: string;
  /** Trade-quality score 0-100 (display only), null when the signal context was not saved. */
  quality?: number | null;
}

export interface PerformanceStats {
  count: number;
  wins: number;
  losses: number;
  winRate: number;
  averageR: number | null;
  maxDrawdownR: number | null;
  /** Gross profit / gross loss. Null when there are no losing trades to divide by. */
  profitFactor: number | null;
}

/** Mirrors forex-ai's tradeJournal.ts DurationBucket -- served by the shared
 * /api/trade-journal/duration endpoint, same status/sampleSize convention as the web
 * dashboard's confidence-calibration buckets ("insufficient_data" below a minimum
 * sample size, never a number computed from too few trades to mean anything). */
export interface DurationBucket {
  sampleSize: number;
  status: "calibrated" | "insufficient_data";
  medianMs: number | null;
  /** 25th/75th percentile duration -- a real "typical window" (most past trades
   * resolved somewhere between these two), not a bare min/max. Both null under the
   * same "insufficient_data" condition as medianMs. */
  p25Ms: number | null;
  p75Ms: number | null;
}

export interface DurationStats {
  takeProfit: DurationBucket;
  stopLoss: DurationBucket;
}

export interface SignalFunnelStats {
  approved: number;
  rejected: number;
  expired: number;
  blocked: number;
}

// "Which confluences actually predict wins" -- mirrors forex-ai's
// getConfluenceBreakdown in lib/market/tradeJournal.ts. Buckets are not mutually
// exclusive (a trade's signal can carry many confluences at once).
export type ConfluenceStatus = "ok" | "insufficient_data";

export interface ConfluenceBreakdownBucket {
  confluence: Confluence;
  sampleSize: number;
  status: ConfluenceStatus;
  winRate: number | null;
  averageR: number | null;
}

// "Is the broker filling me at a worse price than I asked for" -- mirrors forex-ai's
// getSlippageStats in lib/market/slippage.ts. Positive pips = adverse (cost you),
// negative = favorable (helped you).
export interface SlippageStats {
  count: number;
  averagePips: number | null;
  adverseRate: number;
  worstAdversePips: number | null;
  bestFavorablePips: number | null;
}

export interface JournalResponse {
  entries: JournalEntry[];
  stats: PerformanceStats;
  openCount: number;
  signalFunnel: SignalFunnelStats;
  breakdownByPair: Record<string, PerformanceStats>;
  breakdownBySession: Record<string, PerformanceStats>;
  /** "Which market regime is my SMC strategy actually working in" -- effectively
   * SMC-only (context is only ever recorded for internally-generated SMC signals). */
  breakdownByRegime: Record<string, PerformanceStats>;
  /** "Is the SMC engine or the mean-reversion range engine actually the one making
   * money" -- NOT SMC-only, unlike breakdownByRegime above. */
  breakdownBySource: Record<string, PerformanceStats>;
  /** Results by trade-quality band (display only). Optional for older servers. */
  breakdownByQuality?: Record<string, PerformanceStats>;
  breakdownByConfluence: ConfluenceBreakdownBucket[];
  slippage: SlippageStats;
  slippageByPair: Record<string, SlippageStats>;
  confidenceCalibration: ConfidenceCalibrationBucket[];
  signerBCalibration: SignerBCalibrationBucket[];
  calibrationMinSamples: number;
  /** Adaptive sizing read-outs -- the live multiplier + reason each engine/session
   * bucket currently produces. Mirrors forex-ai's lib/market/adaptiveEdge.ts. */
  edgeByEngine: Record<string, EdgeBucket>;
  edgeBySession: Record<string, EdgeBucket>;
}

/** Mirrors forex-ai's lib/market/adaptiveEdge.ts EdgeBucket. */
export interface EdgeBucket {
  sampleSize: number;
  /** Win rate as 0-100. */
  winRate: number;
  expectancyR: number | null;
  sizeMultiplier: number;
  reason: string;
}

// "Can I actually trust a 95% confidence signal" -- mirrors forex-ai's
// getConfidenceCalibration in lib/market/tradeJournal.ts.
export type CalibrationStatus = "calibrated" | "insufficient_data";

export interface ConfidenceCalibrationBucket {
  tier: "buy" | "strong_buy";
  sampleSize: number;
  status: CalibrationStatus;
  winRate: number | null;
  averageR: number | null;
  expectancy: number | null;
}

// Mirrors forex-ai's DimensionTier (lib/market/confidenceScore.ts).
export type DimensionTier = "no_trade" | "watch" | "buy" | "strong_buy";

// "Is Signer B actually pulling its weight, or just rubber-stamping Signer A" -- mirrors
// forex-ai's getSignerBCalibration in lib/market/tradeJournal.ts. Every fired signal
// already has Signer B agreeing with Signer A on direction (decisionMatrix.ts holds on
// any disagreement/neutral read), so this buckets by Signer B's own confidence level
// instead -- spans all four DimensionTier values, unlike Signer A's own calibration
// (buy/strong_buy only, gated by construction of what becomes a Signal at all).
export interface SignerBCalibrationBucket {
  tier: DimensionTier;
  sampleSize: number;
  status: CalibrationStatus;
  winRate: number | null;
  averageR: number | null;
  expectancy: number | null;
}

// --- Push notifications (mirrors forex-ai's lib/market/types.ts) ---

export interface NotificationPrefs {
  buySignals: boolean;
  sellSignals: boolean;
  tradeExecution: boolean;
  tpSl: boolean;
  riskAlerts: boolean;
  connectionAlerts: boolean;
  weeklyDigest: boolean;
  dailyDigest: boolean;
  /** Fires when a restart (deploy, crash, host restart) silently drops Engine Mode back
   * to its safe ANALYSIS default from LIVE/DEMO. Defaults ON: missing this one means
   * believing you're still live-trading when you're not. */
  engineModeAlerts: boolean;
  /** Fires when a signal that otherwise qualified was held back from auto-execution --
   * correlated exposure, a risk limit, an existing losing position on the same
   * pair+timeframe, or a lot size too small to clear the broker's minimum. Purely
   * informational -- narrates why the autopilot didn't fire, never changes whether it
   * does. Defaults ON. */
  autopilotBlocked: boolean;
  /** Fires when the London/NY killzone window opens or closes -- the SMC engine's own
   * FX/gold trading window. Purely informational. Defaults ON. */
  sessionAlerts: boolean;
  /** Fires when a confidence tier (buy/strong_buy) crosses a real closed-trade milestone
   * (10/20/30) toward calibration -- purely informational progress toward data that
   * isn't wired into sizing until it clears that bar. Defaults ON. */
  calibrationUpdates: boolean;
  /** Rings the phone with its own tune when a manual trade idea appears (forex-ai's manualIdeaAlerts.ts). */
  manualIdeas: boolean;
  /** Sudden price moves, big breaking news and the morning brief (forex-ai's marketNews.ts). */
  newsAlerts: boolean;
  minConfidence: number;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  buySignals: true,
  sellSignals: true,
  tradeExecution: true,
  tpSl: true,
  riskAlerts: true,
  connectionAlerts: true,
  weeklyDigest: true,
  // Defaults OFF, unlike weeklyDigest -- mirrors forex-ai's own default, since a
  // nightly push is a much higher-frequency ask than a weekly one.
  dailyDigest: false,
  engineModeAlerts: true,
  autopilotBlocked: true,
  sessionAlerts: true,
  calibrationUpdates: true,
  manualIdeas: true,
  newsAlerts: true,
  minConfidence: 80,
};

// --- System health (mirrors forex-ai's app/api/system-health/route.ts) ---

export interface SystemHealthPair {
  pair: Pair;
  specAvailable: boolean;
  tradeMode: string | null;
  stopsLevel: number | null;
  priceAvailable: boolean;
  stale: boolean;
}

export interface SystemHealthAccount {
  account: AccountKey;
  /** Mirrors forex-ai web: only set on the live block -- the operator intentionally stopped the
   * live account, so the card explains that instead of showing a wall of red. */
  paused?: boolean;
  connectionStatus: ConnectionStatusResponse;
  accountInfo: {
    balance: number;
    equity: number;
    freeMargin: number;
    margin: number;
    tradeAllowed: boolean;
  } | null;
  pairs: SystemHealthPair[];
}

export interface SystemHealthResponse {
  live: SystemHealthAccount;
  demo: SystemHealthAccount | null;
}

// --- Backtesting (mirrors forex-ai's lib/market/backtest/backtestRunner.ts) ---

// Only these three timeframes are ever actually evaluated by the live signal engine --
// mirrors backtest/constants.ts's own BACKTEST_TIMEFRAMES.
export const BACKTEST_TIMEFRAMES: Timeframe[] = ["15m", "30m", "1h"];
export const MAX_LOOKBACK_DAYS = 180;
export const DEFAULT_LOOKBACK_DAYS = 60;

export interface BacktestRequest {
  pairs: Pair[];
  timeframe: Timeframe;
  lookbackDays?: number;
  realistic?: boolean;
  /** Which engine to backtest -- defaults to "smc" server-side when omitted. Mirrors
   * forex-ai's own BacktestRequest. */
  engine?: BacktestEngine;
}

export type BacktestEngine = "smc" | "mean_reversion" | "trend_continuation" | "london_breakout" | "tokyo_breakout" | "breakout_4h";

export type BacktestStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface BacktestProgress {
  pairsDone: number;
  pairsTotal: number;
  barsEvaluated: number;
  barsTotal: number;
}

export interface ScoreRangeBucket {
  range: string;
  count: number;
  winRate: number;
  averageR: number | null;
}

export interface BacktestResult {
  stats: PerformanceStats;
  profitFactor: number | null;
  sharpeRatio: number | null;
  streaks: { maxConsecutiveWins: number; maxConsecutiveLosses: number };
  scoreRangeBreakdown: ScoreRangeBucket[];
  openAtWindowEnd: number;
  perPair: { pair: Pair; stats: PerformanceStats }[];
  entries: JournalEntry[];
}

export interface BacktestJob {
  id: string;
  createdAt: number;
  request: BacktestRequest;
  status: BacktestStatus;
  progress: BacktestProgress;
  error?: string;
  result: BacktestResult | null;
}

export interface BacktestListResponse {
  current: BacktestJob | null;
  history: BacktestJob[];
}

// --- Risk & execution config (mirrors forex-ai's lib/market/executionConfig.ts) ---

export interface ExecutionConfig {
  riskPerTradePct: number;
  maxConcurrentPositions: number;
  maxCorrelatedPositions: number;
  maxDailyLossPct: number;
  maxTradesPerDay: number;
  maxConsecutiveLosses: number;
  cooldownMinutes: number;
  maxSpreadFractionOfStop: number;
  breakEvenTriggerR: number;
  trailingArmTriggerR: number;
  trailingDistanceFractionOfStop: number;
  positionManagementEnabled: boolean;
  partialCloseEnabled: boolean;
  partialCloseFraction: number;
  m5ConfirmationEnabled: boolean;
  confidenceSizingEnabled: boolean;
  riskMultiplierBuy: number;
  riskMultiplierStrongBuy: number;
  deEscalationEnabled: boolean;
  deEscalationFraction: number;
  deEscalationSizeMultiplier: number;
  adaptiveEngineSizingEnabled: boolean;
  sessionEdgeSizingEnabled: boolean;
  edgeMinSamples: number;
  alertWebhookUrl?: string;
  rangeEngineEnabled: boolean;
  trendContinuationEnabled: boolean;
}

export interface ExecutionConfigResponse {
  live: ExecutionConfig;
  demo: ExecutionConfig | null;
}

// --- Pair correlation (mirrors forex-ai's lib/market/rollingCorrelation.ts) ---

export interface CorrelationEntry {
  pairA: Pair;
  pairB: Pair;
  correlation: number;
  sampleSize: number;
}

export interface CorrelationResponse {
  entries: CorrelationEntry[];
  computedAtAgeMs: number | null;
  threshold: number;
  // Optional so an older server build that predates the tiered gate still renders.
  strongThreshold?: number;
  extremeThreshold?: number;
}

/** forex-ai's /api/app/latest -- the newest installable Android APK (lib/mobileRelease.ts). */
export type AndroidReleaseResponse =
  | { ok: true; release: { versionCode: number; appVersion: string; completedAt: string; url: string } }
  | { ok: false; reason: "not_configured" | "no_build" | "lookup_failed" };

/** forex-ai's /api/why-no-trade (lib/market/tradingReadiness.ts). */
export interface TradingReadinessResponse {
  ready: boolean;
  items: { ok: boolean; label: string; fix: string | null }[];
  pairs: { pair: Pair; lines: string[] }[];
  recentAttempts: string[];
  checkedAt: number;
}

export type DevicePlatform = "ios" | "android" | "web";

export interface PushDevice {
  deviceId: string;
  pushToken: string;
  platform: DevicePlatform;
  appVersion?: string;
  notificationPrefs: NotificationPrefs;
  createdAt: number;
  updatedAt: number;
}
