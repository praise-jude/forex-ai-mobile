import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Application from "expo-application";
import { useIsFocused } from "expo-router";
import { useApi } from "@/lib/api/client";
import { usePolling } from "@/lib/api/usePolling";
import type { AndroidReleaseResponse } from "@/lib/api/types";
import { DashboardColors } from "@/constants/dashboardColors";

// A new APK is rare (most changes arrive as OTA updates), so a slow poll is plenty.
const POLL_INTERVAL_MS = 30 * 60_000;

/**
 * "A newer Android build is out" -- OTA updates already deliver JS changes on their own,
 * but anything native (a new library, permission, SDK bump) only lands by installing a
 * fresh APK, and nothing told the operator one existed. Compares this install's own
 * versionCode against forex-ai's /api/app/latest (the newest finished EAS APK) and
 * renders nothing unless the server's is strictly newer. Android-only: the APK flow
 * doesn't exist on iOS.
 */
export function UpdateAvailableBanner() {
  const api = useApi();
  const isFocused = useIsFocused();
  const enabled = Platform.OS === "android" && isFocused;
  const { data } = usePolling(() => api.get<AndroidReleaseResponse>("/api/app/latest"), POLL_INTERVAL_MS, enabled);

  const installed = Number(Application.nativeBuildVersion ?? 0);
  if (Platform.OS !== "android" || !data?.ok || !installed || data.release.versionCode <= installed) return null;

  return (
    <View style={styles.banner}>
      <View style={styles.textCol}>
        <Text style={styles.title}>App update available</Text>
        <Text style={styles.body}>
          Build {data.release.versionCode} is out (you have {installed}). Download it and tap Update — you stay logged in.
        </Text>
      </View>
      <Pressable style={styles.button} onPress={() => void Linking.openURL(data.release.url)}>
        <Text style={styles.buttonText}>Download</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#047857",
    backgroundColor: "rgba(4,120,87,0.2)",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  textCol: { flex: 1, gap: 2 },
  title: { fontSize: 13, fontWeight: "800", color: "#34d399" },
  body: { fontSize: 12, color: DashboardColors.textPrimary },
  button: { borderRadius: 8, backgroundColor: "#10b981", paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { fontSize: 13, fontWeight: "700", color: "#09090b" },
});
