# Tự nạp chữ kỳ trước cho kỳ đang chạy và kỳ vừa kết thúc: thiết kế

Người dùng duyệt 2026-12-31 (phương án 1). Cùng ngày, sau khi xem giao diện, người dùng mở rộng từ "chỉ kỳ đang chạy" sang cả kỳ vừa kết thúc.

## Mục đích

Quản lý và Trưởng phòng không phải nhập phần "Nội dung chữ" của Báo cáo tổng hợp từ đầu mỗi kỳ. Mở kỳ đang chạy hoặc kỳ vừa kết thúc là có sẵn chữ của kỳ gần nhất để sửa.

## Phạm vi

- Có: WR, MR, QR, YR; mọi phạm vi người dùng đang thấy (Cả phòng, từng team); kỳ đang chạy và kỳ vừa kết thúc (kỳ màn hình mở mặc định).
- Không: các kỳ cũ hơn kỳ vừa kết thúc, tự lưu, lưu chữ đang gõ dở, đổi cơ sở dữ liệu, phân quyền hay mẫu Excel.
- Không được xảy ra: số cũ vào file Excel khi chưa ai bấm Lưu; chữ đã lưu bị chữ kỳ trước đè.

## Cách hoạt động

- **Khi nào nạp:** kỳ đang chạy hoặc kỳ vừa kết thúc, và phạm vi đó chưa lưu lần nào. Đã lưu một lần thì luôn hiện bản đã lưu, kể cả khi có ô trống.
- **Nguồn:** chữ đã lưu của kỳ gần nhất có chữ đứng trước kỳ đang xem, cùng loại, cùng phạm vi, trong danh sách kỳ của màn hình (12 tuần, 6 tháng, 6 quý, 6 năm). Kỳ liền trước trống thì lùi tiếp. Không có kỳ nào thì để trống như hiện nay.
- **Nạp mọi ô**, gồm cả SLA, MTTR, Backlog và các ô "so với tháng trước". Vì đó là số cũ, trên form có dòng báo: "Đang dùng chữ của {nhãn kỳ}. Kiểm tra rồi bấm Lưu."
- **Lưu:** nút Lưu bấm được ngay, không cần sửa ô nào. Lưu xong thì dòng báo mất. Mỗi phạm vi lưu riêng như hiện nay.
- **Xóa ô đã nạp:** ô để trống, không tự hiện lại chữ cũ. Xóa hết rồi Lưu thì ghi nhận là đã lưu trống, lần sau không nạp lại.
- **Chuyển kỳ, tab, trang:** chưa sửa ô nào thì không hỏi. Đã sửa thì hỏi "Bỏ nội dung chưa lưu?" như cũ.
- **Tải file:** chưa Lưu thì hỏi xác nhận như khi có chữ chưa lưu, vì file chỉ dùng chữ đã lưu. Áp dụng cho phạm vi đang mở.
- **Thống kê Cả phòng:** vẫn chỉ tính từ chữ team đã lưu; chữ mới nạp mà chưa lưu coi như trống.
- **Hai người cùng làm:** người lưu sau nhận thông báo xung đột như hiện nay, rồi thấy bản vừa được lưu cùng các ô mình đã sửa.
- **Quyền:** Quản lý chỉ nhận chữ kỳ trước của team mình. Máy chủ không gửi chữ của phạm vi khác.

Giới hạn đã biết: kỳ chưa ai bấm Lưu thì trở về trống khi có thêm một kỳ nữa kết thúc.

## Phương án

1. **Máy chủ gửi kèm chữ kỳ trước, màn hình điền sẵn, bấm Lưu mới ghi (đã chọn):** tự động, số cũ không tự vào báo cáo. Đổi lại mỗi phạm vi phải bấm Lưu một lần.
2. Nút "Tải chữ kỳ trước": ít nhầm số cũ nhất nhưng không tự động.
3. Tự chép và lưu luôn khi sang kỳ (loại): số cũ vào file dù chưa ai kiểm tra; "Sửa lần cuối" ghi sai người.

## Kỹ thuật

- `ReportNoteScope` thêm `previous: { label, fields } | null`, trả cùng `preview` và kết quả lưu. Không thêm API. Chỉ gửi các khóa còn trong `reportFieldsFor`.
- `ReportNoteRepository` thêm một truy vấn: dòng mới nhất có chữ của mỗi phạm vi, trong khoảng kỳ cho trước. Chỉ chạy cho kỳ đang chạy và kỳ vừa kết thúc.
- `ReportService.saveNotes`: chưa có dòng mà chữ gửi lên rỗng thì vẫn tạo dòng, để ghi nhận "đã lưu trống".
- `ReportsScreen`: chữ nền của form là bản đã lưu, hoặc `previous` khi chưa lưu. So sánh "đã sửa" và gộp nháp theo chữ nền này, kể cả khi Thống kê.
- Cập nhật `docs/specs/bao-cao-wr-mr-qr.md`.

## Kiểm tra

- Service: kỳ đang chạy, kỳ vừa kết thúc và kỳ cũ hơn; đã lưu và chưa lưu; lùi qua kỳ trống; Quản lý không nhận chữ team khác hay Cả phòng; Nhân viên bị chặn; lưu trống.
- DB: truy vấn chọn đúng dòng theo loại, phạm vi, khoảng kỳ.
- Màn hình: điền sẵn và dòng báo; lưu khi không sửa; xóa ô; chuyển tab không hỏi khi chưa sửa; hỏi khi tải file.
- Người dùng xem web desktop, 375px và app Tauri trước khi merge.

## Để người thực hiện quyết định

Vị trí và style dòng báo (theo style có sẵn), câu chữ hộp xác nhận tải file.
