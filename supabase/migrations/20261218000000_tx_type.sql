-- Loại khoản thu/chi: cố định hằng tháng, hằng ngày, đột xuất.
alter table public.transactions
  add column if not exists type text not null default 'daily' check (type in ('fixed', 'daily', 'unexpected'));
