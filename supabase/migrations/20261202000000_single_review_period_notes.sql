-- Mỗi ngày chỉ còn 3 mục: TODO (tasks), LOG (log_entries), REVIEW (một ô chữ tự do).
-- Các cột review cũ (wins, blockers, lessons, tomorrow, energy) được gộp vào cột review và
-- giữ lại không xoá, để APK cũ chưa cập nhật vẫn chạy được.

alter table public.daily_logs add column review text;

update public.daily_logs
set review = nullif(concat_ws(E'\n\n',
  case when nullif(btrim(wins), '')     is not null then 'Làm được: '    || wins end,
  case when nullif(btrim(blockers), '') is not null then 'Vướng mắc: '   || blockers end,
  case when nullif(btrim(lessons), '')  is not null then 'Bài học: '     || lessons end,
  case when nullif(btrim(tomorrow), '') is not null then 'Kế hoạch mai: ' || tomorrow end,
  case when energy is not null                      then 'Năng lượng: '  || energy || '/5' end
), '')
where review is null;

-- Lưu review một ngày. null = giữ nguyên, '' = xoá.
create or replace function public.save_day_review(p_date date, p_review text)
returns public.daily_logs
language plpgsql
as $$
declare
  v_log public.daily_logs;
begin
  v_log := public.ensure_daily_log(p_date);

  update public.daily_logs
  set review = case when p_review is null then review else nullif(p_review, '') end
  where id = v_log.id
  returning * into v_log;

  return v_log;
end;
$$;

revoke execute on function public.save_day_review(date, text) from public, anon;
grant execute on function public.save_day_review(date, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- period_notes: tổng kết theo tháng / giai đoạn (markdown), hiện ở trang Tổng kết
-- ─────────────────────────────────────────────────────────────

create table public.period_notes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null check (length(btrim(title)) > 0),
  period_start date not null,
  period_end   date not null check (period_end >= period_start),
  body         text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index idx_period_notes_user on public.period_notes (user_id, period_end desc);

create trigger period_notes_updated_at
  before update on public.period_notes
  for each row execute function public.set_updated_at();

alter table public.period_notes enable row level security;

create policy "owner" on public.period_notes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
