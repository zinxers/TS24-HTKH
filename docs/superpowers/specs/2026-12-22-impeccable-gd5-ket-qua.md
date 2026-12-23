# Impeccable GĐ 5: kết quả chấm lại

Ngày đo: 2026-12-22, `main` tại `13dd156`. Điểm gốc: `2026-12-22-impeccable-gd1-ket-qua.md`. Chỉ đo, chưa sửa mã.

## 1. Điểm

| Đối tượng | GĐ 1 | Lần này | Mục tiêu | Đạt |
|---|---|---|---|---|
| `audit apps/web` | 13/20 | **14/20** | ≥ 14 | có |
| `/kpi` | 24/40 | **29/40** | ≥ 28 | có |
| `/ts24/ticket` | 23/40 | **29/40** | ≥ 28 | có |
| `/schedule` | 24/40 | **28/40** | ≥ 28 | có, vừa đủ |
| `/team` | 24/40 | **27/40** | ≥ 28 | **chưa** |
| Lỗi P0 / P1 | 0 / 11 | **0 / 8** | 0 / 0 | **chưa** |

Audit theo mặt: tiếp cận 2, hiệu năng 3, theme 3, responsive 3, nhất quán 3. Điểm `critique` là đánh giá của mô hình, chấm lại có thể lệch vài điểm.

Điểm Nielsen (1 đến 10): `/kpi` 3 3 3 3 3 3 3 3 3 2; `/ts24/ticket` 3 3 3 3 3 3 2 3 3 3; `/schedule` 3 3 3 3 3 3 3 2 3 2; `/team` 3 3 3 3 2 3 2 3 2 3.

## 2. P1 (8 mục)

Bốn mục đầu đã đối chiếu với mã; P5–P8 là số đo điểm ảnh của agent đo kỹ thuật.

| ID | Màn hình | Vấn đề |
|---|---|---|
| P1 | `/ts24/ticket` | Tổng kết và chip lọc ở đầu trang, bảng ở cuối, giữa là form. Ở 1440 xong lô không thấy kết quả từng dòng, bấm chip lọc không thấy gì đổi |
| P2 | `/schedule` | Sửa ô làm hiện cảnh báo đầu tiên và nút "Bỏ thay đổi" thì bảng nhảy xuống 137–170px, ô định bấm tiếp trôi khỏi con trỏ |
| P3 | `/team` | API lỗi thì một sự cố hiện hai khối "Lỗi hệ thống", mỗi khối một nút "Thử lại" |
| P4 | `/team`, `/kpi/mine`, `/reports` | Chọn "Từ ngày" sau "Đến ngày" vẫn gọi API; lỗi hiện xa ô nhập, kèm "Thử lại" vô ích |
| P5 | Khung app, nền sáng | Chữ trên dock khi nằm đè panel 2.7–3.3:1 (cần 4.5); icon rail 375 thấp nhất 2.92 (cần 3) |
| P6 | Menu, bảng lệnh, ô chọn Odoo | Mục đang focus hoặc chọn chỉ khác mục kế 1.03–1.05:1 (nền sáng), người dùng bàn phím không biết đang ở đâu |
| P7 | `/team`, `/schedule`, `/kpi` 375 | Chữ link xanh nằm thẳng trên panel sáng 3.4–3.7:1: "Xem bảng số", "Bỏ thay đổi", "Xóa toàn bộ nháp" |
| P8 | `/kpi` | Ô đang lỗi mất dấu focus, còn 1.74:1, đúng lúc app đưa con trỏ tới ô sai |

## 3. P2, P3 đưa vào plan

