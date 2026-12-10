# Mốc 12: TS24 Helpdesk

- Ngày: 2026-12-09
- Trạng thái: đã duyệt 2026-12-09
- Mẫu đã duyệt: mẫu 1 (Sidebar, AppBar, Cấu hình TS24 tab Ticket), mẫu 2 (tab Email thông báo, Tạo từ ảnh, Ticket, Email, Đóng ticket, 375px): `2026-12-09-moc-12-ts24-helpdesk-mockup-1.html`, `2026-12-09-moc-12-ts24-helpdesk-mockup-2.html` (cùng thư mục).
- Nguồn tham chiếu (chỉ đọc): HTKH-KPI `app/src/ui/Ts24.html`, `app/src/Ts24.js`, `app/src/Pure.js`, spec `docs/superpowers/specs/2026-11-10-tao-ticket-ts24-design.md`, `2026-11-12-ts24-template-excel-email-design.md`.
- Mở rộng: `2026-12-07-moc-11-ket-noi-ts24-design.md` và spec hiện hành `docs/specs/ts24.md`. Phần không nhắc ở đây giữ như spec đó.

## 1. Mục đích

Gom mọi tính năng có kết nối TS24 vào một chỗ "TS24 Helpdesk" và làm lại đủ 5 tính năng của mốc lớn "TẠO TRÊN TS24" ở HTKH-KPI: Tạo từ ảnh, Ticket, Email, Đóng ticket, Cấu hình Template. Người dùng đánh giá bản mới hiện kém bản cũ (form Cấu hình nhảy lộn xộn, nhãn bị dịch, thiếu tính năng). Tiêu chí: **đủ tính năng bản cũ, không kém hơn ở bất kỳ điểm nào, tốt hơn khi có thể**.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

Mục tiêu:
- Sidebar có 1 mục **TS24 Helpdesk** ngay dưới "Báo cáo KPI"; bỏ 2 mục "Tạo từ ảnh", "Cấu hình TS24".
- Trong TS24 Helpdesk, AppBar có 5 nút theo thứ tự: **Tạo từ ảnh · Ticket · Email · Đóng ticket (N) · Cấu hình TS24**.
- Cấu hình Template làm lại y chang bản cũ (2 tab Ticket / Email thông báo), nhãn tiếng Anh giữ nguyên như Odoo, form không nhảy.
- Các ô Ticket Type, Team, Ticket Subject Type, Category, Sub Category, Tags chọn từ danh sách nạp trực tiếp từ Odoo TS24.
- Ticket từ Excel, Email thông báo từ Excel, Đóng ticket làm lại y chang bản cũ.

Ngoài phạm vi: Tạo thủ công (bản cũ đã bỏ ở v2), đính kèm file trong email, `mail.template` của Odoo, chuyển dữ liệu từ hệ thống cũ, sửa app Tauri (chỉ kiểm vỏ mỏng mở web như các mốc trước).

Điều cấm (giữ từ bản cũ và `ts24.md`):
- Không bao giờ tự gửi lại lệnh tạo ticket hay gửi mail khi kết quả không rõ (`TS24_UNKNOWN`).
- Không gửi mail sai người nhận; không gửi trùng; không giấu lỗi một phần.
- Không lưu/log mật khẩu TS24; `session_id` chỉ ở server, mã hóa.
- Không tự ý dịch nhãn tiếng Anh sang tiếng Việt.

## 3. Ràng buộc

- Kiến trúc 5 lớp và luật depcruise như `docs/architecture.md`. Giao diện chỉ gọi API qua `lib/api-client.ts`; Odoo chỉ gọi từ `packages/core/src/integrations/ts24`.
- Mọi thao tác ghi qua `ConfirmDialog` (trừ "Thêm lại dòng nháp": chỉ thêm dòng nháp, bản cũ không hỏi).
- Hiệu ứng, loading dùng hệ chuyển động đã đồng bộ ở PR #42 (`motion.css`, `PageSkeleton`); không tự viết hiệu ứng riêng.
- Tạo ticket song song `TS24_PARALLEL = 4` (đo ở Mốc 11b); đóng ticket theo lô `TS24_CLOSE_BATCH = 50`.

## 4. Phương án đã cân nhắc

**Đọc file Excel (12b, 12c)** — người dùng chọn A.

