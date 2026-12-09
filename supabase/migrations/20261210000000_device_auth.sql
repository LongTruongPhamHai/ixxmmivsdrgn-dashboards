-- Đăng nhập không mật khẩu: passkey (WebAuthn) và duyệt thiết bị mới từ thiết bị đang dùng.
-- Mọi việc ghi đều qua Edge Function "auth-device" (service role); người dùng chỉ xem/xoá/duyệt.

create table public.passkeys (
  id           text primary key,              -- credential id (base64url)
  user_id      uuid not null references auth.users(id) on delete cascade,
  public_key   text not null,                 -- base64url
  counter      bigint not null default 0,
  transports   text[] not null default '{}',
  label        text not null default '',
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.passkeys enable row level security;
create policy "owner read" on public.passkeys for select to authenticated using (user_id = auth.uid());
create policy "owner delete" on public.passkeys for delete to authenticated using (user_id = auth.uid());

-- Thử thách WebAuthn dùng một lần; chỉ Edge Function đọc/ghi (không có policy).
create table public.auth_challenges (
  id         uuid primary key default gen_random_uuid(),
  challenge  text not null,
  kind       text not null check (kind in ('register', 'login')),
  user_id    uuid references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '5 minutes'
);
alter table public.auth_challenges enable row level security;

-- Thiết bị mới xin đăng nhập; thiết bị đang dùng duyệt / từ chối.
create table public.pair_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  code        text not null,                  -- 3 emoji để so khớp bằng mắt
  device      text not null default '',
  secret_hash text not null,                  -- chỉ thiết bị mới giữ secret, dùng để nhận phiên
  status      text not null default 'pending' check (status in ('pending', 'approved', 'denied', 'used')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '2 minutes'
);
alter table public.pair_requests enable row level security;
create policy "owner read" on public.pair_requests for select to authenticated using (user_id = auth.uid());
create policy "owner answer" on public.pair_requests for update to authenticated
  using (user_id = auth.uid() and status = 'pending' and expires_at > now())
  with check (user_id = auth.uid() and status in ('approved', 'denied'));
