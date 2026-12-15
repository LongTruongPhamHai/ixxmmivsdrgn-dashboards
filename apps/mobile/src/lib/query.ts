import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import { Alert } from "react-native";
import { MutationCache, QueryClient, onlineManager } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import {
  addEntry,
  friendlyError,
  logError,
  addTask,
  deleteEntry,
  deleteTask,
  getDay,
  getToday,
  saveReview,
  todayVN,
  updateTask,
  type DateString,
  type DayView,
  type LogEntry,
  type Review,
  type Task,
  type TaskPatch,
} from "@notebook/shared";
import { supabase } from "./supabase";

// ─── Offline ───────────────────────────────────────────────
// Dữ liệu đã tải được lưu xuống máy (persister), nên mất mạng vẫn mở được app.
// Thao tác khi mất mạng thành mutation "paused", được lưu lại và tự gửi khi có mạng,
// kể cả khi app bị tắt rồi mở lại (nhờ setMutationDefaults bên dưới).

onlineManager.setEventListener((setOnline) => {
  const sub = Network.addNetworkStateListener((s) => setOnline(s.isInternetReachable !== false));
  return () => sub.remove();
});

// Thao tác lưu (kể cả thao tác offline gửi lại sau) bị server từ chối: báo rõ, cho Thử lại / Bỏ qua.
const mutationCache = new MutationCache({
  onError: (error, variables, _ctx, mutation) => {
    const f = friendlyError(error);
    logError(error, `mutation ${String(mutation.options.mutationKey ?? "")}`);
    Alert.alert("Couldn't save a change", `${f.message}\n\n(${String(mutation.options.mutationKey ?? "change")})`, [
      { text: "Discard", style: "cancel", onPress: () => void queryClient.invalidateQueries() },
      { text: "Try again", onPress: () => void mutation.execute(variables).catch(() => {}) },
    ]);
  },
});

export const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: {
    // Lỗi tạm thời (mạng, server bận) thì thử lại vài lần; lỗi khác thì thôi.
    queries: { gcTime: 1000 * 60 * 60 * 24 * 7, staleTime: 1000 * 30, retry: (n, e) => n < 3 && friendlyError(e).transient },
    // Ghi không tự thử lại ở đây (tránh tạo trùng); mất mạng thì thao tác được giữ lại và gửi khi có mạng.
  },
});

// Lỗi JS chưa được bắt: ghi lên server rồi để React Native xử lý như cũ.
const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } };
if (g.ErrorUtils) {
  const prev = g.ErrorUtils.getGlobalHandler();
  g.ErrorUtils.setGlobalHandler((e, fatal) => {
    logError(e, fatal ? "fatal js error" : "js error");
    prev(e, fatal);
  });
}

export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "notebook-cache" });

export const dayKey = (date: DateString) => ["day", date] as const;

export function fetchDay(date: DateString): Promise<DayView> {
  return date === todayVN() ? getToday(supabase) : getDay(supabase, date);
}

// ─── Mutations ─────────────────────────────────────────────
// Mỗi loại thao tác có một key. Biến truyền vào phải là JSON thuần để lưu được xuống máy.
// scope chung: các thao tác chạy tuần tự đúng thứ tự đã bấm (tạo task rồi mới tick nó).

const scope = { id: "notebook" };

type Vars = {
  "task.add": { date: DateString; task: Task };
  "task.update": { date: DateString; id: string; patch: TaskPatch };
  "task.delete": { date: DateString; id: string };
  "entry.add": { date: DateString; entry: LogEntry };
  "entry.delete": { date: DateString; id: string };
  "review.save": { date: DateString; review: Review };
};
export type MutationName = keyof Vars;
export type MutationVars<K extends MutationName> = Vars[K];

/** Sửa cache của một ngày ngay lập tức (cập nhật lạc quan). */
function edit(date: DateString, fn: (d: DayView) => DayView) {
  queryClient.setQueryData<DayView>(dayKey(date), (d) => (d ? fn(d) : d));
}

const run: { [K in MutationName]: (v: Vars[K]) => Promise<unknown> } = {
  "task.add": ({ task }) =>
    addTask(supabase, {
      id: task.id,
      title: task.title,
      planned_for: task.planned_for,
      sort_order: task.sort_order,
    }),
  "task.update": ({ id, patch }) => updateTask(supabase, id, patch),
  "task.delete": ({ id }) => deleteTask(supabase, id),
  "entry.add": ({ entry }) => addEntry(supabase, entry.text, new Date(entry.logged_at)),
  "entry.delete": async ({ id }) => {
    // Entry tạo offline chưa lên server (id tạm) thì không cần xoá trên server.
    if (!id.startsWith("local-")) await deleteEntry(supabase, id);
  },
  "review.save": ({ date, review }) => saveReview(supabase, date, review),
};

const optimistic: { [K in MutationName]: (v: Vars[K]) => void } = {
  "task.add": ({ date, task }) => edit(date, (d) => ({ ...d, tasks: [...d.tasks, task] })),
  "task.update": ({ date, id, patch }) =>
    edit(date, (d) => ({
      ...d,
      tasks: (patch.planned_for && patch.planned_for !== date ? d.tasks.filter((t) => t.id !== id) : d.tasks).map((t) =>
        t.id === id
          ? {
              ...t,
              ...patch,
              completed_at:
                patch.status === undefined ? t.completed_at : patch.status === "done" ? new Date().toISOString() : null,
            }
          : t,
      ),
    })),
  "task.delete": ({ date, id }) => edit(date, (d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) })),
  "entry.add": ({ date, entry }) => edit(date, (d) => ({ ...d, entries: [...d.entries, entry] })),
  "entry.delete": ({ date, id }) =>
    edit(date, (d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) })),
  "review.save": ({ date, review }) =>
    edit(date, (d) => ({ ...d, log: d.log ? { ...d.log, ...review } : d.log })),
};

for (const name of Object.keys(run) as MutationName[]) {
  queryClient.setMutationDefaults([name], {
    scope,
    mutationFn: run[name] as (v: unknown) => Promise<unknown>,
    onMutate: async (v: { date: DateString }) => {
      await queryClient.cancelQueries({ queryKey: dayKey(v.date) });
      (optimistic[name] as (v: unknown) => void)(v);
    },
    onSettled: (_data, _err, v: { date: DateString }) => {
      // Chỉ tải lại khi không còn thao tác nào đang chờ, tránh ghi đè trạng thái lạc quan.
      if (queryClient.isMutating() <= 1) {
        queryClient.invalidateQueries({ queryKey: dayKey(v.date) });
        // Task dời sang ngày khác: tải lại cả ngày đích
        const moved = (v as { patch?: { planned_for?: DateString } }).patch?.planned_for;
        if (moved && moved !== v.date) queryClient.invalidateQueries({ queryKey: dayKey(moved) });
      }
    },
  });
}
