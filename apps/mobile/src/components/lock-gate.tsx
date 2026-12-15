import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Modal, StyleSheet, Text, TextInput, View, Image } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { SafeAreaView } from "react-native-safe-area-context";
import * as LocalAuthentication from "expo-local-authentication";
import {
  RELOCK_AFTER_MS,
  answerPairing,
  isFreshSignIn,
  markFreshSignIn,
  pendingPairings,
  type PairRequest, errorMessage } from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

// Khoá app trên điện thoại đã đăng nhập: mở app hoặc quay lại sau hơn 5 phút thì hỏi vân tay / khuôn mặt
// (hoặc khoá màn hình của máy). Khi đang mở: hiện yêu cầu đăng nhập từ thiết bị mới để duyệt.

/** Vân tay / khuôn mặt, dự phòng bằng mã khoá màn hình của máy. null = máy không có khoá nào. */
export async function verifyOwner(prompt: string): Promise<boolean | null> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return null;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: prompt });
  return r.success;
}

export function LockGate({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [locked, setLocked] = useState(true);
  const leftAt = useRef(0);

  useEffect(() => {
    if (!uid) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocked(!isFreshSignIn());
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (leftAt.current && Date.now() - leftAt.current > RELOCK_AFTER_MS) setLocked(true);
        leftAt.current = 0;
      } else if (!leftAt.current) leftAt.current = Date.now();
    });
    return () => sub.remove();
  }, [uid]);

  if (!uid) return <>{children}</>;
  if (locked) return <LockScreen email={session?.user.email ?? ""} onUnlock={() => setLocked(false)} />;
  return (
    <>
      {children}
      <PairApprovals />
    </>
  );
}

function LockScreen({ email, onUnlock }: { email: string; onUnlock: () => void }) {
  const c = useColors();
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const tryBiometric = useCallback(async () => {
    setError("");
    const ok = await verifyOwner("Unlock Ixxmmivsdrgn Dashboards");
    if (ok === null) return setUsePassword(true); // máy không có khoá màn hình: dùng mật khẩu
    if (ok) onUnlock();
  }, [onUnlock]);

  useEffect(() => {
    void tryBiometric();
  }, [tryBiometric]);

  const withPassword = async () => {
    if (!password || busy) return;
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    setPassword("");
    if (error) return setError(error.message === "Invalid login credentials" ? "Wrong password." : error.message);
    markFreshSignIn();
    onUnlock();
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={{ gap: 16 }}>
        <Image source={require("../../assets/icon.png")} style={styles.logo} />
        <Text style={[styles.title, { color: c.text }]}>Locked</Text>
        {!!error && <Text style={{ color: c.danger, textAlign: "center" }}>{error}</Text>}
        {usePassword ? (
          <>
            <TextInput
              autoFocus
              secureTextEntry
              autoComplete="current-password"
              placeholder="Password"
              placeholderTextColor={c.subtle}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={() => void withPassword()}
              style={[styles.input, { borderColor: c.border, color: c.text }]}
            />
            <Pressable onPress={() => void withPassword()} disabled={!password || busy} style={[styles.primary, { backgroundColor: c.primary, opacity: !password || busy ? 0.5 : 1 }]}>
              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Checking…" : "Unlock"}</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={() => void tryBiometric()} style={({ pressed }) => [styles.big, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={{ fontSize: 56 }}>☝</Text>
            <Text style={{ color: c.primary, fontWeight: "700", fontSize: 16 }}>Unlock</Text>
          </Pressable>
        )}
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 24 }}>
          <Pressable onPress={() => setUsePassword(!usePassword)} hitSlop={8}>
            <Text style={{ color: c.subtle, fontWeight: "600" }}>{usePassword ? "Use fingerprint" : "Use password"}</Text>
          </Pressable>
          <Pressable onPress={() => void supabase.auth.signOut()} hitSlop={8}>
            <Text style={{ color: c.subtle, fontWeight: "600" }}>Sign out</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Yêu cầu đăng nhập từ thiết bị mới: so mã emoji, duyệt bằng vân tay. */
function PairApprovals() {
  const c = useColors();
  const [reqs, setReqs] = useState<PairRequest[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = () => {
      if (AppState.currentState !== "active") return;
      pendingPairings(supabase).then((r) => alive && setReqs(r), () => {});
    };
    load();
    const t = setInterval(load, 4000);
    const sub = AppState.addEventListener("change", load);
    return () => {
      alive = false;
      clearInterval(t);
      sub.remove();
    };
  }, []);

  const answer = async (r: PairRequest, approve: boolean) => {
    setError("");
    try {
      if (approve && (await verifyOwner("Approve new sign-in")) === false) return;
      await answerPairing(supabase, r.id, approve);
      setReqs((x) => x.filter((y) => y.id !== r.id));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const r = reqs[0];
  return (
    <Modal visible={!!r} transparent animationType="fade" onRequestClose={() => r && void answer(r, false)}>
      <View style={styles.backdrop}>
        {r && <ApprovalCard c={c} r={r} error={error} onAnswer={(ok) => void answer(r, ok)} />}
      </View>
    </Modal>
  );
}

function ApprovalCard({ c, r, error, onAnswer }: { c: Colors; r: PairRequest; error: string; onAnswer: (ok: boolean) => void }) {
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", textAlign: "center" }}>New sign-in request</Text>
      <Text style={{ color: c.subtle, textAlign: "center" }}>{r.device || "Unknown device"}</Text>
      <Text style={{ fontSize: 44, textAlign: "center", letterSpacing: 6 }}>{r.code}</Text>
      <Text style={{ color: c.subtle, fontSize: 12, textAlign: "center" }}>
        Approve only if the new device shows the same emoji and you are the one signing in.
      </Text>
      {!!error && <Text style={{ color: c.danger, textAlign: "center" }}>{error}</Text>}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable onPress={() => onAnswer(false)} style={[styles.btn, { borderColor: c.border, borderWidth: 1 }]}>
          <Text style={{ color: c.text, fontWeight: "700" }}>Deny</Text>
        </Pressable>
        <Pressable onPress={() => onAnswer(true)} style={[styles.btn, { backgroundColor: c.primary }]}>
          <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Approve</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: 24 },
  logo: { width: 64, height: 64, borderRadius: 0, alignSelf: "center" },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  big: { alignItems: "center", gap: 6, paddingVertical: 12 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  primary: { borderRadius: 0, paddingVertical: 12, alignItems: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 24 },
  card: { borderWidth: 1, borderRadius: 0, padding: 20, gap: 12 },
  btn: { flex: 1, borderRadius: 0, paddingVertical: 12, alignItems: "center" },
});
