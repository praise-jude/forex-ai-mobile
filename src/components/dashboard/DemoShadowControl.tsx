import { SwitchControl } from "./SwitchControl";

interface DemoShadow {
  enabled: boolean;
  configured: boolean;
}

/** RN port of forex-ai's DemoShadowControl: copies every breakout the live autopilot takes onto the demo account. */
export function DemoShadowControl() {
  return (
    <SwitchControl<DemoShadow>
      path="/api/demo-shadow"
      label="Demo shadow"
      hint="ON: every breakout the live autopilot takes is also placed on your demo account (no real money). It never changes the live trade."
      extra={(d) => (d.configured ? null : "Demo account not set up")}
    />
  );
}
