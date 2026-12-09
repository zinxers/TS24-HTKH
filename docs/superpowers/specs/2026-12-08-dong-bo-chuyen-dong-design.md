# Đồng bộ chuyển động, trạng thái chờ và chuyển trang (thiết kế)

- Ngày: 2026-12-08
- Nhánh: `feat/motion-dong-bo`
- Demo đã duyệt: `.superpowers/brainstorm/motion-demo/motion-gap-demo.html` (cột "Đề xuất")
- Nguồn tham khảo (chỉ đọc): HTKH-KPI `app/src/ui/Styles.html`, `Dash.html`, `ViewReport.html`, `Client.html`,
  `docs/superpowers/specs/2026-11-13-ts24-button-loading-design.md`

## 1. Vì sao

Trưởng phòng đánh giá bản mới kém chỉn chu hơn HTKH-KPI. Bản cũ có các khối lần lượt nổi lên khi vào trang, biểu đồ mọc dần,
nút báo "Đang …" khi chờ, thông báo trượt vào/ra. Bản mới chỉ làm mờ dần cả tấm nội dung, còn lại hiện ra tức thì.
Yêu cầu tối thiểu là ngang bản cũ, tốt hơn càng tốt, và phải tôn trọng `prefers-reduced-motion`.

## 2. Mục tiêu, không làm, thất bại nếu

Mục tiêu:
- Vào trang: các khối của trang lần lượt nổi lên.
- Khung chờ đổi sang dữ liệu: danh sách (thẻ, dòng bảng) nổi lên lần lượt, không hiện giật.
- Biểu đồ: sparkline vẽ nét rồi tô vùng; thanh tỉ lệ (`.home-meter`) mọc từ trái.
- Nút đang chạy: vòng xoay, chữ "Đang …", `aria-busy`; các nút liên quan bị khóa.
- Dòng báo lỗi (`.banner-error`) trượt vào; thông báo chung của khung app trượt vào và ra.
- Giảm chuyển động: bỏ di chuyển, giữ mờ dần ngắn và báo hiệu đang chạy.

Không làm:
- Hiệu ứng nổi lên khi cuộn (`.reveal` của bản cũ): app dùng hằng ngày, không nên bắt chờ khi cuộn.
- Hệ toast mới; thanh tiến trình đầu trang; lớp phủ toàn màn hình.
- Không đụng các phần đã ngang bản cũ: hộp thoại vào/ra, popover, ngăn kéo 375px, thanh bên co giãn, thẻ nổi khi rê chuột,
  khung chờ lấp lánh.
- Không sửa `components/shell/nav.ts`, `TopBar.tsx`, `features/ts24/**`, `app/(pages)/(app)/ts24/**`
  (session TS24 Helpdesk đang sửa). Hiệu ứng vào trang vẫn tự áp cho trang TS24 vì nằm ở `AppShell`.

Thất bại nếu:
- Người dùng phải chờ hiệu ứng mới thao tác được (tổng độ trễ lần lượt vượt 200ms, một hiệu ứng vượt 600ms).
- Bật "giảm chuyển động" mà không còn gì báo nút đang chạy, hoặc nội dung bị ẩn (opacity 0) không hiện lại.
- Nút kẹt ở trạng thái chờ sau lỗi.
- Popover/menu `position: fixed` trong nội dung bị lệch sau khi hiệu ứng xong.

## 3. Phương án

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. CSS là chính (đã chọn)** | Nhịp và kiểu ở một file `motion.css` (biến + class), đổi sau này không đụng màn hình; không thêm JS; chép được từ bản cũ | Không có hiệu ứng thoát khi gỡ phần tử, không có hiệu ứng bố cục; lần lượt dựa vào thứ tự phần tử con |
| B. `motion/react` cho từng màn | Có thoát, bố cục, ngắt giữa chừng êm | Sửa nhiều TSX, thêm JS, đổi thư viện phải sửa lại mọi màn, dễ đụng file TS24 |

