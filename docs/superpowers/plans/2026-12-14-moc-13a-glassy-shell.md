# Mốc 13a: Khung app kính mờ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay khung app web (nền, AppBar, thanh điều hướng, dock tab con, panel, hộp thoại, menu, nút, thông báo, đăng nhập, chuyển động) bằng giao diện kính mờ theo mẫu đã duyệt; các trang nghiệp vụ giữ nguyên, chỉnh ở 13b.

**Architecture:** Token mới trong `globals.css` (giữ tên token cũ làm alias để CSS trang chưa sửa vẫn chạy tới 13b). `nav.ts` thành mô hình mục + tab con dùng chung cho Rail, SubDock và bảng lệnh. `AppShell` dựng khung: AppBar (`TopBar`), `Rail` (thay `Sidebar` + `Drawer`), panel, `SubDock`, toast. Không đổi API, `packages/*`, hook dữ liệu.

**Tech Stack:** Next.js (App Router), React, CSS thuần, `motion/react` (đã có), `next/font/google` (Inter), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-design.md` · Mẫu đã duyệt: `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-mockup.html` (số đo CSS lấy từ file này) · Ảnh: `docs/superpowers/specs/moc-13-shots/`.

## Global Constraints

- Mọi chữ giao diện tiếng Việt có dấu; giữ nguyên nhãn hiện có (`Trang chủ`, `Báo cáo KPI`, `KPI của tôi`, `Đơn giá KPI`, `KPI theo team`, `TS24 Helpdesk`, `Tạo từ ảnh`, `Ticket`, `Email`, `Đóng ticket`, `Cấu hình TS24`, `Lịch làm việc`, `Báo cáo tổng hợp`, `Quản lý tài khoản`).
- Giá trị CSS lấy đúng từ khối `:root` / `:root[data-theme=dark]` của file mẫu (chrome `rgba(98,90,82,.30)`, blur `blur(30px) saturate(1.6)`, panel `rgba(255,255,255,.14)` blur 44, card `rgba(255,255,255,.42)`, viền `1.25px rgba(255,255,255,.55)`, radius 42/24/22/16/12/9/999, `--ease cubic-bezier(.22,1,.36,1)`, `--spring cubic-bezier(.34,1.56,.64,1)`, accent `#14917f`, focus `#ef6537`).
- Bề rộng khung: `width: min(100% - 2*clamp(16px, 6vw, 140px), 1720px)`; `--rail-w: 68px`; tâm rail nằm đúng mép trái panel; AppBar thẳng mép trái panel. Lớp kính `::before` của panel phải bám đúng hộp của panel (`.panel { position: relative }`).
- Breakpoint hẹp: `(max-width: 767px)` (giữ như `useMediaQuery` hiện có).
- Theme: giữ `data-theme` + cookie hiện có; mọi màu qua token; `prefers-reduced-motion` chỉ fade; `prefers-reduced-transparency` bỏ blur, dùng `--glass-strong`.
- Giao diện chỉ gợi ý quyền: mục `lead` ẩn với `staff` qua `navFor`/`sectionsFor`.
- Không import `features/` từ `components/` (quy ước dự án; `.dependency-cruiser.cjs` hiện không có luật này nên CI không bắt được — tự kiểm bằng `rg "features/" apps/web/src/components`). Thành phần cần dữ liệu tính năng truyền qua prop từ `app/(pages)/(app)/layout.tsx`.
- **Mỗi commit phải xanh** (`typecheck` + `test` của web): task nào đổi interface thì sửa luôn nơi gọi trong cùng task.
- jsdom: `Element.prototype.scrollIntoView` và `HTMLDialogElement.prototype.showModal/close` có thể thiếu; kiểm `apps/web/vitest.setup.ts` và stub ở đó (Task 2 Step 0) thay vì stub rải rác trong từng test.
- Cuộn: cả trang cuộn như mẫu đã duyệt (không cuộn trong panel); spec mục 3 đã sửa theo.
- Ảnh nền: `apps/web/public/bg/wallpaper.webp` (đã có, nguồn `public/bg/CREDITS.md`).
- Mỗi task một commit, Conventional Commits scope `web`. Kiểu xuống dòng LF.
- **Xóa file cần người dùng đồng ý trước** (quy tắc dự án): Task 6 xóa `components/shell/Sidebar.tsx`, `Sidebar.test.tsx`, `Drawer.tsx`, `Drawer.test.tsx`, `lib/sidebar.ts`, `lib/sidebar.test.ts`, `features/ts24/Ts24Tabs.tsx`, `Ts24Tabs.test.tsx`. Đã xin ở bước duyệt plan; nếu chưa có đồng ý thì dừng trước task đó.

## Review Focus

