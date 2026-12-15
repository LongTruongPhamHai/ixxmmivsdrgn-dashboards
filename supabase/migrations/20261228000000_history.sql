-- Lịch sử thay đổi + hoàn tác / làm lại trong 24 giờ.
-- Mỗi request của người dùng (PostgREST = 1 transaction) là một nhóm (grp). Thay đổi do hàm RPC
-- (get_today chuyển task, undo / redo…) không ghi để lịch sử chỉ có thao tác của bạn.

create table if not exists public.history (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  grp        bigint not null,
  table_name text not null,
  row_id     uuid not null,
  op         text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  old        jsonb,
  new        jsonb,
  at         timestamptz not null default now(),
  undone     boolean not null default false
);
create index if not exists history_user_at on public.history (user_id, at desc);
create index if not exists history_grp on public.history (user_id, grp);

alter table public.history enable row level security;
drop policy if exists "owner" on public.history;
create policy "owner" on public.history for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.log_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if uid is null or coalesce(current_setting('request.path', true), '') like '/rpc/%' then
    return null;
  end if;
  -- Bỏ qua cập nhật không đổi gì ngoài updated_at
  if tg_op = 'UPDATE' and (o - 'updated_at') = (n - 'updated_at') then
    return null;
  end if;
  insert into public.history (user_id, grp, table_name, row_id, op, old, new)
  values (uid, txid_current(), tg_table_name, (coalesce(n, o)->>'id')::uuid, tg_op, o, n);
  -- Dọn lịch sử cũ hơn 7 ngày (thỉnh thoảng)
  if random() < 0.02 then
    delete from public.history where user_id = uid and at < now() - interval '7 days';
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['tasks','log_entries','daily_logs','transactions','money_categories','budgets','goals','investments','period_notes','recurring_tasks'] loop
    execute format('drop trigger if exists history_log on public.%I', t);
    execute format('create trigger history_log after insert or update or delete on public.%I for each row execute function public.log_history()', t);
  end loop;
end $$;

-- Ghi một dòng (jsonb) vào bảng: cập nhật mọi cột trừ id.
create or replace function public._history_apply(t text, data jsonb) returns void
language plpgsql set search_path = public as $$
declare cols text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = t and column_name <> 'id' and is_generated = 'NEVER';
  execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = ($1->>''id'')::uuid',
                 t, cols, cols, t) using data;
end $$;

create or replace function public._history_insert(t text, data jsonb) returns void
language plpgsql set search_path = public as $$
begin
  execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1) on conflict (id) do nothing', t, t) using data;
end $$;

/** Hoàn tác (redo = false) hoặc làm lại (redo = true) cả một nhóm thay đổi, trong 24 giờ. */
create or replace function public.history_undo(p_grp bigint, p_redo boolean default false) returns integer
language plpgsql set search_path = public as $$
declare
  r public.history;
  n integer := 0;
begin
  if exists (select 1 from public.history where user_id = auth.uid() and grp = p_grp and at < now() - interval '24 hours') then
    raise exception 'Older than 24 hours: can no longer be undone';
  end if;
  for r in
    select * from public.history
    where user_id = auth.uid() and grp = p_grp and undone = p_redo
    order by case when p_redo then id end asc, case when not p_redo then id end desc
  loop
    if not p_redo then
      if r.op = 'INSERT' then execute format('delete from public.%I where id = $1', r.table_name) using r.row_id;
      elsif r.op = 'UPDATE' then perform public._history_apply(r.table_name, r.old);
      else perform public._history_insert(r.table_name, r.old);
      end if;
    else
      if r.op = 'INSERT' then perform public._history_insert(r.table_name, r.new);
      elsif r.op = 'UPDATE' then perform public._history_apply(r.table_name, r.new);
      else execute format('delete from public.%I where id = $1', r.table_name) using r.row_id;
      end if;
    end if;
    n := n + 1;
  end loop;
  update public.history set undone = not p_redo where user_id = auth.uid() and grp = p_grp;
  return n;
end $$;

grant execute on function public.history_undo(bigint, boolean) to authenticated;
revoke execute on function public._history_apply(text, jsonb) from public, anon;
revoke execute on function public._history_insert(text, jsonb) from public, anon;
