# Impeccable GĐ 1: kết quả đo giao diện

Ngày đo: 2026-12-22, `main` tại `e0149b2`. Lộ trình: `docs/superpowers/plans/2026-12-22-impeccable-lo-trinh.md`. Chỉ đo, không sửa mã. Đây là điểm gốc để so ở GĐ 5.

## 1. Điểm

| Đối tượng | Điểm | Mức |
|---|---|---|
| `audit apps/web` | **13/20** | Acceptable |
| `critique /kpi` (Nhân viên) | **24/40** | Acceptable |
| `critique /ts24/ticket` (Nhân viên) | **23/40** | Acceptable |
| `critique /schedule` (Trưởng phòng) | **24/40** | Acceptable |
| `critique /team` (Phó phòng) | **24/40** | Acceptable |

Mục tiêu GĐ 5: `audit` ≥ 14, mỗi màn hình ≥ 28. Điểm `critique` là đánh giá của mô hình, chấm lại có thể lệch vài điểm.

### Audit

| # | Mặt | Điểm | Lý do chính |
|---|---|---|---|
| 1 | Tiếp cận | 2 | Tương phản, vòng focus và biểu đồ chưa đạt AA. Nhãn, id, thứ tự tiêu đề, hộp thoại tốt |
| 2 | Hiệu năng | 3 | Toàn bộ JS của app 354 KB gzip, CSS 17 KB, ảnh nền 285 KB. Bảng chi tiết không giới hạn dòng. Chưa đo tốc độ cuộn trên máy văn phòng |
| 3 | Theme | 3 | Có hệ token sáng/tối. Màu viết tay còn ở `login.css` và `shell.css`; 57 chỗ lệch thang (24 cỡ chữ, 18 bo góc, 15 màu) |
| 4 | Responsive | 2 | Không tràn ngang ở 375px. Bảng lịch 375px chỉ thấy 16% bề rộng; rail che ô đang focus; nhiều vùng chạm 18–40px |
| 5 | Nhất quán triển khai | 3 | Bộ quét không còn lỗi chính; còn lệch thang như trên và vài vòng focus dùng `--accent` thay `--focus` |

### Điểm Nielsen

| # | Nguyên tắc | `/kpi` | `/ts24/ticket` | `/schedule` | `/team` |
|---|---|---|---|---|---|
| 1 | Trạng thái hệ thống | 3 | 3 | 3 | 3 |
| 2 | Khớp thực tế | 3 | 3 | 3 | 2 |
| 3 | Kiểm soát, tự do | 2 | 2 | 2 | 2 |
| 4 | Nhất quán | 3 | 3 | 3 | 3 |
| 5 | Phòng lỗi | 2 | 2 | 3 | 3 |
| 6 | Nhận ra thay vì nhớ | 2 | 2 | 2 | 2 |
| 7 | Linh hoạt, hiệu quả | 2 | 2 | 2 | 2 |
| 8 | Tối giản | 3 | 2 | 2 | 2 |
| 9 | Phục hồi lỗi | 2 | 2 | 2 | 2 |
| 10 | Trợ giúp | 2 | 2 | 2 | 3 |

## 2. Danh sách lỗi gộp

Không có P0. "Kiểm chứng": **đo** = thấy hoặc đo trên trang; **mã** = đọc từ mã; **ước lượng** = tính gần đúng.

### P1 (11 mục)

