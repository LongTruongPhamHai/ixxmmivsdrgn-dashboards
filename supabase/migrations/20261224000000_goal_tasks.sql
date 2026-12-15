-- Thanh tiến độ của mục tiêu là tuỳ chọn; mục tiêu có theo dõi tiến độ thì gắn được task.
alter table public.goals add column if not exists track_progress boolean not null default false;
update public.goals set track_progress = true where progress > 0;

alter table public.tasks add column if not exists goal_id uuid references public.goals(id) on delete set null;
create index if not exists tasks_goal on public.tasks (goal_id) where goal_id is not null;

-- Dời task sang ngày mới: giữ cả goal_id.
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
    update public.tasks set planned_for = v_today
    where user_id = auth.uid()
      and deleted_at is null
      and status in ('todo', 'doing')
      and due_date is not null
      and recurring_id is null
      and planned_for < v_today;

    with src as (
      select * from public.tasks
      where user_id = auth.uid()
        and deleted_at is null
        and status in ('todo', 'doing')
        and carried_to is null
        and recurring_id is null
        and due_date is null
        and planned_for < v_today
      for update
    ),
    copied as (
      insert into public.tasks
        (user_id, title, notes, status, priority, planned_for, original_date, carry_count, sort_order, carried_from, goal_id)
      select user_id, title, notes, status, priority, v_today, original_date, carry_count + 1, sort_order, id, goal_id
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
