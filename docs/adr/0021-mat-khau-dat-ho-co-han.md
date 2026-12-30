# ADR-0021: Mật khẩu đặt hộ có hạn 30 ngày

- Ngày: 2026-12-30
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Bổ sung: ADR-0019

## Bối cảnh
Theo ADR-0019, mật khẩu do người khác đặt phải được chủ tài khoản đổi ở lần đăng nhập đầu, nhưng nếu chưa ai đổi thì nó dùng được mãi, kể cả khi người đặt đã thôi quyền.

## Quyết định
- Mật khẩu đặt hộ mà chủ tài khoản chưa đổi hết hạn sau **30 ngày** (`TEMP_PASSWORD_DAYS`).
- Bảng `app_user` thêm cột `password_set_at timestamptz`: ghi thời điểm khi người khác đặt mật khẩu, về trống khi chủ tài khoản tự đổi. Tài khoản đang có cờ phải đổi lúc chạy migration được tính đủ 30 ngày từ lúc đó.
- `AuthService` kiểm hạn ở hai chỗ: `login` và `changePassword`. Phiên còn cờ phải đổi chỉ gọi được route đổi mật khẩu nên không cần chỗ thứ ba. Quá hạn lúc đang đổi thì mọi phiên của tài khoản bị xóa, người dùng về trang đăng nhập.
- Báo "Mật khẩu tạm đã hết hạn. Nhờ Quản lý hoặc Trưởng phòng đặt lại." chỉ sau khi mật khẩu nhập đúng; nhập sai vẫn nhận câu chung.
- Cột trống thì coi như chưa hết hạn. Tài khoản không có cờ phải đổi không bị ảnh hưởng.

## Hệ quả
- Người đặt đã thôi quyền thì mật khẩu họ đặt còn dùng được tối đa 30 ngày.
- Quá hạn thì đặt lại ở `/accounts`, hạn tính lại từ đầu. Trưởng phòng quá hạn thì dùng CLI `tools/set-password`.
- Migration chỉ thêm cột, bản web cũ vẫn chạy; phải chạy trước khi push vì code mới đọc cột này. Bản web cũ không ghi cột: mật khẩu đặt trong lúc chờ deploy giữ giá trị trống hoặc thời điểm cũ, cần bù sau khi deploy. Quay lại bản cũ: revert code, để nguyên cột; khi deploy lại bản mới thì đặt `password_set_at = now()` cho mọi tài khoản còn cờ.
- Không đổi lớp, phụ thuộc: `docs/architecture.md`, `.dependency-cruiser.cjs`, Whiteboard giữ nguyên.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Thu hồi ngay khi người đặt thôi quyền | Phải lưu và theo dõi ai đặt mật khẩu cho ai |
