# Runbook: khôi phục DB từ bản sao lưu

Bản sao lưu do `.github/workflows/backup.yml` tạo hằng ngày (cấu hình ở `production.md` mục 6). Mỗi bản là file
`ts24-htkh-<UTC yyyymmdd-HHMM>.dump.gpg`: `pg_dump` định dạng custom của schema `public` và `supabase_migrations`,
mã hóa gpg AES256. Không có trong bản sao lưu: file Storage (`avatars`), cấu hình Supabase/Vercel, biến môi trường.

**Cách chính là workflow Restore ngay dưới đây.** Mục 1 đến 5 là quy trình tay, dự phòng khi GitHub không dùng được
hoặc Restore dừng ở bước sao lưu hiện trạng.

## Phục hồi bằng workflow Restore

Cấu hình một lần: `production.md` mục 2. Cần Trưởng phòng đồng ý: dữ liệu nhập sau lúc sao lưu sẽ **mất hết**.

1. Báo cả phòng ngừng dùng web và app desktop tới khi xong.
2. Chỉ khi dùng file trên máy: GitHub → Releases → release nháp `restore-upload` → Edit, kéo thả file `.dump.gpg` hoặc
   `.zip` (nguyên như GitHub cho tải), bấm **Save draft**, không bấm Publish. Giữ nguyên tên file
   (`ts24-htkh-20261220-2207.dump.gpg`); trình duyệt thêm ` (1)` vào tên thì đổi lại trước khi tải lên.
3. Actions → **Restore** → **Run workflow**, nhánh `main`:
   - `backup`: số của lần chạy Backup (số cuối trong link của lần chạy đó), hoặc tên file vừa tải lên;
   - `confirm`: gõ `ts24-htkh`. Gõ sai hoặc chọn nhánh khác thì cả hai job bị bỏ qua (Skipped).
4. Chờ job **Kiểm tra** xanh. Mở trang tóm tắt của lần chạy, xem bảng số dòng và các dòng **Cảnh báo**. Job này đỏ thì
   production chưa bị đụng tới.
   Có cảnh báo tài khoản hoạt động trở lại: trước khi duyệt, chạy trong Supabase SQL Editor và giữ kết quả để khóa lại ở
   bước 7 (không dán vào GitHub, log ở đó công khai):

   ```sql
   select full_name, email, status, deleted_at from app_user where status = 'locked' or deleted_at is not null;
   ```

5. **Review deployments** → chọn `production-restore` → **Approve and deploy** để ghi production, hoặc **Reject** để dừng.
   Duyệt ngay sau khi xem bảng; để qua ngày hoặc vừa chạy migration thì Reject rồi chạy lại, vì bảng so sánh đã cũ.
   Không thấy bước chờ duyệt mà job Phục hồi tự chạy: Environment thiếu người duyệt, sửa theo `production.md` mục 2.
6. Job **Phục hồi** sao lưu hiện trạng, rồi nạp. Đọc câu lỗi nếu đỏ:
   - "đã hoàn tác; dữ liệu cũ giữ nguyên": production không đổi.
   - "Đã nạp nhưng ...": dữ liệu **đã** thay. Số dòng lệch thường do còn người đang ghi; bảng tắt RLS thì bật lại ngay.
7. Xanh thì đăng nhập web, xem KPI một nhân viên. **Khóa lại tài khoản của người đã nghỉ** theo danh sách giữ ở bước 4:
   tài khoản và mật khẩu quay về lúc sao lưu. Phiên đăng nhập và phiên TS24 không được nạp, mọi người đăng nhập lại; ai đổi
   mật khẩu sau lúc sao lưu thì dùng mật khẩu cũ. Rồi báo phòng dùng lại.
8. Xóa file trong release nháp.

**Diễn tập** (mỗi tháng): làm bước 2 tới 4 rồi **Reject**. Production không đổi, không cần báo phòng ngừng dùng.

