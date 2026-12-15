import { SwitchControl } from "./SwitchControl";

interface LondonStop {
  enabled: boolean;
  multiple: number;
}

/** RN port of forex-ai's LondonStopControl: the London breakout's stop (and target) is wider. */
export function LondonStopControl() {
  return (
    <SwitchControl<LondonStop>
      path="/api/london-stop"
      label="Wider stop"
      hint="ON: London breakouts use a wider stop and a target out to match. OFF: the stop at the far side of the Asian range. Applies from the next 15-minute bar; open trades keep their stop."
      onText={(d) => `ON · ${d.multiple}x`}
      confirm={(d) =>
        `Every London breakout from the next 15-minute bar will use a stop ${d.multiple}x as far from the entry, and a target ${d.multiple}x further out. A stopped trade still costs 1R, but the lot is smaller. Open trades keep their stop. You can turn it off any time.`
      }
    />
  );
}
