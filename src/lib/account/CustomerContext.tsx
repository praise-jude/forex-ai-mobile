import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSettings } from "@/lib/api/SettingsContext";

const TOKEN_KEY = "forexai.customerToken";
const EMAIL_KEY = "forexai.customerEmail";

interface AuthResponse {
  email?: string;
  sessionToken?: string;
  message?: string;
  error?: string;
}

interface CustomerState {
  loaded: boolean;
  email: string | null;
  isSignedIn: boolean;
  /** The Authorization header for customer-only endpoints (/api/account/*), or null when signed out. */
  customerAuthHeader: string | null;
  signUp: (input: { email: string; password: string; name?: string; acceptTerms: boolean }) => Promise<string | null>;
  signIn: (input: { email: string; password: string }) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Called when the server says the saved session is no longer valid. */
  clearSession: () => Promise<void>;
}

const CustomerContext = createContext<CustomerState | null>(null);

/**
 * Customer accounts (email + password). Separate from the operator's dashboard password: a customer
 * signs up with an email, gets a session token from the server (x-client: mobile asks for it in the
 * response), and sends it as `Authorization: Bearer ...` to /api/account/* only. The token is kept in the
 * phone's secure store, never the password.
 */
export function CustomerProvider({ children }: { children: ReactNode }) {
  const { serverUrl } = useSettings();
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [t, e] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(EMAIL_KEY)]);
      if (cancelled) return;
      setToken(t);
      setEmail(e);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(async (nextToken: string, nextEmail: string) => {
    setToken(nextToken);
    setEmail(nextEmail);
    await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    await SecureStore.setItemAsync(EMAIL_KEY, nextEmail);
  }, []);

  const clearSession = useCallback(async () => {
    setToken(null);
    setEmail(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(EMAIL_KEY);
  }, []);

  // Returns an error message to show, or null on success.
  const authenticate = useCallback(
    async (path: "signup" | "signin", payload: Record<string, unknown>): Promise<string | null> => {
      if (!serverUrl) return "The server address is not set.";
      let res: Response;
      try {
        res = await fetch(`${serverUrl}/api/account/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-client": "mobile" },
          body: JSON.stringify(payload),
        });
      } catch {
        return "Network error. Check your connection and try again.";
      }
      const json = (await res.json().catch(() => null)) as AuthResponse | null;
      if (!res.ok) return json?.message ?? "Something went wrong. Try again.";
      if (!json?.sessionToken || !json.email) return "The server did not return a session. Try again.";
      await save(json.sessionToken, json.email);
      return null;
    },
    [serverUrl, save]
  );

  const signUp = useCallback((input: { email: string; password: string; name?: string; acceptTerms: boolean }) => authenticate("signup", input), [authenticate]);
  const signIn = useCallback((input: { email: string; password: string }) => authenticate("signin", input), [authenticate]);

  const signOut = useCallback(async () => {
    const current = token;
    await clearSession();
    if (current && serverUrl) {
      // Best effort: the local session is already gone even if the server can't be reached.
      await fetch(`${serverUrl}/api/account/signout`, { method: "POST", headers: { Authorization: `Bearer ${current}` } }).catch(() => undefined);
    }
  }, [token, serverUrl, clearSession]);

  const value = useMemo<CustomerState>(
    () => ({
      loaded,
      email,
      isSignedIn: Boolean(token),
      customerAuthHeader: token ? `Bearer ${token}` : null,
      signUp,
      signIn,
      signOut,
      clearSession,
    }),
    [loaded, email, token, signUp, signIn, signOut, clearSession]
  );

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}

export function useCustomer(): CustomerState {
  const ctx = useContext(CustomerContext);
  if (!ctx) throw new Error("useCustomer must be used within a CustomerProvider");
  return ctx;
}
