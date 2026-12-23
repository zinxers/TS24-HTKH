# GĐ 5: hoàn thiện. Kế hoạch thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Trạng thái:** đã duyệt 2026-12-23 (plan và 3 mẫu).

**Goal:** Hết P1; `/team` ≥ 28/40, các màn khác không giảm; `audit` ≥ 14/20.

**Architecture:** Chỉ sửa `apps/web`. Không migration, không đổi API, không đổi quyền, không thêm thư viện.

**Spec:** `docs/superpowers/specs/2026-12-22-impeccable-gd5-ket-qua.md` (mã P1–P8). Mẫu trước/sau: `docs/superpowers/specs/gd5-shots/mau-{dock,lich,ticket}.webp`.

Mỗi task: viết test fail trước, sửa, test đạt, một commit. Đọc `apps/web/DESIGN.md` và `reference/craft-floor.md` của impeccable trước khi sửa giao diện.

## Task 1: Tương phản và vòng focus (P5–P8)

- [x] Test CSS (theo mẫu `focus-contrast.css.test.ts`): `.dock, .rail` nền sáng alpha .85; `.popover button:focus-visible`, `.p-row.on`, mục đang trỏ của ô chọn Odoo có `outline` `--focus`; `.kin.invalid:focus-visible` có viền `--ink-2`.
- [x] `shell.css`: `--chrome` riêng cho dock và rail ở nền sáng; AppBar giữ nguyên. Nền menu người dùng khi mở đạt 4.5:1.
- [x] `globals.css`: thêm `.sch-actions .text-btn`, `.entry-foot .text-btn`, `.trend-data summary` vào quy tắc chữ `--ink` gạch chân của `.page-actions .text-btn`; ô trong nhóm nhập có vòng focus riêng.
- [x] `ts24.css`: chữ gợi ý `--muted`, dấu `*` `--ink`. `dialogs.css`: chỉ mờ ô chọn, không mờ câu lý do. `login.css:207` dùng `--l-muted`.
- [x] Đo lại điểm ảnh sáng và tối, kể cả huy hiệu số trên dock: chữ ≥ 4.5:1, vòng focus và icon ≥ 3:1. Cập nhật `DESIGN.md`.
- [x] Commit `fix(web): chữ trên dock và vòng focus đủ tương phản`

## Task 2: Kết quả lô nằm sát bảng (P1)

- [x] Test `Ts24TicketScreen`: khung `BatchNotice` đứng ngay trước bảng, sau form; xong lô thì khung nhận focus; đang chạy vẫn thấy tiến độ và nút Dừng. Làm cùng cách cho màn Email và Ảnh nếu khung cũng cách xa danh sách.
- [x] Test chữ: `21 hợp lệ (1 trùng)`; `valid === 0` thì nút là `Tạo ticket`, kèm `Nạp file Excel trước` nối bằng `aria-describedby` khi chưa có dòng; hộp Dừng có nút `Chạy tiếp`; dòng đọc file và số dòng nằm trong `role="status"`.
- [x] Đưa quy cách cột từ mô tả trang xuống cạnh ô tải file.
- [x] Commit `fix(ts24): kết quả lô nằm sát bảng, nêu rõ dòng trùng`

## Task 3: Bảng lịch không nhảy khi sửa (P2)

- [x] Test: ở bản nháp luôn có một hàng trạng thái trên bảng: `Không có cảnh báo` hoặc `details` `n cảnh báo (không chặn công bố)`, chip `n ô sửa chưa lưu`, nút `Bỏ thay đổi`. Mở `details` vẫn bấm được từng cảnh báo để tới ô.
- [x] Chuyển chip và nút "Bỏ thay đổi" từ `ScheduleToolbar` xuống hàng này; hàng cao cố định khi `details` đóng.
- [x] Test câu trống: Trưởng phòng có bản nháp thì `Tháng này chưa có bản công bố. Chuyển sang Bản nháp để xem.`; vai khác thì `Lịch tháng này chưa được công bố.`. Chỉ hiện khi API cho biết đúng trạng thái đó, không để lộ bản nháp cho vai khác.
- [x] Nhãn trạng thái có `role="status"`.
- [x] Đo trên trang: vị trí đầu bảng trước và sau khi sửa ô lệch 0px ở 1440 và 375.
- [x] Commit `fix(schedule): sửa ô không làm bảng nhảy chỗ`

