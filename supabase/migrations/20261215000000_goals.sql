-- Mục tiêu dài hạn theo nhóm (tài chính, sức khoẻ, học vấn, công việc…).
create table public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category    text not null default 'other',
  title       text not null check (length(btrim(title)) > 0),
  notes       text not null default '',
  target_date date,
  progress    smallint not null default 0 check (progress between 0 and 100),
  status      text not null default 'active' check (status in ('active', 'done', 'dropped')),
  sort_order  double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index goals_user on public.goals (user_id, status);
create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();
alter table public.goals enable row level security;
create policy "owner" on public.goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
