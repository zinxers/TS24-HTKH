# Báo cáo năm (YR): thiết kế

Trạng thái: người dùng đã duyệt 2026-12-25. Mẫu gốc: `YR-TEC-2025.xlsx` (báo cáo năm 2025 của phòng, không commit).

## Mục đích

Đầu tháng 1 hằng năm phòng HTKH nộp báo cáo năm. Trước đây số liệu gom tay từ 3 team, dễ sai (file 2025 ghi Hoàn thành của một team gấp đôi tổng tiếp nhận: 196.836 so với 98.418). Trang Báo cáo tổng hợp thêm nút **Năm (YR)**: hệ thống tự cộng số liệu như báo cáo tuần và xuất Excel theo mẫu năm.

## Trong phạm vi

- Nút Năm (YR), chọn kỳ năm, bảng số liệu, nội dung chữ, tải file xlsx.
- File mẫu `templates/report-YR.xlsx` làm từ file 2025.

## Ngoài phạm vi

- Form nhập số trước 16/11/2026: người dùng sửa tay trong Excel một lần cho năm 2026.
- Chốt số cuối năm; so sánh với năm trước; biểu đồ.
- Tự điền Đang xử lý, Tồn đọng (báo cáo tuần cũng để trống).

## Phương án

| Phương án | Ưu | Nhược |
|---|---|---|
| **Cộng trực tiếp từ KPI mỗi lần mở (người dùng chọn)** | Tự động, xem được lũy kế, luôn khớp WR/MR/QR | Số kỳ cũ đổi nếu KPI bị xóa; đếm nhiều dòng hơn |
| Chốt số cuối năm vào bảng riêng | Số đã nộp không đổi | Thêm bước tay, có thể lệch báo cáo quý |

YR là loại thứ tư của `ReportType`, dùng lại toàn bộ luồng WR/MR/QR (`ReportService`, `report_note`, API `/reports/{type}`, `fillReport`). Không thêm package, route hay bảng.

## Kỳ năm

- Năm N = 16/12 năm N-1 → hết 15/12 năm N, bằng đúng 4 quý TS24. Đề xuất của Claude, người dùng đã duyệt.
- Hàm `yearPeriod(d, offset)` trong `packages/shared/src/period.ts`. Nhãn ô `A6`: `Năm 2026`.
- Danh sách kỳ: mới nhất trước, tối đa 6 năm, không có năm trước 2026 vì hệ thống không có số liệu. Mặc định chọn năm gần nhất đã kết thúc, như các loại khác.
- Năm 2026 chỉ có số liệu từ 16/11/2026. Màn hình hiện ghi chú: "Hệ thống chỉ có số liệu từ 16/11/2026. Số năm 2026 chưa đủ, cần bổ sung trong file Excel." Từ năm 2027 không còn ghi chú.

## Số liệu

Công thức giống hệt WR (dùng lại `WR_LINES`), theo 3 team ở cột C, D, E:

| Dòng trong mẫu năm | Số liệu |
|---|---|
| 12 Tổng đài (ĐT) | nhóm `PI / PO` |
| 13 Chat | nhóm `Chat` |
| 14 Email | nhóm `Email` |
| 15 Lỗi hệ thống | phân loại `Lỗi hệ thống, lỗi tích hợp` |
| 16 Cấu hình phần mềm | phân loại cùng tên |
| 17 Hỗ trợ sử dụng | phân loại cùng tên |
| 18 Hoàn thành | 12 + 13 + 14 |
| 19 Đang xử lý, 20 Tồn đọng | để trống |

- Bảng trên màn hình giữ thứ tự dòng như WR. "Tổng ticket" trên màn hình = max(tổng tiếp nhận, tổng phân loại) như WR. Mẫu năm không có ô tổng nên file không ghi ô này; `ReportLayout.total` thành tùy chọn và `reportCells` không còn là nơi duy nhất giữ tổng.
- Ô chung như WR: `B5` ngày gửi, `D45` chữ ký `TP.` hoặc `PP.` theo người xuất.

