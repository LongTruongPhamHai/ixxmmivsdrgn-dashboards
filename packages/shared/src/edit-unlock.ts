/**
 * Chế độ sửa dữ liệu ngày cũ: mặc định khoá; mở bằng xác thực lại, tự khoá sau 15 phút
 * (hoặc khi tải lại app). Chỉ giữ trong bộ nhớ, không lưu.
 */
const TTL = 15 * 60_000;
let until = 0;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

const emit = () => subs.forEach((f) => f());

export function pastEditUnlocked(): boolean {
  return Date.now() < until;
}
export function pastEditUntil(): number {
  return pastEditUnlocked() ? until : 0;
}
export function setPastEdit(on: boolean) {
  clearTimeout(timer);
  until = on ? Date.now() + TTL : 0;
  if (on) timer = setTimeout(() => ((until = 0), emit()), TTL);
  emit();
}
export function subscribePastEdit(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
