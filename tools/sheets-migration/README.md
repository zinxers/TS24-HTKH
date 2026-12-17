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

`MIGRATION_DATABASE_URL`: role chủ `postgres`, đặt trong `apps/web/.env.local` (lệnh tự nạp), không commit. Chỉ nhận host `localhost`, `127.0.0.1`, host direct của staging `db.<ref>.supabase.co`, hoặc session pooler staging `aws-1-ap-southeast-1.pooler.supabase.com:5432` kèm đúng user `postgres.<ref>`; từ chối cổng 6543 và URL có `?` hay `#` (ký tự đặc biệt trong mật khẩu phải mã hóa, vd `#` thành `%23`).

## Test DB

`pnpm --filter @ts24-htkh/sheets-migration test:db` (cần `pnpm supabase start`) chạy `runMigration` thật trên DB local nên xóa sạch dữ liệu giả của `supabase/seed.sql`.
Chạy `pnpm supabase db reset` trước khi chạy lại `pnpm --filter @ts24-htkh/db test:db`. CI chạy bộ test này sau bộ test của `db`.
