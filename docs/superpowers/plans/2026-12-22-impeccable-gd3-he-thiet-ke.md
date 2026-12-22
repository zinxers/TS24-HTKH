# GĐ 3: đồng bộ hệ thiết kế. Kế hoạch thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Trạng thái:** người dùng đã duyệt mẫu và plan 2026-12-22.

**Goal:** Đưa cỡ chữ và bo góc về token CSS; sửa L8, L11, L26, L27, L28 của kết quả đo GĐ 1.

**Architecture:** Chỉ sửa `apps/web`. Không migration, không đổi API, không đổi quyền, không đổi cách tính số liệu, không thêm thư viện.

**Spec:** `docs/superpowers/specs/2026-12-22-impeccable-gd1-ket-qua.md` (mã L); mẫu `docs/superpowers/specs/2026-12-22-gd3-he-thiet-ke-mockup.html` (CSS mới nằm sau dòng `CSS MỚI đề xuất ở GĐ 3`; phần `.mk`, `.map`, `.rad`, `body` chỉ của trang mẫu).

## Global Constraints

- Nhánh `chore/ui-token`, một PR vào `main`. Mỗi task một commit, message như ghi. Test viết trước, chạy thấy fail rồi mới code.
- Đọc `apps/web/DESIGN.md` và `reference/craft-floor.md` của impeccable trước khi sửa giao diện.
- Không đổi alpha kính (The Alpha Budget Rule). Ô dính dùng `--card-solid` (The Solid Sticky Rule). Màu trạng thái không làm chữ.
- Chỉ thử ghi trên DB local. Màn TS24 phải giả API `/api/v1/ts24/*` vì `.env.local` trỏ hệ thống thật.
- Test cũ kiểm thứ tự cột hoặc bố cục mà task đổi thì sửa trong cùng commit; không xóa test khác.
- Lệnh test một file: `pnpm --filter @ts24-htkh/web exec vitest run <đường dẫn từ apps/web>`.

## Thang đã chọn

| Cỡ chữ | px | Gộp từ | | Bo góc | px | Gộp từ |
|---|---|---|---|---|---|---|
| `--fs-badge` | 12 | 11, 11.5 | | `--r-xs` | 4 | 3 |
| `--fs-small` | 13 | 12.5 | | `--r-menu` | 8 | 6, 7 |
| `--fs-body` | 14 | | | `--r-chip` | 9 | 10 |
| `--fs-control` | 15 | | | `--r-input` | 12 | |
| `--fs-lead` | 17 | 16, 18 | | `--r-popover` | 14 | |
| `--fs-section` | 20 | 19, 21, 22 | | `--r-block` | 16 | |
| `--fs-stat` | 24 | | | `--r-toast` | 18 | |
| `--fs-display` | 28 | 30 | | `--r-card` | 22 | 21 thành `calc(var(--r-card) - 1px)` |
| `--fs-title` | 34 | | | `--r-dialog` | 24 | 28, 30 (panel, AppBar điện thoại) |
| | | | | `--r-panel`, `--r-pill` | 42, 999 | |

Ngoại lệ: `.trend .n` 10px ở ≤640px (12 cột 22px không chứa được "1.234" ở 12px; số đầy đủ ở "Xem bảng số"); 32px của tiêu đề đăng nhập (`login-title`, đã có trong `DESIGN.md`); `50%`, `30%`, `0`, `inherit`.

---

### Task 1: Token cỡ chữ và bo góc

**Files:** Modify mọi `apps/web/src/app/*.css` có `font-size` hoặc `border-radius`, `apps/web/DESIGN.md`. Create `apps/web/src/app/scale-tokens.css.test.ts` (đọc file CSS như `legacy-tokens.css.test.ts`).

