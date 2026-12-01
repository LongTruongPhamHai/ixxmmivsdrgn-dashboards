# Notebook

Sổ ghi log hằng ngày cho một người dùng: task hôm nay (task chưa xong tự dời sang ngày mới), log theo giờ và review cuối ngày. Có bản web (Next.js) và app Android (Expo, cài bằng APK), dùng chung backend Supabase.

Kế hoạch và các quyết định đã chốt: [docs/notebook-plan.md](docs/notebook-plan.md).

## Cấu trúc

```
apps/web/              Next.js 16 + Tailwind + shadcn (TypeScript)
apps/mobile/           Expo SDK 58 + expo-router, Android (APK)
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

## App Android

```bash
cp apps/mobile/.env.example apps/mobile/.env.local   # cùng URL và key với web
npm run mobile                                       # quét QR bằng Expo Go để chạy thử
```

Build APK (cần tài khoản Expo miễn phí, build trên cloud):

```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile apk
```

Xong sẽ có link tải APK, mở trên điện thoại để cài. Bản mới thì build lại và cài đè.

- **Offline:** dữ liệu đã tải được lưu trong máy. Thao tác khi mất mạng được xếp hàng (kể cả khi tắt app) và tự gửi khi có mạng, theo đúng thứ tự.
- **Nhắc review:** thông báo lúc 21:30 mỗi ngày. Lần đầu mở app sẽ hỏi quyền thông báo.
- Trên app: giữ lâu một task để đổi tên, đổi trạng thái, ưu tiên hoặc xoá; giữ lâu một dòng log để xoá. Kéo thả đổi thứ tự chỉ có trên web.

## Scripts (chạy ở gốc repo)

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy web |
| `npm run build` | Build web |
| `npm run mobile` | Chạy Expo dev server cho app |
| `npm run typecheck` | Kiểm tra kiểu cho mọi workspace |

## Database

Áp migration trong `supabase/migrations/` theo thứ tự (SQL Editor của Supabase hoặc `supabase db push`).

- `20261201000000_drop_legacy.sql` **xoá các bảng cũ** của Long Dashboards. Export dữ liệu trước nếu cần.
- `20261201000100_notebook_schema.sql` tạo `tasks`, `daily_logs`, `log_entries`, RLS, trigger và các RPC `get_today`, `get_day`, `add_entry`, `save_review`.

Kiểm tra sau khi áp: chạy `supabase/tests/notebook_schema_test.sql` trong SQL Editor. Script tự `rollback`, không để lại dữ liệu, và dừng ở assert đầu tiên sai.

Web và app không gọi bảng trực tiếp mà qua các hàm trong `packages/shared/src/api.ts` (`getToday`, `addTask`, `addEntry`, `saveReview`…).

Chỉ có một tài khoản: tạo user trong Supabase Dashboard → Authentication, rồi tắt đăng ký mới.
