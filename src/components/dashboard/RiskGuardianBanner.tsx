import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { formatRemaining } from "@/lib/api/format";
import { usePolling } from "@/lib/api/usePolling";
import type { RiskStatusResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

const POLL_INTERVAL_MS = 7000;

/** Renders nothing once loaded if nothing is active -- this is a guardian-tripped
 * alert, not a status-quo indicator (ConnectionStatusBadge/EngineModeControl already
 * cover normal state). Shows a neutral loading placeholder only until the first poll
 * resolves, see below. Gated on tab focus -- the Dashboard tab stays mounted under
 * NativeTabs even while another tab is active, so this would otherwise keep polling
 * in the background regardless of which screen is actually visible. */
export function RiskGuardianBanner() {
  const api = useApi();
  const isFocused = useIsFocused();
  const { data, setData } = usePolling(() => api.get<RiskStatusResponse>("/api/risk-status"), POLL_INTERVAL_MS, isFocused);
  const [now, setNow] = useState(() => Date.now());
  const [acknowledging, setAcknowledging] = useState(false);
  const [forceResuming, setForceResuming] = useState(false);
  const [reanchoring, setReanchoring] = useState(false);

  async function acknowledge() {
    setAcknowledging(true);
    try {
      await api.post("/api/risk-status/acknowledge");
      if (data) setData({ ...data, requiresAcknowledgement: false });
    } catch (err) {
      // The banner correctly stays up if this fails (next poll cycle re-tries nothing
      // automatically but the button remains tappable) -- but silently doing so on a
      // safety-critical control left the operator with no way to tell "still paused,
      // failed" apart from "still paused, just slow." Surfaced instead of swallowed.
      Alert.alert("Couldn't resume", err instanceof Error ? err.message : "Network error — try again.");
    } finally {
      setAcknowledging(false);
    }
  }

  // A deliberate override of an ACTIVE daily-loss halt, not the routine "condition
  // already cleared" acknowledge() above -- confirmed separately since this re-arms
  // trading on the exact account/day that just tripped the limit.
  async function forceResume() {
    setForceResuming(true);
    try {
      await api.post("/api/risk-status/force-resume");
      if (data) setData({ ...data, haltedForToday: false, requiresAcknowledgement: false });
    } catch (err) {
      // Surfaced, same reasoning as acknowledge() above.
      Alert.alert("Couldn't force-resume", err instanceof Error ? err.message : "Network error — try again.");
    } finally {
      setForceResuming(false);
    }
  }

  function confirmForceResume() {
    Alert.alert(
      "Force-resume trading today?",
      "The daily loss limit already tripped -- this re-arms new trades on the same day, same account, before it would normally clear.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Force resume", style: "destructive", onPress: () => void forceResume() },
      ]
    );
  }

  // A real, confirmed gap (2026-09-12): a manual deposit/withdrawal changes real equity
  // by an amount that has nothing to do with trading, but the daily-loss check has no
  // way to tell that apart from an actual loss -- forceResume above clears the lock but
  // leaves the stale pre-withdrawal baseline in place, so the very next trade attempt
  // immediately re-trips the same false alarm. This re-anchors today's starting equity
  // to whatever it actually is right now -- see riskState.ts's reanchorStartOfDayEquity
  // doc comment (web).
  async function reanchorEquity() {
    setReanchoring(true);
    try {
      await api.post("/api/risk-status/reanchor-equity");
      if (data) setData({ ...data, haltedForToday: false, cooldownUntil: null, requiresAcknowledgement: false });
    } catch (err) {
      Alert.alert("Couldn't reset baseline", err instanceof Error ? err.message : "Network error — try again.");
    } finally {
      setReanchoring(false);
    }
  }

  function confirmReanchorEquity() {
    Alert.alert(
      "Reset today's starting balance?",
      "Only do this if the change was from a deposit or withdrawal you made yourself, not a trading loss -- this resets today's baseline to your current equity and also clears any daily-loss lock.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset baseline", style: "destructive", onPress: () => void reanchorEquity() },
      ]
    );
  }

  // Same override shape as forceResume above, but for the consecutive-loss cooldown.
  async function forceResumeCooldown() {
    setForceResuming(true);
    try {
      await api.post("/api/risk-status/force-resume-cooldown");
      if (data) setData({ ...data, cooldownUntil: null, consecutiveLosses: 0, requiresAcknowledgement: false });
    } catch (err) {
      // Surfaced, same reasoning as acknowledge() above.
      Alert.alert("Couldn't force-resume", err instanceof Error ? err.message : "Network error — try again.");
    } finally {
      setForceResuming(false);
    }
  }

  function confirmForceResumeCooldown() {
    Alert.alert(
      "Force-resume trading now?",
      `The ${data?.maxConsecutiveLosses ?? 3}-consecutive-loss cooldown already tripped -- this clears it before the timer would normally lift it.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Force resume", style: "destructive", onPress: () => void forceResumeCooldown() },
      ]
    );
  }

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Before the first poll resolves, show a brief neutral placeholder rather than
  // silently nothing -- distinct from the later idle state (loaded, nothing active, only
  // the "I deposited/withdrew" button), since "no alert to show" is a real state, not a
  // loading gap, once data has arrived.
  if (!data) {
    return (
      <View style={[styles.banner, styles.loadingBanner]}>
        <Text style={styles.loadingText}>Checking risk status…</Text>
      </View>
    );
  }

  const cooldownActive = data.cooldownUntil !== null && data.cooldownUntil > now;

  if (data.haltedForToday) {
    // This "AUTOPILOT LOCKED" headline is this component's own automatic daily-loss
    // guardian, independent of AutopilotLockControl.tsx's manual switch (deliberately
    // labeled "AUTO-EXECUTION LOCKED" instead to avoid being confused with this one).
    return (
      <View style={[styles.banner, styles.haltedBanner]}>
        <View style={styles.ackTextBlock}>
          <Text style={[styles.title, { color: DashboardColors.rose }]}>AUTOPILOT LOCKED</Text>
          <Text style={styles.body}>
            Daily loss limit ({data.maxDailyLossPct}%) reached on {data.account}. No new trades until the next trading day.
          </Text>
        </View>
        <View style={styles.haltedButtonRow}>
          <Pressable
            disabled={reanchoring}
            onPress={confirmReanchorEquity}
            style={[styles.forceResumeButton, reanchoring && styles.disabled]}
          >
            <Text style={styles.forceResumeText}>{reanchoring ? "Resetting…" : "I deposited/withdrew"}</Text>
          </Pressable>
          <Pressable disabled={forceResuming} onPress={confirmForceResume} style={[styles.forceResumeButton, forceResuming && styles.disabled]}>
            <Text style={styles.forceResumeText}>{forceResuming ? "Resuming…" : "Force resume today"}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (cooldownActive && data.cooldownUntil) {
    return (
      <View style={[styles.banner, styles.ackBanner]}>
        <View style={styles.ackTextBlock}>
          <Text style={[styles.title, { color: DashboardColors.amber }]}>COOLDOWN ACTIVE</Text>
          <Text style={styles.body}>
            {data.maxConsecutiveLosses} consecutive losses on {data.account} — resumes in {formatRemaining(data.cooldownUntil, now)}.
          </Text>
        </View>
        <Pressable
          disabled={forceResuming}
          onPress={confirmForceResumeCooldown}
          style={[styles.resumeButton, forceResuming && styles.disabled]}
        >
          <Text style={styles.resumeText}>{forceResuming ? "Resuming…" : "Force resume"}</Text>
        </Pressable>
      </View>
    );
  }

  // The halt/cooldown condition itself has cleared (day rolled over, timer expired), but
  // DEMO/LIVE auto-execution stays paused until a human deliberately reviews and resumes
  // it. Manual confirm-mode execution is never affected (a human already reviews every
  // trade there).
  if (data.requiresAcknowledgement) {
    return (
      <View style={[styles.banner, styles.ackBanner]}>
        <View style={styles.ackTextBlock}>
          <Text style={[styles.title, { color: DashboardColors.amber }]}>PAUSED, AWAITING REVIEW</Text>
          <Text style={styles.body}>
            The daily loss limit or consecutive-loss cooldown on {data.account} has cleared, but auto-execution stays paused until
            you resume it.
          </Text>
        </View>
        <Pressable disabled={acknowledging} onPress={() => void acknowledge()} style={[styles.resumeButton, acknowledging && styles.disabled]}>
          <Text style={styles.resumeText}>{acknowledging ? "Resuming…" : "Resume trading"}</Text>
        </Pressable>
      </View>
    );
  }

  // Nothing tripped -- still offer the re-anchor. A deposit never trips the halt (it reads
  // as a gain), but it leaves today's baseline at the old, smaller balance, so the daily
  // loss limit is effectively off until the next day re-anchors it. Operator request,
  // 2026-10-27: the button used to exist only inside the halt banner above.
  return (
    <View style={styles.idleRow}>
      <Pressable disabled={reanchoring} onPress={confirmReanchorEquity} style={[styles.idleButton, reanchoring && styles.disabled]}>
        <Text style={styles.idleText}>{reanchoring ? "Resetting…" : "I deposited/withdrew"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  title: { fontSize: 13, fontWeight: "800" },
  body: { fontSize: 13, color: DashboardColors.textPrimary },
  loadingBanner: { borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface },
  loadingText: { fontSize: 12, color: DashboardColors.textMuted },
  haltedBanner: {
    borderColor: "#9f1239",
    backgroundColor: "rgba(159,18,57,0.25)",
    gap: 10,
  },
  haltedButtonRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  forceResumeButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#9f1239",
    backgroundColor: "rgba(136,19,55,0.6)",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  forceResumeText: { fontSize: 11, fontWeight: "700", color: DashboardColors.rose },
  ackBanner: {
    borderColor: "#b45309",
    backgroundColor: "rgba(180,83,9,0.25)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  ackTextBlock: { flex: 1, gap: 2 },
  resumeButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#b45309",
    backgroundColor: "rgba(146,64,14,0.6)",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  idleRow: { flexDirection: "row", justifyContent: "flex-end" },
  idleButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DashboardColors.border,
    backgroundColor: DashboardColors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  idleText: { fontSize: 11, fontWeight: "700", color: DashboardColors.textMuted },
  disabled: { opacity: 0.6 },
  resumeText: { fontSize: 11, fontWeight: "700", color: DashboardColors.amber },
});