- `/kpi`: ô Ticket không gợi ý định dạng; Upload chậm không có chữ báo; Enter và Shift+Enter không được nhắc; dán xong không báo hết dòng thiếu; lỗi gửi hiện ở đầu trang, ngoài khung nhìn; nút "Gửi 0 dòng"; lỗi ô không nối `aria-describedby`.
- `/ts24/ticket`: "21 hợp lệ" gồm cả dòng trùng; nút "Tạo 0 ticket" không nói lý do; hộp Dừng dùng nút "Hủy" cho nghĩa chạy tiếp; quy cách cột cách xa ô tải file; kết quả đọc file không có `role="status"`.
- `/schedule`: có bản nháp nhưng xem Bản công bố thì ghi "Tháng này chưa có lịch"; lưu và công bố xong không thông báo cho trình đọc màn hình; lý do lựa chọn bị khóa ở hộp Tính lại quá mờ (2.48:1).
- `/team`: Nhân viên vẫn thấy bộ chọn kỳ; kỳ trống vẫn hiện bảng toàn số 0; không nhắc là bấm được tiêu đề cột; chi tiết người mở ngoài khung nhìn.
- Chung: chữ gợi ý và dấu `*` ở TS24, chữ phụ trang đăng nhập, lời chào khi mở menu, ô trong hộp nhập nhóm chưa đủ tương phản; `th` thiếu `scope`; AppBar đẩy trang khi tải ở 375 (CLS 0.142, bản dev).

## 4. Không làm ở GĐ 5

| Mục | Lý do |
|---|---|
| Thanh Gửi dính đáy ở `/kpi` | Đã dựng thử: dòng bảng lòi ra dưới thanh, dễ che ô đang gõ |
| Tải lại trang vẫn chạy tiếp được dòng chưa gửi (`/ts24/ticket`) | Tính năng mới, liên quan việc tạo ticket thật |
| Tổng hợp "ai chưa gửi" toàn phòng, nút "Chép tên" (`/team`) | Tính năng mới, cần API mới |
| Thẻ theo dõi lên trên bộ chọn kỳ (`/team`) | Vị trí hiện tại người dùng đã duyệt ở GĐ 3 |
| Nút Lưu dính đáy ở `/schedule` 375, Ctrl+S, hoàn tác từng ô | Tính năng mới; sửa lịch chủ yếu trên máy tính |
| Nút "Tạo lịch" ở tháng trước tháng đầu | Server đã chặn, có câu báo lỗi |
| Hoàn tác khi xóa dòng KPI | Trái quy tắc `ConfirmDialog` |

## 5. Cách đo và giới hạn

- Web local bản dev, DB seed (10 người), Chromium headless. Bốn agent chấm thiết kế độc lập, một agent đo kỹ thuật; hai nhóm không thấy kết quả của nhau và không đọc điểm GĐ 1.
- TS24 là giả lập; không lệnh nào tới TS24 thật, Preview hay production. Không ghi KPI hay lịch.
- **Chưa kiểm:** app Tauri, điện thoại thật, trình đọc màn hình, trạng thái lỗi và chậm của `/ts24/ticket`, lịch đã công bố với vai Nhân viên (seed không có).

## 6. Sau khi sửa (2026-12-23, nhánh `fix/ui-polish`)

Chấm bởi năm agent mới, không đọc điểm cũ; tổng đã cộng lại từ điểm thành phần. Chấm trước lượt sửa cuối, không chấm thêm lần nữa sau đó.

| Đối tượng | Trước | Sau | Mục tiêu | Điểm thành phần |
|---|---|---|---|---|
| `audit apps/web` | 14/20 | **15/20** | ≥ 14 | 3 3 3 3 3 |
| `/kpi` | 29/40 | **28/40** | ≥ 28, vừa đủ | 3 3 3 3 3 3 3 3 2 2 |
| `/ts24/ticket` | 29/40 | **30/40** | ≥ 28 | 3 3 3 3 4 3 2 3 3 3 |
| `/schedule` | 28/40 | **29/40** | ≥ 28 | 3 3 3 3 3 3 3 3 3 2 |
| `/team` | 27/40 | **30/40** | ≥ 28 | 3 3 3 3 3 3 3 3 3 3 |
| P0 / P1 | 0 / 8 | **0 / 2**, cả 2 đã sửa | 0 / 0 | |

Hai P1 mới tìm thấy, sửa bằng test trước và đo lại trên trang:

