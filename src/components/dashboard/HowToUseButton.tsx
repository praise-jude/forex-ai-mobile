import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DashboardColors } from "@/constants/dashboardColors";
import { OPERATOR_GUIDE } from "@/lib/operatorGuide";

/** RN port of forex-ai's HowToUseButton.tsx: the plain-words manual for running the autopilot
 * (src/lib/operatorGuide.ts), full screen. Read-only. */
export function HowToUseButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable style={styles.button} onPress={() => setOpen(true)}>
        <Text style={styles.buttonText}>How to use the autopilot</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.title}>How to use the autopilot</Text>
            <Pressable style={styles.close} onPress={() => setOpen(false)}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            {OPERATOR_GUIDE.map((section) => (
              <View key={section.title} style={{ gap: 6 }}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                {section.lines.map((line) => (
                  <Text key={line} style={styles.line}>
                    • {line}
                  </Text>
                ))}
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.sky, paddingVertical: 10, alignItems: "center", marginBottom: 12 },
  buttonText: { fontSize: 14, fontWeight: "700", color: DashboardColors.sky },
  screen: { flex: 1, backgroundColor: DashboardColors.background },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 18, fontWeight: "800", color: DashboardColors.textPrimary, flex: 1 },
  close: { borderRadius: 8, borderWidth: 1, borderColor: DashboardColors.border, paddingHorizontal: 12, paddingVertical: 6 },
  closeText: { fontSize: 13, color: DashboardColors.textSecondary },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 18 },
  sectionTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.sky },
  line: { fontSize: 14, lineHeight: 20, color: DashboardColors.textPrimary },
});
