-- Kết quả AI chữa ngữ pháp cho LOG + REVIEW của một ngày (Edge Function "grammar" ghi vào).
-- items: [{ id: "entry:<uuid>" | "review", original, fixed, notes: [{from, to, why}], status: "open"|"applied"|"kept" }]
create table public.grammar_checks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  items      jsonb not null default '[]',
  model      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create trigger grammar_checks_updated_at
  before update on public.grammar_checks
  for each row execute function public.set_updated_at();

alter table public.grammar_checks enable row level security;
create policy "owner" on public.grammar_checks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
