-- Ngày nhận thu nhập trong tháng (vd lương ngày 15): nhắc kê khai từ ngày đó nếu tháng này chưa ghi.
alter table public.money_categories
  add column if not exists pay_day smallint check (pay_day between 1 and 31);
