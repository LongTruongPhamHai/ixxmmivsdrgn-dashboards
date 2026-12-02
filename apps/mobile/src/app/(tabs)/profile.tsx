import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PIN_LENGTH, checkPin, isValidPin, pinExpiresAt, setPin } from "@notebook/shared";
import { sha256 } from "@/components/pin-gate";
import { useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { setThemePref, useColors, useThemePref, type Colors, type ThemePref } from "@/lib/theme";

export default function ProfileScreen() {
  const c = useColors();
  const { session } = useAuth();
  if (!session) return null;

  const signOut = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={[styles.title, { color: c.text }]}>Hồ sơ</Text>
          <Text style={{ color: c.subtle }}>{session.user.email}</Text>
        </View>

        <Card c={c} title="Mật khẩu">
          <PasswordForm c={c} />
        </Card>
        <Card c={c} title="Mã PIN">
          <PinForm c={c} uid={session.user.id} />
        </Card>
        <Card c={c} title="Giao diện">
          <ThemePicker c={c} />
        </Card>

        <Pressable
          onPress={signOut}
          style={({ pressed }) => [styles.signOut, { borderColor: c.danger, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={{ color: c.danger, fontWeight: "600" }}>Đăng xuất</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Card({ c, title, children }: { c: Colors; title: string; children: ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>{title}</Text>
      {children}
    </View>
  );
}

function Message({ c, error, ok }: { c: Colors; error: string; ok: string }) {
  if (error) return <Text style={{ color: c.danger }}>{error}</Text>;
  if (ok) return <Text style={{ color: c.primary }}>{ok}</Text>;
  return null;
}

function Button({ c, label, busy, onPress }: { c: Colors; label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.button, { backgroundColor: c.primary, opacity: pressed || busy ? 0.7 : 1 }]}
    >
      <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Đang lưu…" : label}</Text>
    </Pressable>
  );
}

function PasswordForm({ c }: { c: Colors }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const input = [styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }];

  const submit = async () => {
    setError("");
    setOk("");
    if (password.length < 6) return setError("Mật khẩu cần ít nhất 6 ký tự.");
    if (password !== confirm) return setError("Hai mật khẩu không khớp.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setPassword("");
    setConfirm("");
    setOk("Đã đổi mật khẩu.");
  };

  return (
    <>
      <TextInput style={input} placeholder="Mật khẩu mới" placeholderTextColor={c.subtle} secureTextEntry value={password} onChangeText={setPassword} />
      <TextInput style={input} placeholder="Nhập lại mật khẩu mới" placeholderTextColor={c.subtle} secureTextEntry value={confirm} onChangeText={setConfirm} />
      <Message c={c} error={error} ok={ok} />
      <Button c={c} label="Đổi mật khẩu" busy={busy} onPress={submit} />
    </>
  );
}

function formatLeft(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} giờ ${m} phút` : `${m} phút`;
}

function PinForm({ c, uid }: { c: Colors; uid: string }) {
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const input = [styles.input, styles.pin, { borderColor: c.border, color: c.text, backgroundColor: c.muted }];
  const expires = pinExpiresAt(uid);
  const [now] = useState(() => Date.now()); // tính từ lúc mở màn hình; lệch vài phút không sao

  const digits = (set: (v: string) => void) => (t: string) => set(t.replace(/\D/g, "").slice(0, PIN_LENGTH));

  const submit = async () => {
    setError("");
    setOk("");
    if (!isValidPin(newPin)) return setError(`PIN mới phải gồm ${PIN_LENGTH} chữ số.`);
    setBusy(true);
    const r = await checkPin(uid, oldPin, sha256);
    if (r.result === "too-many") {
      await supabase.auth.signOut();
      return;
    }
    if (r.result === "wrong") {
      setBusy(false);
      return setError(`PIN hiện tại không đúng. Còn ${r.left} lần thử.`);
    }
    await setPin(uid, newPin, sha256);
    setBusy(false);
    setOldPin("");
    setNewPin("");
    setOk("Đã đổi mã PIN.");
  };

  return (
    <>
      <Text style={{ color: c.subtle, fontSize: 13 }}>
        {expires && expires > now
          ? `Còn ${formatLeft(expires - now)} trước khi phải đăng nhập lại bằng mật khẩu.`
          : "Phiên PIN đã hết hạn."}
      </Text>
      <TextInput style={input} placeholder="PIN hiện tại" placeholderTextColor={c.subtle} keyboardType="number-pad" secureTextEntry maxLength={PIN_LENGTH} value={oldPin} onChangeText={digits(setOldPin)} />
      <TextInput style={input} placeholder="PIN mới" placeholderTextColor={c.subtle} keyboardType="number-pad" secureTextEntry maxLength={PIN_LENGTH} value={newPin} onChangeText={digits(setNewPin)} />
      <Message c={c} error={error} ok={ok} />
      <Button c={c} label="Đổi mã PIN" busy={busy} onPress={submit} />
    </>
  );
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: "system", label: "Theo máy" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

function ThemePicker({ c }: { c: Colors }) {
  const pref = useThemePref();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {THEMES.map((t) => {
        const active = pref === t.value;
        return (
          <Pressable
            key={t.value}
            onPress={() => setThemePref(t.value)}
            style={[
              styles.themeBtn,
              { borderColor: active ? c.primary : c.border, backgroundColor: active ? c.muted : "transparent" },
            ]}
          >
            <Text style={{ color: active ? c.primary : c.text, fontWeight: "600" }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "700" },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  pin: { letterSpacing: 6 },
  button: { borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  themeBtn: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  signOut: { borderWidth: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
});
