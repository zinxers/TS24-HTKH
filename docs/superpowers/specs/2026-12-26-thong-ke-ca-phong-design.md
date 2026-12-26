# Nút Thống kê cho bảng Cả phòng: thiết kế

Người dùng duyệt 2026-12-26.

## Mục đích

Trưởng phòng điền mục I của bảng Cả phòng (Báo cáo tổng hợp, Nội dung chữ) từ dữ liệu đã lưu của 3 team, không phải mở từng tab team để chép và tính tay.

## Phạm vi

- Có: WR, MR, QR; chỉ phạm vi Cả phòng; chỉ các ô mục I.
- Không: YR (không có Cả phòng), các mục khác (kể cả Repeat Rate ở mục III của WR và mục II của MR), tự lưu, đổi cơ sở dữ liệu, API hay mẫu Excel (ngoại lệ người dùng duyệt 2026-12-26: ô Backlog `B15` của mẫu MR cho xuống dòng, vì `C15:E15` gộp ô làm chữ ghép bị cắt).

## Cách hoạt động

- Mở trang vẫn hiện bản Cả phòng lưu lần cuối. Trưởng phòng sửa tay được trước và sau khi thống kê.
- Nút **Thống kê** nằm cạnh tiêu đề mục I. Bấm thì hỏi xác nhận, tải lại bản đã lưu mới nhất của 3 team, rồi thay các ô mục I trong bảng. Chỉ nút **Lưu** mới ghi.

| Loại | Trung bình | Ghép dòng |
|---|---|---|
| WR | `sla`, `mttr` | `backlog`, `vanDe`, `ceo` |
| MR | `mrSla`, `mrMttr` | `mrBacklog`, `mrXuHuong` |
| QR | `qrSla`, `qrMttr`, `qrRepeat` | `qrXuHuong` |

- **Trung bình:** trung bình cộng, tối đa 2 chữ số lẻ, ghi `98.67%` và `0.21h`. Nhận dấu thập phân `.` và `,`. MTTR ghi bằng phút đổi ra giờ.
- **Team bỏ trống hoặc ghi chữ không đọc được số:** tính trên các team còn lại và báo rõ ô nào thiếu team nào.
- **Ghép dòng:** theo thứ tự team, tên team đứng trước, bỏ team trống. Ô dài: tên team một dòng, nội dung ở các dòng sau. Backlog là ô một dòng nên nối bằng `; `.
- **Cả 3 team trống hoặc không đọc được:** giữ nguyên ô của Cả phòng.
- **Quá 2.000 ký tự:** không tự cắt; Trưởng phòng rút gọn rồi mới lưu được.

## Phương án

1. **Tính trên màn hình bằng hàm thuần trong `@ts24-htkh/shared` (đã chọn):** Trưởng phòng đã tải sẵn chữ của 3 team; không thêm API.
2. Tính ở máy chủ: thêm API mà kết quả như nhau.
3. Thống kê rồi lưu luôn: mất bước Trưởng phòng chỉnh sửa.

## Để người thực hiện quyết định

Câu chữ hộp xác nhận và thông báo, cách trình bày nút theo style có sẵn.