## Task 4: Lỗi và kỳ ở `/team` (P3, P4)

- [x] Test `PeriodPicker`: ngày đầu sau ngày cuối, hoặc quá 400 ngày, thì hiện lỗi cạnh ô (`aria-invalid`, `aria-describedby`), **không** gọi `onChange`; sửa đúng thì gọi. Chọn chip thì xóa lỗi. Áp cho cả ba màn dùng chung.
- [x] Test `TeamKpiScreen`: hai API cùng lỗi thì chỉ một khối lỗi, "Thử lại" tải lại cả hai; một API lỗi thì phần còn lại vẫn hiện.
- [x] Test: Nhân viên không thấy bộ chọn kỳ, nút xuất và "Thử lại", chỉ thấy câu quyền. Backend vẫn là nơi chặn, không đổi.
- [x] Test: kỳ trống thì ẩn bảng toàn số 0; thẻ theo dõi có 0 ngày làm việc thì ẩn bảng và chú giải. Danh sách thành viên vẫn xem được ở kỳ có số liệu.
- [x] Câu dưới bảng thêm `Bấm tiêu đề cột để sắp xếp.`; mở chi tiết người thì cuộn tới khung đó.
- [x] Commit `fix(team): một khối lỗi, chặn kỳ sai ngay ở ô ngày`

## Task 5: Nhập KPI rõ hơn

- [x] Test: ô Ticket có gợi ý `TICKET/123456`; đang đọc file thì nút Upload là `Đang đọc file…` (`BusyLabel`); có dòng `Enter: sang dòng dưới · Shift+Enter: xuống dòng`, ẩn trên màn chạm.
- [x] Test: nhập Excel có dòng thiếu thì các ô thiếu báo lỗi ngay; `n === 0` thì ẩn nút Gửi; lỗi gửi thì câu lỗi được cuộn vào khung nhìn.
- [x] Test: ô lỗi có `aria-describedby` trỏ câu lỗi; câu lỗi ở ô bỏ `role="alert"`, câu tổng giữ.
- [x] Commit `fix(kpi): gợi ý định dạng ticket, báo dòng thiếu ngay khi nhập`

## Task 6: Bảng và khung app ở điện thoại

- [x] `scope="col"` cho các bảng còn thiếu, tên cho bảng Excel, Email, Ảnh, Tài khoản.
- [x] Vùng chạm 44px cho mục trong ô chọn Odoo và "Sửa template" (`touch-target.css.test.ts`).
- [x] AppBar và dock giữ chỗ khi chưa có người dùng ở ≤ 767px; đo CLS trước/sau trên bản production local, mục tiêu < 0.1.
- [x] Commit `fix(web): bảng đủ nhãn, khung app không đẩy trang khi tải`

## Task 7: Chấm lại và đóng giai đoạn

- [x] `pnpm turbo lint typecheck test`, `pnpm depcruise`, `detect` không tăng.
- [x] Ảnh trước/sau 4 màn (1440, 375, sáng, tối) ở `gd5-shots/`; xem trong `tauri dev`.
- [x] Review cả nhánh bằng một subagent; sửa Critical, Important bằng test trước.
- [x] Chấm lại `critique` cho 4 màn và `audit`; ghi điểm vào file kết quả. Còn P1 thì báo người dùng, không tự hạ mức.
- [x] Cập nhật `docs/architecture.md`, `docs/specs/lich-lam-viec.md`, `docs/specs/ts24.md`, lộ trình; `graphify update .`.
- [x] Commit `docs(web): kết quả GĐ 5`

**Dừng** chờ người dùng duyệt ảnh trước khi push và mở PR. Sau khi merge và chạy ổn: đề xuất tag `v1.2.0`.
