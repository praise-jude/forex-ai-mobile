import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import type { TradingReadinessResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

/**
 * RN port of forex-ai's WhyNoTradeButton.tsx: one tap shows the readiness checklist
 * (Engine Mode, broker, lock, kill switch, risk halt, engines, session) with a plain fix
 * for anything blocking, each pair's latest per-engine reason, and the last autopilot
 * attempts, from /api/why-no-trade. Fetched on open only -- no background polling.
 */
export function WhyNoTradeButton() {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TradingReadinessResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await api.get<TradingReadinessResponse>("/api/why-no-trade"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load the status");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Pressable
        style={styles.button}
        onPress={() => {
          setOpen(true);
          void load();
        }}
      >
        <Text style={styles.buttonText}>Why no trade?</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Why no trade?</Text>
              <View style={styles.row}>
                <Pressable style={styles.smallButton} onPress={() => void load()}>
                  <Text style={styles.smallButtonText}>{loading ? "Checking…" : "Refresh"}</Text>
                </Pressable>
                <Pressable style={styles.smallButton} onPress={() => setOpen(false)}>
                  <Text style={styles.smallButtonText}>Close</Text>
                </Pressable>
              </View>
            </View>

            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
              {error && <Text style={styles.error}>{error}</Text>}
              {!data && !error && <Text style={styles.muted}>Checking…</Text>}
              {data && (
                <>
                  <Text style={[styles.verdict, data.ready ? styles.verdictOk : styles.verdictBad]}>
                    {data.ready
                      ? "✅ The autopilot is ready — it will trade as soon as a setup scores high enough."
                      : "❌ Something is stopping the autopilot — fix the red items below."}
                  </Text>

                  <View style={{ gap: 8 }}>
                    {data.items.map((item) => (
                      <View key={item.label} style={styles.row}>
                        <Text>{item.ok ? "✅" : "❌"}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={item.ok ? styles.body : styles.bad}>{item.label}</Text>
                          {item.fix && <Text style={styles.fix}>→ {item.fix}</Text>}
                        </View>
                      </View>
                    ))}
                  </View>

                  <Text style={styles.section}>What each pair is waiting for (15m)</Text>
                  {data.pairs.map((p) => (
                    <View key={p.pair} style={styles.pairCard}>
                      <Text style={styles.pair}>{p.pair}</Text>
                      {p.lines.map((l) => (
                        <Text key={l} style={l.includes("SIGNAL") ? styles.signal : styles.muted}>
                          {l}
                        </Text>
                      ))}
                    </View>
                  ))}

                  <Text style={styles.section}>Last autopilot attempts</Text>
                  {data.recentAttempts.length === 0 ? (
                    <Text style={styles.muted}>None since the app last restarted — no signal has reached the autopilot yet.</Text>
                  ) : (
                    data.recentAttempts.map((a) => (
                      <Text key={a} style={styles.body}>
                        {a}
                      </Text>
                    ))
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 10, borderWidth: 1, borderColor: "rgba(245,158,11,0.4)", backgroundColor: DashboardColors.amberBg, paddingVertical: 10, alignItems: "center" },
  buttonText: { fontSize: 14, fontWeight: "700", color: DashboardColors.amber },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: { maxHeight: "90%", backgroundColor: DashboardColors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 12 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { fontSize: 17, fontWeight: "800", color: DashboardColors.textPrimary },
  row: { flexDirection: "row", gap: 8 },
  smallButton: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, paddingHorizontal: 10, paddingVertical: 6 },
  smallButtonText: { fontSize: 12, color: DashboardColors.textSecondary },
  verdict: { fontSize: 14, fontWeight: "700", borderRadius: 10, borderWidth: 1, padding: 10 },
  verdictOk: { color: DashboardColors.emerald, borderColor: DashboardColors.emerald },
  verdictBad: { color: DashboardColors.rose, borderColor: DashboardColors.rose },
  body: { fontSize: 13, color: DashboardColors.textSecondary },
  bad: { fontSize: 13, fontWeight: "700", color: DashboardColors.rose },
  fix: { fontSize: 13, color: DashboardColors.amber },
  section: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textMuted },
  pairCard: { borderRadius: 10, borderWidth: 1, borderColor: DashboardColors.border, padding: 10, gap: 2 },
  pair: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  signal: { fontSize: 13, color: DashboardColors.emerald },
  muted: { fontSize: 13, color: DashboardColors.textMuted },
  error: { fontSize: 13, color: DashboardColors.rose },
});
