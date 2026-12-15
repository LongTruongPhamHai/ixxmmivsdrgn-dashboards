-- Lịch sử giá của từng khoản đầu tư: mỗi lần giá đổi thì tự ghi một dòng.
create table public.investment_prices (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  investment_id uuid not null references public.investments(id) on delete cascade,
  price         numeric not null check (price >= 0),
  at            timestamptz not null default now()
);
create index investment_prices_inv on public.investment_prices (investment_id, at);
alter table public.investment_prices enable row level security;
create policy "owner" on public.investment_prices for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.log_investment_price()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.price is not null and (tg_op = 'INSERT' or new.price is distinct from old.price) then
    insert into public.investment_prices (user_id, investment_id, price, at)
    values (new.user_id, new.id, new.price, coalesce(new.price_at, now()));
  end if;
  return new;
end;
$$;
create trigger investments_price_log after insert or update of price on public.investments
  for each row execute function public.log_investment_price();

-- Giá hiện có thành điểm đầu tiên.
insert into public.investment_prices (user_id, investment_id, price, at)
select user_id, id, price, coalesce(price_at, updated_at) from public.investments where price is not null;
