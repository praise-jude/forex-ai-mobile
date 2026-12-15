import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { DashboardColors } from "@/constants/dashboardColors";

/** Forex, metals and oil are shut from about Friday 21:00 UTC to Sunday 22:00 UTC. */
function weekendClosed(nowMs: number): boolean {
  const d = new Date(nowMs);
  const day = d.getUTCDay();
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  return day === 6 || (day === 5 && hours >= 21) || (day === 0 && hours < 22);
}

/** RN port of forex-ai's MarketClosedBanner: explains the quiet weekend. */
export function MarketClosedBanner() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  if (!weekendClosed(now)) return null;
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        <Text style={styles.strong}>Markets closed for the weekend.</Text> Forex, metals and oil reopen Sunday around 5pm New York time. Crypto keeps its own hours.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 12, borderWidth: 1, borderColor: "rgba(245,158,11,0.3)", backgroundColor: "rgba(245,158,11,0.1)", padding: 12 },
  text: { fontSize: 13, color: DashboardColors.amber },
  strong: { fontWeight: "800" },
});
