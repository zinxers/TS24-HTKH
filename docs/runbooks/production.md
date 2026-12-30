# Runbook: môi trường production

Dành cho người vận hành. Từ 2026-12-17 môi trường này là **production** (ADR-0017): dữ liệu và người dùng thật. Project vẫn mang tên `ts24-htkh-staging` và URL cũ vì nâng tại chỗ, không dựng mới. Mọi thao tác ghi lên DB phải được Trưởng phòng đồng ý.

## 1. Thành phần

| Thành phần | Giá trị |
|---|---|
| Supabase project | `ts24-htkh-staging` (ref `uakaccibucgboyhbzyzt`), vùng `ap-southeast-1`, gói free |
| Kết nối của app | role `ts24_app` qua Supavisor transaction pooler: `aws-1-ap-southeast-1.pooler.supabase.com:6543`, user `ts24_app.uakaccibucgboyhbzyzt` |
| Vercel project | `ts24-htkh` (team `zinxers`), nối repo `zinxers/TS24-HTKH`, Root Directory `apps/web`, Framework Next.js, function `sin1` |
| URL | `https://ts24-htkh-staging.vercel.app` và `https://ts24-htkh.vercel.app`: cả hai là domain của project, luôn trỏ bản deploy production mới nhất (`main`). Không gắn alias tay (`vercel alias set`): alias tay đứng yên ở một bản deploy cũ |
| Bảo vệ | Vercel Authentication đã tắt từ 2026-12-15 (người dùng tắt; kiểm bằng `curl -I https://ts24-htkh.vercel.app/` trả 307 về `/login`, không về vercel.com). Site chỉ còn mật khẩu của app |
| Sao lưu | role `ts24_backup` (chỉ đọc) qua Supavisor **session** pooler: `aws-1-ap-southeast-1.pooler.supabase.com:5432`, user `ts24_backup.uakaccibucgboyhbzyzt`; workflow `backup.yml` (mục 6) |

Host `db.<ref>.supabase.co` (kết nối trực tiếp) chỉ có IPv6, Vercel không gọi được: luôn dùng pooler. Client DB đã đặt `prepare: false` và `max_pipeline: 1` cho transaction mode (Supavisor trước 2.10 treo khi nhận truy vấn gửi dồn).

## 2. Biến môi trường trên Vercel

Bốn biến lõi (`packages/core/src/config/env.ts`), kiểu **Sensitive**, cho Production và Preview:

- `DATABASE_URL`: `postgresql://ts24_app.uakaccibucgboyhbzyzt:<mật khẩu ts24_app>@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres`
- `SESSION_SECRET`: tạo theo `dat-mat-khau.md` mục 1, giá trị riêng của môi trường này.
- `SUPABASE_URL`: `https://uakaccibucgboyhbzyzt.supabase.co`.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Settings → API Keys, secret key (`sb_secret_...`) hoặc `service_role` cũ. Khóa này bỏ qua RLS: lộ thì đổi ngay.

Thiếu hai biến đầu: app không chạy. Thiếu hai biến sau: chỉ ảnh đại diện lỗi (hiện chữ cái đầu, không đặt được ảnh).

### Biến TS24 (Mốc 11a)

Ba biến chỉ server, kiểu **Sensitive**, cho Production và Preview. Thiếu biến chỉ route `/api/v1/ts24/*` báo lỗi, phần còn lại của app chạy bình thường.