- [ ] Test: ngoài khối khai báo token trong `globals.css`, không file nào còn `font-size` hay `border-radius` (cả dạng góc lẻ `border-top-left-radius`) viết bằng px, và không còn px trong shorthand `font:`; danh sách ngoại lệ trong test chỉ gồm hai mục px ở trên. Test in ra `file:dòng` khi sai.
- [ ] Chạy, thấy fail. Khai báo token ở `:root` của `globals.css`, thay từng giá trị theo bảng.
- [ ] `DESIGN.md`: thêm `section`, `stat`, `display` vào `typography`, `xs` vào `rounded`; ghi tên token và ngoại lệ 10px. Khai báo 15 màu còn bị bộ quét báo (bóng, lớp phủ, mặt nạ ảnh, quầng của bảng lệnh) vào `colors`, không đổi màu.
- [ ] `detect src`: không còn `design-system-radius`, `design-system-font-size` ngoài mục 10px; không còn `design-system-color`.
- [ ] Commit `refactor(web): cỡ chữ và bo góc dùng token`

### Task 2: "Theo dõi báo cáo" lên đầu trang team (L8)

**Files:** Modify `features/team/{TeamKpiScreen,FollowUpCard}.tsx`, `app/team.css`; Test `TeamKpiScreen.test.tsx`, `FollowUpCard.test.tsx`.

- [ ] Test: `FollowUpCard` đứng trước `TeamTable` trong DOM; Nhân viên vẫn không thấy thẻ.
- [ ] Test: `todayMissing` có 2 người thì câu `Hôm nay còn 2 người chưa gửi: …` hiện ngoài `details`, `details` ("Xem từng người") đóng; `todayMissing` rỗng thì `Hôm nay mọi người đã gửi`; `todayMissing` null thì `details` mở sẵn; người dùng tự đóng/mở thì render lại không ghi đè.
- [ ] Test: đang tải có khung chờ (L35) để bảng bên dưới không nhảy.
- [ ] Code, commit `feat(web): theo dõi báo cáo nằm ngay dưới bộ chọn kỳ`

### Task 3: Bảng thành viên sắp xếp được (L28)

**Files:** Modify `features/team/TeamTable.tsx`, `app/team.css`; Test `TeamTable.test.tsx`.

- [ ] Test thứ tự cột: Họ tên, Tổng, Tiền, các kênh, Ngày có BC; mọi `th` có `scope`.
- [ ] Test sắp xếp: chưa bấm thì giữ thứ tự API, không `th` nào có `aria-sort`; bấm `Tổng` thì giảm dần, bấm lại thì tăng dần, `aria-sort` đúng; `Họ tên` bấm lần đầu tăng dần theo `localeCompare(…, 'vi')`; bằng nhau thì giữ thứ tự API; dòng `Tổng` luôn ở `tfoot`; đang mở chi tiết một người thì sắp xếp không đóng. Đổi kỳ giữ cách sắp xếp.
- [ ] Code: nút trong `th`, mũi tên `aria-hidden`. File Excel xuất ra không đổi thứ tự cột.
- [ ] Commit `feat(web): sắp xếp bảng thành viên, Tổng và Tiền thấy được ở 375px`

### Task 4: Lịch rộng hơn (L11)

**Files:** Modify `features/schedule/{ScheduleScreen,HolidayPanel,ScheduleTable}.tsx`, `app/schedule.css`; Test `holiday-ui.test.tsx`, `ScheduleScreen.test.tsx`.

- [ ] Test: `HolidayPanel` là `details` đóng sẵn, đứng trước cảnh báo và bảng; dòng tóm tắt `n đợt sắp tới: <đợt gần nhất>`, không có thì `Chưa có ngày nghỉ lễ`; mở ra có danh sách, `Bỏ`, `Thêm` như cũ. Tải lỗi thì `LoadError` hiện ngoài `details`. Thêm hoặc bỏ xong khung vẫn mở. Hộp thoại nằm ngoài `details`.
- [ ] Code: bỏ `.sch-layout` hai cột; `W = { name: 180, role: 92, day: 76, tot: 76 }`. Đo ở 1440px: không ô nào bị cắt chữ, thấy ít nhất 2 tuần trọn. Nếu "OFF CHIỀU" bị cắt thì tăng `day`, không rút gọn chữ.
- [ ] Commit `feat(web): bảng lịch dùng hết bề rộng, ngày nghỉ lễ gập lại`