| | Phương án | Đánh đổi |
|---|---|---|
| **A (chọn)** | Trình duyệt gửi file lên API, `core` đọc bằng `packages/xlsx-report` (thêm hàm đọc sheet đầu dùng `fflate` có sẵn), trả dòng đã kiểm để xem trước | Không thêm thư viện, đúng phân lớp, luật kiểm một chỗ. Mỗi lần chọn file một lượt gửi (≤ 5 MB) |
| B | Đọc trên trình duyệt bằng SheetJS như bản cũ | Xem trước nhanh hơn chút; thêm phụ thuộc + ADR; server vẫn phải kiểm lại nên luật viết hai nơi |

**Chia mốc** — người dùng đồng ý 3 mốc, làm theo thứ tự, mỗi mốc plan, nhánh, PR, tag riêng:
- **12a**: điều hướng + Cấu hình TS24 + bổ sung Tạo từ ảnh + Đóng ticket.
- **12b**: Ticket từ Excel.
- **12c**: Email thông báo từ Excel.

Lý do: 12b dùng ô chọn và Template của 12a; 12c dùng bộ đọc Excel của 12b và cần thử gửi mail thật trước.

**Nạp danh sách ô chọn**: nạp toàn bộ danh sách một lần khi mở ô, lọc tại chỗ trên trình duyệt (thay cho gõ ≥ 2 chữ để tìm như hiện nay). Lý do: 6 model này nhỏ; người dùng muốn chọn từ chính nội dung hiện có của Odoo mà không cần biết trước tên.

**Team Head, Assigned User**: người dùng quyết định (2026-12-08) Team Head luôn là Trưởng phòng, Assigned User luôn là chính người dùng; cả hai chỉ hiển thị, không có ô chọn.

## 5. Thiết kế

### 5.1 Điều hướng (12a)
- `nav.ts`: thay 2 mục TS24 bằng `{ href: '/ts24', label: 'TS24 Helpdesk', icon: 'ts24' }` ngay sau "Báo cáo KPI". Mục sáng khi đường dẫn bắt đầu bằng `/ts24`; các mục khác giữ so khớp đúng như hiện nay.
- `/ts24` chuyển tới `/ts24/images`.
- Trang: `/ts24/images`, `/ts24/ticket`, `/ts24/email`, `/ts24/close`, `/ts24/settings`. 12a dựng đủ 5 nút; trang Ticket, Email hiện "Đang làm ở mốc 12b/12c" cho tới khi mốc đó xong (không ẩn nút để AppBar không đổi bố cục giữa các mốc).
- AppBar (`TopBar`): khi ở `/ts24/*` hiện nhóm 5 nút (`nav` có `aria-label="TS24 Helpdesk"`, nút đang chọn `aria-current="page"`), ẩn pill "Tuần …". Dưới 768px nhóm nút xuống hàng 2 của AppBar, cuộn ngang khi thiếu chỗ, nút đang chọn tự cuộn vào tầm nhìn.
- "Đóng ticket (N)": N = số ticket của mình chưa đóng; chỉ hiện số khi đã đăng nhập TS24, không bao giờ mở hộp đăng nhập để lấy N. N cập nhật sau mỗi lần tạo/đóng ticket.

### 5.2 Cấu hình TS24 (12a)
Trang gồm thẻ **Kết nối** (giữ `ConnectionCard`) và thẻ **Cấu hình Template** với 2 tab `Ticket`, `Email thông báo` (phím ←/→ đổi tab; `?tab=ticket|email` mở sẵn tab).

Mỗi tab, theo thứ tự trên màn:
1. **Điền nhanh từ một ticket có sẵn:** ô `TICKET/…` + nút `Lấy thông tin`. Điền Ticket Type, Team, Ticket Subject Type, Category, Sub Category, Tags từ ticket đó (API mới `GET /api/v1/ts24/tickets/info?ref=`); các ô tự điền được điền theo cách này tính là "đã sửa tay" (như bản cũ). Không đổi Team Head, Assigned User.
2. Chỉ tab Ticket — mục **Tiêu đề**: `Kênh tiếp nhận mặc định` (`C · Chat Nhận thông tin` / `PI · PI Nhận thông tin`, gợi ý "C → [HT-C] · PI → [HT-PI]…"), `Tên viết tắt` (tự điền, gợi ý cách viết như bản cũ), `Xem trước tiêu đề`.
3. Mục **Thông tin ticket trên TS24**, đúng thứ tự form Odoo: `Ticket Type`*, `Team`*, `Team Head`, `Assigned User`, `Ticket Subject Type`, `Category`, `Sub Category`, `Tags`*.
   - `Team Head`: chỉ hiển thị tên Trưởng phòng (gợi ý "Luôn là Trưởng phòng").
   - `Assigned User`: chỉ hiển thị chính người dùng, uid Odoo của phiên (gợi ý "Luôn là chính bạn").
   - 6 ô còn lại: ô chọn nạp từ Odoo (5.3).
