-- Mục tiêu đo bằng tiền: lương (tự nhập mức hiện tại) hoặc tài sản tích luỹ (tính từ thu - chi).
alter table public.goals
  add column if not exists metric text check (metric in ('salary', 'savings')),
  add column if not exists target_amount bigint,
  add column if not exists current_amount bigint,
  add column if not exists start_amount bigint not null default 0;
