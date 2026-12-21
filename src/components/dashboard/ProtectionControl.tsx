import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

type Protection = "one_per_pair" | "weekly_limit" | "failed_breakout_cooldown";
interface State {
  demo: boolean;
  live: boolean;
}
type Response = { protections: Record<Protection, State> };

const LABEL: Record<Protection, string> = { one_per_pair: "One trade per pair", weekly_limit: "Weekly loss limit", failed_breakout_cooldown: "Failed-trade cooldown" };
const HELP: Record<Protection, string> = {
  one_per_pair: "No new autopilot trade on a pair while another autopilot trade on that pair is still open. Stops London, 4H and SMC stacking on the same pair.",
  weekly_limit: "No new trades for the rest of the week once the week's loss reaches 5% of the equity the week started with. Trading starts again on Monday.",
  failed_breakout_cooldown: "After a trade on a pair is stopped out, no new trade on that same pair for 4 hours. Stops the engines re-entering the same failed move.",
};

/**
 * RN port of forex-ai's ProtectionControl: a safety switch with a Demo and a Live side. Both OFF until pressed.
 */
export function ProtectionControl({ protection }: { protection: Protection }) {
  const api = useApi();
  const [data, setData] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = LABEL[protection];

  useEffect(() => {
    api
      .get<Response>("/api/protections")
      .then((body) => setData(body.protections[protection]))
      .catch(() => setError("Couldn't load"));
  }, [api, protection]);

  async function save(account: "demo" | "live", enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      setData((await api.post<Response>("/api/protections", { protection, account, enabled })).protections[protection]);
    } catch {
      setError("Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  function toggle(account: "demo" | "live") {
    if (!data) return;
    const turningOn = !data[account];
    if (!turningOn) {
      void save(account, false);
      return;
    }
    Alert.alert(`Turn "${label}" ON for ${account}?`, `${HELP[protection]}\n\nIt only blocks new trades. Trades already open stay open.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Turn ON", onPress: () => void save(account, true) },
    ]);
  }

  const button = (account: "demo" | "live") => {
    const on = data?.[account];
    return (
      <Pressable style={[styles.button, on && { borderColor: DashboardColors.emerald }]} disabled={!data || busy} onPress={() => toggle(account)}>
        <Text style={[styles.buttonText, { color: on ? DashboardColors.emerald : DashboardColors.textSecondary }]}>
          {account === "demo" ? "Demo" : "Live"} {data ? (on ? "ON" : "OFF") : "…"}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.hint}>{HELP[protection]}</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <View style={{ gap: 6 }}>
        {button("demo")}
        {button("live")}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  label: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  hint: { fontSize: 11, color: DashboardColors.textMuted },
  error: { fontSize: 11, color: DashboardColors.rose },
  button: { minWidth: 88, height: 34, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  buttonText: { fontSize: 13, fontWeight: "800" },
});
