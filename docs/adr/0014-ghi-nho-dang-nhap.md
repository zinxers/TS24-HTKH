# ADR-0014: Ghi nhớ đăng nhập trên máy này

- Ngày: 2026-12-16
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Sửa: ADR-0008 (mục Cookie, hệ quả "Cookie không `Max-Age`" và "Không giới hạn tổng thời gian sống của phiên")

## Bối cảnh
Theo ADR-0008, cookie phiên không có `Max-Age`: đóng trình duyệt hoặc app desktop là mất phiên, mở lại phải gõ mật khẩu. Người dùng muốn đỡ phải đăng nhập lại nhưng không lưu mật khẩu. Spec: `docs/superpowers/specs/2026-12-16-ghi-nho-dang-nhap-design.md`.

## Quyết định
- Màn đăng nhập có ô tick "Ghi nhớ đăng nhập trên máy này". `POST /auth/login` nhận `remember` (mặc định `false`).
- Bảng `user_session` thêm cột `remember boolean not null default false`.
- **Không tick**: giữ nguyên ADR-0008 (cookie không `Max-Age`, hết sau 6 giờ không dùng, không có hạn tối đa).
- **Có tick**: cookie thêm `Max-Age=2592000` (30 ngày, đặt một lần lúc đăng nhập); phiên DB hết sau 7 ngày không dùng và không quá `created_at + 30 ngày`. Gia hạn trượt vẫn tối đa mỗi 5 phút một lần ghi DB và không ghi khi đã chạm hạn tối đa.
- Thời hạn là hằng trong `auth.service.ts` (`REMEMBER_IDLE_SECONDS`, `REMEMBER_MAX_SECONDS`), không cấu hình.
- Ô tick nhớ lựa chọn lần trước bằng localStorage (`ts24-htkh:login-remember`, chỉ `'1'`/`'0'`). Không lưu mật khẩu hay email.

## Hệ quả
- Đăng xuất, khóa tài khoản, đặt lại mật khẩu, đổi vai trò/team vẫn cắt phiên ngay vì phiên ở DB. Không đổi.
- Máy dùng chung: người sau vào thẳng tài khoản người trước tới 30 ngày nếu người trước tick và không đăng xuất. Giảm bằng dòng nhắc dưới ô tick; chấp nhận.
- Cookie lộ dùng được lâu hơn (tối đa 30 ngày). Giữ `HttpOnly`, `Secure`, `SameSite=Lax`, DB chỉ lưu HMAC token.
- App desktop không sửa: WebView2 giữ cookie có `Max-Age` trong thư mục dữ liệu app.
- Cookie (30 ngày) có thể sống lâu hơn phiên DB (7 ngày không dùng): request trả 401 như khi phiên hết hạn hiện nay.
- Migration thêm cột có default: dòng cũ là `false`, bản web cũ vẫn chạy trong lúc deploy. RLS và quyền `ts24_app` không đổi.
- Không đổi lớp, phụ thuộc: `docs/architecture.md`, `.dependency-cruiser.cjs`, Whiteboard giữ nguyên.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Lưu `idle_seconds`, `absolute_expires_at` trong từng phiên | Thêm hai cột cho tính linh hoạt chưa ai cần |
| Chỉ đặt `Max-Age` cho cookie | Phiên DB vẫn hết sau 6 giờ; client sửa cookie được |
| Bật lưu mật khẩu WebView2 | Chỉ desktop, cần gọi API WebView2 từ Rust; vẫn là lưu mật khẩu |
| Tự lưu mật khẩu ở localStorage | JS đọc được, lộ khi bị XSS hoặc máy dùng chung |
| 30 ngày cố định không tính thời gian không dùng | Máy bỏ không nhiều tuần vẫn vào thẳng được |
| Ô tick luôn tick sẵn | Dễ quên bỏ tick trên máy người khác |