- Tổng quan phòng ở 375px: bảng "Theo team" chỉ thấy cột Team. Nay tên xuống dòng, thấy trọn Ticket và Kỳ trước; các cột sau vẫn vuốt ngang.
- Link "Sửa template" 3.4–3.7:1 → ≥ 9.7:1.

Review cả nhánh: 0 Critical, 1 Important (màn Ảnh: câu "Chưa đóng được ticket" ở ngoài khung nhìn sau khi xong lô), đã sửa. Sửa thêm: chip "ô sửa chưa lưu" bị mất khi xem Bản công bố; huy hiệu số trên dock 3.8 → ≥ 8.1:1 ở 1440.

| Số đo | Trước | Sau |
|---|---|---|
| Đầu bảng lịch dịch khi sửa ô | 137–170px | 0px (1440, 1024, 375, app Tauri) |
| CLS 375px, bản production local, API người dùng chậm 500ms: `/kpi`, `/team`, `/ts24/ticket` | 0.142 | 0 |
| Như trên: `/`, `/schedule`, `/accounts` | 0.060 | 0 |
| Chữ trên dock, nền sáng | 2.8 | ≥ 4.9 |

Lỗi nhỏ đã sửa sau đó theo yêu cầu người dùng: mở danh sách cảnh báo rồi sửa ô thì bảng không dịch (0px ở 1440, 1024, 375); hai API `/team` lỗi khác nhau thì khối chung nêu cả hai câu; menu tài khoản và giao diện không tự đóng khi ô nhập tự cuộn (`usePopover.ts`); thêm test focus cho ca gửi KPI lượt 1 đạt, lượt 2 lỗi.

P2 đã sửa (2026-12-23), đo lại trên trang:

- `/kpi`: câu lỗi gửi nói nháp còn, nguyên nhân và gửi lại không bị tính hai lần; ô chọn trống báo "Chưa chọn…"; Ctrl+Enter ở ô bất kỳ mở hộp Gửi.
- Ba màn lô TS24: nút Tạo bị khóa thì nêu lý do ngay cạnh (`batchBlocked`).
- `/team`: đổi kỳ khi mạng chậm thì số kỳ cũ thành khối xám, trang không dịch (0px).
- Khung app: nút "Bỏ qua tới nội dung" ở lần Tab đầu; khung chờ quá 2 giây hiện "Mạng chậm, vẫn đang tải…".

P2 đổi bố cục hoặc thêm nút, người dùng duyệt sáu mẫu (`gd5-shots/p2-mau`) ngày 2026-12-23, đã làm và đo lại trên trang (`gd5-shots/p2-sau`):

- `/schedule` 1440: cả tháng 4 tuần vừa khung (1121/1121px), chữ trong ô rút gọn, trình đọc vẫn đọc chữ đủ; trạng thái là chấm kèm chữ cạnh tháng, tách khỏi "Đang xem". 1280 và 1920 cũng không cuộn ngang.
- `/schedule` 375: bốn việc ít dùng gom vào "Thêm"; đầu bảng 671 → 575px. Sửa ô khi mở cảnh báo: bảng vẫn dịch 0px ở 1440, 1024, 375.
- `/schedule` vai Nhân viên: thấy trạng thái tháng; tháng chưa công bố thì có nút tới tháng liền trước nếu tháng đó đã công bố.
- Hộp ngày lễ: bỏ quầng cam quanh cả nhóm ô.
- `/team` 375: thẻ team cao 56px, chấm 8 ngày xuống dòng dưới tên; thẻ theo dõi 937 → 741px.
- `/ts24/ticket`: nút "Nạp lại n dòng chưa gửi"; chặn nạp lại khi lô đang chạy ở tab khác và chặn tạo khi tab khác đã nhận các dòng đó.

Cách đo như mục 5. App Tauri đã chạy thử `/kpi`, `/team`, `/schedule` (trước lượt sửa cuối, TS24 bị chặn). **Chưa kiểm:** điện thoại thật, trình đọc màn hình thật, lịch đã công bố với vai Nhân viên, huy hiệu dock ở 375. Ảnh: `gd5-shots/truoc`, `gd5-shots/sau`, `gd5-shots/tauri.webp`.
