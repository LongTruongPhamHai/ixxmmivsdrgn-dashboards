"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getDay,
  getToday,
  todayVN,
  type DateString,
  type DayView,
} from "@notebook/shared";
import { supabase } from "./supabase";

/**
 * Tải dữ liệu một ngày. Ngày hôm nay đi qua getToday() (có dời task),
 * ngày khác đi qua getDay() (chỉ đọc).
 * `setDay` cho phép component cập nhật cục bộ ngay sau thao tác (không chờ tải lại).
 */
export function useDay(date: DateString) {
  const [day, setDay] = useState<DayView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = date === todayVN() ? await getToday(supabase) : await getDay(supabase, date);
      setDay(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { day, setDay, error, setError, loading, reload };
}
