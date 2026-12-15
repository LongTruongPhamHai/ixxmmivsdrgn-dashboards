import { useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import {
  deletePeriodNote,
  formatDayVN,
  getPeriodNotes,
  periodDraft,
  periodKind,
  savePeriodNote,
  type PeriodKind,
  type PeriodNote,
  type PeriodNoteInput,
  formatDate,
  parseDateInput,
  datePlaceholder, errorMessage } from "@notebook/shared";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";
import { Markdown } from "./markdown";
import { MdToolbar, useMdInput } from "./md-toolbar";

const KIND_LABEL = { week: "WEEK", month: "MONTH", period: "PERIOD" } as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Tổng kết tuần / tháng tự viết: xem, viết mới, sửa, xoá. */
export function PeriodNotes({ c }: { c: Colors }) {
  const { data } = useQuery({ queryKey: ["period-notes"], queryFn: () => getPeriodNotes(supabase) });
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; draft: PeriodNoteInput } | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["period-notes"] });
  const startNew = (kind: PeriodKind) => setEditing({ id: null, draft: { ...periodDraft(kind), body: "" } });

  const save = async (draft: PeriodNoteInput) => {
    const saved = await savePeriodNote(supabase, draft, editing?.id ?? undefined);
    setEditing(null);
    setOpen(saved.id);
    await refresh();
  };

  const sel = useSelection();
  const remove = (n: PeriodNote) =>
    Alert.alert("Delete summary?", `“${n.title}” cannot be recovered.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deletePeriodNote(supabase, n.id).then(refresh, (e: Error) => Alert.alert("Error", e.message)),
      },
    ]);

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>Weekly & monthly summaries</Text>
      {!editing && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SmallButton c={c} label="+ Week summary" onPress={() => startNew("week")} />
          <SmallButton c={c} label="+ Month summary" onPress={() => startNew("month")} />
        </View>
      )}

      {!editing && (
        <SelectBar
          c={c}
          sel={sel}
          allIds={(data ?? []).map((n) => n.id)}
          noun="summary"
          onDelete={(ids) => Promise.all(ids.map((id) => deletePeriodNote(supabase, id))).finally(refresh)}
        />
      )}
      {editing?.id === null && <NoteEditor c={c} initial={editing.draft} onSave={save} onCancel={() => setEditing(null)} />}

      {data?.length === 0 && !editing && <Text style={{ color: c.subtle }}>No summaries yet.</Text>}

      {data?.map((n) =>
        editing?.id === n.id ? (
          <NoteEditor key={n.id} c={c} initial={editing.draft} onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <View key={n.id} style={[styles.item, { borderTopColor: c.border }]}>
            <Pressable onPress={() => (sel.on ? sel.toggle(n.id) : setOpen(open === n.id ? null : n.id))} style={styles.row}>
              <SelectBox c={c} sel={sel} id={n.id} />
              <Text style={[styles.kind, { color: c.subtle, backgroundColor: c.muted }]}>{KIND_LABEL[periodKind(n)]}</Text>
              <Text style={{ flex: 1, color: c.text, fontWeight: "700" }}>{n.title}</Text>
              <Text style={{ color: c.subtle }}>{open === n.id ? "−" : "+"}</Text>
            </Pressable>
            {open === n.id && (
              <View style={{ gap: 8 }}>
                <Text style={{ color: c.subtle, fontSize: 12 }}>
                  {formatDayVN(n.period_start)} → {formatDayVN(n.period_end)}
                </Text>
                <Markdown text={n.body || "_Empty_"} c={c} style={{ fontSize: 14 }} />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <SmallButton
                    c={c}
                    label="Edit"
                    onPress={() =>
                      setEditing({ id: n.id, draft: { title: n.title, period_start: n.period_start, period_end: n.period_end, body: n.body } })
                    }
                  />
                  <SmallButton c={c} label="Delete" danger onPress={() => remove(n)} />
                </View>
              </View>
            )}
          </View>
        ),
      )}
    </View>
  );
}

function SmallButton({ c, label, onPress, danger }: { c: Colors; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.small, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
    >
      <Text style={{ color: danger ? c.danger : c.text, fontWeight: "600", fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

function NoteEditor({
  c,
  initial,
  onSave,
  onCancel,
}: {
  c: Colors;
  initial: PeriodNoteInput;
  onSave: (d: PeriodNoteInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [startText, setStart] = useState(formatDate(initial.period_start));
  const [endText, setEnd] = useState(formatDate(initial.period_end));
  const start = parseDateInput(startText);
  const end = parseDateInput(endText);
  const md = useMdInput(initial.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!title.trim()) return setError("Title is required.");
    if (!start || !end || end < start) return setError(`Dates must be ${datePlaceholder()}, end after start.`);
    setBusy(true);
    try {
      await onSave({ title: title.trim(), period_start: start, period_end: end, body: md.value });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const input = [styles.input, { borderColor: c.border, color: c.text }];
  return (
    <View style={[styles.editor, { borderColor: c.primary }]}>
      <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={c.subtle} style={[input, { fontWeight: "700" }]} />
      <View style={[styles.row, { gap: 6 }]}>
        <TextInput value={startText} onChangeText={setStart} placeholder={datePlaceholder()} placeholderTextColor={c.subtle} style={[input, { flex: 1 }]} />
        <Text style={{ color: c.subtle }}>→</Text>
        <TextInput value={endText} onChangeText={setEnd} placeholder={datePlaceholder()} placeholderTextColor={c.subtle} style={[input, { flex: 1 }]} />
      </View>
      <MdToolbar onFormat={md.format} c={c} />
      <TextInput
        {...md.inputProps}
        multiline
        placeholder={"## Highlights\n- …\n\n## Next\n- …"}
        placeholderTextColor={c.subtle}
        style={[input, { minHeight: 200, textAlignVertical: "top" }]}
      />
      {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
      <View style={[styles.row, { justifyContent: "flex-end", gap: 8 }]}>
        <SmallButton c={c} label="Cancel" onPress={onCancel} />
        <Pressable onPress={() => void submit()} disabled={busy} style={[styles.small, { backgroundColor: c.primary, borderColor: c.primary }]}>
          <Text style={{ color: c.onPrimary, fontWeight: "700", fontSize: 12 }}>{busy ? "Saving…" : "Save"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 6 },
  kind: { fontSize: 9, fontWeight: "800", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 0, overflow: "hidden" },
  small: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 6 },
  editor: { borderWidth: 1, borderRadius: 0, padding: 10, gap: 8 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
});
