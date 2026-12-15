// Đếm các request ghi (thêm / sửa / xoá) đang chạy, để hiện màn loading và chặn bấm nhiều lần.
let pending = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const busyCount = () => pending;
export function subscribeBusy(cb: () => void) {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

/** Request ghi của người dùng: không phải GET, không phải làm mới token, không phải RPC chỉ đọc (get_*). */
function isWrite(input: RequestInfo | URL, init?: RequestInit) {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method === "GET" || method === "HEAD") return false;
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  return !/\/auth\/v1\/|\/rpc\/(get_|my_sessions|search_)/.test(url);
}

/** Bọc fetch cho Supabase client: request ghi được đếm vào busy. */
export function busyFetch(base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    if (!isWrite(input, init)) return base(input, init);
    pending++;
    emit();
    try {
      return await base(input, init);
    } finally {
      pending--;
      emit();
    }
  };
}
