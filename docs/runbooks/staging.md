# Runbook: môi trường staging

Dành cho người vận hành. Staging chỉ chứa **dữ liệu giả**; không chép dữ liệu thật vào đây khi chưa được yêu cầu.

## 1. Thành phần

| Thành phần | Giá trị |
|---|---|
| Supabase project | `ts24-htkh-staging` (ref `uakaccibucgboyhbzyzt`), vùng `ap-southeast-1`, gói free |
| Kết nối của app | role `ts24_app` qua Supavisor transaction pooler: `aws-1-ap-southeast-1.pooler.supabase.com:6543`, user `ts24_app.uakaccibucgboyhbzyzt` |
| Vercel project | `ts24-htkh` (team `zinxers`), nối repo `zinxers/TS24-HTKH`, Root Directory `apps/web`, Framework Next.js, function `sin1` |
| URL | `https://ts24-htkh-staging.vercel.app` và `https://ts24-htkh.vercel.app`: cả hai là domain của project, luôn trỏ bản deploy production mới nhất (`main`). Không gắn alias tay (`vercel alias set`): alias tay đứng yên ở một bản deploy cũ |
| Bảo vệ | Vercel Authentication đã tắt từ 2026-12-15 (người dùng tắt; kiểm bằng `curl -I https://ts24-htkh.vercel.app/` trả 307 về `/login`, không về vercel.com). Site chỉ còn mật khẩu của app |

Host `db.<ref>.supabase.co` (kết nối trực tiếp) chỉ có IPv6, Vercel không gọi được: luôn dùng pooler. Client DB đã đặt `prepare: false` và `max_pipeline: 1` cho transaction mode (Supavisor trước 2.10 treo khi nhận truy vấn gửi dồn).

## 2. Biến môi trường trên Vercel

Bốn biến lõi (`packages/core/src/config/env.ts`), kiểu **Sensitive**, cho Production và Preview:

- `DATABASE_URL`: `postgresql://ts24_app.uakaccibucgboyhbzyzt:<mật khẩu ts24_app>@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres`
- `SESSION_SECRET`: tạo theo `dat-mat-khau.md` mục 1, giá trị riêng của staging.
- `SUPABASE_URL`: `https://uakaccibucgboyhbzyzt.supabase.co`.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Settings → API Keys, secret key (`sb_secret_...`) hoặc `service_role` cũ. Khóa này bỏ qua RLS: lộ thì đổi ngay.

Thiếu hai biến đầu: app không chạy. Thiếu hai biến sau: chỉ ảnh đại diện lỗi (hiện chữ cái đầu, không đặt được ảnh).

### Biến TS24 (Mốc 11a)

Ba biến chỉ server, kiểu **Sensitive**, cho Production và Preview. Thiếu biến chỉ route `/api/v1/ts24/*` báo lỗi, phần còn lại của app chạy bình thường.

- `TS24_URL`: `https://web.ts24.com.vn`
- `TS24_DB`: `web.ts24.com.vn`
- `TS24_SESSION_KEY`: base64 của đúng 32 byte, giá trị riêng cho staging, không dùng chung với `SESSION_SECRET`. Tạo bằng `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

**Đổi `TS24_SESSION_KEY`** (nghi lộ khóa hoặc định kỳ): đặt khóa mới trên Vercel, deploy lại, rồi chạy `delete from ts24_session;` trên DB. Phiên cũ không giải mã được bằng khóa mới, nên mọi người đăng nhập TS24 lại ở `/ts24/settings`. Xem ADR-0012.

Migration `20261207054257_ts24.sql` đã chạy trên staging ngày 2026-12-07 để thử Preview của Mốc 11a.
Migration `20261207080931_ts24_ticket.sql` đã chạy trên staging ngày 2026-12-08 trước khi push nhánh Mốc 11b.
Migration `20261209055327_ts24_ticket_draft.sql` đã chạy trên staging ngày 2026-12-10, sau khi merge Mốc 12a (bỏ sót trước khi push, gây lỗi lưu và đóng ticket).
Migration `20261216030913_user_session_remember.sql` đã chạy trên staging ngày 2026-12-16, trước khi push nhánh ghi nhớ đăng nhập.

Không có biến nào mang tiền tố `NEXT_PUBLIC_`. Giá trị không ghi vào repo, log hay chat.

### Đổi mật khẩu `ts24_app`

1. Supabase → SQL Editor: `alter role ts24_app with login password '<mật khẩu mới>';`
2. Cập nhật `DATABASE_URL` trên Vercel (Production và Preview).
3. Deploy lại để function nhận biến mới.

## 3. Migration

Vercel tự deploy mỗi lần push `main`, nhưng **không tự chạy migration**. Mỗi PR có file mới trong `supabase/migrations/`:

1. Migration phải tương thích ngược với code đang chạy (expand → contract).
2. Chạy từng file mới theo thứ tự trên staging (Supabase SQL Editor, hoặc `supabase db push` sau khi `supabase link --project-ref uakaccibucgboyhbzyzt`). Migration thêm cột hay bảng mà code mới đọc: chạy **trước** khi push nhánh, vì Preview của PR dùng chung DB staging (thiếu cột thì không đăng nhập được). Migration bỏ cột hay bảng: chạy **sau** khi merge.
3. Merge PR.
4. Không sửa migration đã chạy trên staging; cần đổi thì tạo file mới.

Kiểm RLS sau mỗi migration (phải ra 0):

```sql
select count(*) from pg_tables t join pg_class c on c.relname = t.tablename
where t.schemaname = 'public' and not c.relrowsecurity;
```

### Bucket `avatars` (ảnh đại diện, Mốc 7b)

Tạo một lần: Supabase → Storage → New bucket, tên `avatars`, **Public bucket tắt**, giới hạn 100 KB (102400 byte), MIME `image/jpeg`. Không thêm policy: chỉ server (secret key) đọc ghi. Local dùng `[storage.buckets.avatars]` trong `supabase/config.toml`.

## 4. Dữ liệu giả

`supabase/seed.sql` viết cho local: nó đặt mật khẩu dev công khai cho mọi tài khoản và mật khẩu `ts24_app_dev` cho role `ts24_app`. **Không chạy nguyên file trên staging.** Khi dựng lại staging chỉ chạy phần tạo tài khoản `@example.com` và 40 dòng KPI giả; mật khẩu tài khoản đặt bằng `dat-mat-khau.md` mục 2 (trỏ `DATABASE_URL` staging).

## 5. Dựng lại từ đầu

1. Tạo Supabase project mới (vùng `ap-southeast-1`), chạy toàn bộ `supabase/migrations/` theo thứ tự, kiểm RLS và tạo bucket `avatars` (mục 3).
2. Đặt mật khẩu `ts24_app` (mục 2), nạp dữ liệu giả (mục 4).
3. Vercel: project nối repo, Root Directory `apps/web`, bốn biến môi trường (mục 2), deploy `main`.
4. Cập nhật bảng mục 1 nếu ref, host hay URL đổi.