4. Chỉ tab Ticket — mục **Dòng nháp ở màn Báo cáo — mỗi ticket thêm 2 dòng**: xem trước `Dòng 1 · Kênh tiếp nhận`, `Dòng 2 · Kênh hoàn thành`, `Phân loại Ticket` (tính bằng `ts24KenhRows`), kèm câu gợi ý như bản cũ.
5. Chỉ tab Ticket — mục **Log note**: `Nhóm` (≤ 50), `Mẫu log note — web tự điền {hoTen} {nhom} {noiDung} {hinhThuc} {tiepNhan} {hoanTat}` (≤ 4000), nút `Dùng mẫu log note chuẩn`.
6. Tab Email thông báo không có mục 2, 4, 5; thay bằng câu "Mỗi email tạo 1 ticket và thêm 1 dòng nháp (kênh hoàn thành theo Ticket Type) vào Báo cáo. Không có log note." `Ticket Type` của tab này là ô tự điền (`Email HT (1500)`).
7. Chân thẻ: `Khôi phục giá trị tự điền` (trái) · `Hủy`, `Lưu template` (phải). Lưu qua `ConfirmDialog`. Hủy đưa form về giá trị đã lưu. Rời trang hay đổi tab khi có thay đổi chưa lưu: hỏi trước.

Chống nhảy bố cục: mỗi ô là lưới 3 tầng cố định (nhãn 20px · ô 36px · gợi ý 18px). Trạng thái nằm bên phải dòng nhãn: `tự điền` hoặc `đã sửa tay · Khôi phục` (khôi phục từng ô). Lỗi bắt buộc hiện ở tầng gợi ý, không chèn dòng mới. 2 cột ở desktop, 1 cột dưới 768px.

### 5.3 Ô chọn nạp từ Odoo (12a)
- API mới `GET /api/v1/ts24/options?field=<ticketType|team|subject|category|subCategory|tag>` → `{ items: Ts24Pick[], truncated: boolean }`: bản ghi của model trong `TS24_PICK_MODELS`, sắp theo tên, tối đa 500 (vượt thì `truncated: true`, giao diện ghi "Còn nữa, gõ để tìm trên TS24" và lọc qua `GET search` hiện có).
- Bỏ `ticketTypes`, `tags` khỏi `GET settings` (dùng chung `options`).
- Ô chọn (thay `PickBox`): nút hiển thị giá trị + ▾; bấm mở danh sách có ô `Lọc…` (lọc không dấu, không phân biệt hoa thường), phím ↑/↓/Enter/Esc, `role="combobox"`/`listbox`; dòng cuối "N mục · nạp từ TS24". Nạp lần đầu khi mở ô, giữ trong bộ nhớ trang (mở lại không nạp lại); lỗi có nút thử lại; `TS24_AUTH` mở hộp đăng nhập TS24 như hiện nay.
- Giá trị đã lưu không còn trong danh sách vẫn hiện, đánh dấu "không còn trên TS24".

### 5.4 Tạo từ ảnh (12a)
Giữ màn Mốc 11b đã duyệt. Thêm từ bản cũ:
- Dải tóm tắt "Template Ticket: Team … · Team Head … · Assigned User … · <Subject> · <Category> / <Sub Category>" + nút `Sửa template` (sang `/ts24/settings?tab=ticket`).
- Ô `Ticket Type`*, `Tags`* cho riêng đợt này (khởi đầu từ Template, không đổi Template), gợi ý "Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt ảnh này, không đổi Template."
- Khóa các ô này khi lô đang chạy (như ngày và vùng thả).
- Đóng ticket: giữ cách của Mốc 11b, đóng cuối lô theo nhóm `TS24_CLOSE_BATCH` (khác bản cũ đóng từng ticket). Lý do: ít lệnh `write` lên Odoo, mỗi request tạo ngắn hơn, lô ảnh lớn chạy nhanh hơn. Đánh đổi: lô bị ngắt (đóng tab, mất mạng) thì ticket đã tạo còn mở, đóng ở `/ts24/close` (quyết định người dùng 2026-12-10).

