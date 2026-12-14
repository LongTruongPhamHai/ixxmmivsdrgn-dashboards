-- Khoản Daily cho cả một khoảng ngày (vd ăn trưa từ 01 đến 10): spent_on = ngày đầu, spent_to = ngày cuối.
alter table public.transactions
  add column if not exists spent_to date check (spent_to is null or spent_to >= spent_on);
