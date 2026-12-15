import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DashboardColors } from "@/constants/dashboardColors";
import { useCustomer } from "@/lib/account/CustomerContext";
import { useSettings } from "@/lib/api/SettingsContext";

interface CustomerSignal {
  id: string;
  pair: string;
  direction: "long" | "short";
  entry: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  timeframe: string;
  strategy: string;
  createdAt: number;
}

interface CustomerFeed {
  signals: CustomerSignal[];
  watchlist: { pair: string; bid: number | null; ask: number | null }[];
  news: { headlines: { title: string; source: string; link: string }[]; upcoming: { currency: string; event: string; timeMs: number }[] };
}

const POLL_MS = 15_000;

function fmt(pair: string, n: number | null): string {
  if (n === null) return "—";
  return n.toFixed(pair.includes("JPY") ? 3 : pair === "USOIL" ? 2 : 5);
}

function ago(ms: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return `${Math.round(mins / 60)} h ago`;
}

export default function AccountScreen() {
  const { loaded } = useCustomer();
  const settings = useSettings();
  if (!loaded || !settings.loaded) return null;
  return <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>{<AccountBody />}</SafeAreaView>;
}

function AccountBody() {
  const { isSignedIn } = useCustomer();
  return isSignedIn ? <SignedIn /> : <SignedOut />;
}

