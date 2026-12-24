# ADR-0018: Để khóa ghi production trong GitHub Environment cho workflow Restore

- Ngày: 2026-12-22
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Liên quan: ADR-0017 (sao lưu, production), ADR-0002 (backup)

## Bối cảnh
`backup.yml` sao lưu DB production hằng ngày, nhưng phục hồi phải gõ tay theo runbook: cần Docker, terminal, mật khẩu
DB, dễ sai lúc sự cố. Người vận hành muốn phục hồi bằng nút trên GitHub, cùng nơi với sao lưu, dùng được cả artifact
còn trên GitHub lẫn file đã tải về máy. ADR-0017 ghi "workflow không ghi DB"; muốn có nút phục hồi thì GitHub phải giữ
một khóa ghi. Repo public: log, ô nhập và artifact của workflow ai cũng xem được.

## Quyết định
- Thêm `.github/workflows/restore.yml`, chỉ chạy bằng tay trên `main`, hai job:
  - `Kiểm tra`: lấy file, nạp thử vào Postgres 17 tạm mang schema hiện tại của production, in bảng so số dòng. Chỉ
    dùng khóa đọc `ts24_backup`.
  - `Phục hồi`: chờ người duyệt, kiểm SHA-256 trùng file đã nạp thử, sao lưu hiện trạng, rồi nạp trong một transaction
    bằng đúng script đã nạp thử (`scripts/restore-db.sh`). Chỉ nạp dữ liệu `public`; schema lấy từ migration.
- Khóa ghi `PROD_RESTORE_DATABASE_URL` (user `postgres`, session pooler 5432) **chỉ** nằm trong Environment
  `production-restore`: có người duyệt, chỉ nhánh `main`. Dùng `postgres` vì cần đặt `session_replication_role` và
  `truncate ... restart identity`.
- File trên máy đưa lên qua release **nháp** `restore-upload` (đánh dấu pre-release để lỡ bấm Publish cũng không chiếm
  `releases/latest` của app desktop). Chỉ nhận file đã mã hóa gpg. Job cần `contents: write` vì GitHub chỉ cho thấy
  release nháp khi có quyền ghi.
- Log không có dữ liệu: `psql` chỉ in mã lỗi, giấu stderr của `pg_restore`, `gpg`; Postgres tạm chạy bằng `docker run`
  vì GitHub in log của `services:`.
- **Không làm `tools/backup-verify`** (kiểm tự động hằng tháng), theo quyết định người dùng 2026-12-22; đã xóa thư mục khung rỗng.

## Hệ quả
- Phục hồi chỉ cần trình duyệt; file hỏng hay không hợp schema thì dừng trước khi đụng production.
- **Rủi ro chính:** ai chiếm được tài khoản GitHub của chủ repo có thể tự duyệt và ghi hoặc xóa dữ liệu. Giảm bằng
  Environment, người duyệt, chỉ `main`, xác thực hai lớp. Nghi lộ thì đổi mật khẩu `postgres` ngay
  (`docs/runbooks/production.md` mục 2).
- Phục hồi làm mất mọi thứ nhập sau lúc sao lưu; tài khoản và mật khẩu cũng quay về lúc đó. Phiên đăng nhập và
  phiên TS24 bị xóa, mọi người đăng nhập lại.
- DB hỏng tới mức không sao lưu hiện trạng được thì workflow dừng: làm theo quy trình tay trong `khoi-phuc-backup.md`.
- Chưa kiểm được trước khi merge: `GITHUB_TOKEN` tải file từ release nháp (kiểm ở lần diễn tập đầu); bước ghi vào
  production thật (diễn tập có Reject không chạy tới).
- Whiteboard: thêm `restore.yml` và Environment `production-restore`.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Lệnh trên máy người vận hành | Không phải lưu khóa ghi, nhưng cần Docker, terminal và mật khẩu DB lúc sự cố |
| Màn hình trong app | DB hỏng thì không đăng nhập được; web phải giữ quyền xóa toàn bộ DB |
| Đưa file lên bằng repo riêng tư | Thêm repo và khóa truy cập có hạn |
| Commit file sao lưu vào repo | Repo public, file nằm mãi trong lịch sử git |
