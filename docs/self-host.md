# Tự dựng bản riêng (DB và backend của bạn)

Bản web và APK gốc kết nối tới Supabase của chủ repo. Muốn dùng app, **hãy dựng Supabase riêng**: dữ liệu (task, log, thu chi, mục tiêu) nằm trong database do bạn sở hữu, chủ repo hay ai khác đều không đọc được. Gói miễn phí của Supabase là đủ cho một người.

Mất khoảng 30–45 phút. Bạn cần:
- Node.js 20+ và Git.
- Một tài khoản [Supabase](https://supabase.com).
- Một tài khoản [Vercel](https://vercel.com) nếu muốn dùng web.
- Một tài khoản [Expo](https://expo.dev) nếu muốn build APK.

## 1. Lấy mã nguồn

```bash
git clone <url repo> my-dashboards
cd my-dashboards
npm install
```

## 2. Tạo database

1. Trên Supabase, **New project**. Chọn region gần bạn (ví dụ Singapore) và đặt mật khẩu database mạnh, lưu lại ở chỗ an toàn.
2. Vào **SQL Editor** và chạy **lần lượt từng file** trong `supabase/migrations/`, theo thứ tự tên file từ cũ đến mới. Mỗi file phải báo "Success" rồi mới chạy file tiếp theo.
   - Nếu dùng Supabase CLI: `npx supabase login`, `npx supabase link --project-ref <ref>`, rồi `npx supabase db push`.
3. Kiểm tra: **Table Editor** phải có các bảng `tasks`, `entries`, `transactions`, `goals`… và mỗi bảng đều có biểu tượng **RLS enabled**.

Mọi bảng đều bật Row Level Security với điều kiện `user_id = auth.uid()`. Vì vậy mỗi tài khoản chỉ đọc và ghi được dữ liệu của chính nó.

## 3. Tạo tài khoản và khoá đăng ký

1. Vào **Authentication → Users → Add user → Create new user**. Nhập email và mật khẩu, tick **Auto Confirm User**.
2. Vào **Authentication → Sign In / Providers** và **tắt "Allow new users to sign up"**. Như vậy người lạ không tự tạo tài khoản trên database của bạn được.

## 4. Edge Function đăng nhập (passkey, duyệt thiết bị)

1. Mở `supabase/functions/auth-device/index.ts` và sửa:
   - `ORIGINS`: thay `https://ixxmmivsdrgn-dashboards.vercel.app` bằng tên miền web của bạn (bước 5). Giữ `http://localhost:3000` nếu muốn chạy local.
   - `RP_NAME`: tên hiện trong hộp thoại passkey, đặt gì cũng được.
2. Deploy, chọn một trong hai cách:
   - CLI: `npx supabase functions deploy auth-device --no-verify-jwt`.
   - Dashboard: **Edge Functions → Deploy a new function → Via editor**. Đặt tên `auth-device`, dán toàn bộ `index.ts`, deploy, rồi vào **Details** tắt **Verify JWT**.

Biến `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` được Supabase tự cấp cho function, bạn không phải nhập.

## 5. Web

1. Lấy **Project URL** và **Publishable key** ở **Project Settings → API keys**.
2. Chạy local:
   ```bash
   cp apps/web/.env.example apps/web/.env.local   # điền URL và publishable key
   npm run dev
   ```
3. Deploy lên Vercel:
   - **Add New → Project**, import repo của bạn.
   - Đặt **Root Directory** là `apps/web`.
   - Thêm hai biến `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Deploy.
4. Lấy tên miền Vercel vừa có, đưa vào `ORIGINS` ở bước 4 rồi deploy lại function.
5. Vào **Authentication → URL Configuration** và đặt **Site URL** là tên miền web, để link đặt lại mật khẩu trỏ đúng chỗ.

Lần đầu mở web, chọn **Recover with password** và đăng nhập bằng tài khoản ở bước 3. Sau đó tạo passkey khi web gợi ý.

## 6. App Android (APK)

App gốc trỏ tới backend của chủ repo, nên bạn **phải tự build APK** với thông tin của mình:

1. `apps/mobile/eas.json`, profile `apk` → `env`: thay `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` bằng của bạn. Thêm `EXPO_PUBLIC_WEB_URL` là tên miền web của bạn.
2. `apps/mobile/app.json`:
   - **Xoá** `owner` và `extra.eas.projectId`. Lần build đầu, EAS sẽ tạo project mới dưới tài khoản Expo của bạn.
   - Đổi `android.package` (ví dụ `com.yourname.notebook`) để không trùng với app gốc nếu cài cả hai.
3. Build:
   ```bash
   cd apps/mobile
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile apk
   ```
4. Mở link tải trên điện thoại và cài. Trên app, đăng nhập bằng **Approve from another device** (duyệt từ web) hoặc **Recover with password**.

Muốn có nút tải APK trên web của bạn: xem mục "Đăng APK" trong README. Script đó cần service role key của **project bạn**.

## Bảo mật: nên và không nên

- **Publishable key** được phép nằm trong web, app và `eas.json`. Đó là key công khai; dữ liệu được bảo vệ bằng RLS và đăng nhập.
- **Service role key** và **mật khẩu database** bỏ qua mọi RLS. Không bao giờ commit chúng, không đưa vào `.env` của web hay app, không gửi cho ai.
- Không commit `.env.local`. File này đã có trong `.gitignore`.
- Nếu fork repo công khai, `eas.json` của bạn sẽ lộ URL và publishable key. Việc đó an toàn khi đăng ký mới đã tắt (bước 3). Muốn kín hơn thì để repo private.
- Bật **MFA** cho tài khoản Supabase, Vercel và Expo.
- **Sao lưu:** gói miễn phí không có backup tự động lâu dài. Thỉnh thoảng xuất dữ liệu bằng `npx supabase db dump --data-only > backup.sql` hoặc từ **Database → Backups** nếu gói của bạn có.
- Project miễn phí bị Supabase tạm dừng sau 7 ngày không có truy cập. Mở web hoặc app thường xuyên, hoặc bấm **Restore** trên dashboard khi bị dừng; dữ liệu vẫn còn.

## Cập nhật bản mới từ repo gốc

```bash
git pull <repo gốc> master
```

Sau đó:
1. Chạy trên SQL Editor các file **mới** trong `supabase/migrations/` (những file bạn chưa chạy).
2. Deploy lại `auth-device` nếu file đó thay đổi. Nhớ giữ `ORIGINS` của bạn.
3. Push lên repo của bạn để Vercel tự deploy, rồi build lại APK.
