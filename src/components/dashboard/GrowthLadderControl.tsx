import { SwitchControl } from "./SwitchControl";

interface GrowthLadder {
  enabled: boolean;
  baseRiskPct: number;
  maxRiskPct: number;
  riskPct: number;
  wouldRiskPct: number;
  trades: number;
  reason: string;
}

/** RN port of forex-ai's GrowthLadderControl: London risk climbs a rung at a time while live trades prove the edge. */
export function GrowthLadderControl() {
  return (
    <SwitchControl<GrowthLadder>
      path="/api/growth-ladder"
      label="Growth ladder"
      hint="ON: risk per London trade climbs a rung at a time while the live trades prove the edge, and drops back after a 4R drawdown. OFF: always the base risk."
      onText={(d) => `ON · ${d.riskPct}%`}
      extra={(d) => (d.enabled ? d.reason : `Would be ${d.wouldRiskPct}% now (base ${d.baseRiskPct}%, cap ${d.maxRiskPct}%)`)}
      confirm={(d) =>
        `It would risk ${d.wouldRiskPct}% per London trade now (base ${d.baseRiskPct}%, never more than ${d.maxRiskPct}%).\n\n${d.reason}\n\nYou can turn it off any time.`
      }
    />
  );
}
