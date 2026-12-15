-- Nhóm mục tiêu tự tạo. id dạng chữ: nhóm có sẵn giữ id cũ (vision, career, finance…), nhóm mới "g-…".
-- goals.category trỏ tới id này. vision / finance / other có xử lý riêng nên không xoá được.
create table if not exists public.goal_groups (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  label      text not null check (length(btrim(label)) > 0),
  icon       text not null default '',
  sort_order int not null default 0,
  primary key (user_id, id)
);
alter table public.goal_groups enable row level security;
drop policy if exists "owner" on public.goal_groups;
create policy "owner" on public.goal_groups for all using (user_id = auth.uid()) with check (user_id = auth.uid());
