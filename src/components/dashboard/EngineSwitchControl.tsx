import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

type Engine = "smc" | "mean_reversion" | "trend_continuation";
interface EngineState {
  demo: boolean;
  live: boolean;
}
type Response = { engines: Record<Engine, EngineState> };

const LABEL: Record<Engine, string> = { smc: "SMC", mean_reversion: "Range", trend_continuation: "Trend" };

/**
 * RN port of forex-ai's EngineSwitchControl: test switches for one engine. "Demo" lets it trade the demo account only; "Live" lets it
 * trade live as well, so each engine can be judged on both accounts and the best one chosen. Both OFF until pressed.
 */
export function EngineSwitchControl({ engine }: { engine: Engine }) {
  const api = useApi();
  const [data, setData] = useState<EngineState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = LABEL[engine];

  useEffect(() => {
    api
      .get<Response>("/api/engine-switch")
      .then((body) => setData(body.engines[engine]))
      .catch(() => setError("Couldn't load"));
  }, [api, engine]);

  async function save(scope: "demo" | "live", enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      setData((await api.post<Response>("/api/engine-switch", { engine, scope, enabled })).engines[engine]);
    } catch {
      setError("Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  function toggle(scope: "demo" | "live") {
    if (!data) return;
    const turningOn = !data[scope];
    if (!turningOn) {
      void save(scope, false);
      return;
    }
    Alert.alert(
      `Turn ${label} ON for ${scope}?`,
      scope === "demo"
        ? `${label} will place trades on your DEMO account only (live only if you also turn on ${label} live). It has no backtest behind it, so judge it by its scorecard after about 20 trades.`
        : `${label} will place REAL trades on your live account as well as demo, under the same safety limits. It has no backtest behind it. Use this to compare live and demo results on its scorecard.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Turn ON", onPress: () => void save(scope, true) },
      ]
    );
  }

  const button = (scope: "demo" | "live") => {
    const on = data?.[scope];
    return (
      <Pressable style={[styles.button, on && { borderColor: DashboardColors.emerald }]} disabled={!data || busy} onPress={() => toggle(scope)}>
        <Text style={[styles.buttonText, { color: on ? DashboardColors.emerald : DashboardColors.textSecondary }]}>
          {scope === "demo" ? "Demo" : "Live"} {data ? (on ? "ON" : "OFF") : "…"}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>{label} engine (test)</Text>
        <Text style={styles.hint}>Demo ON: trades the demo account only. Live ON: also trades live, so you can compare. Both OFF: does not run.</Text>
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
