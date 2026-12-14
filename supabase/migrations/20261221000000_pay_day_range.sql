-- Ngày nhận thu nhập là một khoảng (vd 10–15): nhắc từ ngày đầu tới khi ghi.
alter table public.money_categories
  add column if not exists pay_day_to smallint check (pay_day_to between 1 and 31);
