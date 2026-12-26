---
name: TS24-HTKH
description: Khung app kính mờ ấm trên ảnh nền nội thất, chữ Inter, một điểm nhấn teal.
colors:
  ink: "#161412"
  ink-dark: "#f5f1ec"
  muted: "#4b4640"
  muted-dark: "#cac2b8"
  faint: "#5f5850"
  faint-dark: "#9a9187"
  accent: "#14917f"
  accent-dark: "#3fc2ad"
  focus: "#a8330d"
  focus-dark: "#f68b5f"
  solid: "#181818"
  solid-dark: "#f5f1ec"
  on-solid: "#ffffff"
  on-solid-dark: "#161412"
  green: "#23a15b"
  red: "#e5484d"
  red-strong: "#c62f35"
  red-strong-dark: "#ff8a8d"
  link: "#0b6b61"
  link-dark: "#3fc2ad"
  amber: "#b98500"
  card-solid: "#efeae3"
  card-solid-dark: "#2a2622"
  chrome: "rgba(98, 90, 82, 0.55)"
  chrome-dark: "rgba(28, 24, 20, 0.45)"
  chrome-dock: "rgba(98, 90, 82, 0.85)"
  panel: "rgba(255, 255, 255, 0.72)"
  panel-dark: "rgba(20, 18, 16, 0.38)"
  glass-strong: "rgba(250, 248, 245, 0.94)"
  glass-strong-dark: "rgba(36, 32, 28, 0.92)"
  veil: "rgba(40, 30, 20, 0.14)"
  veil-dark: "rgba(10, 8, 6, 0.45)"
  dialog-scrim: "rgba(20, 14, 8, 0.22)"
  sheet-scrim: "rgba(20, 14, 8, 0.3)"
  image-mask: "#000000"
  search-inset: "rgba(0, 0, 0, 0.08)"
  orb-glow: "#1b4a44"
  orb-base: "#0b2622"
  orb-ink: "#bff3ea"
  login-shadow: "rgba(0, 0, 0, 0.3)"
  login-text-shadow: "rgba(0, 0, 0, 0.6)"
  login-sky: "#7dd3fc"
  login-sky-mid: "#38bdf8"
  login-sky-deep: "#0ea5e9"
  login-on-sky: "#04121c"
  login-ice: "#e0f2fe"
  login-red: "#f87171"
  login-red-ink: "#fecaca"
  login-autofill: "#0e1620"
  login-solid: "#0d131b"
typography:
  title:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.4px"
  display:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "28px"
    fontWeight: 600
  stat:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "24px"
    fontWeight: 600
  section:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 600
  body:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  control:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 500
  small:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  control-lg:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "17px"
    fontWeight: 500
  badge:
    fontFamily: "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  login-title:
    fontFamily: "'Space Grotesk', Inter, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
rounded:
  xs: "4px"
  menu-button: "8px"
  chip: "9px"
  input: "12px"
  popover: "14px"
  block: "16px"
  toast: "18px"
  card: "22px"
  dialog: "24px"
  panel: "42px"
  pill: "999px"
spacing:
  shell-gap: "18px"
  panel-pad: "38px"
  rail-w: "68px"
components:
  button-primary:
    backgroundColor: "{colors.solid}"
    textColor: "{colors.on-solid}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 18px"
  button-secondary:
    backgroundColor: "#f3f3f3"
    textColor: "#2f2b27"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 18px"
  button-danger:
    backgroundColor: "{colors.red-strong}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    height: "44px"
  chip:
    backgroundColor: "rgba(255, 255, 255, 0.42)"
    textColor: "#2f2b27"
    rounded: "{rounded.chip}"
    height: "32px"
    padding: "0 12px"
  chip-selected:
    backgroundColor: "{colors.solid}"
    textColor: "{colors.on-solid}"
  dialog:
    backgroundColor: "{colors.glass-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.dialog}"
    padding: "22px"
  popover:
    backgroundColor: "{colors.glass-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.popover}"
    padding: "5px"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "38px 38px 46px 72px"
  topbar:
    backgroundColor: "{colors.chrome}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    height: "62px"
---

# Design System: TS24-HTKH