1. Người dùng `staff` mở `/team` bằng URL: Rail vẫn sáng mục KPI, dock không hiện tab `KPI theo team` cho staff nhưng không lỗi (test ở Task 2).
2. Đường dẫn có dấu `/` cuối hoặc trang con lạ (`/ts24/abc`, `/kpi/`): mục và tab đúng hoặc không tab nào sáng, không crash (test ở Task 2).
3. Ctrl+K khi đang gõ trong ô nhập hoặc khi một `dialog` khác đang mở: không mở bảng lệnh chồng lên hộp thoại đang mở (test ở Task 5).
4. Thông báo chung (`notice`) dài nhiều dòng trên 375px: toast không tràn màn hình và không che dock rail (CSS `max-width: calc(100vw - 32px)`, `bottom` trên rail; kiểm ở ảnh chụp Task 9).
5. `me` chưa tải: AppBar không hiện lời chào/avatar rỗng, Rail không có mục, dock ẩn — skeleton giữ như cũ (test ở Task 6).

---

### Task 1: Token, ảnh nền, font, nền trang

**Files:**
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/app/layout.tsx`
- Test: `apps/web/src/app/layout.test.tsx`

**Interfaces:**
- Produces: token CSS dùng ở mọi task sau: `--chrome --chrome-hover --chrome-inset --panel --card --soft --soft-2 --edge --edge-soft --glass-strong --ink --ink-2 --muted --faint --line --line-2 --solid --on-solid --btn-soft --accent --focus --green --green-bg --red --red-bg --amber --amber-bg --veil --blur --shadow-glass --shadow-card --shadow-pop --dot --ease --spring --rail-w --logo-shield-l --logo-shield-r --logo-check`. Biến font `--font-inter` trên `<html>`.

Phần CSS kiểm bằng build + ảnh chụp ở Task 9; phần font có test.

- [ ] **Step 0: Failing test** trong `app/layout.test.tsx`: thêm `vi.mock('next/font/google', () => ({ Inter: () => ({ variable: 'font-inter' }) }))`; test mới: phần tử `html` trả về có `props.className` chứa `font-inter`. Chạy → FAIL.
- [ ] **Step 1:** Trong `globals.css` thêm các token trên với giá trị sáng/tối đúng như file mẫu, dùng `light-dark()` như file hiện tại (giữ `:root[data-theme]` override). Giữ token cũ (`--bg --group --label --secondary --separator --accent-hover --on-accent --link --ring --danger --on-danger --danger-bg --success --shell* --on-shell* --row-hover --skeleton* --avatar-bg --on-avatar --spark-fill --tile-icon-bg --login-*`) nhưng trỏ sang giá trị mới cùng vai trò (ví dụ `--label: var(--ink)`, `--secondary: var(--muted)`, `--separator: var(--line-2)`, `--danger: var(--red)`, `--danger-bg: var(--red-bg)`, `--success: var(--green)`, `--ring: color-mix(in srgb, var(--focus) 35%, transparent)`) và ghi lại tỉ lệ tương phản trong comment như file đang làm. `--accent` giữ tên nhưng thành teal mới.
- [ ] **Step 2:** `body`: font `var(--font-inter), -apple-system, "Segoe UI", Roboto, sans-serif`, 14px/1.4, màu `--ink`, nền `#d6cdc1`; `body::before` ảnh `/bg/wallpaper.webp` `center/cover` cố định `z-index:-2`; `body::after` `var(--veil)` `z-index:-1`. `:focus-visible` outline 2px `--focus` offset 2. `::selection` pha accent 30%. `.content`: bỏ `max-width: var(--page-max)` và padding (panel đã có padding ở Task 6); xóa token `--page-max`, `--gutter` (chỉ `.content` dùng).
- [ ] **Step 3:** `layout.tsx`: `import { Inter } from 'next/font/google'`; `const inter = Inter({ subsets: ['latin', 'vietnamese'], weight: ['400', '500', '600'], variable: '--font-inter', display: 'swap' })`; `<html className={inter.variable} …>`.
- [ ] **Step 4:** Chạy `pnpm --filter @ts24-htkh/web typecheck` và `pnpm --filter @ts24-htkh/web test` → đạt (chưa đổi hành vi).
- [ ] **Step 5: Commit** `feat(web): token kính mờ, ảnh nền và font Inter`

### Task 2: Mô hình mục và tab con trong `nav.ts`

**Files:**
- Modify: `apps/web/src/components/shell/nav.ts`
- Test: `apps/web/src/components/shell/nav.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface NavTab { href: string; label: string; lead?: boolean }
  export interface NavSection { href: string; label: string; icon: NavIcon; lead?: boolean; tabs?: NavTab[] }
  export const NAV_SECTIONS: NavSection[];
  export function sectionsFor(role: Role): NavSection[];          // bỏ mục lead với staff, và bỏ tab lead với staff
  export function activeSection(pathname: string): NavSection | null;
  export function isTabActive(href: string, pathname: string): boolean;
  ```
  **Giữ nguyên** `navFor`, `NAV_ITEMS`, `isActive` và test của chúng: trang chủ (`app/(pages)/(app)/page.tsx`, mục Lối tắt) còn dùng `navFor`; dọn ở 13b. `NavIcon` giữ nguyên.

