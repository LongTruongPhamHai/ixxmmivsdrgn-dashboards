import { useState, type ReactNode } from "react";
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { FadeIn } from "@/components/ui/fade-in";
import { SecuritySessions } from "@/components/security-sessions";
import { Trash } from "@/components/trash";
import { HistoryList } from "@/components/history-list";
import { PastEditToggle } from "@/components/past-edit";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  APP_VERSION,
  compareVersions,
  getLatestRelease,
} from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { setDateFormatPref, setThemePref, useColors, useDateFormatPref, useThemePref, type Colors, type ThemePref } from "@/lib/theme";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

export default function ProfileScreen({ embedded }: { embedded?: boolean }) {
  const c = useColors();
  const { session } = useAuth();
  if (!session) return null;

  const signOut = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
  };

  return (
    <SafeAreaView edges={embedded ? [] : ["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!embedded && (
          <View>
            <Text style={[styles.title, { color: c.text }]}>Profile</Text>
            <Text style={{ color: c.subtle }}>{session.user.email}</Text>
          </View>
        )}

        <Card c={c} title="Password">
          <PasswordForm c={c} />
        </Card>
        <Card c={c} title="Sign-in & devices">
          <Devices c={c} />
        </Card>
        <Card c={c} title="Security · signed-in devices">
          <SecuritySessions c={c} />
        </Card>
        <Card c={c} title="History">
          <HistoryList c={c} />
        </Card>
        <Card c={c} title="Edit past days">
          <PastEditToggle c={c} />
        </Card>
        <Card c={c} title="Recently deleted">
          <Trash c={c} />
        </Card>
        <Card c={c} title="Appearance">
          <ThemePicker c={c} />
          <DateFormatPicker c={c} />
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

/** Mục thu gọn được: chạm tiêu đề để mở / đóng; chỉ dựng nội dung khi mở. */
function Card({ c, title, children }: { c: Colors; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <FadeIn style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Pressable onPress={() => setOpen((o) => !o)} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={[styles.cardTitle, { color: open ? c.text : c.subtle }]}>{title}</Text>
        <Icon as={open ? ChevronDown : ChevronRight} color={c.subtle} />
      </Pressable>
      {open && children}
    </FadeIn>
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

function Devices({ c }: { c: Colors }) {
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const signOutOthers = async () => {
    setError("");
    setOk("");
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setBusy(false);
    if (error) setError(error.message);
    else setOk("Other devices signed out.");
  };
  return (
    <>
      <Text style={{ color: c.subtle, fontSize: 13 }}>
        This phone stays signed in and unlocks with your fingerprint or face after 5 minutes away. To sign in on a new device, approve
        it here when the request pops up.
      </Text>
      <Message c={c} error={error} ok={ok} />
      <Button c={c} label="Sign out other devices" busy={busy} onPress={signOutOthers} />
    </>
  );
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function DateFormatPicker({ c }: { c: Colors }) {
  const f = useDateFormatPref();
  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      <Text style={{ color: c.subtle, fontSize: 12, fontWeight: "700" }}>DATE FORMAT</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["dmy", "ymd"] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => setDateFormatPref(v)}
            style={{ flex: 1, alignItems: "center", borderWidth: 1, borderRadius: 0, paddingVertical: 10, borderColor: f === v ? c.primary : c.border, backgroundColor: f === v ? c.muted : "transparent" }}
          >
            <Text style={{ color: f === v ? c.primary : c.text, fontWeight: "700" }}>{v === "dmy" ? "DD/MM/YYYY" : "YYYY/MM/DD"}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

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
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  pin: { letterSpacing: 6 },
  button: { borderRadius: 0, paddingVertical: 12, alignItems: "center" },
  themeBtn: { flex: 1, borderWidth: 1, borderRadius: 0, paddingVertical: 10, alignItems: "center" },
  signOut: { borderWidth: 1, borderRadius: 0, paddingVertical: 12, alignItems: "center" },
});