**Hoàn tác một lần phục hồi nhầm:** chạy Restore lần nữa, ô `backup` điền số của **lần chạy Restore** trước. Artifact của
lần đó là bản sao lưu hiện trạng ngay trước khi nạp, giữ 30 ngày. Lần chạy đó từng bấm Re-run thì có nhiều artifact: tải bản **cũ nhất** về máy, đưa lên
release nháp (bước 2) rồi điền tên file.

**File cũ dùng mật khẩu gpg cũ:** thêm secret `RESTORE_GPG_PASSPHRASE` (Settings → Secrets and variables → Actions) với mật
khẩu cũ, chạy Restore, xong thì xóa secret. Bản sao lưu hiện trạng vẫn mã hóa bằng mật khẩu hiện hành.

**Project Supabase mới:** làm đủ `production.md` mục 5 (migration, role `ts24_app`, `ts24_backup`) và cập nhật cả
`PROD_BACKUP_DATABASE_URL` lẫn `PROD_RESTORE_DATABASE_URL` trước khi chạy Restore. Chạy migration bằng `supabase db push`,
không dán từng file vào SQL Editor: Restore cần bảng `supabase_migrations.schema_migrations`.

## Quy trình tay (dự phòng)

Các lệnh dưới đã chạy thử ngày 2026-12-17 trên DB local (container Supabase, Postgres 17), kết quả khớp nguồn
(số dòng và md5 từng bảng). Cần `gpg` (có trong Git Bash), `docker`, `pnpm supabase start` đang chạy.

**Bản `.dump` sau giải mã là dữ liệu thật không mã hóa**: chỉ để trong thư mục tạm, không đặt trong repo, xóa ngay khi xong.

## 1. Tải bản sao lưu

GitHub → Actions → Backup → chọn run → Artifacts, hoặc:

```bash
gh run list --workflow backup.yml --limit 5
gh run download <run-id> --dir "$TEMP/ts24-restore"
```

Số dòng từng bảng lúc sao lưu nằm trong log của run, bước "Sao lưu và mã hóa".

## 2. Giải mã

```bash
cd "$TEMP/ts24-restore"
gpg --decrypt --output ts24.dump */*.dump.gpg   # nhập mật khẩu BACKUP_GPG_PASSPHRASE
```

`gh run download` đặt file trong thư mục con mang tên artifact, nên đường dẫn là `*/*.dump.gpg`.

Windows (Git Bash): gpg chạy trong terminal của ứng dụng (tab Terminal của Claude, PowerShell gọi `bash.exe`) không đọc
được bàn phím, báo `cancelled by user` rồi `Bad session key`. Cho gpg hiện hộp thoại nhập mật khẩu của Windows (làm
một lần trên mỗi máy, đã thử 2026-12-17):

```bash
echo "pinentry-program /usr/bin/pinentry-w32.exe" >> ~/.gnupg/gpg-agent.conf
gpgconf --kill gpg-agent
```

Hộp thoại "pinentry" có thể nằm sau cửa sổ khác: xem thanh taskbar. Dán mật khẩu bằng nút sao chép của trình quản lý
mật khẩu (bôi đen bằng chuột dễ dính dấu cách). `Bad session key` mà không có `cancelled by user` là sai mật khẩu.

## 3. Thử khôi phục vào local

Khôi phục cả schema lẫn dữ liệu vào DB tạm `restore_check` trong container local:

```bash
C=supabase_db_ts24-htkh
export MSYS_NO_PATHCONV=1   # Git Bash: không đổi /tmp thành đường dẫn Windows
docker cp ts24.dump $C:/tmp/ts24.dump
docker exec $C createdb -U postgres restore_check
docker exec $C psql -U postgres -d restore_check -qc "drop schema public cascade"
docker exec $C pg_restore -U postgres --no-owner --no-privileges --exit-on-error -d restore_check /tmp/ts24.dump
```

Đạt khi lệnh cuối không báo lỗi và số dòng khớp log của run:

```bash
docker exec $C psql -U postgres -d restore_check -At -c "select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"
```

Dọn: `docker exec $C dropdb -U postgres restore_check`, `docker exec $C rm /tmp/ts24.dump`, xóa `ts24.dump` trên máy (mục 5).

