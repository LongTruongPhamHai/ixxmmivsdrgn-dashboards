import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  diffWords,
  getGrammarCheck,
  noteFor,
  runGrammarCheck,
  saveGrammarItems,
  saveReview,
  updateEntry,
  type DateString,
  type GrammarCheck,
  type GrammarItem,
} from "@notebook/shared";
import { dayKey, queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";

const RED = "#dc2626";
const GREEN = "#059669";

/** Bản chữa: phần sai gạch đỏ, phần đúng viết ngay sau. Chạm một chỗ sửa để xem giải thích. */
function Corrected({ item, c }: { item: GrammarItem; c: Colors }) {
  const [why, setWhy] = useState<string | null>(null);
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontSize: 15, lineHeight: 22 }}>
        {diffWords(item.original, item.fixed).map((p, i) => {
          if (p.type === "same") return <Text key={i}>{p.text}</Text>;
          const note = noteFor(p, item.notes);
          return (
            <Text key={i} onPress={note ? () => setWhy(note.why) : undefined}>
              {!!p.del && <Text style={{ color: RED, textDecorationLine: "line-through" }}>{p.del}</Text>}
              {!!p.del && !!p.ins && " "}
              {!!p.ins && <Text style={{ color: GREEN, fontWeight: "700" }}>{p.ins}</Text>}
            </Text>
          );
        })}
      </Text>
      {why && <Text style={{ color: c.subtle, fontSize: 12, fontStyle: "italic" }}>💡 {why}</Text>}
    </View>
  );
}

/** GRAMMAR: AI chữa LOG + REVIEW của ngày đang xem. */
export function GrammarSection({ date, c }: { date: DateString; c: Colors }) {
  const key = ["grammar", date];
  const { data: check, isLoading } = useQuery({ queryKey: key, queryFn: () => getGrammarCheck(supabase, date) });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setRunning(true);
    setError("");
    try {
      queryClient.setQueryData(key, await runGrammarCheck(supabase, date));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const setStatus = async (cur: GrammarCheck, ids: string[], status: GrammarItem["status"]) => {
    setError("");
    try {
      if (status === "applied") {
        for (const it of cur.items.filter((x) => ids.includes(x.id))) {
          if (it.id === "review") await saveReview(supabase, date, { review: it.fixed });
          else await updateEntry(supabase, it.id.replace(/^entry:/, ""), it.fixed);
        }
      }
      const items = cur.items.map((x) => (ids.includes(x.id) ? { ...x, status } : x));
      await saveGrammarItems(supabase, cur.id, items);
      queryClient.setQueryData(key, { ...cur, items });
      if (status === "applied") await queryClient.invalidateQueries({ queryKey: dayKey(date) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (isLoading) return <ActivityIndicator />;

  const withErrors = check?.items.filter((x) => x.fixed !== x.original) ?? [];
  const open = withErrors.filter((x) => x.status === "open");

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.row}>
        <Pressable
          onPress={() => void run()}
          disabled={running}
          style={({ pressed }) => [styles.btn, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
        >
          <Text style={{ color: c.text, fontWeight: "600", fontSize: 13 }}>
            {running ? "Checking…" : check ? "↻ Check again" : "✓ Check grammar"}
          </Text>
        </Pressable>
        {running && <ActivityIndicator size="small" />}
        {check && !running && (
          <Text style={{ color: c.subtle, fontSize: 12, flex: 1 }}>
            {withErrors.length === 0 ? "No mistakes found 🎉" : `${withErrors.length} with corrections`}
          </Text>
        )}
      </View>
      {open.length > 1 && check && (
        <Pressable onPress={() => void setStatus(check, open.map((x) => x.id), "applied")} style={[styles.btn, { backgroundColor: c.primary, borderColor: c.primary, alignSelf: "flex-start" }]}>
          <Text style={{ color: c.onPrimary, fontWeight: "700", fontSize: 13 }}>Apply all</Text>
        </Pressable>
      )}
      {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
      {!check && !running && (
        <Text style={{ color: c.subtle, fontSize: 12 }}>
          AI marks each mistake in your log and review: wrong words struck through, the fix right after.
        </Text>
      )}

      {check &&
        withErrors.map((it) => (
          <View key={it.id} style={[styles.item, { borderColor: c.border }]}>
            <View style={styles.row}>
              <Text style={{ flex: 1, color: c.subtle, fontSize: 11, fontWeight: "700" }}>{it.id === "review" ? "REVIEW" : "LOG"}</Text>
              {it.status === "applied" && <Text style={{ color: GREEN, fontSize: 12 }}>✓ Applied</Text>}
              {it.status === "kept" && <Text style={{ color: c.subtle, fontSize: 12 }}>Kept original</Text>}
            </View>
            <Corrected item={it} c={c} />
            {it.notes.map((n, i) => (
              <Text key={i} style={{ color: c.subtle, fontSize: 12 }}>
                <Text style={{ color: RED, textDecorationLine: "line-through" }}>{n.from}</Text>
                {" → "}
                <Text style={{ color: GREEN, fontWeight: "700" }}>{n.to}</Text>: {n.why}
              </Text>
            ))}
            {it.status === "open" && (
              <View style={styles.row}>
                <Pressable onPress={() => void setStatus(check, [it.id], "applied")} style={[styles.btn, { backgroundColor: c.primary, borderColor: c.primary }]}>
                  <Text style={{ color: c.onPrimary, fontWeight: "700", fontSize: 13 }}>Apply</Text>
                </Pressable>
                <Pressable onPress={() => void setStatus(check, [it.id], "kept")} style={[styles.btn, { borderColor: c.border }]}>
                  <Text style={{ color: c.text, fontWeight: "600", fontSize: 13 }}>Keep</Text>
                </Pressable>
              </View>
            )}
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  btn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  item: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
});