Người dùng chọn A, với các điểm sửa theo tham vấn impeccable (app thao tác: chuyển động phục vụ phản hồi và trạng thái,
chuyển màn 300–500ms, lần lượt có giới hạn, giảm chuyển động là bớt di chuyển chứ không tắt hết).
Thư viện `motion` (ADR-0011) giữ cho thanh bên, ngăn kéo và chỗ cần hiệu ứng thoát (thông báo của `AppShell`).
Không cần ADR mới: không thêm package, không đổi luật phụ thuộc.

## 4. Thiết kế

### 4.1 Token (`app/motion.css`, `:root`)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--ease-reveal` | `cubic-bezier(.28,.11,.32,1)` (đã có) | vào trang, lần lượt |
| `--ease-out` | đã có trong dự án, dùng lại | biểu đồ, dòng báo vào |
| `--t-rise` | `450ms` | nổi lên |
| `--rise-y` | `20px` | khoảng trượt khi nổi lên |
| `--t-stagger` | `50ms` | cách nhau giữa hai phần tử liền kề |
| `--t-chart` | `600ms` | sparkline, thanh tỉ lệ |
| `--t-base` | `220ms` | dòng báo vào |
| `--t-exit` | `150ms` | dòng báo ra |

Keyframes: `rise` (từ `opacity:0; translateY(var(--rise-y))`), `fade-in` (đã có ở `dialogs.css`, dùng lại), `draw`
(nét SVG từ `stroke-dashoffset` đầy), `grow-x` (`scaleX(0)`), `banner-in` (từ `opacity:0; translateY(-8px)`).
Mọi animation dùng `backwards` để `:hover` transform không bị đè.

### 4.2 Vào trang

- `AppShell`: phần nội dung đổi từ `motion.div` (mờ dần 12px, 350ms) sang thẻ thường có `key={pathname}` và class
  `view-enter`, để đổi trang thì gắn lại và CSS chạy lại.
- `.view-enter > *`: `rise` với `--t-rise`; con thứ 2, 3, từ 4 trễ 50/100/150ms. Các màn trả về fragment
  (`PageHead`, rồi các khối) nên con trực tiếp của `.content` chính là các khối của trang.
- `useReducedMotion` trong `AppShell` không còn dùng thì bỏ.

### 4.3 Lần lượt cho danh sách (`.stagger`)

- `.stagger > *`: `rise`; con 2, 3, 4, từ 5 trễ 50/100/150/200ms (bằng `:nth-child`, không cần biến theo dòng).
- Gắn bằng bộ chọn CSS trong `motion.css`, không sửa TSX: `.stat-row`, `.team-cards`, `.home-stats` (trừ ô khung chờ
  `.sk`) và `tbody` của các bảng chỉ đọc `.team-table`, `.sum-table`, `.rate-table`, `.rep-table`, `.rc-table`,
  `.accounts-table`, `.sent-table`. Các phần này chỉ render khi đã có dữ liệu nên hiệu ứng chạy đúng lúc dữ liệu về.
  Dòng có `key` ổn định nên tải lại (đổi kỳ) không chạy lại; chỉ dòng mới thêm mới nổi lên.
- Không áp cho bảng đang nhập (`.entry-table`, bảng lịch `.sch-table`) và bảng TS24: thêm dòng không được trễ.
- Chữ "Đang tải…" ở `TeamTable`, `DeptOverviewPanel` giữ nguyên: đó là báo tải lại khi đã có dữ liệu, lần đầu đã
  dùng `ContentSkeleton`.

### 4.4 Biểu đồ

- `Sparkline`: thêm `pathLength="1"` cho `polyline` để `.spark .line` chạy `draw` (dasharray 1) trong `--t-chart`,
  trễ 150ms; `.area` mờ dần sau khi nét gần xong.
- `.home-meter > span`: `grow-x`, gốc bên trái, `--t-chart`, trễ 150ms.

### 4.5 Nút đang chạy

- Kiểu dùng chung trong `motion.css`: `.btn[aria-busy='true']` hiện con `.spinner` cạnh chữ; `.spinner` dùng
  `currentColor` để hợp mọi kiểu nút (hiện `.spinner` gắn màu `--on-accent`, chỉ đúng nút chính).