function SignedOut() {
  const { signIn, signUp } = useCustomer();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { serverUrl } = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (mode === "signup" && password.length < 8) return setError("Password must be at least 8 characters.");
    if (mode === "signup" && !agreed) return setError("Please agree to the terms, privacy policy and risk warning.");
    setBusy(true);
    const result =
      mode === "signup"
        ? await signUp({ email: email.trim(), password, name: name.trim() || undefined, acceptTerms: agreed })
        : await signIn({ email: email.trim(), password });
    setBusy(false);
    if (result) setError(result);
  }, [mode, email, password, name, agreed, signIn, signUp]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{mode === "signup" ? "Create your account" : "Sign in"}</Text>
        <Text style={styles.subtitle}>See trade ideas, live prices and market news. Nothing here places a trade for you.</Text>

        {mode === "signup" && (
          <TextInput style={styles.input} placeholder="Name (optional)" placeholderTextColor={DashboardColors.textMuted} value={name} onChangeText={setName} autoCapitalize="words" />
        )}
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={DashboardColors.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
        />
        <View>
          <TextInput
            style={[styles.input, { paddingRight: 64 }]}
            placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"}
            placeholderTextColor={DashboardColors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
          <Pressable
            onPress={() => setShowPassword(!showPassword)}
            style={{ position: "absolute", right: 0, top: 0, bottom: 0, justifyContent: "center", paddingHorizontal: 14 }}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
          >
            <Text style={styles.agreeLink}>{showPassword ? "Hide" : "Show"}</Text>
          </Pressable>
        </View>
        {mode === "signin" && (
          <Pressable onPress={() => void Linking.openURL(`${serverUrl}/account/reset-password`)}>
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>
        )}

        {mode === "signup" && (
          <View style={styles.agreeRow}>
            <Pressable onPress={() => setAgreed(!agreed)} style={[styles.checkbox, agreed && styles.checkboxOn]} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
              {agreed && <Text style={styles.checkMark}>✓</Text>}
            </Pressable>
            <Text style={styles.agreeText}>
              I agree to the{" "}
              <Text style={styles.agreeLink} onPress={() => void Linking.openURL(`${serverUrl}/legal/terms`)}>terms</Text>, the{" "}
              <Text style={styles.agreeLink} onPress={() => void Linking.openURL(`${serverUrl}/legal/privacy`)}>privacy policy</Text> and the{" "}
              <Text style={styles.agreeLink} onPress={() => void Linking.openURL(`${serverUrl}/legal/risk`)}>risk warning</Text>. I understand I can lose money.
            </Text>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable style={[styles.button, (busy || (mode === "signup" && !agreed)) && { opacity: 0.6 }]} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{mode === "signup" ? "Create account" : "Sign in"}</Text>}
        </Pressable>

        <Pressable onPress={() => { setError(null); setMode(mode === "signup" ? "signin" : "signup"); }}>
          <Text style={styles.link}>{mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SignedIn() {
  const { email, signOut, customerAuthHeader, clearSession } = useCustomer();
  const { serverUrl } = useSettings();
  const [feed, setFeed] = useState<CustomerFeed | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Set when the server says the subscription is needed (HTTP 402): the server's own words.
  const [paywall, setPaywall] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!serverUrl || !customerAuthHeader) return;
      try {
        const res = await fetch(`${serverUrl}/api/account/signals`, { headers: { Authorization: customerAuthHeader } });
        if (res.status === 401) {
          // The saved session has expired or was revoked: back to the sign-in form.
          if (!cancelled) await clearSession();
          return;
        }
        if (res.status === 402) {
          const body = (await res.json().catch(() => null)) as { message?: string } | null;
          if (!cancelled) {
            setFeed(null);
            setError(null);
            setPaywall(body?.message ?? "Subscribe to see trade ideas.");
          }
          return;
        }
        if (!res.ok) throw new Error("Could not load signals.");
        const json = (await res.json()) as CustomerFeed;
        if (!cancelled) {
          setFeed(json);
          setError(null);
          setPaywall(null);
        }
      } catch {
        if (!cancelled) setError("Could not reach the server. Pull to retry in a moment.");
      }
    }
    void load();
    const id = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [serverUrl, customerAuthHeader, clearSession]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Trade ideas</Text>
          <Text style={styles.subtitle}>{email}</Text>
        </View>
        <Pressable style={styles.smallButton} onPress={() => void signOut()}>
          <Text style={styles.smallButtonText}>Sign out</Text>
        </Pressable>
      </View>

      {/* The guide is a web page (it also needs the signed-in browser session), so it opens in the browser. */}
      <Pressable style={styles.guideButton} onPress={() => void Linking.openURL(`${serverUrl}/account/setup`)}>
        <Text style={styles.guideButtonText}>Setup guide: broker and MetaApi</Text>
      </Pressable>

      {/* Copy trading (demo pilot and live copy) is set up on the website, where the account ids and tokens are entered. */}
      <View style={styles.row2}>
        <Pressable style={[styles.guideButton, { flex: 1 }]} onPress={() => void Linking.openURL(`${serverUrl}/account`)}>
          <Text style={styles.guideButtonText}>Copy trading</Text>
        </Pressable>
        <Pressable
          style={[styles.guideButton, { flex: 1 }]}
          onPress={() =>
            void Share.share({
              message: `Copy the Forex AI autopilot's London and Tokyo breakout trades. Create an account: ${serverUrl}/account/signup`,
            })
          }
        >
          <Text style={styles.guideButtonText}>Share</Text>
        </Pressable>
      </View>

      {paywall && (
        <View style={styles.card}>
          <Text style={styles.pair}>Subscription needed</Text>
          <Text style={styles.muted}>{paywall}</Text>
          {/* Payment is on the website (Paystack's hosted page), so no card details ever touch the app. */}
          <Pressable style={styles.button} onPress={() => void Linking.openURL(`${serverUrl}/account`)}>
            <Text style={styles.buttonText}>Open the website to pay</Text>
          </Pressable>
          <Text style={styles.meta}>Sign in on the website with the same email. Come back here when your payment is confirmed.</Text>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}
      {!feed && !error && !paywall && <ActivityIndicator color={DashboardColors.sky} style={{ marginTop: 24 }} />}

      {feed && feed.signals.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.muted}>No trade ideas right now. They appear when a setup forms, mostly in the London session (8am to noon Nigeria time).</Text>
        </View>
      )}

      {feed?.signals.map((s) => (
        <View key={s.id} style={styles.card}>
          <View style={styles.cardTop}>
            <Text style={styles.pair}>
              {s.pair}{" "}
              <Text style={{ color: s.direction === "long" ? DashboardColors.emerald : DashboardColors.rose }}>{s.direction === "long" ? "BUY" : "SELL"}</Text>
            </Text>
            <Text style={styles.meta}>
              {s.strategy} · {s.timeframe} · {ago(s.createdAt)}
            </Text>
          </View>
          <View style={styles.levels}>
            <Level label="Entry" value={fmt(s.pair, s.entry)} />
            <Level label="Stop loss" value={fmt(s.pair, s.stopLoss)} color={DashboardColors.rose} />
            <Level label="Take profit" value={fmt(s.pair, s.takeProfit)} color={DashboardColors.emerald} />
            <Level label="Reward : risk" value={s.riskReward.toFixed(2)} />
          </View>
        </View>
      ))}

      {feed && (
        <>
          <Text style={styles.section}>Prices</Text>
          <View style={styles.priceGrid}>
            {feed.watchlist.map((w) => (
              <View key={w.pair} style={styles.priceCell}>
                <Text style={styles.pair}>{w.pair}</Text>
                <Text style={styles.meta}>
                  {fmt(w.pair, w.bid)} / {fmt(w.pair, w.ask)}
                </Text>
              </View>
            ))}
          </View>

          {feed.news.headlines.length > 0 && <Text style={styles.section}>News</Text>}
          {feed.news.upcoming.map((e) => (
            <Text key={`${e.currency}-${e.event}-${e.timeMs}`} style={styles.upcoming}>
              {new Date(e.timeMs).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })} · {e.currency}: {e.event}
            </Text>
          ))}
          {feed.news.headlines.map((h) => (
            <Pressable key={h.link} onPress={() => void Linking.openURL(h.link)}>
              <Text style={styles.headline}>
                {h.title} <Text style={styles.meta}>{h.source}</Text>
              </Text>
            </Pressable>
          ))}
        </>
      )}

      <Text style={styles.disclaimer}>
        Trade ideas are information only, not financial advice, and nothing here places a trade for you. Trading forex and oil is risky and you can lose money. Never
        risk money you cannot afford to lose, and always use a stop loss.
      </Text>
    </ScrollView>
  );
}

