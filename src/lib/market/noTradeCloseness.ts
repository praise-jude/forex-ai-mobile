import type { NoTradeReason } from "@/lib/api/types";

export interface NoTradeCloseness {
  /** 0 = closest to firing, higher = farther. An ordinal ranking, for sorting and display only. */
  tier: number;
  label: string;
}

/** Mirrors forex-ai's lib/market/noTradeCloseness.ts: how much real progress a no-trade read had already made. */
export function rankNoTradeCloseness(reason: NoTradeReason): NoTradeCloseness {
  switch (reason.code) {
    case "m5_not_confirmed":
      return { tier: 0, label: "Everything agrees -- waiting on the next 5-minute candle to confirm" };
    case "signer_b_neutral":
      return { tier: 1, label: `Scored ${reason.confidence.toFixed(0)}/100, qualified -- Signer B has no lean yet` };
    case "signer_conflict":
      return { tier: 1, label: `Scored ${reason.confidence.toFixed(0)}/100, qualified -- Signer B leans the other way (${reason.signerBConfidence.toFixed(0)}%)` };
    case "news_blackout":
      return { tier: 1, label: `Setup already qualified -- waiting out ${reason.event} (${reason.minutesUntil}m)` };
    case "weekend_close_blackout":
      return { tier: 1, label: `Setup already qualified -- holding off, ${reason.hoursUntilClose}h from the weekly close` };
    case "below_threshold":
      return { tier: 2, label: `Scored ${Math.min(reason.direction.total, reason.entry.total).toFixed(0)}/100 so far` };
    case "range_below_threshold":
      return { tier: 2, label: `Scored ${reason.total.toFixed(0)}/100 so far` };
    case "weak_trend_adx":
      return { tier: 3, label: `ADX ${reason.adx.toFixed(1)}, needs 15+` };
    case "low_volatility":
      return { tier: 3, label: `Volatility below its recent average (ATR ${reason.atr.toFixed(5)} vs ${reason.atrAverage.toFixed(5)})` };
    case "no_boundary_touch":
      return { tier: 3, label: "A real range exists -- no boundary touch yet" };
    case "no_pullback_reset":
      return { tier: 3, label: "A real trend exists -- no pullback-and-resume moment yet" };
    case "daily_trend_against":
      return { tier: 4, label: "The breakout pointed against the daily trend" };
    case "trend_disagreement":
      return { tier: 4, label: "Daily and 4-hour trend don't yet agree" };
    case "no_higher_timeframe_confluence":
      return { tier: 4, label: "Daily and 4-hour trend don't both agree yet" };
    case "no_setup":
      return { tier: 5, label: "No qualifying structure yet" };
    case "outside_killzone":
      return { tier: 5, label: "Outside the killzone window" };
    case "not_ranging":
      return { tier: 5, label: "Market isn't currently ranging" };
    case "no_range_detected":
      return { tier: 5, label: "No tradeable range established yet" };
    case "not_trending":
      return { tier: 5, label: "Market isn't in a real trend right now" };
  }
}
