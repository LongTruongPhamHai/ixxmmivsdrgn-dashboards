import { randomUUID } from "expo-crypto";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { DateString, Review, TaskPatch } from "@notebook/shared";
import { useAuth } from "./auth";
import { dayKey, fetchDay, type MutationName, type MutationVars } from "./query";

export function useDayQuery(date: DateString, enabled = true) {
  return useQuery({ queryKey: dayKey(date), queryFn: () => fetchDay(date), enabled });
}

function useNamed<K extends MutationName>(name: K) {
  return useMutation<unknown, Error, MutationVars<K>>({ mutationKey: [name] });
}

/** Các thao tác trên một ngày. Hoạt động cả khi offline (xếp hàng, gửi sau). */
export function useNotebook(date: DateString) {
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const addTask = useNamed("task.add");
  const updateTask = useNamed("task.update");
  const deleteTask = useNamed("task.delete");
  const addEntry = useNamed("entry.add");
  const deleteEntry = useNamed("entry.delete");
  const saveReview = useNamed("review.save");

  const now = () => new Date().toISOString();

  return {
    addTask: (title: string, sortOrder: number) =>
      addTask.mutate({
        date,
        task: {
          id: randomUUID(),
          user_id: userId,
          title,
          notes: null,
          status: "todo",
          priority: "normal",
          planned_for: date,
          original_date: date,
          carry_count: 0,
          completed_at: null,
          sort_order: sortOrder,
          created_at: now(),
          updated_at: now(),
          deleted_at: null,
        },
      }),
    updateTask: (id: string, patch: TaskPatch) => updateTask.mutate({ date, id, patch }),
    deleteTask: (id: string) => deleteTask.mutate({ date, id }),
    addEntry: (text: string) =>
      addEntry.mutate({
        date,
        entry: {
          id: `local-${randomUUID()}`,
          log_id: "",
          user_id: userId,
          logged_at: now(),
          text,
          created_at: now(),
          deleted_at: null,
        },
      }),
    deleteEntry: (id: string) => deleteEntry.mutate({ date, id }),
    saveReview: (review: Review) => saveReview.mutate({ date, review }),
  };
}
