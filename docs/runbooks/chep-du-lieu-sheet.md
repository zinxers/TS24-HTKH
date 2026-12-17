# Runbook: chép dữ liệu Google Sheet sang TS24-HTKH

Dành cho người vận hành. Nguồn: spec `docs/superpowers/specs/2026-12-16-moc-15-sheets-migration-design.md`, ADR-0005, ADR-0015. Công cụ: `tools/sheets-migration`.

Công cụ đọc file `.xlsx` tải từ Sheet `HTKH-KPI-data`, **xóa sạch dữ liệu DB (trừ bảng `team`)**, chép lại toàn bộ trong một transaction và đối chiếu. Lệch hay lỗi ở bất kỳ bước nào thì hoàn tác, DB giữ nguyên. Có dòng bị từ chối thì không ghi gì.

Không chép: `LICH_LAM_VIEC`, Template TS24, phiên TS24, phiên đăng nhập.

## 1. Tải Sheet

1. Mở Sheet `HTKH-KPI-data` → Tệp → Tải xuống → Microsoft Excel (.xlsx).
2. Lưu **ngoài repo** (vd `D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx`). File có dữ liệu cá nhân và mật khẩu: không commit, không gửi qua chat.

Sheet chỉ được đọc. Không sửa Sheet để "cho chạy được"; có dòng lỗi thì sửa ở hệ thống cũ rồi tải lại.

## 2. Đặt `MIGRATION_DATABASE_URL`

Lệnh tự nạp `apps/web/.env.local` (đã gitignore); biến đặt sẵn trong phiên PowerShell được ưu tiên hơn file. Không commit, không đưa vào log hay chat.

- **Local:** ghi được vào `apps/web/.env.local`.
- **Staging (chạy thật):** chỉ đặt trong phiên PowerShell, **không để chuỗi staging trong `apps/web/.env.local`**: còn để đó thì một lần gõ `start` quên `--dry-run` sẽ xóa và ghi staging. Đóng cửa sổ PowerShell sau khi chạy xong.

  ```powershell
  $env:MIGRATION_DATABASE_URL = '<chuỗi Direct connection>'
  ```

Chuỗi kết nối:

- **Local:** `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.
- **Staging:** Supabase → Connect, role `postgres`, một trong hai:
  - **Direct connection:** host `db.<ref>.supabase.co`, cổng `5432`. Host này chỉ có IPv6; máy không có IPv6 thì dùng session pooler.
  - **Session pooler** (IPv4): host `aws-1-ap-southeast-1.pooler.supabase.com`, cổng `5432`, user `postgres.<ref>`. Session pooler giữ một kết nối cho cả lần chạy, transaction và hoàn tác chạy như direct.
  - Công cụ chỉ nhận đúng host `localhost`, `127.0.0.1`, `db.<ref staging>.supabase.co`, hoặc host session pooler trên kèm đúng user `postgres.<ref staging>` (host pooler dùng chung nhiều project). Khác thì từ chối trước khi kết nối.
  - **Không dùng cổng 6543** (transaction pooler): bị từ chối.
  - URL có `?` (tham số) hay `#` bị từ chối. Mật khẩu có ký tự đặc biệt thì mã hóa trong URL (vd `#` thành `%23`).

## 3. Chạy thử (không ghi)

```powershell
pnpm --filter @ts24-htkh/sheets-migration start "D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx" --dry-run
```

Chạy thử không kết nối DB. Đọc báo cáo:

- `Đọc <tab>: N dòng`: số dòng dữ liệu từng tab. So với Sheet (lần chạy thử 2026-12-16: `USER` 21, `KPI` 28069, `NHAT_KY` 31898, `NGAY_NGHI` 1, `BAO_CAO_TUAN` 95, `TICKET_TS24` 15229, `DON_GIA` 0 → dùng 11 đơn giá mặc định).
- `Sẽ ghi <bảng>: N`: số dòng sẽ ghi từng bảng: tài khoản (tổng, theo vai trò, số bị khóa), KPI, đơn giá (`kpi_rate`), ngày nghỉ (`holiday`), số mục ghi chú báo cáo (`report_note_fields`), ticket TS24, nhật ký.
- Không tạo tài khoản giữ chỗ: dòng có email không có ở `USER` bị từ chối (`Email không có trong tab USER`), trừ tài khoản đích của `NHAT_KY` và người đổi `DON_GIA` (để trống).
- `<TAB> dòng N: lý do`: dòng bị từ chối. Có dòng này thì mã thoát 1 và chạy thật cũng không ghi gì. Sửa ở hệ thống cũ, tải lại file, chạy thử lại.

Báo cáo không in email, họ tên, mật khẩu hay nội dung. Mã thoát 0 và không có dòng từ chối mới chạy thật.

## 4. Chạy thật

**Xóa dữ liệu không hoàn tác** (mọi bảng `public` trừ `team`). Lên staging chỉ chạy khi người dùng duyệt ở đúng bước này.

**Bắt buộc sao lưu trước** (staging): sau khi chép xong thì không lấy lại được lịch làm việc (`work_schedule`), Template TS24, phiên đăng nhập, phiên TS24 và liên kết ảnh đại diện. Làm một trong hai:

- Supabase → Database → Backups: xác nhận có bản sao lưu mới (trong ngày) của project staging.
- Hoặc tự sao lưu bằng `pg_dump` với chuỗi Direct connection, lưu file **ngoài repo**:

  ```powershell
  pg_dump $env:MIGRATION_DATABASE_URL --schema=public --data-only -Fc -f "D:\Backup\ts24-htkh-staging-truoc-chep.dump"
  ```

Chưa có bản sao lưu thì không chạy thật.

```powershell
pnpm --filter @ts24-htkh/sheets-migration start "D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx"
```

- `Cơ sở dữ liệu: <host>:<cổng>`: kiểm đúng DB định chép trước khi đợi.
- `Đối chiếu lệch 0: đã chép xong.`, mã thoát 0: xong.
- Bảng `mục | Sheet | DB` rồi `Đối chiếu lệch: đã hoàn tác, DB giữ nguyên.`, mã thoát 1: không ghi gì; gửi bảng lệch (không có email, người ghi `#n`) cho người phát triển.
- `Lỗi: ...`, mã thoát 1: DB giữ nguyên.

## 5. Sau khi chạy thật

1. Xóa sạch bucket `avatars` trên Supabase (Storage → `avatars` → chọn hết → Delete). Ảnh cũ gắn `userId` cũ thành mồ côi và là dữ liệu cá nhân.
2. Báo mọi người: mọi phiên đăng nhập đã mất, đăng nhập lại bằng mật khẩu ở hệ thống cũ; tự thiết lập lại Template và phiên TS24 ở `/ts24/settings`.
3. Lịch làm việc trên staging đã mất: Trưởng phòng tạo lại lịch ở `/schedule`.
4. Kiểm:
   - Một tài khoản đăng nhập được bằng mật khẩu cũ.
   - Số KPI tháng hiện tại của vài người khớp hệ thống cũ.

## 6. Ghi chú cho người phát triển

`pnpm --filter @ts24-htkh/sheets-migration test:db` chạy công cụ thật trên DB local nên xóa dữ liệu giả của `supabase/seed.sql`. Sau đó `pnpm --filter @ts24-htkh/db test:db` sẽ lỗi tới khi chạy `pnpm supabase db reset` (chỉ local).
