# sheets-migration

ETL một lần: file `.xlsx` tải từ Google Sheet `HTKH-KPI-data` → PostgreSQL. Xóa sạch dữ liệu DB (trừ `team`), chép lại trong một transaction, đối chiếu lệch 0 rồi mới commit.

- **Chỉ đọc** file `.xlsx` trên máy, không gọi Google API, không ghi Sheet (ADR-0005). Đọc xlsx bằng `@ts24-htkh/xlsx-report` (ADR-0015).
- Không dùng chung tài khoản dịch vụ, khóa hay secret với hệ thống cũ HTKH-KPI.
- Chỉ chạy thật khi người dùng yêu cầu chép dữ liệu thật.

Vận hành đầy đủ: `docs/runbooks/chep-du-lieu-sheet.md`.

## Lệnh

```powershell
pnpm --filter @ts24-htkh/sheets-migration start <file.xlsx> [--dry-run]
```

- `--dry-run`: đọc file, in số dòng và dòng bị từ chối, không kết nối DB.
- Mã thoát khác 0 khi có dòng bị từ chối, đối chiếu lệch hoặc lỗi; khi đó DB giữ nguyên.

## Biến môi trường

`MIGRATION_DATABASE_URL`: role chủ `postgres`, đặt trong `apps/web/.env.local` (lệnh tự nạp), không commit. Chỉ nhận host `localhost`, `127.0.0.1` hoặc host direct của staging `db.<ref>.supabase.co:5432`; từ chối session pooler (`*.pooler.supabase.com`, project ref nằm ở tên đăng nhập) và cổng 6543.

## Test DB

`pnpm --filter @ts24-htkh/sheets-migration test:db` (cần `pnpm supabase start`) chạy `runMigration` thật trên DB local nên xóa sạch dữ liệu giả của `supabase/seed.sql`.
Chạy `pnpm supabase db reset` trước khi chạy lại `pnpm --filter @ts24-htkh/db test:db`. CI chạy bộ test này sau bộ test của `db`.
