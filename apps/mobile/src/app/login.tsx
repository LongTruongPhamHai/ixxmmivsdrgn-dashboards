import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

// Chỉ đăng nhập; tài khoản được tạo sẵn trên Supabase.
export default function Login() {
  const c = useColors();
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Redirect href="/" />;

  const submit = async () => {
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(error.message);
  };

  const input = [styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Text style={[styles.title, { color: c.text }]}>Notebook</Text>
        <Text style={{ color: c.subtle, textAlign: "center" }}>Đăng nhập để ghi log hôm nay</Text>

        {!!error && <Text style={{ color: c.danger }}>{error}</Text>}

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
          placeholder="Mật khẩu"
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
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={styles.buttonText}>Đăng nhập</Text>}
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
