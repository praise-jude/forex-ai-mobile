import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { DashboardColors } from "@/constants/dashboardColors";
import { TRADING_TERM_KEYS, TRADING_TERMS, type TradingTerm } from "@/lib/market/tradingTerms";

/** A small ? beside a word: tap it for the meaning. RN port of forex-ai's TermHelp. */
export function TermHelp({ term }: { term: TradingTerm }) {
  const { title, meaning, example } = TRADING_TERMS[term];
  return (
    <Pressable
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`What does ${title} mean?`}
      onPress={() => Alert.alert(title, `${meaning}\n\nExample: ${example}`)}
      style={styles.help}
    >
      <Text style={styles.helpText}>?</Text>
    </Pressable>
  );
}

/** The whole dictionary, closed by default so it doesn't push the dashboard down. */
export function TradingWordsCard() {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={() => setOpen((prev) => !prev)}>
        <Text style={styles.title}>📖 Trading words {open ? "▲" : "▾"}</Text>
      </Pressable>
      {open &&
        TRADING_TERM_KEYS.map((key) => (
          <View key={key} style={styles.term}>
            <Text style={styles.termTitle}>{TRADING_TERMS[key].title}</Text>
            <Text style={styles.meaning}>{TRADING_TERMS[key].meaning}</Text>
            <Text style={styles.example}>Example: {TRADING_TERMS[key].example}</Text>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  help: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: DashboardColors.border, alignItems: "center", justifyContent: "center" },
  helpText: { fontSize: 11, fontWeight: "800", color: DashboardColors.textSecondary },
  card: { borderRadius: 12, borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, padding: 14, gap: 10 },
  title: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: DashboardColors.textSecondary },
  term: { gap: 2 },
  termTitle: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary },
  meaning: { fontSize: 14, color: DashboardColors.textSecondary },
  example: { fontSize: 12, color: DashboardColors.textMuted },
});
