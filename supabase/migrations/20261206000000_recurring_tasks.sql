-- Task hằng ngày (lặp lại): mỗi ngày mở "hôm nay" thì tự tạo một bản task cho ngày đó.
-- Bản chưa xong KHÔNG bị dời sang hôm sau (hôm sau đã có bản mới), chỉ nằm lại ở ngày của nó.

create table public.recurring_tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null check (length(btrim(title)) > 0),
  priority   text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  -- Thứ trong tuần theo ISO: 1 = thứ Hai … 7 = Chủ nhật
  weekdays   smallint[] not null default '{1,2,3,4,5,6,7}'
             check (cardinality(weekdays) > 0 and weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  active     boolean not null default true,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Xoá mềm: giữ lại để các bản task cũ vẫn biết mình là task hằng ngày (không bị dời)
  deleted_at timestamptz
);

create trigger recurring_tasks_updated_at
  before update on public.recurring_tasks
  for each row execute function public.set_updated_at();

alter table public.recurring_tasks enable row level security;
create policy "owner" on public.recurring_tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.tasks add column recurring_id uuid references public.recurring_tasks(id);
create unique index uq_tasks_recurring_day on public.tasks (recurring_id, planned_for) where recurring_id is not null;

-- Tạo bản task của các task hằng ngày cho một ngày (an toàn khi gọi nhiều lần).
create or replace function public.ensure_recurring_tasks(p_date date)
returns void
language sql
as $$
  insert into public.tasks (user_id, title, priority, planned_for, sort_order, recurring_id)
  select r.user_id, r.title, r.priority, p_date, r.sort_order - 1000, r.id
  from public.recurring_tasks r
  where r.user_id = auth.uid()
    and r.active
    and r.deleted_at is null
    and extract(isodow from p_date)::smallint = any (r.weekdays)
  on conflict (recurring_id, planned_for) where recurring_id is not null do nothing;
$$;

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
    with src as (
      select * from public.tasks
      where user_id = auth.uid()
        and deleted_at is null
        and status in ('todo', 'doing')
        and carried_to is null
        and recurring_id is null -- task hằng ngày không dời: hôm nay đã có bản mới
        and planned_for < v_today
      for update
    ),
    copied as (
      insert into public.tasks
        (user_id, title, notes, status, priority, planned_for, original_date, carry_count, sort_order, carried_from)
      select user_id, title, notes, status, priority, v_today, original_date, carry_count + 1, sort_order, id
      from src
      returning carried_from
    )
    update public.tasks t set carried_to = v_today
    from copied c where t.id = c.carried_from;

    update public.daily_logs set rolled_over_at = now() where id = v_log.id;
  end if;

  perform public.ensure_recurring_tasks(v_today);

  return public.get_day(v_today);
end;
$$;
