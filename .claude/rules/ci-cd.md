---
paths:
  - ".github/**"
  - "turbo.json"
  - "pnpm-workspace.yaml"
  - "package.json"
  - "**/package.json"
---

# Monorepo và CI/CD

## pnpm + Turborepo
- Package mới: `package.json` có `name` `@ts24-htkh/<tên>`, scripts `lint`, `typecheck`, `test` (`build` nếu cần), kế thừa `@ts24-htkh/config`.
- Phụ thuộc nội bộ `"workspace:*"`; thêm package ngoài bằng `pnpm add <pkg> --filter <package>`, không cài ở gốc trừ công cụ dev chung.
- `turbo.json`: `build`, `typecheck`, `test` phụ thuộc `^build`; khai báo đúng `outputs` (`.next/**`, `dist/**`) và `env` ảnh hưởng tới build.
- Tác vụ `tauri build` không nằm trong `build` mặc định; chỉ chạy trên runner Windows.
- Không bật remote cache khi người dùng chưa đồng ý.

## Workflows
- `ci.yml` (mọi PR và push `main`), job `check`: `pnpm install --frozen-lockfile` → `turbo lint typecheck test` (toàn repo) → build web → `pnpm depcruise` → `supabase db start` → `gen:types` và `git diff --exit-code` file type → `test:db` → `pnpm test:restore` → `pnpm check:rls`. Job `desktop` (Windows, không bắt buộc): PR chỉ chạy khi đổi `apps/desktop` hoặc `packages/platform`, push `main` luôn chạy.
- Không có `deploy.yml` (ADR-0017): Vercel tự deploy `main`; migration chạy tay theo `docs/runbooks/production.md`. Tag mốc `v*` không kích hoạt workflow nào.
- `release-desktop.yml` (tag `desktop-vX.Y.Z`, `windows-latest`, ADR-0020): chờ duyệt ở Environment `release-desktop` → kiểm commit đã nằm trong `main` → `cargo test` → `tauri build` NSIS → ký gói cập nhật (minisign) → GitHub Release kèm `latest.json`. Khóa ký `TAURI_SIGNING_*` chỉ ở Environment đó. Không ký code, không Store/MSIX. Tag mốc `v*` không kích hoạt.
- `backup.yml` (02:00 giờ Việt Nam + `workflow_dispatch`): `scripts/backup-db.sh` → `pg_dump` 17 qua session pooler, role `ts24_backup` chỉ đọc → mã hóa gpg → artifact 30 ngày. Job `keepalive` (chỉ `schedule`) có `actions: write` để bật lại workflow, không cầm secret. Repo public: chỉ đẩy file đã mã hóa; secret chỉ qua `env`, không `echo`. Lớp lưu nơi khác (4 tuần, 12 tháng) chưa làm; `backup-verify` không làm (ADR-0018).
- `restore.yml` (chỉ `workflow_dispatch` trên `main`, ADR-0018): job `check` nạp thử vào Postgres tạm (`docker run`, không dùng `services:` vì GitHub in log) → job `restore` chờ duyệt ở Environment `production-restore`, sao lưu hiện trạng rồi nạp. Khóa ghi `PROD_RESTORE_DATABASE_URL` chỉ ở Environment đó; ô nhập và secret chỉ qua `env`. Sửa script phục hồi thì chạy `pnpm test:restore`.
- Secret chỉ đọc từ GitHub Secrets/Environments.
