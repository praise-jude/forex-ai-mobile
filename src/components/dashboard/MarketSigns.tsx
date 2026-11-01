import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import { DashboardColors } from "@/constants/dashboardColors";
import type { Pair } from "@/lib/api/types";

type SignTone = "good" | "caution" | "bad" | "waiting";
interface MarketSign {
  key: string;
  tone: SignTone;
  title: string;
  detail: string;
}

const POLL_MS = 30_000;

const TONE_ICON: Record<SignTone, string> = { good: "✅", caution: "⚠️", bad: "🛑", waiting: "⏳" };
const TONE_COLOR: Record<SignTone, string> = {
  good: DashboardColors.emerald,
  caution: DashboardColors.amber,
  bad: DashboardColors.rose,
  waiting: DashboardColors.textMuted,
};

/** RN port of forex-ai's MarketSigns.tsx. Give it a key of pair+direction: usePolling keeps
 * its interval across prop changes, so a new key is what fetches the new pair at once. */
export function MarketSigns({ pair, direction }: { pair: Pair; direction: "long" | "short" }) {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(
    () => api.get<{ signs?: MarketSign[] }>(`/api/market-signs?pair=${encodeURIComponent(pair)}&direction=${direction}`),
    POLL_MS,
    isFocused
  );
  if (!data?.signs) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        🔎 Market signs: {pair} {direction === "long" ? "Buy" : "Sell"}
      </Text>
      {data.signs.map((sign) => (
        <View key={sign.key} style={styles.sign}>
          <Text style={[styles.signTitle, { color: TONE_COLOR[sign.tone] }]}>
            {TONE_ICON[sign.tone]} {sign.title}
          </Text>
          <Text style={styles.detail}>{sign.detail}</Text>
        </View>
      ))}
      <Text style={styles.note}>These are signs, not guarantees. A trade can still lose when all of them look good.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surfaceAlt, padding: 10, gap: 8 },
  title: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  sign: { gap: 1 },
  signTitle: { fontSize: 14, fontWeight: "700" },
  detail: { fontSize: 12, color: DashboardColors.textSecondary },
  note: { fontSize: 11, color: DashboardColors.textMuted },
});
