-- Danh mục đầu tư: chứng khoán, chứng chỉ quỹ, tiết kiệm, vàng, crypto, khác.
-- cost = tổng vốn đã bỏ (VND). price = giá hiện tại / 1 đơn vị (VND), cập nhật tay.
-- Tiết kiệm: rate (%/năm), start_date, term_months → lãi dự tính.
create table public.investments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'other' check (kind in ('stock', 'fund', 'savings', 'gold', 'crypto', 'other')),
  name        text not null check (length(btrim(name)) > 0),
  quantity    numeric,
  unit        text not null default '',
  cost        numeric not null default 0 check (cost >= 0),
  price       numeric check (price >= 0),
  price_at    timestamptz,
  rate        numeric check (rate >= 0 and rate <= 100),
  start_date  date,
  term_months smallint check (term_months between 0 and 600),
  notes       text not null default '',
  closed      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index investments_user on public.investments (user_id, closed);
create trigger investments_updated_at before update on public.investments
  for each row execute function public.set_updated_at();
alter table public.investments enable row level security;
create policy "owner" on public.investments for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
