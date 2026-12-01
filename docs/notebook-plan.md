# Plan: Notebook ghi log (web + app Android)

Dựng lại toàn bộ repo thành sổ ghi log hằng ngày, chỉ một người dùng: task hôm nay (tự dời task chưa xong), log theo giờ, review cuối ngày.

## Quyết định đã chốt (2026-12-01)

| Điểm | Chốt |
|---|---|
| Backend | Supabase (Postgres + Auth + RLS + hàm SQL/RPC). Không server riêng, không Payload |
| Mobile | Expo (React Native), chỉ Android, cài bằng APK build qua EAS |
| Ngôn ngữ | TypeScript cho web, mobile và code dùng chung |
| Dữ liệu cũ | Bỏ hẳn các bảng và trang cũ (goals, schedules, habits, categories, tags, notes…) |
| Review | Làm được / Vướng mắc / Bài học / Kế hoạch mai + năng lượng 1–5 |
| Task lặp lại | Để phase 4 |
| Người dùng | Chỉ một tài khoản, tắt đăng ký mới |

## Kiến trúc

```
              Supabase (Postgres + Auth + RLS + hàm SQL)
              ├─ bảng: tasks, daily_logs, log_entries
              ├─ RLS: chỉ user_id của chủ tài khoản đọc/ghi
              └─ RPC: get_today(), get_day(date), save_review()
                    ▲                          ▲
     Web Next.js (apps/web)          App Expo Android (apps/mobile, APK)
     └─ đều dùng supabase-js + packages/shared
```

Logic dời task chỉ viết một lần trong `get_today()`, nên web và app luôn cho cùng kết quả.

## Cấu trúc repo (npm workspaces)

```
apps/web/         Next.js 16 + Tailwind + shadcn, giữ dark mode
apps/mobile/      Expo + expo-router + TanStack Query (persist cache)
packages/shared/  todayVN(), kiểu dữ liệu, hàm gọi API (getToday, toggleTask, addEntry, saveReview…)
supabase/migrations/  SQL thay cho schema_db.sql
docs/             plan, báo cáo
```

## Dữ liệu

**tasks**: id, user_id, title, notes, status (`todo`/`doing`/`done`/`dropped`), priority (`low`/`normal`/`high`), planned_for (date), original_date, carry_count, completed_at, sort_order, created_at, updated_at, deleted_at

**daily_logs**: id, user_id, date (unique theo user_id + date), wins, blockers, lessons, tomorrow, energy (1–5), rolled_over_at, created_at, updated_at

**log_entries**: id, log_id, user_id, logged_at, text, created_at, deleted_at. Tách bảng riêng để thêm từng dòng khi offline không ghi đè cả mảng.

Trigger: tự đặt/xoá `completed_at` theo status, tự cập nhật `updated_at`, đặt `original_date = planned_for` khi tạo.

`get_today()`: lấy ngày theo `Asia/Ho_Chi_Minh`, tạo daily_log nếu chưa có. Nếu `rolled_over_at` còn trống thì chuyển mọi task `todo`/`doing` có `planned_for` trước hôm nay sang hôm nay và tăng `carry_count`, rồi đặt `rolled_over_at`. Khoá dòng (`for update`) để gọi song song vẫn chỉ dời một lần. Trả `{ date, tasks, log, entries }`.

## Phase

| Phase | Việc | Xong khi |
|---|---|---|
| 0. Dọn nền | Tạo nhánh, chuyển sang monorepo, gỡ trang và bảng cũ, khung TS cho web, viết migration mới, sửa README | Web trống chạy được, migration áp vào Supabase không lỗi |
| 1. Backend | Bảng, RLS, trigger, RPC, `packages/shared` | Thử bằng SQL: dời task đúng, mỗi ngày dời một lần |
| 2. Web | Đăng nhập; trang Hôm nay: thêm task nhanh, tick, nhãn "↻ dời N ngày", sửa tại chỗ, kéo thả; log theo giờ; form review; ◀ ▶ xem ngày cũ (chỉ đọc) | Dùng thật được một ngày trên web |
| 3. App Android | Expo: đăng nhập (SecureStore), màn Hôm nay như web, cache offline + hàng đợi thao tác, nhắc review 21:30 bằng thông báo cục bộ, build APK | Cài APK, tắt mạng vẫn ghi được, có mạng thì tự đồng bộ |
| 4. Sau này | Thống kê, tìm kiếm full-text, task lặp lại, widget, EAS Update | — |

## Cách làm

- Mỗi phase làm trên một nhánh riêng, commit từng file cụ thể (không `git add .`), không commit file `.env`.
- Trước khi commit, giải thích diff và kiểm tra cả light lẫn dark mode.
- Điểm nghiệp vụ chưa rõ thì hỏi lại, không tự chốt.
