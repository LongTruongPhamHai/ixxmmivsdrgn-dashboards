-- Task có hạn chót: hiện ở ngày đang làm, chưa xong thì sang ngày mới tự trôi theo
-- (đổi planned_for), không chép bản mới và không để lại dấu ở ngày cũ.
alter table public.tasks add column if not exists due_date date;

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
    -- task có hạn: trôi thẳng sang hôm nay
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
        and recurring_id is null -- task hằng ngày không dời: hôm nay đã có bản mới
        and due_date is null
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
