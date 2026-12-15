# Ixxmmivsdrgn Dashboards

Trợ lý cá nhân cho một người dùng: sổ ghi task và log hằng ngày, thu chi, mục tiêu dài hạn. Có bản web (Next.js) và app Android (Expo, cài bằng APK), dùng chung backend Supabase.

Kế hoạch ban đầu và các quyết định đã chốt: [docs/notebook-plan.md](docs/notebook-plan.md).

> **Muốn dùng app?** Hãy dựng database và backend riêng để dữ liệu của bạn nằm trong tài khoản Supabase của chính bạn. Hướng dẫn từng bước: [docs/self-host.md](docs/self-host.md).

## Tính năng

- **Today:** task của ngày (task chưa xong tự dời sang hôm sau, task có hạn chót thì trôi theo mà không để lại dấu), task hằng ngày, log theo giờ, review cuối ngày. Xuất một ngày ra `.docx` hoặc chép dạng chữ. Đầu trang có dải **Money overview** (thu / chi / còn lại tháng này, tiền tích luỹ, đầu tư, tổng tài sản) và thẻ review ngày hôm qua. Ngày cũ chỉ xem; mở khoá sửa trong Profile (xác thực lại, tự khoá sau 15 phút).
- **Expenses:** thu chi theo tháng, chia ba loại Fixed / Daily / Unexpected. Có ngoại tệ (tự quy đổi sang VND), khoản Daily theo khoảng ngày, gợi ý lại khoản Fixed của tháng trước, nhắc ngày nhận lương, tự ghi vào log.
- **Invest:** cổ phiếu, chứng chỉ quỹ, tiết kiệm, vàng, crypto. Lãi / lỗ, lịch sử giá kèm biểu đồ, nhắc kiểm tra hằng tháng.
- **Goals:** khối Overall vision (tầm nhìn 3–5 năm) riêng, các mục tiêu theo nhóm tự tạo (đổi tên, emoji, thứ tự). Tiến độ tuỳ chọn: gắn task, kéo tay, hoặc đo bằng tiền (lương tự nhập / tích luỹ lấy từ Expenses). Chỉ 100% khi tick hoàn thành.
- **Summary:** thống kê tuần, tháng và các bản tổng kết viết tay.
- **Đăng nhập:** passkey (vân tay, Windows Hello), duyệt thiết bị mới từ thiết bị đã đăng nhập, khoá lại sau 5 phút. Xem và đăng xuất từng thiết bị trong Profile.
- **Thông báo:** chuông trên thanh menu: task tới hạn / quá hạn, ngày nhận lương, kiểm tra đầu tư, review hôm qua (có thể bật thông báo của trình duyệt).
- **Lịch sử & hoàn tác:** mọi thao tác được ghi lại; Undo / Redo trong 24 giờ (web: nút 🕘 hoặc Ctrl+Z / Ctrl+Shift+Z; app: Profile → History). Xoá là xoá mềm, khôi phục trong 30 ngày ở Profile → Recently deleted.
- **Xử lý lỗi:** màn lỗi có Thử lại / Về Today thay vì trắng trang; thông báo lỗi dễ hiểu; tự thử lại khi mạng chập chờn; thao tác offline bị từ chối thì hỏi Thử lại / Bỏ qua; lỗi được ghi lại, xem ở Profile → Error log.
- **Khác:** import / export notebook `.docx` theo khoảng ngày, tick chọn để xoá nhiều mục một lượt, định dạng ngày DD/MM/YYYY hoặc YYYY/MM/DD, giao diện kiểu báo in sáng/tối, responsive từ 320px.

## Cấu trúc

```
apps/web/                   Next.js 16 + Tailwind (TypeScript)
apps/mobile/                Expo SDK 58 + expo-router, Android
packages/shared/            Code dùng chung web và app: kiểu dữ liệu, hàm gọi Supabase, ngày giờ VN, tiền tệ
supabase/migrations/        SQL, áp lên Supabase theo thứ tự tên file
supabase/functions/         Edge Function auth-device (passkey + duyệt thiết bị)
scripts/publish-apk.mjs     Đăng APK lên Supabase Storage để web có nút tải
docs/                       Kế hoạch
```

## Chạy lần đầu