> Phạm vi: khung app Mốc 13a (token, panel, rail, AppBar, dock, bảng lệnh, nút, chip, popover, thông báo, hộp thoại, đăng nhập) và trang nghiệp vụ Mốc 13b (bộ bề mặt trang). Token cũ Mốc 8 đã bỏ hẳn; test `src/app/legacy-tokens.css.test.ts` chặn dùng lại.

## Overview

**Creative North Star: "Cửa sổ kính mờ"**

App là một tấm kính mờ ấm đặt trên ảnh nền bàn làm việc tối (`public/bg/wallpaper.webp`, phủ lớp `--veil`). Nội dung nằm trên một panel kính lớn; rail, AppBar và dock là các viên thuốc kính khói chữ trắng nổi quanh panel. Màu giữ trung tính ấm, một điểm nhấn teal; nút chính là nền đặc gần đen (sáng) hoặc kem (tối). Mẫu được duyệt: `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-mockup.html`; chỉ lấy phong cách, mã tự viết.

Mật độ vừa, chữ 14px cho nội dung, điều khiển 44px. Mọi màu khai báo một lần bằng `light-dark()`; sáng, tối, theo hệ thống đều dùng cùng token.

**Key Characteristics:**
- Kính = lớp `::before` có `backdrop-filter`, nội dung nằm trên, không lọc chữ.
- Chrome (rail, AppBar, dock) là kính khói chữ trắng; panel là kính sáng chữ tối.
- Viên thuốc cho điều khiển và chrome, bo lớn cho vùng chứa.
- Không nhãn kicker phía trên h1.

## Colors

Trung tính ấm (nâu khói, kem) với một teal; cam chỉ cho vòng focus trong nội dung.

