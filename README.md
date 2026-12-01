# Notebook

Sổ ghi log hằng ngày cho một người dùng: task hôm nay (task chưa xong tự dời sang ngày mới), log theo giờ và review cuối ngày. Có bản web (Next.js) và app Android (Expo, cài bằng APK), dùng chung backend Supabase.

Kế hoạch và các quyết định đã chốt: [docs/notebook-plan.md](docs/notebook-plan.md).

## Cấu trúc

```
apps/web/              Next.js 16 + Tailwind + shadcn (TypeScript)
apps/mobile/           Expo, Android (Phase 3, chưa có)
packages/shared/       Code dùng chung: todayVN(), kiểu dữ liệu, hàm gọi API
supabase/migrations/   SQL áp lên Supabase theo thứ tự tên file
docs/                  Plan, báo cáo
```

## Chạy local

Cần Node.js 20+ và một dự án Supabase.

```bash
npm install
cp apps/web/.env.example apps/web/.env.local   # điền URL và publishable key
npm run dev                                    # http://localhost:3000
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<key>
```

## Scripts (chạy ở gốc repo)

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy web |
| `npm run build` | Build web |
| `npm run typecheck` | Kiểm tra kiểu cho mọi workspace |

## Database

Áp migration trong `supabase/migrations/` theo thứ tự (SQL Editor của Supabase hoặc `supabase db push`).

- `20261201000000_drop_legacy.sql` **xoá các bảng cũ** của Long Dashboards. Export dữ liệu trước nếu cần.

Chỉ có một tài khoản: tạo user trong Supabase Dashboard → Authentication, rồi tắt đăng ký mới.
