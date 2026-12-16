# sheets-migration

ETL một lần: Google Sheet `HTKH-KPI-data` → PostgreSQL.

- **Chỉ đọc** Google Sheet, không bao giờ ghi (ADR-0005).
- Không dùng chung tài khoản dịch vụ, khóa hay secret với hệ thống cũ HTKH-KPI.
- Chỉ chạy khi người dùng yêu cầu chép dữ liệu thật.

Mốc 0 chỉ có khung rỗng.

## Test DB

`pnpm --filter @ts24-htkh/sheets-migration test:db` (cần `pnpm supabase start`) chạy `runMigration` thật trên DB local nên xóa sạch dữ liệu giả của `supabase/seed.sql`.
Chạy `pnpm supabase db reset` trước khi chạy lại `pnpm --filter @ts24-htkh/db test:db`. CI chạy bộ test này sau bộ test của `db`.
