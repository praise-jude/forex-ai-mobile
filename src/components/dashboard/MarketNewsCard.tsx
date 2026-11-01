import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";

type AiStatus = "ok" | "waiting" | "daily_limit" | "free_limit" | "error" | "no_key";

export interface MarketNews {
  guardEnabled: boolean;
  warnings: Partial<Record<string, string>>;
  pauses: { pairs: string[]; reason: string; source: string; minutesLeft: number }[];
  headlines: { title: string; source: string; link: string | null; at: number; importance: "high" | "medium" | "low" | null; assets: string[]; summary: string | null }[];
  upcoming: { currency: string; event: string; timeMs: number }[];
  reader: { feedsOk: number; feedsTotal: number; lastPollAt: number | null; calendarOk: boolean; aiStatus: AiStatus; aiCallsToday: number; aiCallsPerDay: number };
}

export const MARKET_NEWS_POLL_MS = 60_000;
const SHOWN_HEADLINES = 5;
const SHOWN_EVENTS = 3;

const AI_PROBLEM: Partial<Record<AiStatus, string>> = {
  daily_limit: "AI news reading is resting until tomorrow (protecting your free chat limit). The sudden-move alarm still works.",
  free_limit: "The free AI limit is reached for now. The sudden-move alarm still works.",
  error: "The AI couldn't read the latest headlines. It will try again. The sudden-move alarm still works.",
  no_key: "AI news reading isn't set up. The sudden-move alarm still works.",
};

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** RN port of forex-ai's MarketNewsPanel.tsx (pauses, scheduled news, latest headlines). */
export function MarketNewsCard() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<MarketNews>("/api/market-news"), MARKET_NEWS_POLL_MS, isFocused);
  const [override, setOverride] = useState<MarketNews | null>(null);
  const news = override && data && override.reader.lastPollAt === data.reader.lastPollAt ? override : data;

  async function save(enabled: boolean) {
    try {
      setOverride(await api.post<MarketNews>("/api/market-news", { enabled }));
    } catch {
      Alert.alert("Couldn't save", "Check your connection and try again.");
    }
  }

  function toggle() {
    if (!news) return;
    if (!news.guardEnabled) {
      void save(true);
      return;
    }
    Alert.alert("Turn off the news pause?", "Autopilot will keep opening trades during sudden moves and big news. You still get the alerts.", [
      { text: "Cancel", style: "cancel" },
      { text: "Turn off", onPress: () => void save(false) },
    ]);
  }

  const problem = news ? AI_PROBLEM[news.reader.aiStatus] : undefined;
  const headlines = news?.headlines.filter((h) => h.importance !== "low").slice(0, SHOWN_HEADLINES) ?? [];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>📰 News watch</Text>
        <Pressable style={styles.toggle} disabled={!news} onPress={toggle}>
          <Text style={styles.toggleText}>News pause: {news ? (news.guardEnabled ? "ON" : "OFF") : "…"}</Text>
        </Pressable>
      </View>

      {news?.pauses.map((p) => (
        <Text key={`${p.reason}-${p.minutesLeft}`} style={styles.pause}>
          ⚠ {news.guardEnabled ? `New trades paused on ${p.pairs.join(", ")}` : `Danger on ${p.pairs.join(", ")}`} for {p.minutesLeft} min: {p.reason}
        </Text>
      ))}

      {news && news.pauses.length === 0 && <Text style={styles.clear}>✅ No danger right now.</Text>}

      {news?.upcoming.slice(0, SHOWN_EVENTS).map((e) => (
        <Text key={`${e.currency}-${e.event}-${e.timeMs}`} style={styles.event}>
          📅 {new Date(e.timeMs).toLocaleDateString([], { weekday: "short" })} {time(e.timeMs)} · {e.currency}: {e.event}
        </Text>
      ))}

      {headlines.map((h) => (
        <View key={`${h.source}-${h.title}`} style={{ gap: 1 }}>
          <Text style={h.importance === "high" ? styles.headlineBig : styles.headline}>{h.summary ?? h.title}</Text>
          <Text style={styles.meta}>
            {h.source} · {time(h.at)}
            {h.assets.length > 0 ? ` · ${h.assets.join(", ")}` : ""}
          </Text>
        </View>
      ))}

      {problem && <Text style={styles.problem}>⚠ {problem}</Text>}
      {news && news.reader.lastPollAt !== null && news.reader.feedsOk === 0 && <Text style={styles.problem}>⚠ News sources can&apos;t be reached right now.</Text>}
      {news && !news.reader.calendarOk && <Text style={styles.problem}>⚠ The news calendar can&apos;t be read, so autopilot won&apos;t avoid scheduled news. It keeps retrying.</Text>}
      <Text style={styles.meta}>News can pause new trades, but it never opens or closes one. Manual trades aren&apos;t blocked, so be careful during a warning.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(56,189,248,0.35)", backgroundColor: "rgba(56,189,248,0.06)", padding: 14, gap: 8 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#7dd3fc" },
  toggle: { borderRadius: 6, borderWidth: 1, borderColor: DashboardColors.border, paddingHorizontal: 8, paddingVertical: 6 },
  toggleText: { fontSize: 12, fontWeight: "700", color: DashboardColors.textPrimary },
  pause: { fontSize: 14, fontWeight: "700", color: DashboardColors.rose },
  clear: { fontSize: 14, color: DashboardColors.textSecondary },
  event: { fontSize: 12, color: DashboardColors.amber },
  headline: { fontSize: 14, color: DashboardColors.textPrimary },
  headlineBig: { fontSize: 14, fontWeight: "700", color: DashboardColors.rose },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  problem: { fontSize: 12, color: DashboardColors.amber },
});