### Primary
- **Teal điểm nhấn** (`accent` #14917f sáng / #3fc2ad tối): trạng thái đang chọn, link, vòng xoay. Chữ trắng trên teal sáng chỉ 3.9:1, chỉ dùng cho chữ đậm hoặc UI.
- **Cam focus** (`--focus-content` #a8330d / #f68b5f): vòng `:focus-visible` 2px offset 2px trong panel và hộp thoại, 3.8:1 trên panel sáng (đo), 7.4:1 tối. Trên kính khói (AppBar, rail, dock) và toast ở nền sáng, vòng focus màu trắng. Cam cũ #ef6537 chỉ 1.8:1 trên panel nên đã bỏ.

### Neutral
- **Mực ấm** (`ink` #161412 / #f5f1ec): chữ chính. 17.3:1 và 14.5:1 trên `--glass-strong`.
- **Chữ phụ** (`muted` #4b4640 / #cac2b8): 8.8:1 và 9.0:1 trên `--glass-strong`; đo trên `--card` trong panel ≥ 5.2:1 sáng, ≥ 4.8:1 tối ở vùng ảnh nền sáng nhất.
- **Chữ mờ** (`faint` #5f5850 / #9a9187): ≥ 4.8:1 trên `--card` trong panel (tính), chỉ chữ phụ.
- **Link** (`link` #0b6b61 / #3fc2ad): đo trên `--card` 5.3:1 sáng, 6.8:1 tối. Nằm thẳng trên panel sáng chỉ 3.4–3.8:1: chữ bấm ở đó dùng `--ink` gạch chân (nhóm `.page-actions .text-btn` ở `globals.css`).
- **Nút đặc** (`solid` #181818 / #f5f1ec, chữ `on-solid`): nút chính và chip đang chọn.
- **Nền đặc cho ô dính** (`card-solid` #efeae3 / #2a2622): ô cột dính trong bảng, để chữ cuộn ngang không hiện xuyên.
- **Kính khói chrome** (`chrome`): AppBar; chữ trắng. Dock và rail nằm đè panel sáng nên đậm hơn (`chrome-dock`, alpha .85 ở nền sáng; nền tối giữ .45), hover tối đi thay vì sáng lên.
- **Kính panel** (`panel`): nền panel nội dung.
- **Kính đậm** (`glass-strong`): hộp thoại, menu, tooltip, bảng lệnh.
- Trạng thái: `green` #23a15b, `red` #e5484d, `amber` #b98500, mỗi màu có nền `-bg` nhạt. Chữ đỏ và xanh lá trên nền sáng chỉ 3.9 và 3.3:1, nên **không làm chữ**: chữ trạng thái là `--ink` trên nền `-bg`, màu chỉ ở chấm, icon, viền trái 3px.
- **Đỏ đậm** (`red-strong` #c62f35 / #ff8a8d, chữ `on-red` #fff / #3a0a0f, 5.4 và 7.5:1): nền nút đỏ; chữ mục xóa trong menu (5.1:1 trên `--glass-strong`).

### Named Rules
**The Alpha Budget Rule.** Alpha kính do độ tương phản chữ quyết định, không do thẩm mỹ. `--panel` sáng .72 để `--muted` đạt ≥5.3:1 trên ảnh nền tối (đo 2026-12-15); `--chrome` sáng .55 để chữ trắng trên AppBar đọc được, .85 ở dock và rail; `--glass-strong` .94 sáng / .92 tối. Không giảm alpha khi chưa đo lại.
**The Solid Sticky Rule.** Ô dính trong bảng dùng `--card-solid`, không dùng kính.
**The One Orange Rule.** Cam chỉ xuất hiện ở vòng focus và viền mục đang đứng trong menu, bảng lệnh, ô chọn Odoo (nền `--soft` chỉ khác mục kế 1.05:1); dùng `--focus`, không viết màu riêng (`focus-contrast.css.test.ts` kiểm).

## Typography

**Font:** Inter (qua `next/font/google`, subset latin + vietnamese, trọng số 400/500/600), dự phòng `-apple-system, 'Segoe UI', Roboto, sans-serif`. Một họ cho mọi vai trò.

**Character:** sạch, trung tính, dấu tiếng Việt đầy đủ; hệ thống không dùng chữ trang trí.

### Hierarchy
- **Tiêu đề trang** (600, 34px, 1.12, -0.4px): `.content h1`, từng từ vào trang bằng `wordIn`.
- **Nội dung** (400, 14px, 1.4): `body`.
- **Điều khiển** (500, 15px): nút, mục dock. Nút lớn 17px.
- **Nhỏ** (500, 13px): chip, tooltip rail.
- **Huy hiệu** (600, 12px, số tabular).

**Token** (`globals.css`, mọi file CSS chỉ dùng token, `scale-tokens.css.test.ts` chặn px viết tay):

| Token | px | Dùng cho |
|---|---|---|
| `--fs-badge` | 12 | huy hiệu, nhãn trong bảng |
| `--fs-small` | 13 | chip, tiêu đề cột, chú thích |
| `--fs-body` | 14 | nội dung |
| `--fs-control` | 15 | nút, ô nhập, bảng |
| `--fs-lead` | 17 | nút lớn, tên thẻ, tháng, dòng tổng (`control-lg`) |
| `--fs-section` | 20 | tiêu đề mục, hộp thoại, lời chào |
| `--fs-stat` | 24 | số trong thẻ |
| `--fs-display` | 28 | số trang chủ, h1 điện thoại |
| `--fs-title` | 34 | tiêu đề trang |

Ngoại lệ viết px: `.trend .n` 10px ở ≤640px (12 cột 22px không chứa được "1.234" ở 12px; số đầy đủ ở "Xem bảng số") và 32px của tiêu đề đăng nhập (`login-title`).

### Named Rules
**The No Kicker Rule.** Không đặt nhãn nhỏ (kicker, eyebrow) phía trên h1. Nhãn nhóm trang chủ (`Số liệu`, `Lối tắt`) chỉ cho screen reader (`visually-hidden`).

## Layout

`.shell` rộng `min(100% - 2*clamp(16px, 6vw, 140px), 1720px)`, đệm `18px 0 120px`, gap 18px; cả trang cuộn. Thứ tự: AppBar (cao 62px, lùi trái nửa `--rail-w` = 68px), `.frame` gồm rail (tâm trên mép trái panel, top 52px) và panel (đệm `38px 38px 46px 72px`, min-height 70vh), dock cố định giữa đáy (bottom 22px), thông báo ở `.toasts`.
Dưới 768px: rail thành hàng cố định ở đáy, dock nằm dưới AppBar. Dock là tab con của mục đang mở. Ảnh chụp 1920/1440/375, sáng/tối: `docs/superpowers/specs/moc-13-shots/13a/`.
Ảnh 13 trang nghiệp vụ (1440/375, sáng/tối, cả trang chủ của `staff`): `docs/superpowers/specs/moc-13-shots/13b/`; mẫu duyệt `docs/superpowers/specs/2026-12-15-moc-13b-pages-mockup.html`.

## Elevation & Depth

Độ sâu đến từ kính chồng lớp: ảnh nền, lớp phủ `--veil`, kính mờ, rồi vòng viền sáng 1.25px (`--edge`). Bóng chỉ để nhấc vật nổi lên khỏi nền.

### Shadow Vocabulary
- **Kính** (`--shadow-glass`: `0 30px 70px -34px rgba(40,28,16,.5)`): panel, rail, AppBar, dock.
- **Thẻ** (`--shadow-card`: inset sáng 1px + `0 18px 40px -30px`): thẻ trong panel.
- **Nổi** (`--shadow-pop`: `0 30px 70px -22px rgba(30,22,14,.42), 0 4px 14px -6px rgba(30,22,14,.12)`): hộp thoại, menu, tooltip, toast.
- **Chấm chỉ báo** (`--dot`: `0 8px 20px -8px rgba(0,0,0,.35)`): chỉ báo trắng của rail và dock.
- **Làm mờ**: `--blur` = `blur(30px) saturate(1.6)`; panel dùng ảnh `public/bg/wallpaper-blur.webp` đã làm mờ sẵn (tương đương `blur(44px) saturate(1.5)`).

### Named Rules
**The Before-Layer Rule.** Kính là `::before` (`inset:0; z-index:-1; border-radius:inherit`) mang `background`, `backdrop-filter`, viền và bóng; phần tử cha `isolation: isolate`. Chỉ viết `backdrop-filter`, **không viết tay `-webkit-backdrop-filter`**: Lightningcss gộp cặp thành chỉ bản có tiền tố và Chrome bỏ blur. Test `src/app/glass.css.test.ts` canh điều này.
**The Pre-Blurred Panel Rule.** Panel dài bằng cả trang nên không dùng `backdrop-filter`: `.panel-bg` (`clip-path` theo bo góc) chứa `::before` `position: fixed` vẽ ảnh nền mờ sẵn, `--veil` và `--panel`. Đo 2026-12-26 (không GPU, CPU chậm 4 lần, 60 dòng KPI): cuộn 12–15 → 60 khung/giây. Không dùng `background-attachment: fixed` (vẽ lại mỗi khung hình). Test `src/app/perf.css.test.ts` canh.
**The Opaque Fallback Rule.** `prefers-reduced-transparency: reduce` bỏ `backdrop-filter` và đổi sang nền đặc `light-dark()` (rail, AppBar, dock `#5f5850`/`#1c1814`; panel `#ebe5dd`/`#1e1a17`; bảng lệnh, tooltip `#faf8f5`/`#241f1c`), cả hộp thoại, popover, toast, đăng nhập.

## Shapes

Hai họ hình: viên thuốc (999px) cho nút, chip rail/dock/AppBar; góc lớn cho vùng chứa: panel 42px, hộp thoại 24px, toast 18px, popover 14px, thẻ skeleton 16px. Chip lọc 9px, nút ⋯ 8px. Viền kính 1.25px `--edge`. Token: `--r-xs` 4, `--r-menu` 8, `--r-chip` 9, `--r-input` 12, `--r-popover` 14, `--r-block` 16, `--r-toast` 18, `--r-card` 22, `--r-dialog` 24 (cả panel và AppBar ở điện thoại), `--r-panel` 42, `--r-pill` 999. Phần tử sát mép trong của thẻ dùng `calc(var(--r-card) - 1px)`. Ngoài token chỉ còn `50%` (hình tròn), `30%` (icon team), `0`, `inherit`. Biểu tượng rail là hình tròn 50px.

## Components

### Buttons
- **Shape:** viên thuốc, cao 44px (lớn 48px), đệm ngang 18px, chữ 15px/500.
- **Primary:** nền `--solid`, chữ `--on-solid`; hover nhấc 1px kèm bóng; nhấn co 0.97.
- **Secondary:** nền `--btn-soft`, chữ `--ink-2`; hover `--soft-2`.
- **Danger:** nền `--red-strong`, chữ `--on-red`.
- **Disabled:** opacity .55. Giảm chuyển động bỏ transition và co/nhấc.

### Chips
- Cao 32px, bo 9px, viền 1.25px `--line-2`, nền `--card`. Chọn (`aria-pressed=true` hoặc `aria-selected=true`): nền `--solid`, chữ `--on-solid`, không viền.

### Vùng chạm
- Dưới 768px hoặc `pointer: coarse` (điện thoại xoay ngang, máy tính bảng): mọi nút, chip, ô nhập, tab con, `summary` cao tối thiểu 44px. Khai báo trong khối `@media (max-width: 767px), (pointer: coarse)` cuối mỗi file CSS; `touch-target.css.test.ts` canh. Chuột ở màn rộng giữ cỡ gọn (chip 32, ô nhập 40, ô lịch 31).
- Ngoại lệ: nút chữ nằm trong câu ("Khôi phục" cạnh nhãn Template) tối thiểu 24px. Ô lịch chỉ cao 44px ở bản đang sửa; bản chỉ xem giữ hàng gọn.
- Ô lịch: đệm nằm trong `button` nên cả ô bấm được; viền hover, focus vẽ vào trong (`outline-offset: -2px`).

### Bộ bề mặt trang (Mốc 13b)
Không thêm class mới vào TSX: mỗi file CSS trang gom selector sẵn có thành rule nhóm.
- **Card:** nền `--card`, viền 1.25px `--edge`, bo 22px, `--shadow-card`; không blur. Khối lồng trong (ghi chú, cảnh báo, vùng thả, thẻ dòng 375px): bo 16px.
- **Bảng:** `th` 13px/500 `--muted`; viền dòng 1px `--line`; hover `--soft`; ô dính `--card-solid`; khung cuộn có `position: relative` để `.visually-hidden` trong bảng không thoát vùng cuộn.
- **Ô nhập riêng trang** (`.kin`, `.nf`, `.ts24-card input`): cao 40px, bo 12px, viền 1.25px `--line-input` (≥ 3:1, không dùng `--line-2`), nền `--soft`; focus viền `--ink-2` + vòng 4px cam 35%, kể cả khi ô đang lỗi (`.kin.invalid`).
- **Đỏ chỉ cho lỗi hệ thống và nút xóa.** Trạng thái nghiệp vụ dùng `--amber` (cảnh báo lịch, cảnh báo đối soát, "có thay đổi", "ô sửa chưa lưu") hoặc `--fill` ("Chưa công bố"). Dấu giảm so kỳ trước dùng `--amber`; chấm "Chưa gửi" là vòng rỗng `--ink`.
- **Cảnh báo, lỗi:** nền `--red-bg`/`--amber-bg`, chữ `--ink`, viền trái 3px màu trạng thái, bo 16px. Tải dữ liệu lỗi luôn dùng `components/LoadError` (câu lỗi + nút "Thử lại", bấm xong focus chuyển sang khối chứa nó), không ghi câu "chưa có dữ liệu". Khối là `<p>` phải có tiền tố `.content` để thắng `.content p`.
- **Trạng thái dòng** (TS24, lỗi ô KPI, tăng/giảm): chữ `--ink`, chấm/mũi tên/dấu ! mang màu; dòng lỗi nền `--red-bg`, chưa chắc nền `--amber-bg`. Lô TS24 đang chạy: khung `BatchNotice` nền `--amber-bg`, xong thì khung kết quả nhận focus. Trong hộp xác nhận, đoạn phải đọc trước khi bấm cũng nền `--amber-bg` (`highlight` của `ConfirmDialog`).
- **Không chỉ dựa vào màu:** chấm theo dõi báo cáo khác hình (đặc = đã gửi, rỗng = chưa gửi, nét đứt = nghỉ) và ghi ngày dưới chấm; ô lịch lệch 40h có dấu "!" và viền 2px `--ink` (amber sáng trên nền ô chỉ 2.3:1), ô vừa sửa gạch chân.
- **Chú thích `<p>` ngay dưới khung** bảng, biểu đồ cách khung 12px (luật chung ở `globals.css`).
- **Bảng lịch** từ 768px: khung cuộn riêng cao tối đa `100dvh - 120px`, hàng tiêu đề 1 cao đúng 48px, hàng 2 dính ở `top: 48px`; cột Họ tên 180, Chức vụ 92, ngày 76px ("OFF CHIỀU" rộng 63.8px). Bản đang sửa là `role="grid"`: một điểm Tab, đi giữa các ô bằng phím mũi tên, Home, End (`useCellGrid`).
- **Thanh cố định ở đáy** (rail dưới 768px, dock từ 768px): `html { scroll-padding-bottom: 92px }` để ô nhận Tab không nằm dưới thanh. Đổi chiều cao hay vị trí thanh thì đổi số này. Khung cuộn có cột dính thì đặt `scroll-padding-left` lớn hơn cột đó.
- **Biểu đồ cột:** số nằm trên cột, kèm "Xem bảng số" (`details`); không giấu số trong chú thích khi rê chuột.
- **Vùng thả file:** viền 1.25px nét đứt `--line-2`, nền `--soft`, bo 16px.
- **Màu ca lịch** (`--sch-*`, khai báo ở `.sch-main`): giữ hex riêng, chữ ca trên nền ca ≥ 4.6:1.

### Popover / Menu
- Rộng 200px, bo 14px, nền `--glass-strong`, blur, `--shadow-pop`, vào bằng `pop-in` 160ms.

### Toast
- Rộng 340px, bo 18px, nền #181818 84% pha trong, chữ trắng, vào bằng `toastIn` 0.5s spring.

### Dialog
- Rộng `min(520px, 100vw - 32px)`, đệm 22px, bo 24px, nền `--glass-strong`, `--shadow-pop`; nền sau chỉ phủ tối, không blur (blur cả màn hình làm máy yếu giật khi mở). Nút × tròn (`DialogClose`).

### Navigation
- **Rail:** viên thuốc dọc, nút tròn 50px, chữ trắng; mục đang chọn là chấm trắng `rail-ind` (trượt bằng `layoutId`), mục chọn chữ tối. Hover phóng 1.06 spring; tooltip `.tip` kính đậm bên phải.
- **AppBar:** `UserMenu` (avatar + lời chào), bảng lệnh Ctrl+K, `ThemeMenu`; kính khói chữ trắng.
- **Dock:** viên thuốc, mục cao 40px (màn chạm 44px), chữ 15px/500 trắng, đang chọn là nền trắng chữ #141414; huy hiệu 20px.
- **Nguồn chung:** `src/components/shell/nav.ts` cho rail, dock và bảng lệnh.

### Motion
Đường cong `--ease` `cubic-bezier(0.22,1,0.36,1)`, `--spring` `cubic-bezier(0.34,1.56,0.64,1)`. Keyframes: `rise`, `cardIn`, `rowIn`, `wordIn`, `popIn`, `railRise`, `dockIn`, `modalIn`, `toastIn`, `fade`. `prefers-reduced-motion: reduce` đổi vào trang, thẻ, dòng, chữ tiêu đề, rail, dock, toast, đăng nhập thành mờ dần 200ms, bỏ hover phóng/xoay và transition của nút, chip; vòng xoay quay chậm 2.4s. Không animate `filter`: chỉ `opacity`, `transform` (và `clip-path` ở `rowIn`).

## Do's and Don'ts

### Do:
- **Do** dựng kính bằng `::before` + `backdrop-filter`, cha `isolation: isolate`.
- **Do** dùng token (`--panel`, `--chrome`, `--glass-strong`, `--card-solid`), không viết rgba tay trong trang.
- **Do** dùng `--card-solid` cho ô dính; đo lại tương phản khi đổi alpha.
- **Do** để vòng focus 2px offset 2px đạt ≥ 3:1 trên mọi nền: cam đậm trong nội dung, trắng trên kính khói.
- **Do** viết mọi chữ giao diện bằng tiếng Việt có dấu.

### Don't:
- **Don't** viết tay `-webkit-backdrop-filter`.
- **Don't** đặt nhãn kicker phía trên h1.
- **Don't** dùng `--red`/`--green`/`--amber` làm chữ thường (3.9, 3.3, ~3:1 trên nền sáng); chữ `--ink`, màu ở chấm hoặc icon.
- **Don't** thêm hover phóng/xoay mà không tắt trong `prefers-reduced-motion`.
- **Don't** dùng lại tên token Mốc 8 (`--label`, `--secondary`, `--danger`...): test chặn.

## Ghi chú thực trạng (không chuẩn hóa)

- Đo tương phản 2026-12-15 (Playwright, nền lấy mẫu dưới chữ, phân vị 10/50/90, 1440px): `--muted` sáng 5.2–8.1, tối 4.8–10.4; `--link` 5.3 / 6.8; chữ `--ink` trên `--red-bg`/`--amber-bg` sáng 15.8–16.7, tối 7.2–14.8. Tauri: chưa kiểm.
- Dấu ✓ (đo lại 2026-12-15, cùng cách, phân vị 10/50/90): "Vừa gửi" trang `/kpi` (`.sent-row .tick`) với `--green` chỉ đạt sáng 2.34–2.84 (dưới 3:1), tối 4.4–8.8; đổi sang `--ink`: sáng 12.9–15.7, tối 7.4–14.6. "✓ Đã đóng" trang `/ts24/close` (`.ts24-tk-state`, chữ thừa hưởng `--ink`): sáng 9.8–10.5, tối 15.9–17.0, giữ nguyên.
- Đo 2026-12-23 (Playwright, phân vị 5 nền dưới chữ, 1440 và 375, nhiều vị trí cuộn), nền sáng: chữ dock ≥ 4.9, huy hiệu ≥ 8.1 (nền tối ở giao diện sáng, đo cả khi dock đè bảng TS24; chỉ đo ở 1440), icon rail ≥ 5.0, "Xem bảng số" ≥ 10.2, "Xóa toàn bộ nháp" ≥ 9.8, dấu `*` ≥ 13.1, lời chào khi mở menu ≥ 5.4; nền tối đều ≥ 9.3.
- `--avatar-bg` #3dd6c0 là giá trị gõ tay, ngoài token kính.

## Trang đăng nhập (2026-12-15)

Trang đăng nhập là cảnh tối cố định, không theo giao diện sáng/tối (`color-scheme: dark` trên `.login-page`), dựa theo mẫu "glassy login v3" của CodeXr UI; số đo lấy từ mẫu, CSS và component tự viết.

- Thẻ kính tối 580px, padding 30/42/26, `blur(22px) saturate(1.4)`, viền `rgba(200,232,255,.24)`, ánh xanh mờ ở đỉnh.
- Góc trên trái và dưới phải vát 64px (`corner-shape: bevel`, 44px ở ≤767px); trong mỗi góc vát có một mảnh kính tam giác trang trí (`.login-shard`, `aria-hidden`). Trình duyệt chưa hỗ trợ `corner-shape` giữ góc tròn 24px và ẩn mảnh kính.
- Tiêu đề Space Grotesk 700 32px, chữ thứ hai màu xanh trời `#7dd3fc`. Ô nhập 44px, có icon thư/ổ khóa, nút con mắt hiện mật khẩu.
- Nút gửi là màu nhấn riêng của trang này: gradient xanh trời `#7dd3fc → #0ea5e9`, chữ `#04121c`, bóng xanh. Không dùng màu này trong khung app (khung app giữ teal).
- Chuyển động (đo từ mẫu, tự viết):
  - Viền sáng chạy quanh thẻ: dải `conic-gradient` quay theo `@property --rim-angle` (10s một vòng, 3 vòng rồi dừng), chỉ hiện trên viền nhờ `mask-composite: exclude`, kèm một lớp quầng nhòe.
  - Vệt sáng lướt chéo qua thẻ một lần khi vào trang (1.5s).
  - Hai mảnh kính trôi ±3px (6s, qua lại).
  - Thẻ nghiêng 3D theo con trỏ chuột, tối đa 6° mỗi trục, `perspective(1200px)`. Chỉ áp khi đang rê chuột (`[data-tilt]`); khung thẻ đo một lần lúc con trỏ vào.
  - Nút gửi nhấc 2px khi rê chuột.
  - Giảm chuyển động: tắt tất cả các chuyển động trên.