### 5.5 Đóng ticket (12a)
- `GET /api/v1/ts24/tickets/mine` → ticket của mình: chưa đóng (mọi thời điểm) và đã đóng trong 7 ngày; mỗi ticket kèm `stage` đọc từ Odoo (`helpdesk.ticket.stage_id`), một lần `search_read` theo danh sách id.
- Ticket mà Odoo báo đã ở giai đoạn đóng (`stage_id[0] === 1` hoặc tên khớp `/^(đã đóng|closed)$/i`, như `Ts24.js` cũ) được ghi `status = 'closed'` ngay (như `ts24.check` cũ) và báo "Đã đóng trên TS24: …". `closed_at` lấy `close_date` của Odoo khi có, không có thì lấy giờ đồng bộ (quyết định của người viết: để mục "7 ngày" không xếp sai ticket đóng tay trên TS24 từ lâu). Ticket không còn trên TS24 ghi "không thấy trên TS24".
- Danh sách chưa đóng: ô tích (tích sẵn khi stage là "Mới"), mã · nội dung · "tạo dd/MM HH:mm" · stage, cột trạng thái, nút `Thêm lại dòng nháp`. Nút `Đóng N ticket` → `ConfirmDialog` liệt kê mã → `POST tickets/close` hiện có theo lô 50; trạng thái từng dòng `Đang đóng…` / `✓ Đã đóng` / `✗ <lỗi>`; tổng kết "Đã đóng x ticket; lỗi y ticket."; `TS24_AUTH` giữa chừng: mở đăng nhập, đóng tiếp phần chưa đóng.
- Mục **Đã đóng trong 7 ngày gần đây**: mã · nội dung · "đóng dd/MM HH:mm" · `Thêm lại dòng nháp`.
- `Thêm lại dòng nháp`: thêm lại đúng các dòng nháp lúc tạo vào Báo cáo (qua `useKpiDraft`), báo "Đã thêm lại N dòng nháp của TICKET/… vào Báo cáo". Ticket tạo trước mốc 12a (chưa lưu dòng nháp): nút tắt, gợi ý "Ticket tạo trước khi có tính năng này"; chỗ nội dung hiện tiêu đề ticket (cột `title` đã có) thay cho nội dung trống (quyết định của người viết).
- Migration: thêm vào `ts24_ticket` cột `noi_dung text not null default ''` và `draft jsonb` null được (ticket cũ là null; ticket mới lưu `{kenh1,kenh2,phanLoai,count}`, đủ để dựng lại các dòng nháp đã thêm lúc tạo). Ghi hai cột này khi tạo ticket (ảnh, Excel, Email).

### 5.6 Ticket từ Excel (12b)
- Bộ đọc: `packages/xlsx-report` thêm `readFirstSheet(bytes): string[][]` (giải nén bằng `fflate`, đọc `sharedStrings.xml` và sheet đầu theo `workbook.xml`; ô số lấy theo giá trị hiển thị để MST không mất số 0 đầu). Lỗi file → "Không đọc được file Excel, vui lòng kiểm tra lại". ≤ 5 MB.
- `POST /api/v1/ts24/excel/ticket` (body là nguyên file `.xlsx`, như route ảnh đại diện; không multipart, duyệt 2026-12-10) → dòng đã kiểm + kết quả tra khách (dùng lại `lookup`, ≤ 200 MST). `GET /api/v1/ts24/excel/ticket/template` → file mẫu `templates/ts24-ticket-mau.xlsx`.
- Cột: A MST · B Kênh tiếp nhận (C/PI) · C Nội dung hỗ trợ (1–1000 ký tự); dòng 1 là tiêu đề; tối đa 200 dòng. Câu báo lỗi dòng lấy nguyên văn bản cũ (`ts24SheetRows` trong `Pure.js`), không đặt câu mới. Dòng trùng ghi "Chờ — Trùng dòng N" như bản cũ.
- Màn: dải Template + `Sửa template`; `Ticket Type`, `Tags` cho đợt; `Ngày áp dụng`; `Dòng nháp mỗi ticket` (`2 dòng (tiếp nhận + hoàn thành)` mặc định / `1 dòng (chỉ hoàn thành)`); vùng thả + `Chọn file` + `Tải file mẫu`; bảng Dòng · MST · Kênh · Khách · Nội dung · Trạng thái; nút `Tạo N ticket` → `ConfirmDialog`.
- Chạy: dùng lại bộ lô của Mốc 11b (`useTicketBatch`, `ticket-batch`: song song 4, giảm khi lỗi, `TS24_AUTH` chờ đăng nhập rồi chạy tiếp, `?` không bao giờ gửi lại, khóa rời trang). Khác ảnh: **mỗi ticket đóng ngay sau khi tạo** (như bản cũ): `POST /ts24/tickets` nhận `autoClose: true`, server đóng trong cùng request sau log note; đóng lỗi chỉ là cảnh báo `Đã tạo ticket … nhưng chưa đóng được: …`, dòng vẫn ✓ (quyết định người dùng 2026-12-10). Dòng nháp thêm vào Báo cáo ngay khi từng dòng ✓. `kind = 'excel'`. Tổng kết "Đã tạo x ticket (đã đóng z), thêm d dòng nháp vào Báo cáo; lỗi y dòng[; còn n dòng chờ]." (đuôi khi lô dừng giữa chừng, như bản cũ).
- Dưới 768px bảng thành thẻ từng dòng.

