-- Mã PIN gắn với tài khoản (không chỉ với một trình duyệt): tạo một lần, máy nào cũng dùng được.
-- Chỉ lưu dạng băm SHA-256 kèm salt; số lần nhập sai vẫn đếm trên từng máy.
create table public.user_pins (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  salt       text not null,
  hash       text not null,
  updated_at timestamptz not null default now()
);

alter table public.user_pins enable row level security;
create policy "owner" on public.user_pins for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