Cần **Node.js 20+** (EAS CLI sắp yêu cầu 22+) và một dự án **Supabase** (gói miễn phí là đủ).

### 1. Cài thư viện

```bash
npm install
```

### 2. Dựng Supabase

1. Tạo dự án trên [supabase.com](https://supabase.com).
2. Mở **SQL Editor** và chạy lần lượt từng file trong `supabase/migrations/`, **theo thứ tự tên file**. Nếu dùng Supabase CLI thì chỉ cần `supabase link` rồi `supabase db push`.
3. Triển khai Edge Function `supabase/functions/auth-device`, cần cho đăng nhập bằng passkey và duyệt thiết bị:
   - Bằng CLI: `supabase functions deploy auth-device --no-verify-jwt`.
   - Hoặc trên dashboard: **Edge Functions → Deploy a new function**, đặt tên `auth-device`, dán nội dung `index.ts` và **tắt Verify JWT**.
   - Nếu web chạy ở tên miền khác, sửa mảng `ORIGINS` trong file `index.ts` cho đúng tên miền đó.
4. Vào **Authentication → Users → Add user** và tạo tài khoản (email + mật khẩu). Hệ thống được thiết kế cho đúng một người dùng.

### 3. Cấu hình web

```bash
cp apps/web/.env.example apps/web/.env.local
```

Điền URL và publishable key, lấy ở Supabase → **Project Settings → API keys**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<key>
```

### 4. Chạy web

```bash
npm run dev
```

Mở http://localhost:3000. Lần đầu, chọn **Recover with password** để đăng nhập bằng email và mật khẩu, rồi tạo passkey khi web gợi ý.

## App Android

### Chạy thử trên điện thoại

```bash
cp apps/mobile/.env.example apps/mobile/.env.local   # cùng URL và key với web, tiền tố EXPO_PUBLIC_
npm run mobile                                       # quét QR bằng Expo Go
```

Đăng nhập trên app: chọn **Approve from another device**, mã 3 emoji sẽ hiện ra. Bấm duyệt trên web đang đăng nhập. Hoặc dùng **Recover with password**.

### Build APK

Build trên cloud của Expo, cần tài khoản Expo miễn phí:

```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile apk
```

Build xong sẽ có link tải APK, mở link đó trên điện thoại để cài. Bản mới thì build lại và cài đè. Biến môi trường của bản build nằm trong `eas.json` (profile `apk`), vì `.env.local` không được đưa lên cloud.

### Đăng APK cho nút tải trên web (tuỳ chọn)

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = "<service role key>"   # Supabase → Project Settings → API keys
npm run publish:apk -- path\to\app.apk "Ghi chú bản này"
```

**Không commit service role key** và không đưa nó vào `.env` của web hay app.

## Deploy web (Vercel)

- Import repo vào Vercel, đặt **Root Directory** là `apps/web`.
- Thêm hai biến `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Mỗi lần push lên `master`, Vercel tự deploy.
- Nhớ thêm tên miền Vercel vào `ORIGINS` của Edge Function `auth-device`.

## Scripts (chạy ở gốc repo)

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy web ở http://localhost:3000 |
| `npm run build` | Build web |
| `npm run mobile` | Chạy Expo dev server cho app |
| `npm run typecheck` | Kiểm tra kiểu cho mọi workspace |
| `npm run build:apk` | Build APK trên EAS |
| `npm run publish:apk -- <file.apk> [ghi chú]` | Đăng APK lên Supabase Storage |

## Lưu ý

- Mọi "hôm nay" đều tính theo giờ Việt Nam (`Asia/Ho_Chi_Minh`), không theo giờ của máy.
- **App offline:** dữ liệu đã tải được lưu trên máy. Thao tác làm khi mất mạng được xếp hàng và tự gửi đi khi có mạng.
- **Thông báo trên app:** nhắc viết review lúc 21:30 mỗi ngày, nhắc ngày nhận lương lúc 9:00, nhắc kiểm tra đầu tư lúc 20:00 ngày 1 hằng tháng.
- **Migrations:** khi tự dựng DB, chạy lần lượt mọi file trong `supabase/migrations/` (gồm cả `history`, `goal_groups`, `error_logs`).
- Tỷ giá ngoại tệ lấy từ [open.er-api.com](https://open.er-api.com), miễn phí và không cần key.
