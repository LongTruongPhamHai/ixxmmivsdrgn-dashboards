-- Kiểm tra migration notebook_schema. Chạy được trên Supabase (SQL Editor) hoặc Postgres local.
-- Toàn bộ nằm trong một transaction và ROLLBACK ở cuối: không để lại dữ liệu.
-- Lỗi thì dừng ở assert đầu tiên sai, kèm thông báo.

begin;

-- Hai user giả, chỉ tồn tại trong transaction này.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');

-- Đóng vai user A qua JWT claims, giống request thật từ supabase-js.
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');

-- Dữ liệu: task todo của 2 ngày trước, task doing hôm qua, task done hôm qua, task hôm nay.
insert into public.tasks (title, planned_for, status) values
  ('cũ todo',  public.vn_today() - 2, 'todo'),
  ('cũ doing', public.vn_today() - 1, 'doing'),
  ('cũ done',  public.vn_today() - 1, 'done'),
  ('hôm nay',  public.vn_today(),     'todo');

do $$
declare
  v jsonb;
  t public.tasks;
  e public.log_entries;
  l public.daily_logs;
begin
  -- 1. Trigger: original_date = planned_for, completed_at tự điền khi done.
  select * into t from public.tasks where title = 'cũ done';
  assert t.completed_at is not null, 'done phải có completed_at';
  assert t.original_date = public.vn_today() - 1, 'original_date phải bằng planned_for lúc tạo';

  -- 2. get_today dời todo/doing cũ sang hôm nay, không đụng task done.
  v := public.get_today();
  assert jsonb_array_length(v->'tasks') = 3, format('hôm nay phải có 3 task, có %s', jsonb_array_length(v->'tasks'));
  select * into t from public.tasks where title = 'cũ todo';
  assert t.planned_for = public.vn_today() and t.carry_count = 1, 'task todo cũ phải dời sang hôm nay, carry_count = 1';
  assert t.original_date = public.vn_today() - 2, 'original_date không được đổi khi dời';
  select * into t from public.tasks where title = 'cũ done';
  assert t.planned_for = public.vn_today() - 1, 'task done không được dời';
  assert (v->'log'->>'rolled_over_at') is not null, 'phải đánh dấu rolled_over_at';

  -- 3. Gọi lại: không dời thêm lần nữa.
  v := public.get_today();
  select * into t from public.tasks where title = 'cũ todo';
  assert t.carry_count = 1, 'gọi get_today lần 2 không được tăng carry_count';
  assert (select count(*) from public.daily_logs) = 1, 'mỗi ngày chỉ một daily_log';

  -- 4. Bỏ tick: completed_at về null; tick lại: có lại.
  update public.tasks set status = 'todo' where title = 'cũ done';
  select * into t from public.tasks where title = 'cũ done';
  assert t.completed_at is null, 'bỏ done phải xoá completed_at';
  update public.tasks set status = 'done' where title = 'cũ done';
  select * into t from public.tasks where title = 'cũ done';
  assert t.completed_at is not null, 'done lại phải có completed_at';

  -- 5. add_entry: vào đúng ngày theo giờ VN của logged_at.
  e := public.add_entry('  ghi chú sáng  ');
  assert e.text = 'ghi chú sáng', 'text phải được trim';
  -- 2026-11-30 17:30 UTC = 2026-12-01 00:30 giờ VN → thuộc ngày 2026-12-01
  e := public.add_entry('qua nửa đêm', '2026-11-30 17:30:00+00');
  select * into l from public.daily_logs where id = e.log_id;
  assert l.date = '2026-12-01', format('entry 00:30 giờ VN phải thuộc 2026-12-01, đang là %s', l.date);
  v := public.get_today();
  assert jsonb_array_length(v->'entries') >= 1, 'hôm nay phải thấy entry vừa thêm';

  -- 6. save_review: tham số null giữ nguyên, '' xoá nội dung.
  l := public.save_review(public.vn_today(), p_wins => 'xong A', p_energy => 4::smallint);
  l := public.save_review(public.vn_today(), p_lessons => 'ngủ sớm');
  assert l.wins = 'xong A' and l.energy = 4 and l.lessons = 'ngủ sớm', 'save_review phải giữ trường cũ';
  l := public.save_review(public.vn_today(), p_wins => '');
  assert l.wins = '', 'chuỗi rỗng phải xoá được nội dung';

  begin
    l := public.save_review(public.vn_today(), p_energy => 6::smallint);
    assert false, 'energy = 6 phải bị chặn';
  exception when check_violation then null;
  end;

  -- 7. get_day ngày cũ chỉ đọc, không tạo log mới.
  v := public.get_day(public.vn_today() - 1);
  assert v->'log' = 'null'::jsonb, 'get_day không được tạo daily_log';
  assert jsonb_array_length(v->'tasks') = 1, 'hôm qua chỉ còn task done';
end $$;

-- 8. RLS: user B không thấy và không ghi được vào dữ liệu của A.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');

do $$
declare
  v jsonb;
  a_log uuid;
begin
  assert (select count(*) from public.tasks) = 0, 'B không được thấy task của A';
  assert (select count(*) from public.daily_logs) = 0, 'B không được thấy log của A';
  v := public.get_today();
  assert jsonb_array_length(v->'tasks') = 0, 'get_today của B phải rỗng';

  -- Lấy id log của A bằng quyền postgres để thử chèn chéo.
  reset role;
  select id into a_log from public.daily_logs where user_id = '00000000-0000-0000-0000-00000000000a' limit 1;
  perform set_config('role', 'authenticated', true);

  begin
    insert into public.log_entries (log_id, text) values (a_log, 'chen cheo');
    assert false, 'B không được ghi entry vào log của A';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.tasks (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'gia mao');
    assert false, 'B không được tạo task mang user_id của A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 9. anon không gọi được RPC.
reset role;
set local role anon;
do $$
begin
  perform public.get_today();
  assert false, 'anon không được gọi get_today';
exception when insufficient_privilege then null;
end $$;

reset role;
select 'notebook_schema_test: TẤT CẢ ĐỀU QUA' as result;

rollback;
