# ADR-0019: Bắt đổi mật khẩu do người khác đặt

- Ngày: 2026-12-24
- Trạng thái: Đã chấp nhận. Bổ sung bởi ADR-0021 (hạn 30 ngày)
- Người quyết định: Trưởng phòng HTKH
- Sửa: ADR-0008 (mục Mật khẩu ban đầu; phương án "Mật khẩu tạm + bắt đổi" nay được chọn)

## Bối cảnh
Theo ADR-0008, mật khẩu do Trưởng phòng, Quản lý hoặc người vận hành đặt và chủ tài khoản không tự đổi được. Mật khẩu cần là của riêng chủ tài khoản.

## Quyết định
- Bảng `app_user` thêm cột `must_change_password boolean not null default false`. Tài khoản đang có là `false`: không ai bị bắt đổi; quy tắc chỉ áp dụng cho mật khẩu đặt từ sau khi deploy.
- Bật cờ mỗi khi người khác đặt mật khẩu: tạo tài khoản, đặt mật khẩu ở `/accounts`, CLI `tools/set-password`. Tắt cờ khi chủ tài khoản tự đổi.
- **Chốt duy nhất** ở `AuthService.authenticate`: cờ còn bật thì mọi route có xác thực, gồm TS24, trả 403 mã `PASSWORD_CHANGE_REQUIRED`. Chỉ route đổi mật khẩu truyền `allowPasswordChange`.
- `PUT /api/v1/me/password`: mọi vai trò, chỉ cho chính mình, phải nhập đúng mật khẩu hiện tại. Nhập sai đếm chung với đăng nhập sai (10 lần thì chặn 15 phút). Đổi xong, phiên đang dùng ở lại, các phiên khác bị đăng xuất; phiên TS24 giữ nguyên. Ghi `audit_log` hành động `profile.change_password`, không có mật khẩu.
- Tài khoản còn cờ không được nâng lên Quản lý hay nhận bàn giao Trưởng phòng.
- Giao diện: `AppShell` nhận mã lỗi từ `/auth/me` thì hiện hộp đổi mật khẩu thay cho nội dung; bấm Hủy là đăng xuất. `CurrentUser` không thêm trường.

## Hệ quả
- Trưởng phòng tự đổi mật khẩu được trên giao diện; CLI chỉ còn cho trường hợp quên mật khẩu hoặc chưa ai đăng nhập được. Đặt bằng CLI xong vẫn phải đổi ở lần đăng nhập đầu.
- Mật khẩu đặt hộ dùng được cho tới khi có người đổi nó. Chủ tài khoản không đăng nhập được bằng mật khẩu vừa nhận thì báo ngay để đặt lại.
- Migration thêm cột có default, bản web cũ vẫn chạy; phải chạy trước khi push vì code mới đọc cột này. Quay lại bản cũ: revert code, để nguyên cột.
- Không đổi lớp, phụ thuộc: `docs/architecture.md`, `.dependency-cruiser.cjs`, Whiteboard giữ nguyên.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Chỉ thêm chức năng tự đổi, không bắt buộc | Mật khẩu đặt hộ có thể được dùng mãi |
| Bắt mọi tài khoản đang có đổi ngay | Làm gián đoạn cả phòng; nhắc mọi người tự đổi là đủ |
| Kiểm cờ ở từng route hoặc chỉ ở giao diện | Dễ sót route mới; giao diện không phải nơi giữ luật |
| Gửi liên kết đặt mật khẩu qua email | Cần dịch vụ gửi email, thêm hạ tầng |