- Mẫu ở TSX: `disabled={busy}`, `aria-busy={busy}`, khi bận hiện `<span className="spinner" aria-hidden="true" />` và
  chữ "Đang …" theo việc (Đang lưu…, Đang công bố…, Đang tạo file…, Đang xử lý…).
- Áp cho nút bất đồng bộ ngoài TS24: `ConfirmDialog`, `FormDialog` (nút xác nhận), `ScheduleScreen` (lưu nháp,
  công bố, tạo lịch…), `YearPlanDialog`, `LogoutButton`, nút tải file ở báo cáo nếu có trạng thái chờ.
  Các nút khác cùng nhóm bị khóa như hiện nay.
- Session TS24 Helpdesk dùng lại kiểu này cho nút TS24 (ghi chú bàn giao trong thư mục ghi chú chung).

### 4.6 Dòng báo

- `.banner-error`: `banner-in` trong `--t-base` khi gắn vào (CSS thuần, áp cho mọi màn).
- Thông báo chung của `AppShell` (`notice`): bọc `AnimatePresence` để có thêm trượt ra trong `--t-exit`.
  Các dòng báo khác chỉ có hiệu ứng vào (gỡ ra tức thì): muốn có hiệu ứng ra phải sửa từng màn, không đáng.

### 4.7 Giảm chuyển động

Thay khối `@media (prefers-reduced-motion: reduce)` ở `shell.css` (đang `animation: none !important` cho mọi thứ) bằng
quy tắc gom ở `motion.css`:
- `--rise-y: 0px; --t-rise: 200ms`, bỏ mọi độ trễ lần lượt: còn mờ dần ngắn.
- Sparkline, thanh tỉ lệ: đổi sang `fade-in` 200ms, không mọc, không vẽ nét.
- Dòng báo: chỉ mờ vào/ra.
- `.spinner`: vẫn quay, chậm 2.4s (giữ quy tắc đang có ở `globals.css`).
- Shimmer khung chờ: dừng (đứng yên màu nền).
- Các quy tắc riêng đang có (hover không nhấc, ngăn kéo không trượt, hộp thoại chỉ mờ) giữ nguyên.

## 5. Kiểm tra

- Test (vitest, jsdom): `AppShell` gắn `view-enter` và đổi `key` theo đường dẫn; nút trong `ConfirmDialog`/`FormDialog`
  có `aria-busy` và chữ "Đang …" khi bận; `Sparkline` có `pathLength`; test đọc `motion.css`/`shell.css` giữ các quy tắc giảm chuyển
  (không còn `animation: none !important` toàn cục). CSS không test bằng jsdom; kiểm bằng mắt.
- `pnpm turbo lint typecheck test`, `pnpm depcruise` sạch.
- Chụp web desktop và 375px ở trang chủ, KPI theo team, Lịch làm việc, Tài khoản; quay hoặc chụp nút đang chạy; bật
  giả lập giảm chuyển động (DevTools) và chụp lại. Người dùng duyệt.
- Chưa kiểm được: app Tauri (chưa dựng), Windows 10.

## 6. Quyết định của người viết (người dùng kiểm khi đọc)

- "Từ 4" ở `.view-enter` nghĩa là con thứ 4 trở đi cùng trễ 150ms; `.stagger` từ con 5 trở đi cùng 200ms.
- Quy tắc giảm chuyển động gom một khối `@media` trong `motion.css`; xóa hẳn khối `animation: none !important` ở
  `shell.css`, nếu không nó đè quy tắc mới.
- Lần tải đầu: khung chờ nổi lên, rồi trang thật nổi lên lần nữa khi có người dùng (hai lần vào). Chấp nhận, vì chỉ xảy ra
  một lần mỗi phiên và khung chờ chỉ hiện ngắn.
- Ghi chú bàn giao cho session TS24 Helpdesk nằm ở thư mục ghi chú chung của nhóm session (`motion-gap.md`), không nằm trong repo.

## 7. Để người làm tự quyết

- Gom kiểu nút bận vào một component nhỏ hay viết thẳng trong từng nút; chọn cách ít sửa nhất mà nhất quán.
- Tên keyframes, miễn không trùng keyframes đang có (`fade-in`, `slide-up`, `pop-in`… ở `dialogs.css`).