Dữ liệu `NAV_SECTIONS` (thứ tự này):
`/` Trang chủ `home` · `/kpi` Báo cáo KPI `kpi` tabs [`/kpi` Báo cáo KPI, `/kpi/mine` KPI của tôi, `/kpi/rates` Đơn giá KPI, `/team` KPI theo team (lead)] · `/ts24` TS24 Helpdesk `ts24` tabs [`/ts24/images` Tạo từ ảnh, `/ts24/ticket` Ticket, `/ts24/email` Email, `/ts24/close` Đóng ticket, `/ts24/settings` Cấu hình TS24] · `/schedule` Lịch làm việc `schedule` · `/reports` Báo cáo tổng hợp `reports` lead · `/accounts` Quản lý tài khoản `accounts` lead.

- [ ] **Step 0:** Trong `apps/web/vitest.setup.ts` (tạo nếu chưa có và nối vào `vitest.config`): stub `Element.prototype.scrollIntoView ??= () => {}`; nếu jsdom thiếu `HTMLDialogElement.prototype.showModal/close` thì stub đặt/bỏ thuộc tính `open`. Bỏ stub `scrollIntoView` cục bộ trong test nào trùng. Chạy test web → vẫn PASS.
- [ ] **Step 1: Write the failing tests** trong `nav.test.ts`:
  - `sectionsFor('staff')` → href `['/', '/kpi', '/ts24', '/schedule']`, tab của `/kpi` không có `/team`.
  - `sectionsFor('manager')` và `sectionsFor('head')` → đủ 6 mục, tab `/kpi` có `/team`.
  - `activeSection('/')?.href === '/'`; `activeSection('/kpi/mine/')?.href === '/kpi'`; `activeSection('/team')?.href === '/kpi'`; `activeSection('/ts24/abc')?.href === '/ts24'`; `activeSection('/kpix')` → `null`; `activeSection('/khong-co')` → `null`.
  - `isTabActive('/kpi', '/kpi/mine')` → `false`; `isTabActive('/kpi/mine', '/kpi/mine/')` → `true`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test -- nav.test` → FAIL (`sectionsFor` không có).
- [ ] **Step 3:** Cài đặt. Với `p` = đường dẫn đã bỏ `/` cuối (trừ `/`): mục `/` chỉ khớp `p === '/'`; mục khác khớp khi `p === href` hoặc `p.startsWith(href + '/')` hoặc `p` bằng/nằm dưới (`tab.href + '/'`) một tab của mục. `isTabActive`: `p === tab.href`.
- [ ] **Step 4:** Chạy lại → PASS. Test cũ của `navFor`/`isActive` giữ nguyên.
- [ ] **Step 5: Commit** `feat(web): nav.ts nhóm mục và tab con`

### Task 3: Nút, menu, hộp thoại, toast (CSS + nút đóng ×)

**Files:**
- Modify: `apps/web/src/app/controls.css`, `apps/web/src/app/dialogs.css`
- Modify: `apps/web/src/components/ConfirmDialog.tsx`, `apps/web/src/components/FormDialog.tsx`
- Test: `apps/web/src/components/ConfirmDialog.test.tsx`, `apps/web/src/components/FormDialog.test.tsx`

**Interfaces:**
- Produces: class CSS `.btn` (`.btn-primary` = solid đen, `.btn-secondary` = soft, `.btn-danger` = đỏ) giữ tên cũ; `.btn-lg` (cao 48, 17px/500 như mẫu, dùng ở card và đăng nhập); `.chip`; `.dialog-x` (nút × tròn 34 góc phải); `.toast`, `.toasts` (dùng ở Task 6); `.popover` (menu kính).

- [ ] **Step 1: Failing tests:**
  - ConfirmDialog: `getByRole('button', { name: 'Đóng' })` tồn tại; bấm → `onCancel` gọi 1 lần; khi `busy` thì nút `Đóng` `disabled`.
  - FormDialog: nút `Đóng` bấm → `onCancel` gọi (sau animation, dùng `waitFor` như test Hủy hiện có); `busy` → `disabled`.
- [ ] **Step 2:** Chạy 2 file test → FAIL.
- [ ] **Step 3:** Thêm `<button type="button" className="dialog-x" aria-label="Đóng" onClick={…} disabled={…}>` với icon × SVG nét 1.8 (16px) ngay đầu `<dialog>`; ConfirmDialog dùng cùng điều kiện với nút Hủy (`busy || !open`), FormDialog dùng `cancel` và `busy`. Focus đầu tiên của ConfirmDialog vẫn là nút Hủy.
- [ ] **Step 4:** CSS theo mẫu: `dialog::backdrop` `rgba(20,14,8,.22)` + `blur(6px)` fade .3s; hộp `--glass-strong` + `--blur`, viền `--edge`, radius 24, `--shadow-pop`, vào bằng `modalIn` (translateY 30px, scale .94, .45s `--spring`); giữ class `closing` của `animateOut` (ra: fade + translateY 12px .18s). `.btn` cao 44, 15px/500 (cỡ gọn cho trang dày dữ liệu và hộp thoại; spec mục 5 cho phép); `.btn-lg` cao 48, 17px/500, padding 0 22; radius 999, hover solid nhấc 1px + bóng, soft nền `--soft-2`, `:active` scale .97, `white-space: nowrap`. `.popover` `--glass-strong` blur radius 14, dòng radius 10, hover/`aria-checked` nền `--soft`. `.toasts` cố định góc dưới phải (`right: 24px; bottom: 24px`, z-index trên dock); `.toast` theo mẫu (rộng 340, `max-width: calc(100vw - 32px)`, radius 18, nền `color-mix(in srgb,#181818 84%,transparent)` + blur, icon tròn 30 `--red`, nút × opacity .5→1, vào `toastIn`). `.dialog-x` hover xoay 90°. Thêm `@media (prefers-reduced-transparency: reduce)` cho hộp thoại, popover, toast: bỏ `backdrop-filter`, nền `--glass-strong` (đặc hơn); khối cùng loại cho rail/topbar/dock/panel thêm ở Task 4–6.
- [ ] **Step 5:** Chạy test web → PASS.
- [ ] **Step 6: Commit** `feat(web): nút, menu, hộp thoại kính mờ, thêm nút đóng`

### Task 4: `Rail` thay `Sidebar`

**Files:**
- Create: `apps/web/src/components/shell/Rail.tsx`, `Rail.test.tsx`
- Modify: `apps/web/src/components/shell/AppShell.tsx` (dùng `Rail` thay `Sidebar` ở nhánh desktop; nhánh hẹp tạm giữ `Drawer` + `Sidebar` tới Task 6), `AppShell.test.tsx` (bỏ test thu gọn thanh bên L136; giữ test ngăn kéo tới Task 6)
- Modify: `apps/web/src/app/shell.css` (thêm phần rail)
- Giữ `Sidebar.tsx` tới Task 6 (ngăn kéo còn dùng); xóa ở Task 6.

**Interfaces:**
- Consumes: `sectionsFor`, `activeSection` (Task 2), `ShieldMark` (`components/Logo.tsx`, không truyền `onDark` để màu theo theme), `NavGlyph`.
- Produces: `export function Rail({ role }: { role: Role | null }): JSX.Element` — `<nav className="rail" aria-label="Điều hướng chính">`.

- [ ] **Step 1: Failing tests** (`Rail.test.tsx`, mock `usePathname` như `AppShell.test`):
  - `role=null` → chỉ có logo (`getByRole('img', { name: 'TS24 Hỗ trợ khách hàng' })`), không link.
  - `role='staff'`, path `/kpi/rates` → 4 link; link tên `Báo cáo KPI` có `aria-current="page"`; không có link `Quản lý tài khoản`.
  - `role='head'`, path `/accounts` → 6 link; `Quản lý tài khoản` có `aria-current`.
  - Mỗi link có tên truy cập bằng nhãn mục (`aria-label`) và tooltip `.tip` chứa nhãn (`aria-hidden`).
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt: đầu rail `<span className="rail-logo" role="img" aria-label="TS24 Hỗ trợ khách hàng"><ShieldMark /></span>`; mỗi mục `Link` tròn 50 với `NavGlyph` + `<span className="tip" aria-hidden="true">`; chỉ báo đang chọn `motion.span layoutId="rail-active"` (vòng trắng 50, `--dot`) đặt trong link đang chọn, transition `{ type: 'spring', stiffness: 500, damping: 40 }` như Sidebar cũ.
- [ ] **Step 4:** CSS (`shell.css`): `.rail` absolute `left:0; top:52px; width:var(--rail-w)`, padding 9, gap 12, pill kính khói (`::before` `--chrome` + `--blur` + viền `--edge` + `--shadow-glass`), chữ trắng; hover mục chưa chọn nền `--chrome-hover` scale 1.06; mục chọn chữ `#141414`; tooltip kính `--glass-strong` hiện khi `:hover`/`:focus-visible`; logo 30×36 drop-shadow. `≤767px`: rail `position: fixed; left:12px; right:12px; bottom:14px; width:auto`, hàng ngang `justify-content: space-between`, ẩn logo và tooltip, mục 46.
- [ ] **Step 5:** Chạy `pnpm --filter @ts24-htkh/web typecheck` và `test` → PASS toàn bộ (prop `initialCollapsed` của AppShell giữ tới Task 6 nhưng không còn tác dụng ở desktop).
- [ ] **Step 6: Commit** `feat(web): Rail điều hướng dọc thay Sidebar`

### Task 5: `TopBar` mới và bảng lệnh Ctrl+K

**Files:**
- Modify: `apps/web/src/components/shell/TopBar.tsx`, `TopBar.test.tsx`
- Create: `apps/web/src/components/shell/CommandPalette.tsx`, `CommandPalette.test.tsx`, `apps/web/src/components/shell/greeting.ts`, `greeting.test.ts`
- Modify: `apps/web/src/features/profile/UserMenu.tsx` (+ test), `apps/web/src/components/ThemeMenu.tsx` (+ test), `apps/web/src/app/shell.css`, `controls.css` + `motion.css` (xóa CSS `.who-btn`, `.who-text`, `.caret`, `.tool-label` không còn dùng)
- Modify: `apps/web/src/components/shell/AppShell.tsx` (gọi `TopBar` với prop mới: `role`, `userMenu`; bỏ `today`, `onMenu`, `menuOpen`, `tabs` — nút ☰ ngăn kéo và `tabs` TS24 tạm thời không hiện trên AppBar, Task 6 đưa tab vào dock và bỏ ngăn kéo), `AppShell.test.tsx` (test ngăn kéo L176 bỏ ở đây vì không còn nút `Mở menu`)

**Interfaces:**
- Consumes: `sectionsFor` (Task 2), `.dialog-x`, `.popover` (Task 3).
- Produces:
  - `export function greeting(now: Date): 'Chào buổi sáng' | 'Chào buổi chiều' | 'Chào buổi tối'` — giờ theo `Asia/Ho_Chi_Minh` (`Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh' })`): 0–11 sáng, 12–17 chiều, 18–23 tối.
  - `export function CommandPalette({ role }: { role: Role }): JSX.Element` — nút kích hoạt `.ask` + `<dialog className="palette">`.
  - `TopBar({ role, userMenu }: { role: Role | null; userMenu?: ReactNode })` — bỏ prop `today`, `onMenu`, `menuOpen`, `tabs`.

- [ ] **Step 1: Failing tests:**
  - `greeting`: `new Date('2026-12-14T01:00:00Z')` (08:00 VN) → `Chào buổi sáng`; `T05:00:00Z` (12:00) → `Chào buổi chiều`; `T11:00:00Z` (18:00) → `Chào buổi tối`; `T16:59:00Z` (23:59) → `Chào buổi tối`.
  - CommandPalette (mock `useRouter().push`, `usePathname`):
    - Bấm nút `Mở bảng lệnh (Ctrl K)` → `dialog` mở, ô `Tìm trang` có focus, liệt kê mọi trang của `sectionsFor(role)` (mục không có tab + từng tab).
    - `role='staff'` không có `KPI theo team`, `Quản lý tài khoản`.
    - Gõ `dong` → chỉ còn `Đóng ticket` (so khớp bỏ dấu, không phân biệt hoa thường; dùng `normalize('NFD')` bỏ dấu và `đ→d`).
    - `ArrowDown` rồi `Enter` → `push` gọi với href dòng thứ 2; dialog đóng.
    - `keydown` Ctrl+K trên `document` → mở; Meta+K cũng mở; `Escape` → đóng.
    - Đang có một `dialog[open]` khác trong document → Ctrl+K không mở (Review Focus 3).
    - Focus đang ở một `input` hoặc `textarea` ngoài bảng lệnh → Ctrl+K vẫn mở và gọi `preventDefault` (phím tắt toàn cục, không chèn chữ); chỉ chặn khi có `dialog[open]` (Review Focus 3).
    - Nhóm `Thao tác` có một dòng `Đổi giao diện sáng/tối`: Enter → gọi `applyTheme` (`lib/theme`) với `dark` nếu `html[data-theme]` đang là `light` hoặc không có, ngược lại `light`; dialog đóng.
    - Không có kết quả → dòng `Không tìm thấy trang` (`role="status"`).
  - TopBar: `role=null` → không có nút bảng lệnh và không render `userMenu`; `role='staff'` → có nút `Mở bảng lệnh (Ctrl K)`, nút `Giao diện`, và `userMenu`.
  - UserMenu: nút kích hoạt vẫn tên `Tài khoản <họ tên>`; chứa chữ lời chào và họ tên; không còn chữ vai trò ở nút (vai trò vẫn trong menu). Cố định giờ bằng `vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime(...)` (chỉ giả `Date` để `waitFor`/`findBy` không treo), `vi.useRealTimers()` trong `afterEach`.
  - ThemeMenu: test hiện có giữ đạt.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt:
  - TopBar: `<header className="topbar">` gồm `userMenu` (trái), `CommandPalette` (giữa, khi có `role`), `ThemeMenu` (phải). Bỏ pill tuần và nút `+`.
  - UserMenu: nút `.hello` = `Avatar` size 54 + `<span><small>{greeting(new Date())}</small><b>{fullName}</b></span>`; bỏ caret và role ở nút; menu giữ nguyên.
  - ThemeMenu: nút class `round theme-btn` (tròn trắng 54), giữ 3 icon + `aria-label="Giao diện"`; bỏ `.tool-label`.
  - CommandPalette: dialog `showModal()`; hai nhóm `Trang` và `Thao tác`; dòng = icon `NavGlyph` của mục + nhãn + chữ phụ là nhãn mục (khi là tab); `aria-activedescendant` trên ô nhập, dòng `role="option"` trong `role="listbox"`; chữ gợi ý ở nút đổi vòng 3 câu mỗi 3.2s (`Đi tới Lịch làm việc…`, `Tạo ticket từ ảnh…`, `Xem KPI của tôi…`), tắt đổi khi `prefers-reduced-motion`.
- [ ] **Step 4:** CSS: `.topbar` cao 62, `margin-left: calc(var(--rail-w)/2)`, pill kính khói chữ trắng; `.hello` hover `--chrome-hover`, tên 21/600 −0.3; `.ask` 512×43 `--chrome-inset` + orb 36 teal tối + `kbd`; `.round` 54 trắng `--dot`, hover scale 1.06; `.palette` rộng 600, ô nhập 64, dòng 54 radius 14, dòng chọn `--soft`. `≤767px`: topbar khối 2 hàng radius 30, `.ask` full width hàng 2, ẩn `kbd`, avatar/nút tròn 46.
- [ ] **Step 5:** Chạy test web → PASS.
- [ ] **Step 6: Commit** `feat(web): AppBar kính mờ, lời chào và bảng lệnh Ctrl+K`

### Task 6: `AppShell`, `SubDock`, panel, toast thông báo

**Files:**
- Modify: `apps/web/src/components/shell/AppShell.tsx`, `AppShell.test.tsx`, `apps/web/src/app/shell.css`
- Create: `apps/web/src/components/shell/SubDock.tsx`, `SubDock.test.tsx`
- Create: `apps/web/src/features/ts24/Ts24OpenBadge.tsx` (+ test, chuyển từ `Ts24Tabs.test.tsx` phần badge)
- Modify: `apps/web/src/app/(pages)/(app)/layout.tsx`, `layout.test.tsx`
- Delete (đã được đồng ý): `components/shell/Sidebar.tsx`, `Sidebar.test.tsx`, `components/shell/Drawer.tsx`, `Drawer.test.tsx`, `lib/sidebar.ts`, `lib/sidebar.test.ts`, `features/ts24/Ts24Tabs.tsx`, `Ts24Tabs.test.tsx`

**Interfaces:**
- Consumes: `Rail` (Task 4), `TopBar` (Task 5), `activeSection`, `isTabActive`, `sectionsFor` (Task 2), `.toast` (Task 3), `useOpenCount` (đã có).
- Produces:
  - `export function SubDock({ section, role, badges }: { section: NavSection; role: Role; badges?: Record<string, ReactNode> }): JSX.Element | null` — `null` khi mục không có tab; `<nav className="dock" aria-label={section.label}>`.
  - `export function Ts24OpenBadge(): JSX.Element | null` — `<span className="badge">{count}</span>` khi `useOpenCount()` khác `null`.
  - `AppShell({ userMenu, badges, children })` — bỏ `initialCollapsed`, `tabs`.

- [ ] **Step 1: Failing tests:**
  - SubDock: mục `/kpi`, `role='staff'`, path `/kpi/mine` → `nav` tên `Báo cáo KPI`, 3 link, `KPI của tôi` có `aria-current="page"`; `role='manager'` → 4 link; mục `/schedule` → render rỗng; `badges={{'/ts24/close': <span>7</span>}}` trên mục `/ts24` → link `Đóng ticket` chứa `7`.
  - Ts24OpenBadge: chuyển nguyên hai test đang phủ `useOpenCount` trong `Ts24Tabs.test.tsx` (số 3 đổi thành 1 sau event `ts24:tickets-changed`; chưa đăng nhập TS24 thì không gọi `mine`, không render số), **không mock hook**, mock API như file cũ.
  - AppShell (sửa file test): bỏ prop `initialCollapsed` ở `shell()` và mọi `rerender(<AppShell …>)`; test L58–66 (`KPI theo team` hiện với manager) đổi sang path `/kpi` (link nằm trong dock); thêm: path `/kpi/rates` + me `manager` → có `nav` `Điều hướng chính` và `nav` `Báo cáo KPI`; path `/` → không có `nav` `Báo cáo KPI`; me chưa tải → không có link trong rail, không có dock, có `status` `Đang tải` (Review Focus 5); `setNotice('Lỗi X')` → `role=alert` trong `.toasts` chứa `Lỗi X`, bấm nút `Đóng thông báo` → alert biến mất (sau exit, `waitFor`); các test hiện có (401, thử lại, StrictMode, view-enter, đổi tên, đổi trang xóa notice) giữ đạt.
  - layout.test: bỏ test cookie `sidebar`; `AppLayout` truyền `userMenu` là `UserMenu` và `badges['/ts24/close'].type === Ts24OpenBadge`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt:
  - AppShell dựng: `<div className="shell">` → `TopBar` → (≤767px: `SubDock` ngay dưới TopBar) → `<div className="frame">` gồm `Rail` + `<main className="panel">` chứa `.content wide view-enter` như cũ → (>767px: `SubDock` cố định đáy) → `<div className="toasts">` với `AnimatePresence` + `motion.div` `.toast` `role="alert"` `data-notice`, nút `Đóng thông báo` gọi `setNotice(null)`, exit giữ `NOTICE_EXIT`. Một `SubDock` duy nhất trong DOM; vị trí đổi bằng CSS (`order`), không render hai lần.
  - Bỏ `Drawer`, `collapsed`, `saveSidebar`, `useMediaQuery` nếu không còn dùng (giữ file `useMediaQuery.ts` nếu nơi khác dùng; kiểm `rg`).
  - Trang không cuộn trong panel nữa: cả trang cuộn, `.shell` padding đáy 120.
- [ ] **Step 4:** CSS `shell.css`: `.shell` width theo Global Constraints, `margin: 0 auto`, padding `18px 0 120px`, grid gap 18; `.shell > * { min-width: 0 }`; `.frame { position: relative; padding-left: calc(var(--rail-w)/2) }`; `.panel { position: relative; border-radius: 42px; padding: 38px 38px 46px 72px; min-height: 70vh; isolation: isolate }` + `::before` kính `--panel` blur 44 viền `--edge` `--shadow-glass`; `.dock` cố định giữa đáy 22px, pill kính khói padding 7, tab cao 40 padding 0 22 15/500 trắng, tab chọn chữ `#141414` với chỉ báo `motion.span layoutId="dock-active"` trắng cao 50 `--dot`, badge pill nhỏ. `≤767px`: `.shell` `width:auto; padding: 12px 12px 110px; gap: 12px`, topbar `margin-left:0`, `.frame` `padding:0`, `.panel` radius 28 padding `22px 16px 28px`, `.dock` `position: relative`, cuộn ngang ẩn thanh cuộn, tab chọn tự cuộn vào (`scrollIntoView` như `Ts24Tabs` cũ), `.toasts` `bottom: 92px`. Xóa CSS `.side`, `.nav-active`, `.drawer`, `.appbar`, `.ts24-tabs`, `.menu-btn` không còn dùng.
- [ ] **Step 5:** Chạy `pnpm --filter @ts24-htkh/web test` → PASS toàn bộ.
- [ ] **Step 6: Commit** `feat(web): khung app kính mờ với dock tab con và toast`

### Task 7: Trang đăng nhập

**Files:**
- Modify: `apps/web/src/app/login.css`, `apps/web/src/features/auth/LoginForm.tsx`, `LoginForm.test.tsx`, `apps/web/src/app/(pages)/login/page.tsx`, `apps/web/src/app/(pages)/login/page.test.tsx` (test hiện đòi đúng 2 logo cùng tên và ảnh `login-art.png`; đổi thành: đúng 1 logo `TS24 Hỗ trợ khách hàng` (trong form), không còn ảnh `login-art.png`)

**Interfaces:**
- Consumes: token Task 1, `.btn` Task 3, `ShieldMark`.

- [ ] **Step 1: Failing test:** LoginForm có `getByRole('img', { name: 'TS24 Hỗ trợ khách hàng' })` (logo khiên đầu form); `login/page.test.tsx` sửa như trên; các test khác giữ đạt.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Form là card kính (`--glass-strong` + `--blur`, radius 24, `--shadow-pop`, rộng 400) giữa màn trên nền ảnh; logo khiên 44×52 + `Đăng nhập` 30/500; ô nhập nền `--soft` radius 12 viền `--line-2`, focus vòng `--focus`; nút gửi `.btn btn-primary btn-lg` full width; lỗi chip `--red-bg`/`--red` radius 12; ghi chú `--muted` 13px. Bỏ cột minh họa cũ và logo cột trái trong `page.tsx` (giữ chữ ghi chú). Không xóa file ảnh `login-art.png` (13b quyết sau khi hỏi người dùng). Vào trang: card `cardIn`.
- [ ] **Step 4:** Chạy test → PASS.
- [ ] **Step 5: Commit** `feat(web): trang đăng nhập kính mờ`

### Task 8: Chuyển động

**Files:**
- Modify: `apps/web/src/app/motion.css`, `apps/web/src/app/motion.css.test.ts` (test hiện đòi `--t-rise: 450ms`, `--rise-y: 20px`, keyframes `draw`, `grow-x`, `.banner-error` dùng `banner-in`, `:not(dialog)`, và khi giảm chuyển động `--t-rise: 200ms` + `.spinner 2.4s`), `apps/web/src/components/PageHead.tsx`, `PageHead.test.tsx`

**Interfaces:**
- Produces: keyframes `rise cardIn tileIn rowIn wordIn popIn railRise dockIn modalIn toastIn fade` (giá trị đúng file mẫu); `PageHead` tách tiêu đề thành `<span className="w">` theo từ.

- [ ] **Step 1: Failing test:** `PageHead` title `Báo cáo KPI` → `getByRole('heading', { level: 1, name: 'Báo cáo KPI' })` tồn tại; `h1` có 3 `span.w`, mỗi span `aria-hidden="true"`; `h1.textContent` là `Báo cáo KPI` (có khoảng trắng giữa các từ).
  Sửa `motion.css.test.ts` trước (TDD): đổi giá trị đòi hỏi sang mẫu mới (`rise` 700ms, `--rise-y: 12px`, có `cardIn`, `rowIn`, `wordIn`, `modalIn`, `toastIn`); **giữ** yêu cầu `.banner-error` dùng `banner-in` (còn dùng ở trang chủ, `AccountsScreen`, `KpiEntryScreen`, `MyKpiScreen`), `draw`, `grow-x` (Sparkline, thanh tỉ lệ), `:not(dialog)`, `.spinner 2.4s` khi giảm chuyển động.
  Lưu ý: test nào dùng `getByText(<tiêu đề>)` lên `h1` của `PageHead` sẽ hỏng vì chữ tách span — `rg "getByText" apps/web/src` kiểm và đổi sang `getByRole('heading', { name })`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** `PageHead` render `h1 aria-label={title}` gồm các `span.w` (`aria-hidden="true"`) cách nhau bằng khoảng trắng, `style={{ animationDelay: i*60ms }}`. `motion.css`: `.view-enter` dùng `rise` .7s; `.card, .home-stat, .group` (khung có sẵn) `cardIn` .75s so le 60ms theo `:nth-child` tới 6; dòng bảng `tbody tr` `rowIn` .6s so le 30ms tới 12 dòng; avatar, `.round` `popIn`; `.rail` `railRise`; `.dock` `dockIn`. `prefers-reduced-motion: reduce`: animation vào trang chỉ còn `fade` .2s, không transform/blur, chỉ báo rail/dock không trượt; giữ phần giảm chuyển động hiện có mà test còn đòi. Chỉ bỏ keyframes cũ không còn ai dùng (`rg` kiểm từng tên).
- [ ] **Step 4:** Chạy test → PASS.
- [ ] **Step 5: Commit** `feat(web): chuyển động theo mẫu kính mờ`

### Task 9: Kiểm toàn repo, ảnh chụp, tài liệu

**Files:**
- Modify: `docs/architecture.md` (mục khung app, bố cục, chuyển động, cây thư mục `components/shell`, `public/bg`), `docs/specs/` không đổi.
- Create: `apps/web/DESIGN.md` + `.impeccable/design.json` (do `impeccable-documenter` sinh).

- [ ] **Step 1:** `pnpm turbo lint typecheck test` và `pnpm depcruise` → sạch.
- [ ] **Step 2:** Chạy web local (`pnpm supabase start`, `pnpm turbo dev --filter=@ts24-htkh/web`), đăng nhập user seed; chụp vào `docs/superpowers/specs/moc-13-shots/13a/`: 1920, 1440, 375 × sáng/tối cho Trang chủ, `/kpi`, `/ts24/images`, hộp xác nhận (mở từ một thao tác ghi), bảng lệnh, toast (ép bằng lỗi mạng), đăng nhập. Chờ hiệu ứng vào trang chạy xong trước khi chụp.
- [ ] **Step 3:** So từng ảnh với mẫu: rail giữa mép panel, AppBar thẳng mép panel, dock giữa đáy, tương phản chữ trắng trên AppBar ở vùng sáng của ảnh (nếu < 4.5:1 thì tăng `--chrome` alpha, ghi lại).
- [ ] **Step 4:** Cập nhật `docs/architecture.md`; ghi `Tauri: chưa kiểm` nếu chưa chạy `tauri dev`.
- [ ] **Step 5: Commit** `docs: kiến trúc khung app kính mờ (Mốc 13a)`
- [ ] **Step 6:** Review cả nhánh bằng subagent reviewer (so với `main`), sửa Critical/Important bằng test fail trước; finish review impeccable rồi documenter sinh `DESIGN.md`.
