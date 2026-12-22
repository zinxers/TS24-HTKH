# Workflow Restore: phục hồi DB production từ bản sao lưu

- Ngày: 2026-12-22 · Trạng thái: đã duyệt 2026-12-22
- Nguồn: ADR-0017, `docs/runbooks/khoi-phuc-backup.md`, `docs/runbooks/production.md` mục 2, 5, 6.

## 1. Mục đích

Người vận hành phục hồi DB production bằng nút trên GitHub, cùng nơi và cùng quy trình với sao lưu, không cài công cụ hay gõ lệnh. Hiện phải làm tay theo runbook, dễ sai lúc sự cố.

Dùng được cả hai nguồn:
1. Bản còn trên GitHub (artifact của `backup.yml`, giữ 30 ngày).
2. Bản đã tải về máy lưu trữ (`.dump.gpg`, hoặc `.zip` nguyên như GitHub cho tải).

Thành công: từ một trong hai nguồn, dữ liệu `public` trên production khớp số dòng với bản sao lưu; file hỏng hoặc không hợp thì production không bị đụng tới.

## 2. Không làm, không được xảy ra

Không làm:
- `backup-verify` (kiểm định kỳ), màn hình trong app, lệnh chạy trên máy, tự động lưu dài hạn.
- Phục hồi từng bảng, phục hồi schema, ảnh `avatars`, cấu hình Supabase/Vercel. Schema lấy từ migration như runbook.
- Nhận file `.dump` chưa mã hóa: không bao giờ đưa dữ liệu thật chưa mã hóa lên GitHub.

Không được xảy ra:
- Ghi production khi chưa qua bước nạp thử và chưa có người duyệt.
- Dữ liệu thật hay secret xuất hiện trong log (repo public, log ai cũng xem được) hoặc trong artifact chưa mã hóa.
- Phục hồi dở dang: hoặc nạp đủ, hoặc giữ nguyên dữ liệu cũ.

## 3. Người dùng thao tác

1. Báo cả phòng ngừng dùng web và app desktop.
2. Chỉ khi dùng file trên máy: mở release nháp `restore-upload`, kéo thả file vào, bấm **Save draft** (không bấm Publish).
3. Actions → **Restore** → **Run workflow** trên nhánh `main`, điền:
   - `backup`: số của lần chạy Backup (số cuối trong link), hoặc tên file vừa tải lên;
   - `confirm`: gõ `ts24-htkh`.
4. Chờ job **Kiểm tra** xanh, mở trang tóm tắt xem bảng so sánh:

   ```
   Bản sao lưu: ts24-htkh-20261220-2207
   Bảng           Production hiện tại   Trong bản sao lưu
   app_user                        21                  21
   kpi_report                    1240                1198
   ```

5. Bấm **Review deployments** → **Approve** để ghi production, hoặc **Reject** để dừng.
6. Job **Phục hồi** xanh thì đăng nhập web, xem thử KPI, rồi báo phòng dùng lại. Xóa file trong release nháp.

Muốn diễn tập: làm tới bước 4 rồi Reject. Production không đổi.

## 4. Phương án đã cân nhắc

| Phương án | Kết quả |
|---|---|
| **Workflow trên GitHub** | Người dùng chọn 2026-12-22: đồng nhất với sao lưu, chỉ cần trình duyệt. Đổi lại GitHub giữ khóa ghi DB |
| Lệnh trên máy người vận hành | Không phải lưu khóa ghi, nhưng cần Docker, terminal và mật khẩu DB |
| Màn hình trong app | Loại: DB hỏng thì không đăng nhập được; web phải giữ quyền xóa toàn bộ DB |

Đưa file từ máy lên GitHub (GitHub không có ô chọn file khi chạy workflow):

| Phương án | Kết quả |
|---|---|
| **Release nháp trong repo này** | Chọn: chỉ người có quyền ghi repo thấy, kéo thả bằng trình duyệt, không cần thêm repo hay khóa |
| Repo riêng tư | Cần thêm repo và khóa truy cập có hạn |
| Commit file vào repo | Loại: repo public, file nằm mãi trong lịch sử git |