- `TS24_URL`: `https://web.ts24.com.vn`
- `TS24_DB`: `web.ts24.com.vn`
- `TS24_SESSION_KEY`: base64 của đúng 32 byte, giá trị riêng của môi trường này, không dùng chung với `SESSION_SECRET`. Tạo bằng `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

**Đổi `TS24_SESSION_KEY`** (nghi lộ khóa hoặc định kỳ): đặt khóa mới trên Vercel, deploy lại, rồi chạy `delete from ts24_session;` trên DB. Phiên cũ không giải mã được bằng khóa mới, nên mọi người đăng nhập TS24 lại ở `/ts24/settings`. Xem ADR-0012.

Migration `20261207054257_ts24.sql` đã chạy trên staging ngày 2026-12-07 để thử Preview của Mốc 11a.
Migration `20261207080931_ts24_ticket.sql` đã chạy trên staging ngày 2026-12-08 trước khi push nhánh Mốc 11b.
Migration `20261209055327_ts24_ticket_draft.sql` đã chạy trên staging ngày 2026-12-10, sau khi merge Mốc 12a (bỏ sót trước khi push, gây lỗi lưu và đóng ticket).
Migration `20261216030913_user_session_remember.sql` đã chạy trên staging ngày 2026-12-16, trước khi push nhánh ghi nhớ đăng nhập.
Migration `20261224021053_must_change_password.sql` đã chạy trên production ngày 2026-12-24, trước khi push nhánh tự đổi mật khẩu.
Migration `20261225025217_report_note_yr.sql` đã chạy trên production ngày 2026-12-25, trước khi push nhánh báo cáo năm (YR).
Migration `20261226035337_employee_code.sql` và `20261226040500_staff_evaluation.sql` đã chạy trên production ngày 2026-12-26, trước khi push nhánh đánh giá nhân viên.
Migration `20261230022123_password_set_at.sql` đã chạy trên production ngày 2026-12-30, trước khi push nhánh mật khẩu đặt hộ có hạn.

Không có biến nào mang tiền tố `NEXT_PUBLIC_`. Giá trị không ghi vào repo, log hay chat.

### Đổi mật khẩu `ts24_app`

1. Supabase → SQL Editor: `alter role ts24_app with login password '<mật khẩu mới>';`
2. Cập nhật `DATABASE_URL` trên Vercel (Production và Preview).
3. Deploy lại để function nhận biến mới.

### Role `ts24_backup` (sao lưu, Mốc 16)

Role chỉ đọc cho `backup.yml`. Không nằm trong migration để mật khẩu không vào repo; local không cần (trừ khi thử script sao lưu).

Tạo một lần, Supabase → SQL Editor (chạy bằng `postgres`):

```sql
create role ts24_backup login bypassrls password '<mật khẩu mới>';
grant pg_read_all_data to ts24_backup;
```

- `pg_read_all_data`: chỉ `select` mọi bảng, không ghi được gì.
- `bypassrls`: mọi bảng `public` bật RLS chỉ cho `ts24_app`; thiếu cờ này `pg_dump` báo lỗi RLS.
- Chuỗi kết nối (secret `PROD_BACKUP_DATABASE_URL` trên GitHub, mục 6): `postgresql://ts24_backup.uakaccibucgboyhbzyzt:<mật khẩu>@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres`. Mật khẩu có ký tự đặc biệt thì mã hóa URL (`encodeURIComponent`).

Đổi mật khẩu: `alter role ts24_backup with password '<mật khẩu mới>';` rồi cập nhật secret `PROD_BACKUP_DATABASE_URL`. Nghi lộ: đổi ngay; thu hồi hẳn: `drop role ts24_backup;`.

### Khóa ghi cho workflow Restore (ADR-0018)

Người vận hành tự làm một lần, theo đúng thứ tự:

1. Bật xác thực hai lớp cho tài khoản GitHub của chủ repo.
2. GitHub → Settings → Environments → New environment `production-restore`: **Required reviewers** là chính mình, **không**
   bật "Prevent self-review", nhánh được phép chỉ `main`. Làm xong bước này mới thêm secret.
3. Trong Environment đó (không phải secret của repo) thêm `PROD_RESTORE_DATABASE_URL`:
   `postgresql://postgres.uakaccibucgboyhbzyzt:<mật khẩu postgres>@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres`.
   Mật khẩu có ký tự đặc biệt thì mã hóa URL (`encodeURIComponent`).
4. Releases → Draft a new release: tag `restore-upload`, đánh dấu **pre-release**, bấm **Save draft**. Không bao giờ
   bấm Publish.
5. Diễn tập hai lần (`khoi-phuc-backup.md`, mục đầu): một lần với số lần chạy Backup, một lần với file tải lên; xem bảng
   rồi **Reject**.

Nghi lộ khóa: đổi mật khẩu `postgres` trên Supabase (phần cài đặt Database, Reset database password) ngay, rồi cập nhật
secret. App dùng role `ts24_app` nên không bị ảnh hưởng.

## 3. Migration

Vercel tự deploy mỗi lần push `main`, nhưng **không tự chạy migration**. Không có `deploy.yml` (ADR-0017). Mỗi PR có file mới trong `supabase/migrations/`:

1. Migration phải tương thích ngược với code đang chạy (expand → contract).
2. Chạy từng file mới theo thứ tự trên production (Supabase SQL Editor, hoặc `supabase db push` sau khi `supabase link --project-ref uakaccibucgboyhbzyzt`). Migration thêm cột hay bảng mà code mới đọc: chạy **trước** khi push nhánh, vì Preview của PR dùng chung DB production (thiếu cột thì không đăng nhập được). Migration bỏ cột hay bảng: chạy **sau** khi merge.
3. Merge PR.
4. Không sửa migration đã chạy trên production; cần đổi thì tạo file mới.

Trước migration đổi hay xóa dữ liệu: chạy `backup.yml` bằng tay (mục 6) và chờ xanh.

Kiểm RLS sau mỗi migration (phải ra 0):

