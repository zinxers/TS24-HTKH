# Tải đánh giá tháng trước: thiết kế

Người dùng duyệt 2026-12-28. Bổ sung cho `docs/specs/danh-gia-nhan-vien.md`.

## Mục đích

Quản lý và Trưởng phòng điền nhanh bảng đang chấm bằng đánh giá của tháng liền trước (n-1), rồi chỉ sửa chỗ thay đổi. Lý do "đỡ gõ lại" là cách hiểu của người viết, người dùng không phản đối.

## Quy tắc

- Nút **Tải ĐG tháng trước** nằm trong hàng nút của trang Đánh giá nhân viên, trước nút Lưu.
- **Phạm vi:** Quản lý tải cho team mình khi chưa gửi. Trưởng phòng tải cho mọi team chưa gửi; team đã gửi giữ nguyên. Tháng đã duyệt, hoặc mọi team có người đều đã gửi, thì ẩn nút.
- **Chép theo từng người:** điểm, Loại C, phần công việc. Dòng Trưởng phòng chỉ chép phần công việc. Không chép dấu "Không đánh giá tháng này"; dấu của tháng đang chấm giữ nguyên.
- **Ô không có dữ liệu tháng trước** (điểm trống, công việc trống) giữ nguyên giá trị đang có. Loại C và phần công việc chỉ chép khi người đó có điểm tháng trước, vì người chưa được chấm thì phần công việc của tháng trước chỉ là chữ app điền sẵn từ tháng xa hơn.
- **Cảnh báo:** khi trong phạm vi có dòng đã lưu hoặc ô đang gõ chưa lưu thì hỏi "Thay bằng đánh giá tháng MM/YYYY?", nút **Tải và thay**. Phần công việc app tự điền sẵn không tính là đã nhập. Bảng còn mới thì điền ngay, không hỏi.
- **Chỉ điền trên màn hình:** không ghi hệ thống tới khi bấm **Lưu**. Rời trang khi chưa lưu vẫn được hỏi như hiện nay.
- **Báo kết quả:** nêu tên người trong phạm vi không có điểm tháng trước (người mới, vừa chuyển team), trừ người đang đánh dấu không đánh giá. Không ai trong phạm vi có điểm thì báo "Tháng MM/YYYY chưa có đánh giá cho người nào trong bảng.", không hỏi và không đổi ô nào.
- Chỉ lấy đúng tháng n-1, không lùi xa hơn. Nguồn là bảng tháng trước mà người bấm đang được xem: Quản lý thấy bản đã duyệt nếu có, Trưởng phòng thấy bản đang làm.

## Không làm

- Không đổi database, API hay phân quyền.
- Không có lựa chọn "chỉ điền ô trống", không chọn tháng nguồn, không tải riêng từng người.

## Phương án

1. **Điền trên màn hình từ bảng tháng trước (đã chọn):** dùng quyền xem sẵn có, người chấm xem lại trước khi lưu. Người đã chuyển team thì Quản lý mới không thấy điểm cũ, phải tự nhập.
2. **Máy chủ chép thẳng vào database:** ghi trước khi người chấm kịp xem, mất tính tạm; thêm API, quyền và nhật ký.

## Để người thực hiện quyết định

Cách chia hàm, kiểu hiển thị thông báo kết quả theo mẫu có sẵn. Kiểm giao diện ở web desktop, 375px và app Tauri; người dùng duyệt ảnh trước khi xong.
