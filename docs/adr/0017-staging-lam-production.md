# ADR-0017: Dùng môi trường staging làm production, chuyển hẳn khỏi HTKH-KPI

- Ngày: 2026-12-17
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Liên quan: ADR-0002 (backup), ADR-0005 (lộ trình chuyển hẳn), ADR-0016
- Bổ sung bởi: ADR-0018 (workflow Restore được ghi DB khi có người duyệt; không làm `backup-verify`)

## Bối cảnh
Mốc 15 đã chép dữ liệu thật vào DB "staging" (Supabase `ts24-htkh-staging`, ref `uakaccibucgboyhbzyzt`, gói free;
Vercel `ts24-htkh`). Hệ thống cũ HTKH-KPI dừng 2026-12-17, cả phòng dùng TS24-HTKH; app desktop đã trỏ
`https://ts24-htkh.vercel.app`. Môi trường "staging" thực chất đã là production nhưng chưa có sao lưu: gói free
không có bản sao lưu tải về. Repo `zinxers/TS24-HTKH` public, nên artifact GitHub Actions ai có tài khoản GitHub
cũng tải được. DB: Postgres 17.12, 39 MB.

## Quyết định
- Nâng tại chỗ môi trường hiện có thành **production**; không dựng project mới, không đổi tên project, URL, biến môi
  trường. Runbook đổi thành `docs/runbooks/production.md`.
- Chuyển hẳn 2026-12-17. Bước "chạy song song trọn 1 kỳ" của ADR-0005 bỏ qua theo quyết định người dùng. Repo cũ và
  Sheet giữ chỉ đọc ít nhất 1 kỳ (tới hết 2027-01-15).
- Không dựng `deploy.yml`: Vercel tự deploy `main`; migration chạy tay theo runbook. Tag mốc `v*` không kích hoạt
  workflow nào. Đánh dấu chuyển hẳn bằng tag `v1.0.0`.
- Vercel Preview của PR **dùng chung DB production**. Giảm rủi ro: migration expand → contract (thêm trước khi push,
  bỏ sau khi merge); không thử thao tác ghi trên Preview; thử ghi thì dùng local.
- Sao lưu: `.github/workflows/backup.yml` chạy `scripts/backup-db.sh` 02:00 giờ Việt Nam hằng ngày và khi bấm tay.
  `pg_dump` bản 17 (khớp server) schema `public` + `supabase_migrations` qua session pooler (cổng 5432; runner có thể
  không có IPv6; transaction pooler không dùng được cho `pg_dump`), role riêng `ts24_backup` (`pg_read_all_data` +
  `bypassrls`, không ghi được; người vận hành tự tạo, không nằm trong migration). Dump mã hóa gpg AES256 bằng mật khẩu
  ở GitHub Secrets trước khi thành artifact; artifact giữ 30 ngày. Khôi phục: `docs/runbooks/khoi-phuc-backup.md`
  (đã thử trên local, khớp số dòng và md5).

## Hệ quả
- Có bản sao lưu ngoài Supabase, khôi phục được; workflow không ghi DB.
- Mật khẩu gpg phải giữ thêm ngoài GitHub (GitHub không cho đọc lại secret): mất là mất mọi bản sao lưu. Lộ cả hai
  secret (`PROD_BACKUP_DATABASE_URL`, `BACKUP_GPG_PASSPHRASE`) thì lộ dữ liệu: rủi ro người dùng đã chấp nhận thay vì
  khóa công khai.
- Không sao lưu file Storage (`avatars`): mất thì người dùng đặt lại ảnh.
- GitHub tắt `schedule` sau 60 ngày repo không có commit: job `keepalive` trong `backup.yml` bật lại mỗi đêm (GitHub không cam kết cách này), runbook ghi cách bật lại bằng tay.
- Gói free tạm dừng project khi lâu không hoạt động; bị dừng thì cả app lẫn sao lưu lỗi (runbook production mục 6).
- Nợ: lớp sao lưu 2–3 của ADR-0002 (lưu nơi khác, giữ 4 tuần/12 tháng) và `tools/backup-verify` (kiểm tự động hằng
  tháng) chưa làm; tạm thay bằng thử khôi phục tay mỗi tháng.
- Whiteboard: thêm `backup.yml`, đổi Staging thành Production, ghi Preview dùng chung DB.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Dựng project Supabase/Vercel production mới, chép dữ liệu sang | Thêm một lần chép dữ liệu thật, đổi URL app desktop, gấp đôi chi phí vận hành; không được gì thêm khi chỉ có một môi trường dùng thật |
| `age` khóa công khai cho bản sao lưu | Người dùng chọn gpg mật khẩu cho đơn giản (một secret, không quản lý cặp khóa) |
| `pg_dump` bằng role `postgres` | Lộ secret là lộ toàn quyền DB; role riêng chỉ đọc giới hạn thiệt hại |
| Gói Supabase trả phí (có sao lưu) | Chưa cần chi phí; có thể đổi sau mà không ảnh hưởng thiết kế |