## Nội dung chữ

Mẫu năm chỉ có chữ theo team, không có phần tóm tắt Cả phòng.

| Khóa | Mục | Nhãn | Ô |
|---|---|---|---|
| `yrThoiGian` | II | Thời gian xử lý trung bình | dòng 26, cột team |
| `yrDungHan` | II | Tỷ lệ xử lý đúng hạn | dòng 27, cột team |
| `yrTaiPhat` | II | Tỷ lệ yêu cầu tái phát | dòng 28, cột team |
| `yrCaiTien` | III | Đánh giá và đề xuất cải tiến | `C33`-`C35`, mỗi team một dòng |
| `yrKeHoach` | IV | Kế hoạch năm tới | `C39`-`C41`, mỗi team một dòng |

- Ở YR, Trưởng phòng thấy 3 tab team, không có tab Cả phòng; mặc định chọn team đầu tiên. Đổi về WR/MR/QR thì tab Cả phòng có lại.
- Giới hạn 2.000 ký tự mỗi ô, khóa lạc quan, audit, quyền: giữ nguyên quy tắc hiện có. Đoạn dài nhất của file 2025 là 704 ký tự.

## File mẫu `templates/report-YR.xlsx`

Làm từ file 2025, giữ logo, khung, font, khổ in của sheet `BM-ANH-10.1`:

- Đổi tên team ở `C11:E11`, `C25:E25`, `A33:A35`, `A39:A41` thành: `Thuế, Kế toán và Hệ thống quản lý`; `Bảo hiểm xã hội và Quản lý nhân sự`; `Hóa đơn điện tử, Hải quan và Chuyển đổi số` (người dùng yêu cầu).
- Xóa trống số liệu và chữ của năm 2025.
- Sửa `V. Kế hoạch năm tới` thành `IV. Kế hoạch năm tới` vì mẫu nhảy từ III sang V.
- Bỏ 4 sheet ẩn năm 2019 cùng biểu đồ, chữ dùng chung có tên nhân viên, `calcChain`, đường dẫn `absPath`.
- Hạ chiều cao dòng 33-35, 39-41 về 49,15 pt; dòng tự giãn theo chữ khi xuất.
- Giữ nguyên khung thông tin biểu mẫu `D1:E4`, gồm số hiệu `797/2024/QTBC-TS24`, trừ ngày ban hành `E3`: sửa `19.22.2024` thành `19.12.2024` (người dùng cho giá trị đúng).
- Tên file xuất: `YR-TEC-yyMMdd.xlsx`.

## Quyền

Không đổi: Trưởng phòng xem 3 team; Quản lý chỉ team mình; Nhân viên 403.

## Dữ liệu

Migration nới ràng buộc `report_type` của `report_note` để nhận thêm `'YR'`. Tương thích với code đang chạy, nên chạy trên production trước khi push nhánh (`docs/runbooks/production.md`), sau khi người dùng đồng ý.

## Kiểm tra

- Test: kỳ năm (ranh giới 15/12 và 16/12, bằng 4 quý cộng lại, không có năm trước 2026), ô YR, quyền 3 vai trò, tab team, ghi chú năm 2026, mẫu không còn sheet ẩn hay tên nhân viên.
- DB: lưu và đọc chữ loại `YR`.
- Tốc độ: đo truy vấn với khoảng 300.000 dòng giả trên DB local. Quá 2 giây thì báo người dùng trước khi tối ưu.
- Mở file xuất bằng Excel; chụp web desktop, web 375px và app Tauri để người dùng duyệt.

## Để người thực hiện quyết định

Cách tách tổng khỏi ô, cách khai báo dòng YR trong `layout.ts`, thứ tự task. Cập nhật kèm: `docs/specs/bao-cao-wr-mr-qr.md`, `docs/specs/ky-ts24.md`, `docs/architecture.md`, dòng Kỳ TS24 và WR/MR/QR trong `CLAUDE.md`, mô tả trang Báo cáo.
