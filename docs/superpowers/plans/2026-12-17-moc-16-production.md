# Plan Mốc 16: nâng staging thành production

- Spec: `docs/superpowers/specs/2026-12-17-moc-16-production-design.md` (đã duyệt 2026-12-17)
- Nhánh: `claude/moc-16-production-5453bc` (worktree). Mỗi task một commit, message như ghi dưới.

## Task 1: runbook production

- `git mv docs/runbooks/staging.md docs/runbooks/production.md`.
- Sửa nội dung: tiêu đề "môi trường production"; bỏ câu "chỉ chứa dữ liệu giả"; mục 1 thêm dòng role `ts24_backup`
  (session pooler 5432); mục 2 thêm "Tạo và đổi mật khẩu `ts24_backup`"; mục 3 nhấn mạnh Preview dùng chung DB
  production (không thử thao tác ghi trên Preview); mục 4 "Dữ liệu giả" thay bằng "Không nạp dữ liệu giả lên production";
  mục 5 "Dựng lại" trỏ runbook khôi phục; thêm mục 6 "Sao lưu" (secret `PROD_BACKUP_DATABASE_URL`,
  `BACKUP_GPG_PASSPHRASE`, giữ mật khẩu ngoài GitHub, bật lại `schedule` sau 60 ngày không commit).
- Sửa link: `docs/adr/0012-phien-ts24-ma-hoa-trong-db.md`, `docs/architecture.md`. Spec/plan cũ giữ nguyên.
- Kiểm: `grep -rn "runbooks/staging.md" --exclude-dir=superpowers --exclude-dir=node_modules --exclude-dir=graphify-out .`
  ra rỗng.
- Commit: `docs(runbooks): đổi runbook staging thành production`

## Task 2: workflow sao lưu (TDD)

1. Viết `tests/backup-workflow.test.ts` (kiểm văn bản như `release-desktop-workflow.test.ts`): `schedule` cron
   `'0 19 * * *'` + `workflow_dispatch`; `permissions: {}`; `concurrency` không hủy giữa chừng; cài
   `postgresql-client-17` từ `apt.postgresql.org`; gọi `scripts/backup-db.sh`; secret chỉ xuất hiện trong khối `env:`;
   `upload-artifact` ghim SHA, `path` kết thúc `.gpg`, `retention-days: 30`, `if-no-files-found: error`; không có
   `echo` nào chứa `secrets.`. Script: `set -euo pipefail`; `pg_dump --format=custom` có `--schema=public` và
   `--schema=supabase_migrations`; `pg_restore --list`; `gpg ... --symmetric --cipher-algo AES256 --passphrase-fd 0`;
   `rm` file dump thường; không có `6543`.
   Chạy `pnpm test:root` → fail (chưa có file).
2. Viết `scripts/backup-db.sh` (biến vào: `DATABASE_URL`, `BACKUP_GPG_PASSPHRASE`, `OUT_DIR`; in tên file `.gpg` ra
   `GITHUB_OUTPUT` nếu có) và `.github/workflows/backup.yml`. Chạy test → đạt.
3. Thử thật trên local (`pnpm supabase start`, container `supabase_db_ts24-htkh` có `pg_dump` 17): tạo role
   `ts24_backup` **chỉ ở DB local** bằng đúng lệnh của runbook, chạy script qua `docker exec`, kiểm file `.gpg` sinh ra,
   file `.dump` thường đã xóa, số dòng in ra khớp `select count(*)` local, giải mã lại được.
4. Kiểm `gitleaks`/`git diff` không có secret.
- Commit: `ci: sao lưu DB production hằng ngày, mã hóa gpg`

## Task 3: runbook khôi phục

- Viết `docs/runbooks/khoi-phuc-backup.md` theo spec 4.4. Mọi lệnh thử trên local trước khi ghi:
  - Thử khôi phục: dump local từ Task 2 → giải mã → `createdb restore_check` → `pg_restore --no-owner --no-privileges`
    → so số dòng → `dropdb restore_check`.
  - Khôi phục thật: DB mới đã chạy migration (`supabase db reset` local, bỏ dữ liệu seed bằng `truncate`) →
    `pg_restore --data-only --schema=public` → kiểm số dòng, đăng nhập được. Ghi lại lỗi gặp (trigger, thứ tự khóa ngoại)
    và lệnh xử lý đã chạy được.
- Commit: `docs(runbooks): khôi phục DB từ bản sao lưu`

## Task 4: ADR, CLAUDE.md, kiến trúc

- `docs/adr/0017-staging-lam-production.md`: quyết định dùng project hiện tại làm production, chuyển hẳn 2026-12-17,
  Preview dùng chung DB (rủi ro, cách giảm), backup gpg vì repo public, role `ts24_backup`, nợ lớp backup 2–3.
- ADR-0005: trạng thái "Đã hoàn tất 2026-12-17 (xem ADR-0017)"; ghi bước 3 bỏ qua theo quyết định người dùng.
- ADR-0002: dòng backup trỏ ADR-0017.
- `CLAUDE.md`: mục "Quan hệ với hệ thống cũ" theo spec 4.2; đoạn tag bỏ lưu ý `deploy.yml`, ghi tag `v*` không kích hoạt
  workflow nào; "Tiêu chí hoàn thành" mục 7 đổi ví dụ "chưa chạy trên staging" thành "production".
- `.claude/rules/ci-cd.md`: `deploy.yml` không dựng (Vercel tự deploy `main`, migration tay); `backup.yml` mô tả đúng.
  `.claude/rules/database.md` giữ "staging/production" → "production".
- `docs/architecture.md`: cây thư mục (`backup.yml`, `deploy.yml`, `scripts/`), mục 5 bảng môi trường (Local, Preview
  dùng chung DB production, Production), link runbook.
- Kiểm: `pnpm turbo lint typecheck test`, `pnpm depcruise`.
- Commit: `docs(adr): ADR-0017 dùng staging làm production, chuyển hẳn`

## Task 5: review và bàn giao

- `graphify update .`
- Subagent reviewer review cả nhánh so với `main`; lỗi Critical/Important: viết test fail trước (nếu là code) rồi sửa.
- Hỏi người dùng trước khi push và mở PR.
- Sau merge (người dùng làm, Claude không thấy giá trị):
  1. SQL Editor production: tạo role `ts24_backup` (runbook production mục 2).
  2. GitHub Secrets: `PROD_BACKUP_DATABASE_URL`, `BACKUP_GPG_PASSPHRASE`; lưu mật khẩu gpg vào trình quản lý mật khẩu.
  3. Claude chạy `gh workflow run backup.yml`, xem kết quả (không in secret).
  4. Thử khôi phục bản thật vào local theo runbook (người dùng nhập mật khẩu gpg ở terminal).
- Đề xuất tag `v1.0.0`; chỉ push khi người dùng đồng ý. Nhắc cập nhật Whiteboard (thêm `backup.yml`, Production).
