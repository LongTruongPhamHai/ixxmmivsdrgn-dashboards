import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {
  PIN_LENGTH,
  checkPin,
  isValidPin,
  pinStatus,
  setPin,
  type HashFn,
} from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export const sha256: HashFn = (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

// Rời app lâu hơn mức này thì khoá lại khi quay về.
const RELOCK_AFTER_MS = 60 * 1000;

type Screen = "open" | "setup" | "locked";

export function PinGate({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [screen, setScreen] = useState<Screen>("open");
  const unlocked = useRef(false);

  useEffect(() => {
    unlocked.current = false;
    if (!uid) return setScreen("open");

    const evaluate = async () => {
      const status = await pinStatus(supabase, uid);
      if (status === "expired") {
        void supabase.auth.signOut(); // index sẽ chuyển về màn đăng nhập
        return setScreen("open");
      }
      if (status === "needs-setup") return setScreen("setup");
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
    return () => sub.remove();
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
    />
  );
}

function PinScreen({
  mode,
  email,
  onSetup,
  onCheck,
}: {
  mode: "setup" | "locked";
  email: string;
  onSetup: (pin: string) => Promise<void>;
  onCheck: (pin: string) => Promise<string | undefined>;
}) {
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

  const title = mode === "locked" ? "Enter PIN" : first === null ? "Create a 6-digit PIN" : "Confirm PIN";
  const hint =
    mode === "locked"
      ? "For 24 hours after a password sign-in, your PIN is enough."
      : "You only create it once. It works on every device for 24 hours after a password sign-in.";

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.box}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={{ color: c.subtle, textAlign: "center" }}>{email}</Text>
        <Text style={{ color: c.subtle, textAlign: "center", fontSize: 13 }}>{hint}</Text>
        {!!error && <Text style={{ color: c.danger, textAlign: "center" }}>{error}</Text>}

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

        {mode === "locked" && (
          <Pressable onPress={() => void supabase.auth.signOut()} hitSlop={8} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>Forgot PIN? Sign in with password</Text>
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
  hidden: { position: "absolute", opacity: 0, height: 1, width: 1 },
});
