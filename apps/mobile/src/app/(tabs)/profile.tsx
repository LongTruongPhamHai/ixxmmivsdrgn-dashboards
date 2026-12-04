import { useState, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  APP_VERSION,
  PIN_LENGTH,
  checkPin,
  compareVersions,
  getLatestRelease,
  isValidPin,
  pinExpiresAt,
  setPin,
} from "@notebook/shared";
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
          <Text style={[styles.title, { color: c.text }]}>Profile</Text>
          <Text style={{ color: c.subtle }}>{session.user.email}</Text>
        </View>

        <Card c={c} title="Password">
          <PasswordForm c={c} />
        </Card>
        <Card c={c} title="PIN">
          <PinForm c={c} uid={session.user.id} />
        </Card>
        <Card c={c} title="Appearance">
          <ThemePicker c={c} />
        </Card>

        <Pressable
          onPress={signOut}
          style={({ pressed }) => [styles.signOut, { borderColor: c.danger, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={{ color: c.danger, fontWeight: "600" }}>Sign out</Text>
        </Pressable>

        <AppVersion c={c} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Version đang chạy, và nút cập nhật khi đã có APK mới hơn trên web. */
function AppVersion({ c }: { c: Colors }) {
  const { data: latest } = useQuery({
    queryKey: ["latest-release"],
    queryFn: () => getLatestRelease(process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""),
    staleTime: 1000 * 60 * 60,
  });
  const newer = latest && compareVersions(latest.version, APP_VERSION) > 0 ? latest : null;
  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      {newer && (
        <Pressable
          onPress={() => void Linking.openURL(newer.url)}
          style={({ pressed }) => [styles.signOut, { borderColor: c.primary, alignSelf: "stretch", opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={{ color: c.primary, fontWeight: "700" }}>Update to v{newer.version}</Text>
        </Pressable>
      )}
      <Text style={{ color: c.subtle, fontSize: 12 }}>Ixxmmivsdrgn Dashboards · app v{APP_VERSION}</Text>
    </View>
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
      <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Saving…" : label}</Text>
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
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setPassword("");
    setConfirm("");
    setOk("Password changed.");
  };

  return (
    <>
      <TextInput style={input} placeholder="New password" placeholderTextColor={c.subtle} secureTextEntry value={password} onChangeText={setPassword} />
      <TextInput style={input} placeholder="Confirm new password" placeholderTextColor={c.subtle} secureTextEntry value={confirm} onChangeText={setConfirm} />
      <Message c={c} error={error} ok={ok} />
      <Button c={c} label="Change password" busy={busy} onPress={submit} />
    </>
  );
}

function formatLeft(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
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
    if (!isValidPin(newPin)) return setError(`New PIN must be ${PIN_LENGTH} digits.`);
    setBusy(true);
    const r = await checkPin(supabase, uid, oldPin, sha256);
    if (r.result === "too-many") {
      await supabase.auth.signOut();
      return;
    }
    if (r.result === "wrong") {
      setBusy(false);
      return setError(`Current PIN is wrong. ${r.left} tries left.`);
    }
    try {
      await setPin(supabase, uid, newPin, sha256);
    } catch (e) {
      setBusy(false);
      return setError((e as Error).message);
    }
    setBusy(false);
    setOldPin("");
    setNewPin("");
    setOk("PIN changed.");
  };

  return (
    <>
      <Text style={{ color: c.subtle, fontSize: 13 }}>
        {expires && expires > now
          ? `${formatLeft(expires - now)} left before you must sign in with your password again.`
          : "PIN session has expired."}
      </Text>
      <TextInput style={input} placeholder="Current PIN" placeholderTextColor={c.subtle} keyboardType="number-pad" secureTextEntry maxLength={PIN_LENGTH} value={oldPin} onChangeText={digits(setOldPin)} />
      <TextInput style={input} placeholder="New PIN" placeholderTextColor={c.subtle} keyboardType="number-pad" secureTextEntry maxLength={PIN_LENGTH} value={newPin} onChangeText={digits(setNewPin)} />
      <Message c={c} error={error} ok={ok} />
      <Button c={c} label="Change PIN" busy={busy} onPress={submit} />
    </>
  );
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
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
