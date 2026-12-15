import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  markFreshSignIn,
  pollPairing,
  rememberEmail,
  rememberedEmail,
  startPairing,
  type PairTicket, errorMessage } from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://ixxmmivsdrgn-dashboards.vercel.app";

// Đăng nhập không mật khẩu: duyệt từ thiết bị đang dùng (web hoặc điện thoại khác).
// Mất hết thiết bị thì khôi phục bằng email + mật khẩu.
export default function Login() {
  const c = useColors();
  const { session } = useAuth();
  const [mode, setMode] = useState<"pair" | "password">("pair");
  if (session) return <Redirect href="/" />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Image source={require("../../assets/icon.png")} style={styles.logo} />
        <Text style={[styles.title, { color: c.text }]}>Ixxmmivsdrgn Dashboards</Text>
        {mode === "pair" ? <Pairing c={c} /> : <PasswordForm c={c} />}
        <Pressable onPress={() => setMode(mode === "pair" ? "password" : "pair")} hitSlop={8} style={{ alignSelf: "center", padding: 8 }}>
          <Text style={{ color: c.subtle, fontWeight: "600" }}>{mode === "pair" ? "Recover with password" : "← Approve from another device"}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Pairing({ c }: { c: Colors }) {
  const [ticket, setTicket] = useState<PairTicket | null>(null);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState("");

  const start = async () => {
    setError("");
    setTicket(null);
    setStatus("");
    try {
      setTicket(await startPairing(supabase, `Android app (${Platform.OS} ${Platform.Version})`));
      setStatus("waiting");
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  useEffect(() => {
    void start();
  }, []);

  useEffect(() => {
    if (!ticket) return;
    let alive = true;
    const t = setInterval(async () => {
      try {
        const s = await pollPairing(supabase, ticket); // được duyệt thì phiên tự có, màn này tự chuyển
        if (!alive || s === "pending" || s === "approved") return;
        setStatus(s === "denied" ? "Denied on the other device." : "This request expired.");
        clearInterval(t);
      } catch (e) {
        setError(errorMessage(e));
        clearInterval(t);
      }
    }, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [ticket]);

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: c.subtle, textAlign: "center" }}>
        Open the app on the web ({WEB_URL.replace(/^https?:\/\//, "")}) or another signed-in device. Approve the request that shows these emoji:
      </Text>
      {ticket ? (
        <Text style={{ fontSize: 52, textAlign: "center", letterSpacing: 8 }}>{ticket.code}</Text>
      ) : (
        !error && <ActivityIndicator style={{ marginVertical: 20 }} />
      )}
      {status === "waiting" && <Text style={{ color: c.subtle, textAlign: "center", fontSize: 12 }}>Waiting for approval…</Text>}
      {!!status && status !== "waiting" && <Text style={{ color: c.subtle, textAlign: "center" }}>{status}</Text>}
      {!!error && <Text style={{ color: c.danger, textAlign: "center" }}>{error}</Text>}
      {(!!error || (!!status && status !== "waiting")) && (
        <Pressable onPress={() => void start()} style={[styles.button, { backgroundColor: c.primary }]}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

function PasswordForm({ c }: { c: Colors }) {
  const [email, setEmail] = useState(() => rememberedEmail());
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError(error.message);
    rememberEmail(email.trim());
    markFreshSignIn();
  };

  const forgot = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) return setError("Enter your email first.");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${WEB_URL}/reset-password` });
    setBusy(false);
    if (error) setError(error.message);
    else setNotice("Email sent. Open the link in it to set a new password.");
  };

  const input = [styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }];
  return (
    <View style={{ gap: 12 }}>
      {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
      {!!notice && <Text style={{ color: c.primary }}>{notice}</Text>}
      <TextInput style={input} placeholder="Email" placeholderTextColor={c.subtle} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={input} placeholder="Password" placeholderTextColor={c.subtle} secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      <Pressable onPress={submit} disabled={busy} style={({ pressed }) => [styles.button, { backgroundColor: c.primary, opacity: pressed || busy ? 0.7 : 1 }]}>
        {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={styles.buttonText}>Sign in</Text>}
      </Pressable>
      <Pressable onPress={forgot} disabled={busy} hitSlop={8} style={{ alignSelf: "center", padding: 4 }}>
        <Text style={{ color: c.primary, fontWeight: "600" }}>Forgot password?</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: 24 },
  box: { gap: 14 },
  logo: { width: 64, height: 64, borderRadius: 0, alignSelf: "center" },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  button: { borderRadius: 0, paddingVertical: 14, alignItems: "center" },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
