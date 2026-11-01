import { useEffect, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { DashboardColors } from "@/constants/dashboardColors";
import { tradeLight, type TradeLightState } from "@/lib/market/tradeLight";
import type { PositionRiskAssessment } from "@/lib/api/types";

const COLOR: Record<TradeLightState, string> = { good: DashboardColors.emerald, watch: DashboardColors.amber, stop: DashboardColors.rose };

/** RN port of forex-ai's TradeLightBadge: green blinks, STOP pulses, WATCH stays still. */
export function TradeLightBadge({ risk }: { risk: PositionRiskAssessment }) {
  const light = tradeLight(risk);
  const [opacity] = useState(() => new Animated.Value(1));
  const blinks = light.state !== "watch";

  useEffect(() => {
    if (!blinks) {
      opacity.setValue(1);
      return;
    }
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.2, duration: 500, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    );
    blink.start();
    return () => blink.stop();
  }, [blinks, opacity]);

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Animated.View style={[styles.dot, { backgroundColor: COLOR[light.state], opacity }]} />
        <Text style={[styles.label, { color: COLOR[light.state] }]}>{light.label}</Text>
      </View>
      <Text style={styles.detail}>{light.detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 6, gap: 2 },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  label: { fontSize: 13, fontWeight: "800" },
  detail: { fontSize: 11, color: DashboardColors.textSecondary },
});
