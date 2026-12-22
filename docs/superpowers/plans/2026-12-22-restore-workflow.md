# Workflow Restore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nút Restore trên GitHub phục hồi DB production từ artifact của Backup hoặc từ file `.dump.gpg`/`.zip` đã tải về máy.

**Architecture:** Hai job. `check` lấy file, nạp thử vào Postgres 17 tạm mang schema hiện tại của production, in bảng so sánh. `restore` chờ người duyệt qua Environment, sao lưu hiện trạng rồi nạp thật. Cả hai dùng chung `scripts/restore-db.sh`, nên bước nạp thử chạy đúng lệnh sẽ chạy trên production.

**Tech Stack:** GitHub Actions, bash, `gh`, `gpg`, `pg_dump`/`pg_restore`/`psql` 17, Docker, vitest (kiểm văn bản workflow). Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-restore-workflow-design.md`. Nhánh: `feat/restore-workflow` (đã có, chứa spec và plan này).

## Global Constraints

- **Không chạy gì lên production** khi thực thi plan: không `gh workflow run`, không tạo release, Environment hay secret. Các việc đó ở mục "Sau merge", người dùng làm.
- Repo public: log và ô nhập của workflow ai cũng xem được. Không in giá trị dữ liệu, secret, chuỗi kết nối. Thông báo lỗi tiếng Việt, dạng `::error::...`.
- Secret và ô nhập chỉ vào script qua `env:`; không viết `${{ inputs.* }}` hay `${{ secrets.* }}` trong khối `run:`.
- Mọi lệnh `psql` nạp dữ liệu: `-X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -v SHOW_CONTEXT=never --single-transaction`, stdout vào `/dev/null`.
- Không dùng `services:` trong workflow (GitHub in log container ra ngoài).
- Không bao giờ upload file chưa mã hóa. Artifact chỉ `backup/*.gpg`, giữ 30 ngày.
- Tên cố định: Environment `production-restore`; secret `PROD_RESTORE_DATABASE_URL`, `RESTORE_GPG_PASSPHRASE`; release nháp `restore-upload`; chữ xác nhận `ts24-htkh`.
- Script bash: `set -euo pipefail`, LF, mode 100755 (`git update-index --chmod=+x`), chú thích đầu file như `scripts/backup-db.sh`.
- Mỗi task một commit, message như ghi dưới.

## Review Focus

1. **File đúng định dạng nhưng không có dữ liệu** (vd dump chỉ có schema): `truncate` xong nạp rỗng là mất sạch. Phải dừng và hoàn tác khi `app_user` rỗng. → Task 1, ca 5.
2. **Bản sao lưu cũ thiếu bảng mới của production**: vẫn nạp được, bảng mới sẽ rỗng, bảng so sánh phải cảnh báo. → Task 2, ca 2.
3. **Bản sao lưu có bảng mà production đã bỏ**: nạp thử phải đỏ, không tới bước duyệt. → Task 2, ca 3.
4. **Tên file tải lên bị đổi** (trình duyệt thêm ` (1)`) **hoặc chứa ký tự shell**: từ chối, nêu tên mẫu đúng. → Task 3, ca 3.
5. **File bị thay giữa lúc kiểm và lúc duyệt**: SHA-256 lệch thì dừng trước khi sao lưu và nạp. → Task 3, ca 5.

## File

| File | Vai trò |
|---|---|
| `scripts/row-counts.sql` (mới) | Truy vấn đếm dòng, dùng chung cho sao lưu và phục hồi |
| `scripts/restore-db.sh` (mới) | Nạp một file dump vào một DB đích |
| `scripts/restore-check.sh` (mới) | Dựng DB tạm theo schema production, nạp thử, in bảng so sánh |
| `scripts/fetch-backup.sh` (mới) | Lấy file từ artifact hoặc release nháp, kiểm, giải mã |
| `scripts/test-restore.sh` (mới) | Chạy thật ba script trên với dữ liệu giả |
| `.github/workflows/restore.yml` (mới) | Nối các bước |
| `tests/restore-workflow.test.ts` (mới) | Kiểm văn bản workflow |
| `scripts/backup-db.sh`, `package.json`, `.github/workflows/ci.yml` | Dùng `row-counts.sql`; lệnh `test:restore`; chạy trong CI |

---

### Task 1: Nạp bản sao lưu vào DB đích

**Files:** Create `scripts/row-counts.sql`, `scripts/restore-db.sh`, `scripts/test-restore.sh`. Modify `scripts/backup-db.sh`, `package.json`, `.github/workflows/ci.yml`.

**Interfaces:**
- Produces: `restore-db.sh`, biến vào `TARGET_URL`, `DUMP_FILE` (dump custom đã giải mã), `COUNTS_FILE` (ghi `<bảng> <số dòng>`, mỗi bảng một dòng, xếp theo tên), `EXPECTED_COUNTS_FILE` (tùy chọn). Thoát 0 khi đạt.
- Produces: `row-counts.sql`, chạy bằng `psql -X -At -F ' ' -f`.
- Produces: `test-restore.sh` với hàm `ok "<tên ca>" <lệnh...>`; ca nào hỏng thì in tên ca và thoát 1.

- [ ] **Step 1: Viết `scripts/test-restore.sh` với các ca của `restore-db.sh`**

  Chạy từ gốc repo, cần container `supabase_db_ts24-htkh` (`pnpm supabase start`, trong CI là `supabase db start`). Trên Windows chạy bằng Git Bash, `export MSYS_NO_PATHCONV=1`. Chép `scripts/` vào thư mục tạm trong container rồi chạy phần kiểm ở đó, vì máy Windows không có `pg_dump`. Dùng `trap` xóa thư mục tạm và tắt cụm Postgres khi thoát.

  Trong container (đã thử 2026-12-22):
  - Nguồn: `postgresql://postgres:postgres@localhost:5432/postgres`, **chỉ đọc**, không ghi vào DB local của lập trình viên.
  - DB tạm: `initdb -A trust` và `pg_ctl` chạy bằng user `postgres` ở cổng 55432. Đây là Postgres thuần như trên runner. Trong đó tạo các database riêng cho từng nhóm ca.
  - Dựng database đích: `create role ts24_app nologin` (thiếu thì policy RLS lỗi), `drop schema public cascade`, rồi `pg_restore --no-owner --no-privileges --exit-on-error` file dump `--schema-only --schema=public`.
  - Container không có `gpg`, `join`, `python3`, `perl`; có `awk`, `unzip`, `sha256sum`.

  Các ca:
  1. File tốt: thoát 0; `COUNTS_FILE` giống hệt kết quả `row-counts.sql` trên nguồn.
  2. Nạp lần hai lên DB đã có dữ liệu: thoát 0, số dòng không đổi.
  3. File cắt cụt (`head -c` nửa file): thoát khác 0, dữ liệu đích giữ nguyên.
  4. Đích có `alter table team add constraint no_x check (false) not valid`: thoát khác 0, dữ liệu giữ nguyên, output có `23514` và **không** chứa tên team hay email nào của nguồn.
  5. Dump `--schema-only`: thoát khác 0, dữ liệu giữ nguyên.
  6. `EXPECTED_COUNTS_FILE` có số `team` bị sửa: thoát khác 0, output nêu `team`.
  7. Đích có một bảng tắt RLS: thoát khác 0, output nêu tên bảng.

- [ ] **Step 2:** Thêm script gốc `"test:restore": "bash scripts/test-restore.sh"`. Chạy `pnpm test:restore`. Expected: FAIL vì chưa có `restore-db.sh`.

- [ ] **Step 3: Tách `row-counts.sql`** từ câu truy vấn trong `backup-db.sh`, giữ nguyên câu; `backup-db.sh` gọi bằng `--file="$(dirname "$0")/row-counts.sql"`.

- [ ] **Step 4: Viết `scripts/restore-db.sh`** theo đúng thứ tự:
  1. `pg_restore --data-only --schema=public --file=data.sql`, giấu stderr. Lỗi: "Không đọc được bản sao lưu; DB đích chưa bị đụng tới."
  2. Ghép **đủ** `load.sql` ra đĩa rồi mới chạy `psql -f` (nối ống mà hỏng giữa chừng thì `psql` vẫn commit phần đã nhận):

     ```sql
     set session_replication_role = replica;
     do $$ begin execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' restart identity cascade' from pg_tables where schemaname = 'public'); end $$;
     -- nội dung data.sql
     do $$ begin if not exists (select from public.app_user) then raise exception using errcode = 'P0002'; end if; end $$;
     ```

     Lỗi: "Nạp dữ liệu lỗi, đã hoàn tác; dữ liệu cũ giữ nguyên."
  3. Ghi `COUNTS_FILE`. Có `EXPECTED_COUNTS_FILE` mà lệch: in các bảng lệch, báo "Đã nạp nhưng số dòng lệch: có thể còn người đang ghi".
  4. Bảng `public` nào tắt RLS (`relrowsecurity = false`, lọc theo `relnamespace`) thì nêu tên và báo lỗi.

  File tạm nằm trong `mktemp -d`, xóa bằng `trap ... EXIT`.

- [ ] **Step 5:** Chạy `pnpm test:restore`. Expected: 7 ca đạt. Chạy lại `pnpm test:root`: test của `backup.yml` vẫn đạt.

- [ ] **Step 6:** `ci.yml`: thêm `- run: pnpm test:restore` ngay sau `pnpm --filter @ts24-htkh/db test:db`.

- [ ] **Step 7: Commit** `feat(scripts): nạp bản sao lưu vào DB trong một transaction`

### Task 2: Nạp thử và bảng so sánh

**Files:** Create `scripts/restore-check.sh`. Modify `scripts/test-restore.sh`.

**Interfaces:**
- Consumes: `restore-db.sh`, `row-counts.sql` (Task 1).
- Produces: `restore-check.sh`, biến vào `SOURCE_URL` (production, chỉ đọc), `TEMP_URL` (Postgres trống), `DUMP_FILE`, `COUNTS_FILE` (số dòng sau nạp thử), `BACKUP_NAME`. Ghi bảng Markdown vào `$GITHUB_STEP_SUMMARY`, không có biến đó thì ra stdout.

- [ ] **Step 1: Thêm ca vào `test-restore.sh`** (nguồn là một database trong cụm tạm, không phải DB local)
  1. File tốt: thoát 0; bảng có dòng `| kpi_report | <số ở nguồn> | <số trong file> |`; số ở nguồn trước và sau không đổi.
  2. Nguồn có thêm bảng `moi`, file không có: thoát 0; có cảnh báo nêu `moi` sẽ rỗng.
  3. File có thêm bảng `cu`, nguồn không có: thoát khác 0.
  4. `supabase_migrations.schema_migrations` của nguồn có thêm phiên bản `29990101000000`: thoát 0; cảnh báo nêu phiên bản đó. Hai bên giống nhau: không có cảnh báo.

- [ ] **Step 2:** Chạy `pnpm test:restore`. Expected: FAIL vì chưa có `restore-check.sh`.

- [ ] **Step 3: Viết `scripts/restore-check.sh`**
  1. `pg_dump` schema `public` của `SOURCE_URL` (`--schema-only --no-owner --no-privileges --format=custom`).
  2. Trên `TEMP_URL`: tạo role `ts24_app` nếu chưa có, bỏ schema `public`, nạp schema.
  3. Tạo schema `supabase_migrations` trước (`pg_restore --schema=` không tự tạo schema), rồi nạp phần đó từ `DUMP_FILE`; so `version` hai bên.
  4. Gọi `restore-db.sh` với `TARGET_URL=$TEMP_URL`.
  5. Bảng nguồn không có trong `pg_restore --list` (dòng `TABLE DATA public <tên>`) thì cảnh báo.
  6. In bảng, tiêu đề `| Bảng | Production hiện tại | Trong bản sao lưu |`, trên bảng ghi `BACKUP_NAME`.

- [ ] **Step 4:** Chạy `pnpm test:restore`. Expected: mọi ca đạt.

- [ ] **Step 5: Commit** `feat(scripts): nạp thử bản sao lưu và so số dòng với production`

### Task 3: Lấy và giải mã file sao lưu

**Files:** Create `scripts/fetch-backup.sh`. Modify `scripts/test-restore.sh`.

**Interfaces:**
- Produces: `fetch-backup.sh`, biến vào `BACKUP`, `BACKUP_GPG_PASSPHRASE`, `GITHUB_REPOSITORY`, `GH_TOKEN`, `OUT_DIR`, `EXPECTED_SHA256` (tùy chọn). Ra `$OUT_DIR/backup.dump`; ghi `name=ts24-htkh-<8 số>-<4 số>` và `sha256=<của file .dump.gpg>` vào `GITHUB_OUTPUT`.

- [ ] **Step 1: Thêm ca vào `test-restore.sh`**, chạy trên máy (cần `gpg`), dùng lệnh `gh` giả đặt đầu `PATH` trả file đã chuẩn bị. Ca `.zip` cần `zip` và `unzip`: thiếu thì in "bỏ qua", trong CI (`CI=true`) thiếu là lỗi.
  1. `BACKUP=123`, lần chạy của `.github/workflows/backup.yml`: ra `backup.dump` trùng từng byte với file gốc, `sha256` đúng. Lần chạy của `restore.yml` cũng đạt.
  2. `BACKUP=123`, lần chạy của `ci.yml`: thoát khác 0, `gh run download` không được gọi.
  3. `BACKUP` là `ts24-htkh-20261220-2207 (1).zip`, `../x.dump.gpg`, `a;id`, `ts24-htkh-20261220-2207.dump`, rỗng: đều thoát khác 0 trước khi gọi `gh`, thông báo có mẫu `ts24-htkh-20261220-2207.dump.gpg`.
  4. Tên `.dump.gpg` và `.zip` hợp lệ: đạt. `.zip` chứa hai file: thoát khác 0.
  5. `EXPECTED_SHA256` sai: thoát khác 0, không có `backup.dump`.
  6. Sai mật khẩu: thoát khác 0, báo "Sai mật khẩu gpg hoặc file hỏng", không có `backup.dump`.

- [ ] **Step 2:** Chạy `pnpm test:restore`. Expected: FAIL vì chưa có `fetch-backup.sh`.

- [ ] **Step 3: Viết `scripts/fetch-backup.sh`**
  - Toàn chữ số: `gh api repos/$GITHUB_REPOSITORY/actions/runs/$BACKUP --jq .path` phải là `backup.yml` hoặc `restore.yml`, rồi `gh run download "$BACKUP" --pattern 'ts24-htkh-*'`. Không tải được thì báo có thể đã quá 30 ngày.
  - Còn lại: khớp `^ts24-htkh-[0-9]{8}-[0-9]{4}\.(dump\.gpg|zip)$`, rồi `gh release download restore-upload --pattern "$BACKUP"`.
  - `.zip`: `unzip -Z1` phải ra đúng một tên khớp mẫu `.dump.gpg`; giải nén bằng `unzip -p`.
  - Kiểm SHA-256 trước khi giải mã. Mật khẩu qua stdin như `backup-db.sh` (`--batch --pinentry-mode loopback --passphrase-fd 0`), giấu stderr của gpg.

- [ ] **Step 4:** Chạy `pnpm test:restore`. Expected: mọi ca đạt (Windows có thể bỏ qua ca `.zip`).

- [ ] **Step 5: Commit** `feat(scripts): lấy bản sao lưu từ artifact hoặc release nháp`

### Task 4: Workflow Restore

**Files:** Create `.github/workflows/restore.yml`, `tests/restore-workflow.test.ts`.

**Interfaces:** Consumes ba script trên và `backup-db.sh` (`DATABASE_URL`, `BACKUP_GPG_PASSPHRASE`, `OUT_DIR`, output `name`).

- [ ] **Step 1: Viết `tests/restore-workflow.test.ts`**, cùng kiểu `backup-workflow.test.ts`, thêm hàm `job(name)` cắt khối một job. Kiểm:
  - `on:` chỉ có `workflow_dispatch`, hai ô `backup` và `confirm` đều `required: true`.
  - `concurrency` là nhóm `restore`, `cancel-in-progress: false`.
  - `permissions` gốc là `{}`; mỗi job có đúng `actions: read` và `contents: write`.
  - Cả hai job có `if: github.ref == 'refs/heads/main' && inputs.confirm == 'ts24-htkh'`.
  - `restore` có `needs: check` và `environment: production-restore`; `check` không có `environment`.
  - `PROD_RESTORE_DATABASE_URL` xuất hiện đúng một lần, trong job `restore`.
  - Không có `services:`; không khối `run:` nào chứa `${{ inputs.` hay `${{ secrets.`; không có `if: always()`.
  - Trong job `restore`: `fetch-backup.sh` < `backup-db.sh` < `upload-artifact` < `restore-db.sh`.
  - `upload-artifact` ghim cùng SHA với `backup.yml`, `path: backup/*.gpg`, `retention-days: 30`, `if-no-files-found: error`.
  - `actions/checkout` có `persist-credentials: false` ở cả hai job.

- [ ] **Step 2:** Chạy `pnpm test:root`. Expected: FAIL.

- [ ] **Step 3: Viết `restore.yml`**
  - Cả hai job: `ubuntu-latest`, `timeout-minutes: 20`, cài `postgresql-client-17` y như `backup.yml`, `BACKUP_GPG_PASSPHRASE: ${{ secrets.RESTORE_GPG_PASSPHRASE || secrets.BACKUP_GPG_PASSPHRASE }}` cho `fetch-backup.sh`. File giải mã ở `${{ runner.temp }}/restore`.
  - `check`: Postgres tạm bằng `docker run -d -p 127.0.0.1:55432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17`, chờ `pg_isready`; `SOURCE_URL` lấy từ `PROD_BACKUP_DATABASE_URL`. Output của job: `name`, `sha256`, `counts` (nhiều dòng, chỉ tên bảng và số).
  - `restore`: `fetch-backup.sh` với `EXPECTED_SHA256`; `backup-db.sh` dùng khóa chỉ đọc và **`BACKUP_GPG_PASSPHRASE` hiện hành**, không dùng mật khẩu cũ; upload; `restore-db.sh` với `EXPECTED_COUNTS_FILE` ghi từ output `counts`.
  - Tên hiển thị: workflow `Restore`, job `Kiểm tra` và `Phục hồi`.

- [ ] **Step 4:** Chạy `pnpm test:root` và `pnpm test:restore`. Expected: PASS.

- [ ] **Step 5: Commit** `ci: workflow Restore phục hồi DB production`

### Task 5: Tài liệu

**Files:** Create `docs/adr/0018-khoa-ghi-production-cho-restore.md`. Modify `docs/runbooks/khoi-phuc-backup.md`, `docs/runbooks/production.md`, `docs/architecture.md`, `docs/adr/0017-staging-lam-production.md`, `.claude/rules/ci-cd.md`, `CLAUDE.md` (bảng lệnh: `pnpm test:restore`).

- [ ] **Step 1: ADR-0018** theo mẫu ADR-0017: quyết định, rủi ro và phương án lấy từ spec mục 4, 5.3, 6; ghi không làm `backup-verify` theo quyết định người dùng 2026-12-22. ADR-0017 thêm dòng trỏ sang.
- [ ] **Step 2: `khoi-phuc-backup.md`**: mục đầu "Phục hồi bằng workflow Restore" theo spec mục 3, thêm diễn tập (Reject), hoàn tác (chạy Restore với số lần chạy Restore trước), file dùng mật khẩu gpg cũ, khóa lại tài khoản đã nghỉ. Quy trình tay giữ nguyên, đổi tiêu đề thành dự phòng.
- [ ] **Step 3: `production.md`** mục 2: cách tạo Environment, secret, release nháp (nội dung mục "Sau merge" dưới đây) và đổi mật khẩu `postgres` khi nghi lộ; mục 5, 6 trỏ sang Restore. Cập nhật `architecture.md` (cây thư mục, bỏ `backup-verify`) và `ci-cd.md`.
- [ ] **Step 4:** Không xóa `tools/backup-verify/`: hỏi người dùng ở báo cáo cuối.
- [ ] **Step 5: Commit** `docs: phục hồi bằng workflow Restore, ADR-0018`

### Task 6: Kiểm toàn repo và review

- [ ] **Step 1:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm test:restore` đều đạt; `graphify update .`.
- [ ] **Step 2:** Một subagent reviewer xem cả nhánh so với `main`, kèm mục Review Focus và Global Constraints. Lỗi Critical/Important: viết ca fail trước rồi sửa.
- [ ] **Step 3:** Báo người dùng bằng tiếng Việt. Hỏi trước khi push và mở PR.

## Sau merge (người dùng làm, Claude hướng dẫn, không nhìn giá trị secret)

1. Bật xác thực hai lớp cho tài khoản GitHub.
2. Settings → Environments → `production-restore`: **Required reviewers** là chính mình, **không** bật "Prevent self-review", nhánh được phép chỉ `main`. Làm xong bước này mới thêm secret.
3. Trong Environment đó thêm secret `PROD_RESTORE_DATABASE_URL` (user `postgres.<ref>`, session pooler cổng 5432).
4. Tạo release **nháp**: tag `restore-upload`, đánh dấu pre-release, bấm Save draft.
5. Diễn tập hai lần, một lần với số lần chạy Backup, một lần với file tải lên; xem bảng rồi **Reject**. Nếu `gh release download` không thấy release nháp thì sửa `fetch-backup.sh` lấy asset qua `gh api`.
6. Bước ghi vào production vẫn chưa được kiểm cho tới lần phục hồi thật đầu tiên.
