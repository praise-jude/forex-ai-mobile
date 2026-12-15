import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useApi } from "@/lib/api/client";
import { DashboardColors } from "@/constants/dashboardColors";

interface Props<T extends { enabled: boolean }> {
  path: string;
  label: string;
  hint: string;
  /** The button text while ON, e.g. "ON · 1.5x". */
  onText?: (data: T) => string;
  /** Small line under the hint, e.g. "would be 0.31%". */
  extra?: (data: T) => string | null;
  /** A question asked before turning ON; leave out to turn ON straight away. */
  confirm?: (data: T) => string;
}

/** One on/off switch backed by a forex-ai route that answers { enabled } to GET and POST { enabled }. */
export function SwitchControl<T extends { enabled: boolean }>({ path, label, hint, onText, extra, confirm }: Props<T>) {
  const api = useApi();
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<T>(path)
      .then(setData)
      .catch(() => setError("Couldn't load"));
  }, [api, path]);

  async function save(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      setData(await api.post<T>(path, { enabled }));
    } catch {
      setError("Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  function toggle() {
    if (!data) return;
    if (!data.enabled && confirm) {
      Alert.alert(`Turn ${label} ON?`, confirm(data), [
        { text: "Cancel", style: "cancel" },
        { text: "Turn ON", onPress: () => void save(true) },
      ]);
      return;
    }
    void save(!data.enabled);
  }

  const on = data?.enabled;
  const note = data ? extra?.(data) : null;
  return (
    <View style={styles.container}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
        {note ? <Text style={styles.hint}>{note}</Text> : null}
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <Pressable style={[styles.button, on && { borderColor: DashboardColors.emerald }]} disabled={!data || busy} onPress={toggle}>
        <Text style={[styles.buttonText, { color: on ? DashboardColors.emerald : DashboardColors.textSecondary }]}>
          {on === undefined || !data ? "…" : on ? (onText ? onText(data) : "ON") : "OFF"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  label: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  hint: { fontSize: 11, color: DashboardColors.textMuted },
  error: { fontSize: 11, color: DashboardColors.rose },
  button: { minWidth: 64, height: 36, borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  buttonText: { fontSize: 14, fontWeight: "800" },
});
