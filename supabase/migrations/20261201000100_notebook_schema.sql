-- Phase 1: schema của notebook.
-- Ba bảng: tasks, daily_logs, log_entries. Mọi dòng thuộc về một user (user_id) và được RLS bảo vệ.

-- ─────────────────────────────────────────────────────────────
-- Hàm tiện ích
-- ─────────────────────────────────────────────────────────────

-- "Hôm nay" theo giờ VN. Mọi logic ngày đều đi qua hàm này (khớp todayVN() trong packages/shared).
create or replace function public.vn_today()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Ho_Chi_Minh')::date
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- tasks
-- ─────────────────────────────────────────────────────────────

create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null check (length(btrim(title)) > 0),
  notes         text,
  status        text not null default 'todo' check (status in ('todo', 'doing', 'done', 'dropped')),
  priority      text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  planned_for   date not null default public.vn_today(),
  original_date date not null default public.vn_today(), -- ngày dự định ban đầu, không đổi khi bị dời
  carry_count   integer not null default 0,              -- số lần bị dời sang ngày mới
  completed_at  timestamptz,
  sort_order    double precision not null default 0,     -- số thực để chèn giữa hai task khi kéo thả
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create index idx_tasks_user_day on public.tasks (user_id, planned_for) where deleted_at is null;
create index idx_tasks_user_open on public.tasks (user_id, planned_for)
  where deleted_at is null and status in ('todo', 'doing');

-- Tự điền original_date và completed_at theo status.
create or replace function public.tasks_before_write()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.original_date := new.planned_for;
  end if;

  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status is distinct from 'done' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;

  return new;
end;
$$;

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

create trigger tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- daily_logs: mỗi user một dòng mỗi ngày, chứa review
-- ─────────────────────────────────────────────────────────────

create table public.daily_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date           date not null,
  wins           text, -- Làm được
  blockers       text, -- Vướng mắc
  lessons        text, -- Bài học
  tomorrow       text, -- Kế hoạch mai
  energy         smallint check (energy between 1 and 5),
  rolled_over_at timestamptz, -- đã dời task cũ sang ngày này chưa (chỉ dời một lần)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, date)
);

create trigger daily_logs_updated_at
  before update on public.daily_logs
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- log_entries: từng dòng log trong ngày
-- ─────────────────────────────────────────────────────────────

create table public.log_entries (
  id         uuid primary key default gen_random_uuid(),
  log_id     uuid not null references public.daily_logs(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_at  timestamptz not null default now(), -- giờ ghi thật (app offline gửi lên sau vẫn giữ giờ gốc)
  text       text not null check (length(btrim(text)) > 0),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_log_entries_log on public.log_entries (log_id, logged_at) where deleted_at is null;

-- ─────────────────────────────────────────────────────────────
-- RLS: chỉ chủ dòng đọc/ghi được
-- ─────────────────────────────────────────────────────────────

alter table public.tasks enable row level security;
alter table public.daily_logs enable row level security;
alter table public.log_entries enable row level security;

create policy "owner" on public.tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "owner" on public.daily_logs for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Entry phải gắn vào daily_log của chính user đó.
create policy "owner" on public.log_entries for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.daily_logs l where l.id = log_id and l.user_id = auth.uid())
  );

-- ─────────────────────────────────────────────────────────────
-- RPC. Chạy với quyền người gọi (security invoker), nên RLS vẫn áp dụng.
-- ─────────────────────────────────────────────────────────────

-- Lấy (hoặc tạo) daily_log của một ngày và khoá dòng đó tới hết transaction.
create or replace function public.ensure_daily_log(p_date date)
returns public.daily_logs
language plpgsql
as $$
declare
  v_uid uuid := auth.uid();
  v_log public.daily_logs;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  insert into public.daily_logs (user_id, date) values (v_uid, p_date)
  on conflict (user_id, date) do nothing;

  select * into v_log from public.daily_logs
  where user_id = v_uid and date = p_date
  for update;

  return v_log;
end;
$$;

-- Dữ liệu của một ngày, chỉ đọc. Ngày chưa có log thì log = null.
create or replace function public.get_day(p_date date)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'date', p_date,
    'log', (select to_jsonb(l) from public.daily_logs l
            where l.user_id = auth.uid() and l.date = p_date),
    'tasks', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.sort_order, t.created_at)
      from public.tasks t
      where t.user_id = auth.uid() and t.planned_for = p_date and t.deleted_at is null
    ), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.logged_at)
      from public.log_entries e
      join public.daily_logs l on l.id = e.log_id
      where l.user_id = auth.uid() and l.date = p_date and e.deleted_at is null
    ), '[]'::jsonb)
  )
$$;

-- Hôm nay: tạo log nếu chưa có, dời task chưa xong của các ngày trước sang hôm nay
-- (một lần mỗi ngày, an toàn khi web và app gọi cùng lúc nhờ khoá dòng), rồi trả về get_day.
create or replace function public.get_today()
returns jsonb
language plpgsql
as $$
declare
  v_today date := public.vn_today();
  v_log public.daily_logs;
begin
  v_log := public.ensure_daily_log(v_today);

  if v_log.rolled_over_at is null then
    update public.tasks
    set planned_for = v_today,
        carry_count = carry_count + 1
    where user_id = auth.uid()
      and deleted_at is null
      and status in ('todo', 'doing')
      and planned_for < v_today;

    update public.daily_logs set rolled_over_at = now() where id = v_log.id;
  end if;

  return public.get_day(v_today);
end;
$$;

-- Thêm một dòng log. Ngày lấy theo giờ VN của logged_at, nên entry ghi offline lúc 23:59
-- mà 00:05 mới gửi lên vẫn vào đúng ngày hôm trước.
create or replace function public.add_entry(p_text text, p_logged_at timestamptz default now())
returns public.log_entries
language plpgsql
as $$
declare
  v_log public.daily_logs;
  v_entry public.log_entries;
begin
  v_log := public.ensure_daily_log((p_logged_at at time zone 'Asia/Ho_Chi_Minh')::date);

  insert into public.log_entries (log_id, user_id, logged_at, text)
  values (v_log.id, v_log.user_id, p_logged_at, btrim(p_text))
  returning * into v_entry;

  return v_entry;
end;
$$;

-- Lưu review của một ngày. Tham số null = giữ nguyên giá trị cũ.
create or replace function public.save_review(
  p_date date,
  p_wins text default null,
  p_blockers text default null,
  p_lessons text default null,
  p_tomorrow text default null,
  p_energy smallint default null
)
returns public.daily_logs
language plpgsql
as $$
declare
  v_log public.daily_logs;
begin
  v_log := public.ensure_daily_log(p_date);

  update public.daily_logs set
    wins     = coalesce(p_wins, wins),
    blockers = coalesce(p_blockers, blockers),
    lessons  = coalesce(p_lessons, lessons),
    tomorrow = coalesce(p_tomorrow, tomorrow),
    energy   = coalesce(p_energy, energy)
  where id = v_log.id
  returning * into v_log;

  return v_log;
end;
$$;

-- Chỉ user đã đăng nhập được gọi RPC.
revoke execute on function
  public.ensure_daily_log(date),
  public.get_day(date),
  public.get_today(),
  public.add_entry(text, timestamptz),
  public.save_review(date, text, text, text, text, smallint)
from public, anon;

grant execute on function
  public.ensure_daily_log(date),
  public.get_day(date),
  public.get_today(),
  public.add_entry(text, timestamptz),
  public.save_review(date, text, text, text, text, smallint)
to authenticated;
