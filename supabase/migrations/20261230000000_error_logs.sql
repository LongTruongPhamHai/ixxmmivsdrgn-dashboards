-- Nhật ký lỗi phía app (web / Android) để xem lại sau. Mỗi người chỉ ghi / xem lỗi của mình.
create table if not exists public.error_logs (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  at       timestamptz not null default now(),
  platform text not null default '',
  message  text not null,
  detail   text,
  context  text,
  url      text
);
create index if not exists error_logs_user_at on public.error_logs (user_id, at desc);
alter table public.error_logs enable row level security;
drop policy if exists "owner" on public.error_logs;
create policy "owner" on public.error_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
