import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import {
  PIN_LENGTH,
  RELOCK_AFTER_MS,
  justSignedIn,
  checkPin,
  isValidPin,
  markPasswordLogin,
  pinStatus,
  setPin,
  type HashFn,
} from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export const sha256: HashFn = (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);


type Screen = "open" | "setup" | "locked";

export function PinGate({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [screen, setScreen] = useState<Screen>("open");
  const unlocked = useRef(false);

  useEffect(() => {
    unlocked.current = false;
    if (!uid) return setScreen("open");

    let retry: ReturnType<typeof setTimeout> | undefined;
    const evaluate = async () => {
      let status;
      try {
        status = await pinStatus(supabase, uid);
      } catch {
        // Không tải được PIN của tài khoản: thử lại sau, không bắt tạo PIN mới.
        retry = setTimeout(evaluate, 3000);
        return;
      }
      if (status === "needs-setup") return setScreen("setup");
      if (justSignedIn(uid)) unlocked.current = true;
      setScreen(unlocked.current ? "open" : "locked");
    };
    void evaluate();

    let leftAt = 0;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (leftAt && Date.now() - leftAt > RELOCK_AFTER_MS) unlocked.current = false;
        leftAt = 0;
        void evaluate();
      } else if (!leftAt) leftAt = Date.now();
    });
    return () => {
      sub.remove();
      clearTimeout(retry);
    };
  }, [uid]);

  if (!uid || screen === "open") return <>{children}</>;

  const unlock = () => {
    unlocked.current = true;
    setScreen("open");
  };

  return (
    <PinScreen
      key={screen}
      mode={screen}
      email={session?.user.email ?? ""}
      onSetup={async (pin) => {
        await setPin(supabase, uid, pin, sha256);
        unlock();
      }}
      onCheck={async (pin) => {
        const r = await checkPin(supabase, uid, pin, sha256);
        if (r.result === "ok") unlock();
        else if (r.result === "too-many") {
          await supabase.auth.signOut();
          return "Too many wrong tries. Sign in with your password again.";
        } else return `Wrong PIN. ${r.left} tries left.`;
      }}
      onBiometric={unlock}
      onPassword={async (password) => {
        const { error } = await supabase.auth.signInWithPassword({ email: session?.user.email ?? "", password });
        if (error) return error.message === "Invalid login credentials" ? "Wrong password." : error.message;
        markPasswordLogin(uid);
        unlock();
      }}
    />
  );
}

function PinScreen({
  mode,
  email,
  onSetup,
  onCheck,
  onPassword,
  onBiometric,
}: {
  mode: "setup" | "locked";
  email: string;
  onSetup: (pin: string) => Promise<void>;
  onCheck: (pin: string) => Promise<string | undefined>;
  onPassword: (password: string) => Promise<string | undefined>;
  onBiometric: () => void;
}) {
  // Màn khoá: mở bằng PIN hoặc bằng mật khẩu
  const [method, setMethod] = useState<"pin" | "password">("pin");
  const [password, setPassword] = useState("");
  const usePassword = mode === "locked" && method === "password";

  // Vân tay / khuôn mặt: tự hỏi khi màn khoá hiện; huỷ thì nhập PIN.
  const [bio, setBio] = useState(false);
  const askBiometric = async () => {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Unlock", cancelLabel: "Use PIN" });
    if (r.success) onBiometric();
  };
  useEffect(() => {
    if (mode !== "locked") return;
    void (async () => {
      const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      setBio(ok);
      if (ok) void askBiometric();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  const submitPassword = async () => {
    if (!password || busy) return;
    setError("");
    setBusy(true);
    const msg = await onPassword(password);
    setBusy(false);
    setPassword("");
    if (msg) setError(msg);
  };
  const c = useColors();
  const [pin, setPinValue] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const submit = async (value: string) => {
    if (!isValidPin(value) || busy) return;
    setError("");
    if (mode === "setup") {
      if (first === null) {
        setFirst(value);
        setPinValue("");
        return;
      }
      if (value !== first) {
        setFirst(null);
        setPinValue("");
        return setError("The two entries do not match. Start over.");
      }
      setBusy(true);
      try {
        await onSetup(value);
      } catch (e) {
        setBusy(false);
        setFirst(null);
        setPinValue("");
        setError(`Could not save PIN: ${(e as Error).message}`);
      }
      return;
    }
    setBusy(true);
    const msg = await onCheck(value);
    setBusy(false);
    setPinValue("");
    if (msg) setError(msg);
  };

  const title = usePassword ? "Enter password" : mode === "locked" ? "Enter PIN" : first === null ? "Create a 6-digit PIN" : "Confirm PIN";
  const hint =
    usePassword
      ? "Unlock with your account password."
      : mode === "locked"
      ? "Locked after 5 minutes away."
      : "You only create it once. Use it to unlock this app on any device.";

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={{ color: c.subtle, textAlign: "center" }}>{email}</Text>
        {mode === "locked" && (
          <View style={[styles.segment, { borderColor: c.border }]}>
            {(["pin", "password"] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  setMethod(m);
                  setError("");
                }}
                style={[styles.segBtn, method === m && { backgroundColor: c.primary }]}
              >
                <Text style={{ color: method === m ? c.onPrimary : c.subtle, fontWeight: "600" }}>{m === "pin" ? "PIN" : "Password"}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={{ color: c.subtle, textAlign: "center", fontSize: 13 }}>{hint}</Text>
        {!!error && <Text style={{ color: c.danger, textAlign: "center" }}>{error}</Text>}

        {usePassword ? (
          <View style={{ gap: 10 }}>
            <TextInput
              autoFocus
              secureTextEntry
              autoComplete="current-password"
              placeholder="Password"
              placeholderTextColor={c.subtle}
              value={password}
              editable={!busy}
              onChangeText={setPassword}
              onSubmitEditing={() => void submitPassword()}
              style={[styles.pw, { borderColor: c.border, color: c.text }]}
            />
            <Pressable
              onPress={() => void submitPassword()}
              disabled={!password || busy}
              style={[styles.unlock, { backgroundColor: c.primary, opacity: !password || busy ? 0.5 : 1 }]}
            >
              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Signing in…" : "Unlock"}</Text>
            </Pressable>
          </View>
        ) : (
        <>
        <Pressable onPress={() => inputRef.current?.focus()} style={styles.dots}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <View
              key={i}
              style={[styles.dot, { borderColor: c.primary, backgroundColor: i < pin.length ? c.primary : "transparent" }]}
            />
          ))}
        </Pressable>
        <TextInput
          ref={inputRef}
          autoFocus
          value={pin}
          editable={!busy}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={PIN_LENGTH}
          onChangeText={(t) => {
            const v = t.replace(/\D/g, "").slice(0, PIN_LENGTH);
            setPinValue(v);
            if (v.length === PIN_LENGTH) void submit(v);
          }}
          style={styles.hidden}
        />
        </>
        )}

        {mode === "locked" && bio && !usePassword && (
          <Pressable onPress={() => void askBiometric()} hitSlop={8} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={{ color: c.primary, fontWeight: "700" }}>Use fingerprint / face</Text>
          </Pressable>
        )}
        {mode === "locked" && (
          <Pressable onPress={() => void supabase.auth.signOut()} hitSlop={8} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={{ color: c.subtle, fontWeight: "600" }}>Sign out</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: 24 },
  box: { gap: 14 },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 14, paddingVertical: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 10, padding: 3 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  pw: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  unlock: { borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  hidden: { position: "absolute", opacity: 0, height: 1, width: 1 },
});