function Level({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.level}>
      <Text style={styles.levelLabel}>{label}</Text>
      <Text style={[styles.levelValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row2: { flexDirection: "row", gap: 10 },
  safeArea: { flex: 1, backgroundColor: DashboardColors.background },
  form: { padding: 20, gap: 12 },
  content: { padding: 16, gap: 10 },
  title: { fontSize: 22, fontWeight: "800", color: DashboardColors.textPrimary },
  subtitle: { fontSize: 13, color: DashboardColors.textSecondary },
  input: { borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surfaceAlt, color: DashboardColors.textPrimary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
  error: { color: DashboardColors.rose, fontSize: 13 },
  button: { backgroundColor: "#0284c7", borderRadius: 8, paddingVertical: 12, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  agreeRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1, borderColor: DashboardColors.textMuted, alignItems: "center", justifyContent: "center", marginTop: 1 },
  checkboxOn: { backgroundColor: "#0284c7", borderColor: "#0284c7" },
  checkMark: { color: "#fff", fontSize: 14, fontWeight: "800" },
  agreeText: { flex: 1, fontSize: 12, lineHeight: 17, color: DashboardColors.textSecondary },
  agreeLink: { color: DashboardColors.sky },
  link: { color: DashboardColors.sky, textAlign: "center", marginTop: 6, fontSize: 13 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  smallButton: { borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surfaceAlt, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  smallButtonText: { color: DashboardColors.textSecondary, fontSize: 13, fontWeight: "600" },
  guideButton: { borderWidth: 1, borderColor: "rgba(56,189,248,0.3)", backgroundColor: DashboardColors.skyBg, borderRadius: 8, paddingVertical: 10, alignItems: "center" },
  guideButtonText: { color: DashboardColors.sky, fontSize: 13, fontWeight: "600" },
  card: { borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, borderRadius: 10, padding: 12, gap: 8 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  pair: { fontSize: 15, fontWeight: "700", color: DashboardColors.textPrimary },
  meta: { fontSize: 11, color: DashboardColors.textMuted },
  muted: { fontSize: 13, color: DashboardColors.textSecondary },
  levels: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  level: { minWidth: "40%" },
  levelLabel: { fontSize: 11, color: DashboardColors.textMuted },
  levelValue: { fontSize: 14, fontWeight: "600", color: DashboardColors.textPrimary },
  section: { fontSize: 14, fontWeight: "700", color: DashboardColors.textPrimary, marginTop: 10 },
  priceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  priceCell: { width: "48%", borderWidth: 1, borderColor: DashboardColors.border, backgroundColor: DashboardColors.surface, borderRadius: 8, padding: 10 },
  upcoming: { fontSize: 12, color: DashboardColors.amber },
  headline: { fontSize: 13, color: DashboardColors.textSecondary, marginTop: 4 },
  disclaimer: { fontSize: 11, color: DashboardColors.textMuted, lineHeight: 16, marginTop: 14, marginBottom: 24 },
});

// Crash guard: a bad piece of data shows a retry on this screen instead of closing the app.
export { ScreenErrorBoundary as ErrorBoundary } from "@/components/ScreenErrorBoundary";
