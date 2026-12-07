-- Thu chi cá nhân (VND): danh mục tự chỉnh, giao dịch, ngân sách tháng.

create table public.money_categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('expense', 'income')),
  name       text not null check (length(btrim(name)) > 0),
  icon       text not null default '•',
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  -- Xoá mềm: giao dịch cũ vẫn giữ tên danh mục
  deleted_at timestamptz
);

create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('expense', 'income')),
  amount      bigint not null check (amount > 0),
  category_id uuid references public.money_categories(id),
  spent_on    date not null default public.vn_today(),
  note        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index transactions_user_day on public.transactions (user_id, spent_on desc);
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- Ngân sách mỗi tháng: category_id null = tổng chi cả tháng. Áp dụng cho mọi tháng.
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id uuid references public.money_categories(id) on delete cascade,
  amount      bigint not null check (amount > 0),
  unique nulls not distinct (user_id, category_id)
);

alter table public.money_categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
create policy "owner" on public.money_categories for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner" on public.transactions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner" on public.budgets for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Lần đầu dùng: tạo sẵn vài danh mục (an toàn khi gọi nhiều lần).
create or replace function public.ensure_money_categories()
returns void
language sql
as $$
  insert into public.money_categories (kind, name, icon, sort_order)
  select v.kind, v.name, v.icon, v.ord
  from (values
    ('expense', 'Food & drink', '🍜', 1), ('expense', 'Transport', '🛵', 2), ('expense', 'Shopping', '🛍', 3),
    ('expense', 'Bills', '🧾', 4), ('expense', 'Health', '💊', 5), ('expense', 'Entertainment', '🎬', 6),
    ('expense', 'Other', '•', 99),
    ('income', 'Salary', '💼', 1), ('income', 'Bonus', '🎁', 2), ('income', 'Other income', '•', 99)
  ) as v(kind, name, icon, ord)
  where not exists (select 1 from public.money_categories where user_id = auth.uid());
$$;