## 5. Thiết kế

### 5.1. `.github/workflows/restore.yml`

Chỉ `workflow_dispatch`. Nhóm `concurrency` riêng `restore`, không hủy lần đang chạy; không dùng chung nhóm `backup` vì lần chờ duyệt sẽ chặn sao lưu hằng ngày. Action ghim SHA. Giá trị nhập đi qua `env`, không chèn thẳng vào lệnh shell. Cả hai job chỉ chạy trên `refs/heads/main` và khi `confirm` đúng.

**Job `check` (Kiểm tra)**, không có khóa ghi:
1. Lấy file. `backup` toàn chữ số: tải artifact của lần chạy đó, phải là lần chạy của `backup.yml`, hoặc của `restore.yml` (bản sao lưu hiện trạng, để hoàn tác một lần phục hồi nhầm). Còn lại: phải khớp `ts24-htkh-<8 số>-<4 số>` kèm đuôi `.dump.gpg` hoặc `.zip`, tải từ release nháp. `.zip` phải chứa đúng một file `.dump.gpg`.
2. Giải mã, đọc thử, ghi SHA-256 của file `.dump.gpg` làm output.
3. Chép **schema hiện tại** của production (không dữ liệu) vào Postgres 17 tạm trên runner, bằng khóa chỉ đọc đang có.
4. Nạp dữ liệu vào DB tạm bằng **đúng script** sẽ dùng cho production. File hỏng hoặc không hợp schema hiện tại thì đỏ ở đây.
5. Ghi bảng so sánh số dòng vào trang tóm tắt. Cảnh báo khi phiên bản migration hai bên khác nhau, và khi production có bảng mà bản sao lưu chưa có (bảng đó sẽ rỗng).

**Job `restore` (Phục hồi)**, `needs: check`, `environment: production-restore` (chờ người duyệt):
1. Lấy lại file, SHA-256 phải trùng job `check`. Không chuyển file đã giải mã giữa hai job.
2. Chạy `scripts/backup-db.sh` sao lưu hiện trạng, đẩy artifact mã hóa giữ 30 ngày. Bước này lỗi thì dừng.
3. Nạp vào production trong một transaction.
4. Số dòng production sau khi nạp phải khớp DB tạm của job `check`; lệch thì đỏ và nêu bảng lệch.
5. Kiểm mọi bảng `public` vẫn bật RLS.

Quyền `GITHUB_TOKEN`: `actions: read` (tải artifact) và `contents: write` (GitHub chỉ cho thấy release nháp khi có quyền ghi). Đặt ở từng job.

### 5.2. `scripts/restore-db.sh`

Tách khỏi workflow để thử được trên local. Dùng cách nạp đã thử trong runbook mục 4: xuất `data.sql` trước, rồi `session_replication_role = replica`, `truncate` mọi bảng `public`, nạp dữ liệu, tất cả trong `--single-transaction`.

Giữ log sạch, vì lỗi của Postgres có thể kèm nguyên dòng dữ liệu:
- `psql` chạy với `VERBOSITY=sqlstate` và `SHOW_CONTEXT=never`: chỉ in mã lỗi. Kết quả truy vấn chuyển vào `/dev/null`.
- stderr của `pg_restore` và `gpg` không in ra log; script tự in thông báo tiếng Việt cho từng bước.
- Postgres tạm chạy bằng `docker run`, không dùng `services:`, vì GitHub in log của service container khi job kết thúc.
- File đã giải mã nằm trong `$RUNNER_TEMP`, xóa bằng `trap` khi thoát.

### 5.3. Secret và quyền

