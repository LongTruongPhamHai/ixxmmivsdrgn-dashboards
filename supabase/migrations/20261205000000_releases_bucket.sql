-- Bucket công khai chứa file APK và latest.json (version mới nhất) để tải app từ web.
-- Chỉ đọc công khai; tải lên bằng service role (scripts/publish-apk.mjs), không cần policy ghi.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('releases', 'releases', true, 209715200, array['application/vnd.android.package-archive', 'application/json'])
on conflict (id) do update
set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
