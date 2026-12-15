-- Gợi ý khoản cố định mà người dùng chọn bỏ qua trong một tháng (vd lương tháng trước không ghi lại).
create table if not exists public.fixed_skips (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month   text not null,           -- yyyy-mm
  key     text not null,           -- kind|category_id|note
  at      timestamptz not null default now(),
  primary key (user_id, month, key)
);
alter table public.fixed_skips enable row level security;
drop policy if exists "owner" on public.fixed_skips;
create policy "owner" on public.fixed_skips for all using (user_id = auth.uid()) with check (user_id = auth.uid());