```sql
select count(*) from pg_tables t join pg_class c on c.relname = t.tablename
where t.schemaname = 'public' and not c.relrowsecurity;
```

### Preview dùng chung DB production

Vercel Preview (mỗi PR) dùng cùng `DATABASE_URL` với Production, tức là **dữ liệu thật**. Trên Preview chỉ xem, không thử thao tác ghi (gửi KPI, sửa tài khoản, công bố lịch, tạo hay đóng ticket TS24, gửi email). Muốn thử ghi: chạy local (`pnpm supabase start`, dữ liệu giả).

### Bucket `avatars` (ảnh đại diện, Mốc 7b)

Tạo một lần: Supabase → Storage → New bucket, tên `avatars`, **Public bucket tắt**, giới hạn 100 KB (102400 byte), MIME `image/jpeg`. Không thêm policy: chỉ server (secret key) đọc ghi. Local dùng `[storage.buckets.avatars]` trong `supabase/config.toml`.

## 4. Dữ liệu giả

`supabase/seed.sql` chỉ cho local: nó đặt mật khẩu dev công khai cho mọi tài khoản và mật khẩu `ts24_app_dev` cho role `ts24_app`. **Không chạy file này, hay bất kỳ phần nào của nó, trên production.**

## 5. Dựng lại từ đầu

Mất project hay mất dữ liệu: tạo project, chạy migration (mục 3), làm các bước dưới, rồi nạp bản sao lưu mới nhất bằng workflow Restore (`khoi-phuc-backup.md`). Chỉ mất dữ liệu, project còn nguyên: chạy thẳng Restore.

1. Tạo bucket `avatars` (mục 3); ảnh đại diện không nằm trong bản sao lưu, người dùng đặt lại.
2. Đặt mật khẩu `ts24_app` và tạo `ts24_backup` (mục 2).
3. Vercel: cập nhật `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` nếu ref đổi (mục 2), deploy lại `main`.
4. Cập nhật bảng mục 1, secret `PROD_BACKUP_DATABASE_URL` và `PROD_RESTORE_DATABASE_URL` (mục 2) nếu ref, host hay URL đổi.

## 6. Sao lưu

Workflow `.github/workflows/backup.yml` chạy `scripts/backup-db.sh` lúc 02:00 giờ Việt Nam mỗi ngày và khi bấm tay (Actions → Backup → Run workflow). Mỗi lần: `pg_dump` schema `public` + `supabase_migrations`, in số dòng từng bảng ra log, mã hóa gpg (AES256), đẩy artifact `ts24-htkh-<UTC yyyymmdd-HHMM>` giữ **30 ngày**. Repo public nên artifact ai có tài khoản GitHub cũng tải được: chỉ file đã mã hóa được đẩy.

GitHub Secrets (Settings → Secrets and variables → Actions), người vận hành tự thêm:

| Secret | Giá trị |
|---|---|
| `PROD_BACKUP_DATABASE_URL` | chuỗi kết nối `ts24_backup` (mục 2) |
| `BACKUP_GPG_PASSPHRASE` | mật khẩu dài ngẫu nhiên, vd `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

**Lưu `BACKUP_GPG_PASSPHRASE` vào trình quản lý mật khẩu** trước khi dán vào GitHub: GitHub không cho đọc lại secret; mất mật khẩu là mất mọi bản sao lưu. Đổi mật khẩu thì bản cũ vẫn giải bằng mật khẩu cũ: giữ mật khẩu cũ tới khi bản cũ hết hạn (30 ngày).

Vận hành:
- Lỗi: GitHub gửi email cho chủ repo. Xem log run, chạy lại bằng tay.
- GitHub tự tắt workflow `schedule` của repo public sau 60 ngày repo không có commit (sẽ báo qua email). Job `keepalive` trong `backup.yml` gọi API bật lại mỗi đêm để tránh việc này; tài liệu GitHub không cam kết cách đó, nên repo ngừng commit gần 60 ngày thì vẫn vào Actions xem Backup còn chạy không. Bị tắt thì bật lại: Actions → Backup → Enable workflow.
- Phục hồi: workflow Restore. Mỗi tháng diễn tập một lần rồi Reject (`khoi-phuc-backup.md`, mục đầu).
- Gói free: Supabase tạm dừng project sau khoảng 7 ngày không có hoạt động (vd kỳ nghỉ Tết). [Chưa kiểm] lượt `pg_dump` hằng ngày có được tính là hoạt động không. Bị dừng thì app và sao lưu đều lỗi: bật lại ở Supabase Dashboard → project → Restore.
- Không sao lưu: file Storage (`avatars`), cấu hình Supabase/Vercel, biến môi trường.