## 4. Khôi phục thật bằng tay (mất dữ liệu production)

Cần Trưởng phòng đồng ý: thao tác này **xóa toàn bộ dữ liệu `public` hiện có** của DB đích rồi nạp bản sao lưu.

Schema, role, quyền, RLS lấy từ migration (nguồn chuẩn); bản sao lưu chỉ nạp dữ liệu.

1. DB đích: project Supabase mới (`production.md` mục 5) hoặc project hiện tại. DB đích phải đã chạy **đủ mọi
   migration** có trong bản sao lưu (so `select version from supabase_migrations.schema_migrations` hai bên);
   project mới thì chạy `supabase/migrations/` theo thứ tự (`production.md` mục 3).
2. **Dừng ghi**: báo cả phòng ngừng dùng web và app desktop tới khi xong bước 7. Bản ghi mới chen vào giữa lúc
   khôi phục sẽ mất hoặc làm hỏng lần nạp.
3. Chạy `backup.yml` bằng tay trước (nếu DB đích còn dữ liệu đáng giữ).
4. Đặt chuỗi kết nối `postgres` của DB đích qua **session pooler** (cổng 5432, user `postgres.<ref>`) vào biến
   `TARGET_URL` (không ghi vào file, không dán vào chat).
5. Đọc bản sao lưu ra SQL trước; bước này lỗi (file hỏng) thì dừng, DB đích chưa bị đụng tới:

   ```bash
   pg_restore --data-only --schema=public -f data.sql ts24.dump
   ```

6. Xóa dữ liệu `public` và nạp lại trong **một transaction**: lỗi ở đâu cũng rollback cả phần xóa. Migration tự chèn
   `team`, `kpi_rate` mặc định nên phải `truncate` để không trùng khóa; `session_replication_role = replica` tắt kiểm
   khóa ngoại và trigger trong phiên (dữ liệu nạp không theo thứ tự khóa ngoại; `postgres` của Supabase được `set`
   trong phiên nhưng không qua `PGOPTIONS`):

   ```bash
   { echo "set session_replication_role = replica;"
     echo "do \$\$ begin execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' restart identity cascade' from pg_tables where schemaname = 'public'); end \$\$;"
     cat data.sql; } \
     | psql "$TARGET_URL" -q -v ON_ERROR_STOP=1 --single-transaction
   ```

   Không gộp bước 5 vào ống dẫn này: `pg_restore` lỗi giữa ống thì `psql` vẫn commit phần đã nhận (đã thử: bảng bị
   xóa trống). `pg_restore`, `psql` bản 17 (khớp server). Máy không có thì chạy trong container local
   `docker exec -i supabase_db_ts24-htkh ...` với file đã `docker cp`. Đã thử 2026-12-17 trên local: file tốt khớp md5,
   file hỏng thì dừng ở bước 5, dữ liệu giữ nguyên.
7. Kiểm: số dòng (lệnh mục 3, đổi sang `$TARGET_URL`) khớp log run (số dòng trong log đếm ngay sau `pg_dump` bằng
   kết nối khác, nếu có người ghi lúc 02:00 có thể lệch vài dòng); RLS (`production.md` mục 3) ra 0; đăng nhập web
   được; xem KPI một nhân viên. Rồi báo cả phòng dùng lại.
8. Quy trình tay nạp cả phiên đăng nhập và phiên TS24 cũ: chạy `delete from user_session; delete from ts24_session;` trên
   DB đích trước khi báo phòng dùng lại, mọi người đăng nhập lại. Khóa lại tài khoản của người đã nghỉ nếu họ bị khóa
   sau lúc sao lưu.
9. Xóa `data.sql` (dữ liệu thật không mã hóa) cùng `ts24.dump` (mục 5).

## 5. Dọn

Xóa `ts24.dump`, `data.sql` (bản thường) và thư mục tạm ngay khi xong:

```bash
rm -rf "$TEMP/ts24-restore"
```