### 5.7 Email thông báo từ Excel (12c)
- **Bước đầu tiên của 12c**: thử thật `message_post` (Reply) trên một ticket nội bộ, tới một địa chỉ email nội bộ; người dùng chỉ định cả hai và đồng ý trước khi gửi. **Đạt = mail thật sự tới hộp thư nội bộ** (người dùng xác nhận, đúng người nhận, tiêu đề `Re: TICKET/…`, dòng đầu in đậm là Tiêu đề), không chỉ Odoo trả thành công (người dùng quyết định 2026-12-09). Ghi kết quả vào `docs/specs/ts24.md`. Chưa đạt thì không làm phần gửi.
- `POST /api/v1/ts24/excel/email` (đọc + kiểm + tra khách + tra liên hệ), `GET /api/v1/ts24/excel/email/template` (file mẫu `templates/ts24-email-mau.xlsx`).
- Cột: A MST · B Email nhận (đúng 1 địa chỉ `ten@mien`) · C Tiêu đề (1–200) · D Nội dung (1–10 000); tối đa 200 dòng; câu lỗi nguyên văn bản cũ.
- Tra liên hệ như bản cũ: công ty theo `vat = MST` trước, chỉ khi rỗng mới `name ilike`; liên hệ có email đó thuộc công ty → "Liên hệ có sẵn: <tên>"; không có → "Sẽ tạo liên hệ mới" (`is_company: false`, cha là công ty, tên là email). Công ty chỉ tìm được theo tên thì không tạo liên hệ, dòng ✗ với câu nguyên văn bản cũ.
- Mỗi dòng (tuần tự, không song song): tạo ticket (`kind = 'email'`) → tạo liên hệ nếu cần → Reply (`message_post`, không gửi `subject`; Tiêu đề là dòng đầu in đậm của thân mail; nội dung escape HTML) → đóng ticket (cùng cơ chế `autoClose` của 12b, chỉ đóng khi mail đã gửi) → thêm 1 dòng nháp (kênh hoàn thành theo Ticket Type, nội dung = Tiêu đề). Không bao giờ gửi lại `message_post`; mất kết nối khi gửi → dòng `?` "Không rõ mail đã được gửi hay chưa - kiểm tra trên TS24 trước khi gửi lại", không đóng, không thêm dòng nháp.
- Trạng thái dòng và tổng kết theo nguyên văn bản cũ ("✓ [Đã tạo liên hệ, ]TICKET/… đã gửi mail, đã đóng", "Đã tạo x ticket, đã gửi mail m, đã đóng z…").
- `audit_log` ghi "Gửi mail TS24" (không ghi nội dung mail).

## 6. Phần để người làm tự quyết
- Tên component, chia file (≤ 200 dòng/file), cấu trúc test.
- Cách lưu tạm danh sách ô chọn trong trang.
- Giao diện trang tạm "Đang làm ở mốc 12b/12c".

## 7. Kiểm tra và tiêu chí hoàn thành (mỗi mốc)
- TDD; mỗi task một commit; review cả nhánh bằng subagent; tiêu chí trong `CLAUDE.md`.
- Test server: tài khoản bị chặn và được phép cho mọi route mới (`tickets/mine` chỉ thấy ticket của mình; `excel/*` cần quyền như tạo ticket).
- Test giao diện: form Cấu hình không đổi chiều cao khi đổi tự điền/sửa tay; nhãn tiếng Anh đúng nguyên văn; thứ tự ô đúng 5.2.
- Chụp web desktop, 375px; người dùng duyệt. Chạy thử thật với TS24 (có người dùng đồng ý): 12a đóng ticket, 12b một lô Excel nhỏ, 12c gửi mail tới địa chỉ nội bộ.
- Báo rõ phần chưa kiểm (Tauri, staging).
