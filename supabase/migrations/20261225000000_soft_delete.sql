-- Xoá mềm cho thu chi, mục tiêu, đầu tư, tổng kết: đặt deleted_at, khôi phục được trong Profile → Recently deleted.
alter table public.transactions add column if not exists deleted_at timestamptz;
alter table public.goals        add column if not exists deleted_at timestamptz;
alter table public.investments  add column if not exists deleted_at timestamptz;
alter table public.period_notes add column if not exists deleted_at timestamptz;