| Tên | Nơi | Dùng cho |
|---|---|---|
| `PROD_BACKUP_DATABASE_URL`, `BACKUP_GPG_PASSPHRASE` | có sẵn | đọc production, giải mã, sao lưu hiện trạng |
| `PROD_RESTORE_DATABASE_URL` (mới) | **chỉ** Environment `production-restore` | ghi production; user `postgres` qua session pooler 5432 |
| `RESTORE_GPG_PASSPHRASE` (mới, tùy chọn) | secret của repo | chỉ đặt khi file cũ dùng mật khẩu gpg cũ, xong thì xóa. Không đặt thì dùng `BACKUP_GPG_PASSPHRASE` |

Dùng `postgres` vì cần đặt `session_replication_role` và `truncate ... restart identity`.

Environment `production-restore`: Required reviewers là người vận hành, chỉ nhánh `main`. Người vận hành tự tạo và tự nhập secret; Claude không thấy giá trị. Mật khẩu gpg không bao giờ là ô nhập của workflow, vì giá trị ô nhập xem được công khai.

Release nháp `restore-upload` đánh dấu **pre-release**: app desktop tự cập nhật qua `releases/latest`, nên nếu lỡ bấm Publish thì release này không chiếm chỗ bản desktop mới nhất.

### 5.4. Tài liệu

- ADR-0018: thêm khóa ghi production trên GitHub, rủi ro, cách giảm; ghi `backup-verify` không làm.
- `khoi-phuc-backup.md`: Restore là cách chính, quy trình tay giữ làm dự phòng khi GitHub không dùng được. `production.md` mục 2, 5, 6; `architecture.md`; `.claude/rules/ci-cd.md`.
- `tools/backup-verify/README.md`: hỏi người dùng trước khi xóa.

## 6. Rủi ro còn lại

- **Khóa ghi trên GitHub:** ai chiếm được tài khoản GitHub của chủ repo có thể tự duyệt và ghi hoặc xóa dữ liệu. Giảm bằng Environment, người duyệt, chỉ `main`, bật xác thực hai lớp. Nghi lộ: đổi mật khẩu `postgres` ngay.
- **Mất dữ liệu mới:** mọi thứ nhập sau lúc sao lưu biến mất. Tài khoản bị khóa, mật khẩu đã đổi và phiên đăng nhập cũng quay về lúc sao lưu: phải khóa lại tài khoản đã nghỉ.
- **Sao lưu hiện trạng là bắt buộc:** nếu DB hỏng tới mức không dump được thì workflow dừng, làm theo quy trình tay.
- **Project Supabase mới:** chạy đủ migration, tạo role `ts24_app`, `ts24_backup` và cập nhật cả hai chuỗi kết nối trước khi chạy Restore.

## 7. Kiểm thử

- `tests/restore-workflow.test.ts`, cùng kiểu `backup-workflow.test.ts`: chỉ `workflow_dispatch`; khóa ghi chỉ ở job `restore` có `environment`; `needs: check`; chỉ `main`; không dùng `services:`; ô nhập và secret chỉ qua `env`; artifact chỉ `.gpg`.
- Chạy script thật trên DB local, dữ liệu giả: file tốt, file hỏng, sai mật khẩu, dữ liệu vi phạm ràng buộc (dữ liệu cũ giữ nguyên, log không có giá trị), bản sao lưu thiếu bảng mới.
- Sau merge, trên GitHub: chạy tới bảng so sánh rồi **Reject**, một lần với artifact, một lần với file tải lên. Không ghi production.

Đã thử local 2026-12-22 trên container Supabase, dữ liệu giả: chép schema rồi nạp dữ liệu khớp số dòng cả 12 bảng; dữ liệu trùng khóa và sai kiểu đều dừng, hoàn tác, log chỉ có mã `23505`, `22P02`. Lúc viết plan đã thử thêm trên Postgres 17 thuần: nhận schema khi đã có role `ts24_app` (thiếu role thì lỗi ở policy RLS); file cắt cụt dừng trước khi đụng DB đích.

Chưa kiểm:
- `GITHUB_TOKEN` tải được file từ release nháp (kiểm ở lần diễn tập đầu).
- Bước ghi vào production thật. Diễn tập có Reject không kiểm được bước này.