| ID | Màn hình | Vấn đề | Kiểm chứng | Hướng sửa | GĐ |
|---|---|---|---|---|---|
| L1 | TS24: Ticket từ Excel | Dòng `?` nghĩa là ticket **có thể đã được tạo**. Khi hết giờ (504) hoặc 5xx, dòng lại ghi "Lỗi hệ thống, vui lòng thử lại"; mất mạng thì ghi lỗi tiếng Anh của trình duyệt. Người dùng làm theo sẽ tạo trùng và khách nhận thêm email. Chỉ mã `TS24_UNKNOWN` từ server có câu đúng (`ts24/images/ticket-batch.ts:22-29`, `ts24/excel/excel-status.ts`). **Đính chính 2026-12-22:** bản đầu ghi cả màn Ảnh và Email; hai màn đó có câu cố định cho dòng `?` nên không bị | mã | Mọi dòng `unknown` dùng chung câu "Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại" | 2 |
| L2 | Mọi màn hình có tải dữ liệu, trừ khung app và ô chọn Odoo | Tải lỗi ghi "vui lòng thử lại" nhưng không có nút; phải tải lại trang | đo ở `/team`, `/schedule`; mã ở phần còn lại | Dùng lại mẫu "Thử lại" của `AppShell` | 2 |
| L3 | Đăng nhập, `/kpi` | Chữ dưới 4.5:1: gợi ý ô đăng nhập 3.8–4.0; "Tải file mẫu" 3.5–3.7 (sáng); gợi ý ô "Dán từ Excel" 1.7–2.3 (tối), 3.9 (sáng) | đo | Đổi màu chữ gợi ý; đo lại `--link` khi nút nằm thẳng trên panel | 2 |
| L4 | Toàn app | Vòng focus của `.text-btn`, `.icon-btn` chỉ là bóng cam 35%: khoảng 1.3–1.5:1 trên nền sáng, cần 3:1 (`globals.css:222`, `controls.css:122`) | ước lượng | Bỏ hai luật riêng, để vòng cam 2px chung có hiệu lực | 2 |
| L5 | `/kpi` | Nhiều dòng thì mất phương hướng: tiêu đề cột không dính, không có số dòng nhìn thấy | đo | Tiêu đề dính, thêm cột số dòng. `.table-wrap` có `overflow-x` nên cần đổi cách cuộn | 2 |
| L6 | `/kpi` | Nhập chậm: thêm dòng không đưa con trỏ vào ô Ticket, dòng mới không giữ Kênh/Phân loại, 5 lần Tab mỗi dòng | mã | Focus ô Ticket của dòng mới; Enter ở ô cuối thêm dòng; nút nhân bản dòng | 2 |
| L7 | `/kpi` | Nút ✕ xóa ngay dòng đã có nội dung, không hỏi, không hoàn tác. Trái quy tắc `ConfirmDialog` trong `CLAUDE.md` | đo + mã | Hỏi khi dòng có nội dung, hoặc cho "Hoàn tác" | 2 |
| L8 | `/team` | Việc chính "hôm nay ai chưa gửi" nằm cuối trang, là một dòng chữ nhỏ | đo | Đưa "Theo dõi báo cáo" lên ngay dưới bộ chọn kỳ | 3 |
| L9 | `/team` | Bấm tên thì bung mọi dòng KPI (seed 650 dòng: panel cao 27.000px ở 1440, 71.000px ở 375), đẩy Xu hướng và Theo dõi xuống đáy. Đóng thì mất focus | đo; seed là ca cực đoan | Hiện 50 dòng đầu và "Xem thêm"; trả focus về tên | 2 |
| L10 | `/team` | Biểu đồ xu hướng chỉ cho xem số khi rê chuột: bàn phím và cảm ứng không xem được (`TrendCard.tsx:67-72`) | đo | Hiện số trên cột, thêm chữ cho trình đọc màn hình | 2 |
| L11 | `/schedule` | Ở 1440 thẻ "Ngày nghỉ lễ" chiếm 343px, bảng chỉ hiện 749/2148px, khoảng 1 trên 4 tuần | đo | Đưa ngày lễ thành phần gập hoặc hộp thoại; thu hẹp cột ngày | 3 |

### P2

| ID | Màn hình | Vấn đề | GĐ |
|---|---|---|---|
| L12 | `/ts24/ticket` | Dòng trùng vẫn được tạo; hộp xác nhận chỉ liệt kê số dòng, không có nút bỏ dòng trùng. **Hành vi giữ từ hệ thống cũ, cần người dùng quyết** | 2 |
| L13 | `/ts24/ticket` | Tổng kết một câu: không nêu số chưa đóng, gộp "chưa rõ" vào "lỗi", không lọc hay nhảy tới dòng lỗi | 2 |
| L14 | `/ts24/ticket` | Tải lại trang thì mất danh sách dòng lỗi và dòng `?`. Ticket tạo thành công vẫn còn ở tab Đóng ticket và nháp KPI | 2 |
| L15 | `/ts24/ticket` | Hộp đăng nhập TS24 nói "ảnh còn chờ" ở cả màn Excel; hộp "Rời trang?" dùng nút "Hủy" cho nghĩa "ở lại" | 2 |
| L16 | `/ts24/ticket` | Sau khi xác nhận tạo, focus rơi về `body`; vùng `role="status"` chứa cả nút và bộ đếm nên có thể đọc lặp | 2 |
| L17 | `/ts24/ticket` | Hộp xác nhận: dòng "gửi email cho khách" không nổi bật, không nói số dòng lỗi bị bỏ qua; banner đang chạy dùng màu đỏ của lỗi | 2 |
| L18 | `/ts24/ticket` | Cột Khách bị cắt ở 1440, không có cách xem đủ tên | 2 |
| L19 | `/kpi` | Trước khi gửi không báo số dòng trống hoặc thiếu ô (server vẫn chặn, dòng lỗi ở lại nháp) | 2 |
| L20 | `/kpi` | Sau khi gửi hoặc nhập Excel, không đưa tới dòng cần sửa; banner nằm dưới chân bảng | 2 |
| L21 | `/kpi` | Bảng trống không hướng dẫn; "Xóa toàn bộ nháp" đứng cùng cấp với "Gửi" | 2 |
| L22 | `/schedule` | Ô lệch 40h chỉ báo bằng viền đỏ; `aria-label` và chú giải không nhắc | 2 |
| L23 | `/schedule` | Ô đã sửa không có dấu, không có "Bỏ hết thay đổi"; đổi tháng hay rời trang chỉ có Hủy hoặc Bỏ, không có Lưu | 2 |
| L24 | `/schedule` | Hộp Công bố chỉ ghi số cảnh báo, không liệt kê; nút Công bố vẫn bật khi không có gì đổi | 2 |
| L25 | `/schedule` | Bàn phím: 200–250 lần Tab để qua bảng với 10 người; không có phím mũi tên; cột tên che ô đang focus | 4 |
| L26 | `/schedule` | Tiêu đề ngày không dính khi cuộn dọc; hàng của chính mình không được làm nổi | 3 |
| L27 | `/schedule` | Màu đỏ dùng cho 4 nghĩa: chưa công bố, có thay đổi, cảnh báo, lỗi hệ thống | 3 |
| L28 | `/team` | Bảng không sắp xếp được; ở 375px Tổng và Tiền nằm ngoài khung nhìn | 3 |
| L29 | `/team` | Kỳ đang chạy so với kỳ trước đã trọn, seed cho ra +6400%; xu hướng không theo kỳ đang chọn mà không ghi rõ | 2 |
| L30 | `/team` | Chấm "8 ngày gần nhất" chỉ khác màu và không có ngày; kỳ trống hiện toàn số 0 | 2 |
| L31 | 375px | Rail cố định đáy che phần tử đang focus (WCAG 2.4.11) | 4 |
| L32 | 375px | Vùng chạm nhỏ: ô lịch 71×18, tên thành viên cao 21, chip 32, ô chọn Odoo 36 | 4 |

