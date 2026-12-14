-- Bảo mật: xem các phiên đăng nhập (thiết bị) của chính mình và đăng xuất từng phiên.
create or replace function public.my_sessions()
returns table (id uuid, created_at timestamptz, last_active timestamptz, user_agent text, ip text)
language sql
security definer
set search_path = ''
as $$
  select s.id,
         s.created_at,
         greatest(s.updated_at, s.refreshed_at at time zone 'utc', s.created_at),
         s.user_agent,
         host(s.ip)
  from auth.sessions s
  where s.user_id = auth.uid()
  order by 3 desc;
$$;

create or replace function public.revoke_my_session(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where id = p_id and user_id = auth.uid();
$$;

revoke all on function public.my_sessions() from public, anon;
revoke all on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;