### Task 5: Tiêu đề lịch dính, hàng của mình nổi lên (L26)

**Files:** Modify `features/schedule/{ScheduleTable,ScheduleScreen}.tsx`, `app/schedule.css`; Test `ScheduleScreen.test.tsx`.

**Interfaces — Produces:** prop `meId?: string` của `ScheduleTable`.

- [ ] Test: hàng có `userId === meId` có class `me` và chữ `(bạn)`; người khác không có; không truyền `meId` thì không hàng nào.
- [ ] Code: từ 768px `.sch-wrap` cuộn hai chiều, `max-height: calc(100dvh - 120px)`; hai hàng tiêu đề dính trên, ô "Họ tên" dính cả hai chiều. Dưới 768px giữ như cũ. Khung cuộn có `tabIndex={0}` và `role="region"` kèm tên để cuộn được bằng bàn phím.
- [ ] Kiểm trên trang thật: hàng 1 cao đúng 48px cả khi có "Cao điểm" (mẫu đo 47px) (nếu cao hơn thì đổi `top` của hàng 2 theo); bấm cảnh báo thì ô đích không bị tiêu đề hay cột tên che (`scroll-padding`); cuộn hết bảng thì trang cuộn tiếp.
- [ ] Commit `feat(web): tiêu đề lịch dính khi cuộn, đánh dấu hàng của mình`

### Task 6: Đỏ chỉ còn cho lỗi (L27) và khoảng cách

**Files:** Modify `app/{schedule,team,kpi}.css`; Create `apps/web/src/app/schedule-status.css.test.ts`.

- [ ] Test: `schedule.css` không còn `--red`; `.sch-warn`, `.sch-chip.changed`, `td.bad` dùng `--amber`/`--amber-bg`; `.sch-chip.draft` dùng `--fill`.
- [ ] Code. Dấu `!` và chữ `lệch 40h` giữ nguyên nên không chỉ dựa vào màu. Đo tương phản viền `td.bad` với nền ô ≥ 3:1, sáng và tối; chưa đạt thì dùng `--ink` cho viền, không đổi `--amber`.
- [ ] Hàng công cụ lịch: chip phiên bản thẳng hàng với chip trạng thái (đang lệch 6px do `margin-bottom` của `.chips`). Chú thích dưới bảng, biểu đồ cách khung 12px (đang dính sát).
- [ ] Commit `fix(web): đỏ chỉ dùng cho lỗi, chú thích không dính khung bảng`

### Task 7: Kiểm toàn bộ và tài liệu

- [ ] `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`; sạch.
- [ ] Chụp 13 trang ở 1440 và 375, sáng và tối, **trước** (từ `main`) và **sau**, vào `docs/superpowers/specs/gd3-shots/`. So từng cặp; khác biệt ngoài plan thì sửa hoặc nêu ra.
- [ ] Chạy `tauri dev`, xem `/team` và `/schedule`.
- [ ] Cập nhật `DESIGN.md`, `docs/architecture.md`, `docs/specs/lich-lam-viec.md` nếu có tả bố cục, kết quả GĐ 3 trong lộ trình. Chạy `graphify update .`.
- [ ] Subagent review cả nhánh so với `main`; sửa Critical/Important bằng test trước.
- [ ] Commit `docs(web): kết quả GĐ 3`; dừng, chờ người dùng duyệt ảnh trước khi mở PR.

## Không làm ở GĐ 3

L25, L31, L32 (GĐ 4); P3 còn lại (L33, L34, phần Trưởng phòng mở vào team đầu của L35). Không đổi bảng "Tổng quan phòng".
