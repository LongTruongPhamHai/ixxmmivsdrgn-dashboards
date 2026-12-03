-- Dời task theo kiểu sổ giấy: task chưa xong vẫn nằm lại ở ngày cũ, và một bản sao được
-- chép sang hôm nay. Bản cũ ghi carried_to (đã dời sang ngày nào), bản mới ghi carried_from
-- (chép từ bản nào), giữ original_date của ngày đầu tiên và tăng carry_count.

alter table public.tasks
  add column carried_to   date,
  add column carried_from uuid references public.tasks(id) on delete set null;

-- Task "còn mở" giờ là task chưa xong VÀ chưa bị dời đi.
drop index if exists public.idx_tasks_user_open;
create index idx_tasks_user_open on public.tasks (user_id, planned_for)
  where deleted_at is null and status in ('todo', 'doing') and carried_to is null;

-- Bản sao giữ original_date của bản gốc; task mới thì original_date = planned_for như trước.
create or replace function public.tasks_before_write()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and new.carried_from is null then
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

  return public.get_day(v_today);
end;
$$;
