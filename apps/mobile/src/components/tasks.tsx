import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { daysBetween, type Task, type TaskPriority } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import type { useNotebook } from "@/lib/use-notebook";

interface Props {
  tasks: Task[];
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

const nextPriority: Record<TaskPriority, TaskPriority> = { low: "normal", normal: "high", high: "low" };
const priorityLabel: Record<TaskPriority, string> = { low: "thấp", normal: "thường", high: "cao" };

export function TaskSection({ tasks, editable, api, c }: Props) {
  const [title, setTitle] = useState("");
  const [menuFor, setMenuFor] = useState<Task | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);

  const add = () => {
    const t = title.trim();
    if (!t) return;
    setTitle("");
    api.addTask(t, tasks.length ? Math.max(...tasks.map((x) => x.sort_order)) + 1 : 0);
  };

  const sorted = [...tasks].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <View style={{ gap: 6 }}>
      {editable && (
        <TextInput
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="Thêm task…"
          placeholderTextColor={c.subtle}
          style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
        />
      )}

      {sorted.length === 0 && (
        <Text style={[styles.empty, { color: c.subtle }]}>
          {editable ? "Chưa có task nào." : "Ngày này không có task."}
        </Text>
      )}

      {sorted.map((task) => {
        const done = task.status === "done";
        const dropped = task.status === "dropped";
        const carried = task.carry_count > 0 ? daysBetween(task.original_date, task.planned_for) : 0;

        if (renaming?.id === task.id) {
          const save = () => {
            const t = renaming.title.trim();
            if (t && t !== task.title) api.updateTask(task.id, { title: t });
            setRenaming(null);
          };
          return (
            <TextInput
              key={task.id}
              autoFocus
              value={renaming.title}
              onChangeText={(t) => setRenaming({ id: task.id, title: t })}
              onSubmitEditing={save}
              onBlur={save}
              style={[styles.input, { borderColor: c.primary, color: c.text }]}
            />
          );
        }

        return (
          <Pressable
            key={task.id}
            onLongPress={() => editable && setMenuFor(task)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.muted }]}
          >
            <Pressable
              hitSlop={10}
              disabled={!editable || dropped}
              onPress={() => api.updateTask(task.id, { status: done ? "todo" : "done" })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              style={[
                styles.check,
                { borderColor: done || task.status === "doing" ? c.primary : c.border },
                done && { backgroundColor: c.primary },
              ]}
            >
              {done && <Text style={{ color: c.onPrimary, fontWeight: "700" }}>✓</Text>}
            </Pressable>

            <Text
              numberOfLines={2}
              style={[
                styles.title,
                { color: done || dropped ? c.subtle : c.text },
                (done || dropped) && styles.strike,
              ]}
            >
              {task.priority === "high" && <Text style={{ color: c.danger }}>! </Text>}
              {task.title}
            </Text>

            {task.status === "doing" && <Text style={[styles.badge, { color: c.primary }]}>Đang làm</Text>}
            {carried > 0 && !done && (
              <Text style={[styles.badge, { color: c.warn, backgroundColor: c.warnBg }]}>↻ {carried} ngày</Text>
            )}
          </Pressable>
        );
      })}

      {editable && sorted.length > 0 && (
        <Text style={[styles.hint, { color: c.subtle }]}>Giữ lâu một task để sửa, đổi trạng thái hoặc xoá.</Text>
      )}

      <Modal visible={!!menuFor} transparent animationType="fade" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)}>
          {menuFor && (
            <View style={[styles.sheet, { backgroundColor: c.card }]}>
              <Text numberOfLines={2} style={[styles.sheetTitle, { color: c.text }]}>
                {menuFor.title}
              </Text>
              {[
                { label: "Đổi tên", on: () => setRenaming({ id: menuFor.id, title: menuFor.title }) },
                menuFor.status !== "done" && menuFor.status !== "dropped"
                  ? {
                      label: menuFor.status === "doing" ? "Thôi làm" : "Đang làm",
                      on: () => api.updateTask(menuFor.id, { status: menuFor.status === "doing" ? "todo" : "doing" }),
                    }
                  : null,
                {
                  label: `Ưu tiên: ${priorityLabel[menuFor.priority]} → ${priorityLabel[nextPriority[menuFor.priority]]}`,
                  on: () => api.updateTask(menuFor.id, { priority: nextPriority[menuFor.priority] }),
                },
                {
                  label: menuFor.status === "dropped" ? "Khôi phục" : "Bỏ task",
                  on: () => api.updateTask(menuFor.id, { status: menuFor.status === "dropped" ? "todo" : "dropped" }),
                },
                { label: "Xoá", on: () => api.deleteTask(menuFor.id), danger: true },
              ]
                .filter((x): x is { label: string; on: () => void; danger?: boolean } => !!x)
                .map((item) => (
                  <Pressable
                    key={item.label}
                    onPress={() => {
                      setMenuFor(null);
                      item.on();
                    }}
                    style={({ pressed }) => [styles.sheetItem, pressed && { backgroundColor: c.muted }]}
                  >
                    <Text style={{ fontSize: 16, color: item.danger ? c.danger : c.text }}>{item.label}</Text>
                  </Pressable>
                ))}
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  empty: { textAlign: "center", paddingVertical: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 8 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 15 },
  strike: { textDecorationLine: "line-through" },
  badge: { fontSize: 11, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  hint: { fontSize: 11, textAlign: "center", marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 12, paddingBottom: 28 },
  sheetTitle: { fontWeight: "700", fontSize: 15, padding: 12 },
  sheetItem: { paddingVertical: 14, paddingHorizontal: 12, borderRadius: 10 },
});
