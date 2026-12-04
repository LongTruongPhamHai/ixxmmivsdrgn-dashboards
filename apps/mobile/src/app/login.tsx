import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, Image } from "react-native";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { beginPasswordLogin, cancelPasswordLogin, markPasswordLogin } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://ixxmmivsdrgn-dashboards.vercel.app";

// Chỉ đăng nhập; tài khoản được tạo sẵn trên Supabase.
export default function Login() {
  const c = useColors();
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Redirect href="/" />;

  const submit = async () => {
    setError("");
    setBusy(true);
    beginPasswordLogin();
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (data.user) markPasswordLogin(data.user.id);
    else cancelPasswordLogin();
    setBusy(false);
    if (error) setError(error.message);
  };

  // Đặt lại mật khẩu trên web: email chứa link mở trang /reset-password của web.
  const forgot = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) return setError("Enter your email first, then tap Forgot password.");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${WEB_URL}/reset-password`,
    });
    setBusy(false);
    if (error) setError(error.message);
    else setNotice("Email sent. Open the link in it to set a new password.");
  };

  const input = [styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Image source={require("../../assets/icon.png")} style={{ width: 64, height: 64, borderRadius: 16, alignSelf: "center" }} />
        <Text style={[styles.title, { color: c.text }]}>Ixxmmivsdrgn Dashboards</Text>
        <Text style={{ color: c.subtle, textAlign: "center" }}>Sign in to log today</Text>

        {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
        {!!notice && <Text style={{ color: c.primary }}>{notice}</Text>}

        <TextInput
          style={input}
          placeholder="Email"
          placeholderTextColor={c.subtle}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={input}
          placeholder="Password"
          placeholderTextColor={c.subtle}
          secureTextEntry
          autoComplete="current-password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />
        <Pressable
          onPress={submit}
          disabled={busy}
          style={({ pressed }) => [styles.button, { backgroundColor: c.primary, opacity: pressed || busy ? 0.7 : 1 }]}
        >
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={styles.buttonText}>Sign in</Text>}
        </Pressable>
        <Pressable onPress={forgot} disabled={busy} hitSlop={8} style={{ alignSelf: "center", padding: 8 }}>
          <Text style={{ color: c.primary, fontWeight: "600" }}>Forgot password?</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: 24 },
  box: { gap: 12 },
  title: { fontSize: 26, fontWeight: "700", textAlign: "center" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  button: { borderRadius: 10, paddingVertical: 14, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
