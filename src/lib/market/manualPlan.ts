import type { Pair } from "@/lib/api/types";

/** Mirrors forex-ai's components/dashboard/manualPlan.ts: the trade ManualTradeCheck is
 * building, handed to the chart (drawn as A -> B with SL) and the Explain card before it's
 * placed. Display-only -- placing still only happens from ManualTradeCheck's own button. */
export interface ManualPlan {
  pair: Pair;
  direction: "long" | "short";
  /** Current price when the plan was suggested -- a market order fills near here. */
  entry: number;
  stopLoss: number;
  takeProfit: number;
  /** Live engine confidence for this pair/direction; null = no engine setup agrees. */
  confidence: number | null;
}
