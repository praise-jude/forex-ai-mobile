import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import type { ConnectionStatusResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

const POLL_INTERVAL_MS = 3000;

/** No price for this long, while the broker says it is connected and a market is open, means the prices are stuck. */
const STALE_AFTER_MS = 90_000;

/** Forex, metals and oil close for the weekend: from about Friday 21:00 UTC to Sunday 22:30 UTC (a little wide on purpose,
 * so the warning never shows while the markets are shut). */
function isWeekendClosed(nowMs: number): boolean {
  const d = new Date(nowMs);
  // Christmas Day and New Year's Day: brokers quote thinly or not at all, which is not a broken connection.
  if ((d.getUTCMonth() === 11 && d.getUTCDate() === 25) || (d.getUTCMonth() === 0 && d.getUTCDate() === 1)) return true;
  const day = d.getUTCDay();
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  return day === 6 || (day === 5 && hours >= 21) || (day === 0 && hours < 22.5);
}

function formatDowntime(sinceMs: number, nowMs: number): string {
  const minutes = Math.max(0, Math.round((nowMs - sinceMs) / 60_000));
  if (minutes < 1) return "under a minute";
  if (minutes === 1) return "1 minute";
  return `${minutes} minutes`;
}

/**
 * Mirrors the web dashboard's DegradedModeBanner.tsx -- the small ConnectionStatusBadge
 * dot in the header is easy to miss, especially mid-scroll, and a real incident
 * (2026-09-17: the live account's broker session dropped for over an hour, root-caused
 * to a Deriv-side hold outside this app's control) showed the operator only noticed by
 * chance. Renders nothing at all while connected; a loud banner the moment MT5 is
 * genuinely DISCONNECTED.
 *
 * No "trade now" button, deliberately -- this app's own execute path is equally unable
 * to reach the broker during a real bridge outage, so a button that would just fail is
 * worse than none. The real fallback is manual: the entry/SL/TP already shown on each
 * signal card below are exactly what's needed to place the same trade directly in the
 * MT5 app or Deriv's web trader.
 *
 * Downtime duration is derived from the API's own `lastUpdateAt` (last time it was known
 * good) rather than tracked in local component state -- same approximation
 * ConnectionStatusBadge's "updated Xs ago" already relies on.
 */
export function DegradedModeBanner() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data } = usePolling(() => api.get<ConnectionStatusResponse>("/api/connection-status"), POLL_INTERVAL_MS, isFocused);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isFocused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isFocused]);

  if (!data) return null;
  if (data.status === "live" && data.lastUpdateAt && now - data.lastUpdateAt > STALE_AFTER_MS && !isWeekendClosed(now)) {
    return (
      <View style={styles.staleBanner}>
        <Text style={styles.staleTitle}>Prices look stuck: no new price for {formatDowntime(data.lastUpdateAt, now)}.</Text>
        <Text style={styles.body}>The broker says it is connected, but nothing new has arrived. Pull down to refresh. If it stays like this, check the trades in your MT5 app.</Text>
      </View>
    );
  }
  if (data.status !== "disconnected") return null;

  return (
    <View style={styles.banner}>
      <Text style={styles.title}>
        MT5 disconnected{data.lastUpdateAt ? ` for ${formatDowntime(data.lastUpdateAt, now)}` : ""} — auto-trading is paused.
      </Text>
      <Text style={styles.body}>
        This app can&apos;t reach your broker right now, so nothing here can place trades either. If a signal below looks worth
        taking, open it in your MT5 app or Deriv&apos;s web trader and place it manually using the entry/SL/TP shown on the card.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#9f1239",
    backgroundColor: "rgba(159,18,57,0.25)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  staleBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#92400e",
    backgroundColor: "rgba(146,64,14,0.25)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  staleTitle: { fontSize: 13, fontWeight: "800", color: DashboardColors.amber },
  title: { fontSize: 13, fontWeight: "800", color: DashboardColors.rose },
  body: { fontSize: 12, color: DashboardColors.textPrimary },
});
