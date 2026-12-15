import type { Pair, PredictionUpdate, Timeframe } from "@/lib/api/types";

export interface EngineConflict {
  pair: Pair;
  timeframe: Timeframe;
  sides: { source: PredictionUpdate["source"]; direction: "long" | "short" }[];
}

/** Mirrors forex-ai's lib/market/engineConflict.ts: two engines both fired a real signal on the same pair and timeframe, in opposite directions. */
export function detectEngineConflicts(predictions: PredictionUpdate[]): EngineConflict[] {
  const bySlot = new Map<string, { source: PredictionUpdate["source"]; direction: "long" | "short" }[]>();
  for (const update of predictions) {
    if (update.evaluation.status !== "signal") continue;
    const key = `${update.pair}|${update.timeframe}`;
    const sides = bySlot.get(key) ?? [];
    sides.push({ source: update.source, direction: update.evaluation.signal.direction });
    bySlot.set(key, sides);
  }
  const conflicts: EngineConflict[] = [];
  for (const [key, sides] of bySlot) {
    if (new Set(sides.map((s) => s.direction)).size <= 1) continue;
    const [pair, timeframe] = key.split("|") as [Pair, Timeframe];
    conflicts.push({ pair, timeframe, sides });
  }
  return conflicts;
}