### P3

- L33: `/kpi/mine` tràn ngang 31px ở 320px (375px không tràn).
- L34: `/schedule`: tháng không nằm trong URL; "Cập nhật nhân sự" và "lệch 40h" không có giải thích.
- L35: `/team`: Trưởng phòng mở vào team đầu, không phải Tổng quan phòng; Theo dõi báo cáo không có khung chờ khi tải.
- L36: Thiếu `scope="col"` ở các bảng `/team`, thiếu tên bảng ở `/kpi`, `ConfirmDialog` thiếu `aria-describedby`.

## 3. Điều phải giữ

- Hộp xác nhận nêu đúng hậu quả, focus mặc định ở Hủy, Esc đóng được, trả focus về nút đã mở (trừ L16).
- Lô TS24 không bao giờ tự gửi lại dòng chưa rõ; chặn rời trang khi đang chạy.
- `/kpi`: nháp tự lưu, ba đường nhập (dán, tải file, gõ), dòng lỗi ở lại kèm lỗi từng ô.
- `/schedule`: bấm cảnh báo thì tới đúng ô; ca làm có chữ, không chỉ có màu.
- Không có id trùng và thứ tự tiêu đề đúng ở cả 13 trang; bốn màn hình được chấm không có control nào thiếu tên.

## 4. Báo động đã loại

- 2.2:1 ở `/ts24/settings` (375px): bộ quét chụp lúc trang đang mờ vào.
- `overused-font`, `bounce-easing`: `DESIGN.md` đã chọn. `dark-glow` ở `span.orb`: trang trí của bảng lệnh.
- "Số liệu theo dõi báo cáo mâu thuẫn" (`/team`): số đúng spec, trang đã ghi "T7 nghỉ theo lịch không tính".
- "Dòng lỗi nằm rải rác sau khi gửi" (`/kpi`): dòng hợp lệ rời nháp nên bảng chỉ còn dòng lỗi.

## 5. Cách đo và giới hạn

- Web local bản dev, DB seed (10 người), trình duyệt Chromium. Mỗi màn hình 2 subagent độc lập: một chấm thiết kế, một chạy bộ quét và đo.
- API TS24 thay bằng dữ liệu giả; không lệnh nào tới TS24 thật, Preview hay production.
- Người tổng hợp đã đọc mã để kiểm các P1, hạ hoặc nâng mức một số mục so với báo cáo gốc.
- **Chưa kiểm:** app Tauri, điện thoại thật, trình đọc màn hình, dữ liệu 21 người, lô 300 dòng, tốc độ cuộn trên máy văn phòng, ghi thật Lưu nháp/Công bố/Gửi KPI.
- **Cần đo điểm ảnh trước khi sửa:** chữ mờ trong bảng ở giao diện tối (tiêu đề ngày, dòng tổng của lịch, tiêu đề bảng team). Ước lượng 3.1–5.0:1, trái với số đo ≥4.8 ghi ở `DESIGN.md`.
