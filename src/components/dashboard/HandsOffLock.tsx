import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

// Mirrors forex-ai's lib/market/handsOffLock.ts HandsOffStatus.
interface HandsOffStatus {
  locked: boolean;
  lockedUntil: number | null;
  unlockAt: number | null;
}

const POLL_MS = 60_000;
const DAY_CHOICES = [7, 14, 30];

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function confirm(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: "Yes", onPress: () => resolve(true) },
    ])
  );
}

/** RN port of forex-ai's HandsOffGate: start the lock, and while it's on, the manual
 * trading panels give way to a calm "autopilot is trading" note. The server refuses
 * manual trades by itself; hiding the panels is only for peace of mind. */
export function HandsOffGate({ children }: { children: ReactNode }) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data, setData } = usePolling(() => api.get<HandsOffStatus>("/api/hands-off"), POLL_MS, isFocused);
  const [busy, setBusy] = useState(false);
  if (!data) return <>{children}</>;

  async function send(body: object, question?: [string, string]) {
    if (question && !(await confirm(...question))) return;
    setBusy(true);
    try {
      setData(await api.post<HandsOffStatus>("/api/hands-off", body));
    } catch {
      Alert.alert("Couldn't save", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!data.locked) {
    return (
      <>
        <View style={styles.card}>
          <Text style={styles.title}>🔒 Hands-off lock</Text>
          <Text style={styles.body}>Let autopilot trade alone. Manual trading pauses on web and phone, and unlocking early takes 24 hours.</Text>
          <View style={styles.row}>
            {DAY_CHOICES.map((days) => (
              <Pressable
                key={days}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void send({ action: "start", days }, [`Lock for ${days} days?`, "Autopilot keeps trading. Unlocking early takes 24 hours."])}
                style={[styles.button, busy && styles.disabled]}
              >
                <Text style={styles.buttonText}>Lock for {days} days</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {children}
      </>
    );
  }

  return (
    <View style={[styles.card, styles.lockedCard]}>
      <Text style={styles.title}>🔒 Hands-off · autopilot is trading for you</Text>
      <Text style={styles.body}>
        Manual trading is paused until <Text style={styles.strong}>{when(data.lockedUntil!)}</Text>. Autopilot keeps finding, checking and placing trades as normal.
      </Text>
      {data.unlockAt !== null ? (
        <>
          <Text style={styles.pending}>Unlock asked for. Manual trading opens at {when(data.unlockAt)}.</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void send({ action: "cancel_unlock" })} style={[styles.button, styles.keep, busy && styles.disabled]}>
            <Text style={[styles.buttonText, styles.keepText]}>Keep the lock</Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void send({ action: "request_unlock" }, ["Ask to unlock?", "Manual trading opens again in 24 hours, and you can cancel before then."])}
          style={[styles.button, styles.quiet, busy && styles.disabled]}
        >
          <Text style={[styles.buttonText, styles.quietText]}>Ask to unlock (takes 24 hours)</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(14,165,233,0.35)", backgroundColor: "rgba(14,165,233,0.06)", padding: 14, gap: 8 },
  lockedCard: { borderColor: "rgba(14,165,233,0.5)", backgroundColor: "rgba(16,185,129,0.06)" },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#7dd3fc" },
  body: { fontSize: 14, color: DashboardColors.textSecondary },
  strong: { fontWeight: "700", color: DashboardColors.textPrimary },
  pending: { fontSize: 14, color: DashboardColors.amber },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { alignSelf: "flex-start", borderRadius: 8, borderWidth: 1, borderColor: "rgba(14,165,233,0.45)", backgroundColor: "rgba(14,165,233,0.12)", paddingHorizontal: 12, paddingVertical: 9 },
  buttonText: { fontSize: 13, fontWeight: "700", color: "#bae6fd" },
  keep: { borderColor: "rgba(16,185,129,0.45)", backgroundColor: "rgba(16,185,129,0.12)" },
  keepText: { color: DashboardColors.emerald },
  quiet: { borderColor: DashboardColors.border, backgroundColor: "transparent" },
  quietText: { color: DashboardColors.textSecondary },
  disabled: { opacity: 0.5 },
});
