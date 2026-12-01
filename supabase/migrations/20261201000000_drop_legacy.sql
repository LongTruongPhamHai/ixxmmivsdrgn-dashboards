-- Phase 0: gỡ toàn bộ schema cũ của Long Dashboards.
-- CẢNH BÁO: xoá vĩnh viễn dữ liệu trong các bảng dưới đây. Export trước nếu cần giữ.
-- Bảng mới của notebook (tasks, daily_logs, log_entries) được tạo ở migration Phase 1.

-- Job dọn rác hằng ngày (pg_cron) trỏ tới các bảng cũ, phải gỡ trước.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge_trash_daily';
  end if;
end $$;

-- Bảng con trước, bảng cha sau. cascade để gỡ luôn policy, index, FK.
drop table if exists habit_logs cascade;
drop table if exists habits cascade;
drop table if exists taggables cascade;
drop table if exists tags cascade;
drop table if exists note_links cascade;
drop table if exists notes cascade;
drop table if exists schedules cascade;
drop table if exists tasks cascade;
drop table if exists goals cascade;
drop table if exists categories cascade;
drop table if exists push_subscriptions cascade;
