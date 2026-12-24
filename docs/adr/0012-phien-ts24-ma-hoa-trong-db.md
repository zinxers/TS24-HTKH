# ADR-0012: Phiên TS24 lưu mã hóa trong DB

- Ngày: 2026-12-07
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH

## Bối cảnh
Mốc 11 nối app với TS24 (Odoo 15) để tạo ticket từ ảnh. Mỗi nhân viên dùng đúng tài khoản TS24 của mình (tài khoản Odoo = email đăng nhập web). Odoo cấp `session_id` sau `POST /web/session/authenticate`; app phải giữ `session_id` giữa các request, mà Vercel là serverless nên không giữ được trong bộ nhớ. Hệ thống cũ HTKH-KPI lưu `session_id` dạng thô trong Script Properties. Spec: `docs/superpowers/specs/2026-12-07-moc-11-ket-noi-ts24-design.md`, quy tắc: `docs/specs/ts24.md`.

## Quyết định
- Bảng `ts24_session`, mỗi người một dòng. `session_id` mã hóa **AES-256-GCM** trong cột `session_id_enc`; chỉ server giải mã, không bao giờ trả ra client, không vào log hay `audit_log`.
- Khóa mã hóa là biến môi trường riêng `TS24_SESSION_KEY` (base64 của đúng 32 byte), tách khỏi `SESSION_SECRET`. Lộ một khóa không kéo theo khóa kia.
- Mật khẩu TS24 chỉ đi qua server một lần khi đăng nhập, không lưu, không log.
- **Đổi khóa làm mất mọi phiên**: chạy `delete from ts24_session;`, mọi người đăng nhập TS24 lại. Không giữ khóa cũ để giải mã.
- Phiên mất theo tài khoản bị khóa, xóa hoặc được đặt lại mật khẩu. Lệnh cũ gặp `TS24_AUTH` chỉ xóa phiên nếu đúng phiên nó đã dùng (`deleteIfMatches`), không xóa phiên mới vừa đăng nhập lại.

## Hệ quả
- Thêm 3 biến server `TS24_URL`, `TS24_DB`, `TS24_SESSION_KEY` (xem `docs/runbooks/production.md`); thiếu biến chỉ route TS24 lỗi.
- Phiên sống qua nhiều instance serverless và qua lần deploy; hết hạn do Odoo quyết định (trả `TS24_AUTH`, người dùng đăng nhập lại).
- Lộ riêng DB chưa lộ phiên (cần thêm khóa); lộ cả DB lẫn khóa thì dùng được các phiên còn hiệu lực. Chấp nhận, đổi khóa là cách thu hồi.
- Cập nhật `docs/architecture.md`. `.dependency-cruiser.cjs` không đổi. Nhắc cập nhật Whiteboard.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| API key Odoo cho từng người | Spec v1 đã loại: không có sẵn theo người dùng, vẫn phải đăng nhập bằng mật khẩu |
| Người dùng tự dán `session_id` | Lộ thao tác kỹ thuật cho nhân viên, dễ dán nhầm, `session_id` đi qua clipboard và màn hình |
| Một tài khoản TS24 dùng chung | Ticket mang tên người khác, mất dấu vết người tạo, trái quy tắc "email là tài khoản TS24" |
| Trình duyệt gọi thẳng Odoo (CORS) | `session_id` nằm ở trình duyệt, khó kiểm soát lệnh gọi, phụ thuộc cấu hình CORS của Odoo |
| Lưu `session_id` thô như hệ thống cũ | Lộ DB là lộ phiên của mọi người |
