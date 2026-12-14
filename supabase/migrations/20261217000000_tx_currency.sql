-- Giao dịch bằng ngoại tệ: amount vẫn là VND (đã quy đổi lúc ghi), lưu kèm số gốc và tỷ giá.
alter table public.transactions
  add column if not exists currency text not null default 'VND',
  add column if not exists foreign_amount numeric,
  add column if not exists rate numeric;
