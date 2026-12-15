# Mốc 13b: Trang nghiệp vụ kính mờ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chỉnh mọi trang nghiệp vụ (Trang chủ, KPI 3 trang, Team, Báo cáo, Lịch, Tài khoản, TS24 5 trang) theo token và component kính của 13a, cả sáng/tối và 375px, rồi bỏ hẳn alias token cũ.

**Architecture:** Chỉ lớp giao diện `apps/web`: CSS trang (`app/*.css`) và vài component trang. Mỗi file CSS trang thay token cũ bằng token kính và áp cùng một "bộ bề mặt" (card, bảng, chip, ô nhập; số đo ở Global Constraints) lên selector sẵn có của trang, không thêm class vào TSX; chip chọn và nút đỏ sửa một lần ở `controls.css`. Một test CSS (`legacy-tokens.css.test.ts`) giữ danh sách file đã sạch; mỗi task thêm file của mình vào danh sách (test fail trước), task cuối xóa khối alias trong `globals.css`. Không đổi API, `packages/*`, `lib/api-client*`, logic hook.

**Tech Stack:** Next.js (App Router), React, CSS thuần, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-design.md` (mục 12: 13b) · Mẫu: `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-mockup.html` · Hệ thiết kế đã ship: `apps/web/DESIGN.md` · Plan 13a: `docs/superpowers/plans/2026-12-14-moc-13a-glassy-shell.md` · Ảnh 13a: `docs/superpowers/specs/moc-13-shots/13a/`.

## Global Constraints

- Nhánh `feat/moc-13b-glassy-pages` (từ `main` sau PR #49). Mỗi task một commit, Conventional Commits scope `web`, LF. **Mỗi commit xanh** (`pnpm --filter @ts24-htkh/web typecheck test`).
- Chữ giao diện tiếng Việt có dấu; giữ nguyên nhãn, `aria-label`, role hiện có (test đang bám vào chúng).
- Chỉ dùng token kính (`globals.css` khối đầu): `--card --card-solid --soft --soft-2 --edge --edge-soft --glass-strong --ink --ink-2 --muted --faint --line --line-2 --solid --on-solid --btn-soft --accent --focus --green(-bg) --red(-bg) --amber(-bg) --shadow-card --shadow-pop --ease --spring`, cộng `--fill` (controls.css). Không hex/rgba gõ tay trong CSS trang.
- Bảng thay token cũ → mới (áp dụng máy móc):
  `--label`→`--ink` · `--secondary`→`--muted` · `--separator`→`--line-2` · `--bg`→`--soft` · `--group`→`--soft-2` · `--danger`→`--red` (chỉ cho icon, viền, chấm, nền; **không** cho chữ thường) · `--danger-bg`→`--red-bg` · `--on-danger`→ bỏ (xem nút đỏ dưới) · `--success`→`--green` (cùng giới hạn như `--red`) · `--row-hover`→`--soft` · `--skeleton`→`--line-2` · `--skeleton-hi`→`--line` · `--shadow-lift`→`--shadow-card` · `--spark-fill`→`color-mix(in srgb, var(--accent) 14%, transparent)` · `--tile-icon-bg`→`color-mix(in srgb, var(--accent) 12%, transparent)` · `--ring`→`color-mix(in srgb, var(--focus) 35%, transparent)` · `--link`: giữ, chuyển thành token chính (không còn là alias) · `--on-accent`: bỏ; nền chọn dùng `--solid`/`--on-solid` · `--avatar-bg`/`--on-avatar`: giữ, chuyển vào khối token chính kèm ghi chú.
- Màu trạng thái: `--red`/`--green`/`--amber` sáng không đạt 4.5:1 làm chữ trên trắng (3.9 · 3.3 · ~3:1). Chữ trạng thái luôn `--ink` (hoặc `--ink-2`) trên nền `--*-bg`; màu trạng thái chỉ ở icon, chấm, viền trái 3px. Ngoại lệ: chữ ≥ 18px hoặc ≥ 14px/600 (WCAG large) được dùng màu trạng thái nếu đo ≥ 3:1.
- Nút đỏ (`.btn-danger`, controls.css): thêm token chính `--red-strong: light-dark(#c62f35, #ff8a8d)` và `--on-red: light-dark(#ffffff, #3a0a0f)` (trắng trên `#c62f35` ≈ 5.6:1, đo lại); `.btn-danger { background: var(--red-strong); color: var(--on-red) }`.
- Token riêng trang khai báo trong rule của trang bằng `light-dark()` (vd `--sch-pm` trong `.sch-table`) được phép giữ hex, kèm comment tỉ lệ tương phản; mọi chỗ khác dùng `var(...)` (vd `.sch-legend i.p` dùng `var(--sch-pm)`, đưa khai báo `--sch-*` lên `.sch` hoặc rule chung chứa cả bảng và chú giải).
- Bộ bề mặt trang (số đo từ mẫu và DESIGN.md). **Không thêm class mới vào TSX**: mỗi file CSS trang gom selector sẵn có của mình thành một rule nhóm (vd `.sent, .stat, .notes { … }`) mang khai báo dưới đây:
  - Card: `background: var(--card); border: 1.25px solid var(--edge); border-radius: 22px; box-shadow: var(--shadow-card)`. Khối lồng trong card (ghi chú, cảnh báo): bo 16px, không bóng.
  - Bảng: `th` 13px/500 `--muted`; viền dòng `1px solid var(--line)`; hover dòng `--soft`; ô dính `--card-solid` (giữ luật ở `glass.css.test.ts`).
  - Chip/tab lọc: dùng `.chip` của `controls.css` (cao 32px, bo 9px); trạng thái chọn `aria-pressed='true'` **hoặc** `aria-selected='true'` → nền `--solid`, chữ `--on-solid`.
  - Ô nhập riêng trang (`.kin`, `.nf input`…): giống `.field input` (`globals.css:165`).
  - Cảnh báo/lỗi: nền `--red-bg`/`--amber-bg`, chữ `--ink`, bo 16px.
- Tiêu đề: `.content h1` trọng số 600 (Inter chỉ nạp 400/500/600). Không kicker trên h1.
- Tương phản: chữ thường ≥ 4.5:1, UI ≥ 3:1, đo trong trình duyệt trên ảnh nền thật (vùng tối nhất và sáng nhất), cả sáng/tối. `--faint` sáng phải đạt ≥ 4.5:1 trên `--card` đặt trên `--panel`.
- Breakpoint hẹp `(max-width: 767px)`; 375px không cuộn ngang ngoài vùng bảng `overflow-x: auto`.
- `prefers-reduced-motion`: hover phóng/xoay tắt; `prefers-reduced-transparency`: không thêm blur mới ở trang (card trang không blur).
- Không viết tay `-webkit-backdrop-filter` (test `glass.css.test.ts`).
- **Xóa file cần người dùng đồng ý** (quy tắc dự án): Task 2 xóa `apps/web/src/components/shell/useMediaQuery.ts` (0 nơi import, đã kiểm). Đã xin ở bước duyệt plan; chưa có đồng ý thì bỏ bước xóa, ghi lại.
- Lối tắt trang chủ **giữ nguyên tập link hiện tại** (`navFor(role)`, test đang chờ: staff 5 link `/kpi`, `/ts24`, `/kpi/mine`, `/kpi/rates`, `/schedule`; lead thêm `/team`…). `navFor`/`NAV_ITEMS` ở lại làm nguồn lối tắt (không phải nợ nữa); chỉ xóa `isActive` (chỉ test dùng).
- Không import `features/` từ `components/` (tự kiểm: `rg "features/" apps/web/src/components`).

## Review Focus

1. Bảng rộng (Báo cáo, Lịch, Team, Tài khoản, TS24 Excel) ở 375px: chỉ vùng bảng cuộn ngang, ô dính đặc, không lộ chữ xuyên (kiểm ảnh Task 9; luật sticky đã có test).
2. Chip/tab đang chọn (`aria-selected`: `ReportsScreen`, `TemplateCard`, `TeamKpiScreen`) ở giao diện tối: `--solid` tối là kem `#f5f1ec`, chữ `--on-solid` tối — phải đọc được, không trùng nền card (test CSS Task 1 + ảnh tối).
3. Trạng thái lỗi/cảnh báo (`banner-error`, `rc-warn`, `sch-warn`, dòng lỗi KPI, ticket lỗi TS24) ở tối: chữ `--ink` trên `--red-bg` tối ≥ 4.5:1 (đo Task 9).
4. Skeleton khi đang tải ở từng trang vẫn hiện (không biến mất vì đổi token `--skeleton`): kiểm `shell.css` `.sk` sau Task 8 bằng ảnh có mạng chậm.
5. Người dùng `staff` ở trang chủ: lối tắt chỉ hiện mục được phép, tập link không đổi so với 13a (test hiện có trong `page.test.tsx`, Task 2 không sửa).

---

### Task 0: Mẫu 2 trang để duyệt (cổng, không code app)

**Files:**
- Create: `docs/superpowers/specs/2026-12-15-moc-13b-pages-mockup.html`

- [ ] **Step 1:** Dựng mẫu HTML tĩnh dùng nguyên token/khung của `2026-12-14-moc-13-glassy-ui-mockup.html`, nội dung hai trang: `/kpi` (bảng nhập + thẻ số liệu + chip kỳ) và `/ts24/ticket` (vùng thả Excel + bảng kết quả có dòng lỗi/thành công). Mỗi trang có nút đổi sáng/tối và khung 375px.
- [ ] **Step 2:** Chụp 1440 + 375, sáng/tối, gửi người dùng. **Dừng chờ duyệt.** Góp ý của người dùng sửa vào Global Constraints (bộ bề mặt) trước Task 1.
- [ ] **Step 3: Commit** `docs(web): mẫu trang kính mờ Mốc 13b`

### Task 1: Bộ bề mặt chung, test token cũ, tiêu đề, tương phản

**Files:**
- Create: `apps/web/src/app/legacy-tokens.css.test.ts`
- Modify: `apps/web/src/app/controls.css` (chip `aria-selected`, nút đỏ), `apps/web/src/app/globals.css` (`.content h1` 600, `--faint` sáng, `--red-strong`, `--on-red`)

**Interfaces:**
- Produces: `LEGACY` (mảng tên token cũ) và `CLEAN` (mảng tên file CSS đã sạch) trong `legacy-tokens.css.test.ts`; task sau chỉ thêm tên file vào `CLEAN`. Selector `.chip[aria-selected='true']` trong `controls.css`. Token `--red-strong`, `--on-red`.

- [ ] **Step 1: Viết test fail** `legacy-tokens.css.test.ts`:
  - `LEGACY = ['--bg','--group','--label','--secondary','--separator','--accent-hover','--on-accent','--ring','--danger','--on-danger','--danger-bg','--success','--shell','--on-shell','--on-shell-muted','--shell-hover','--shell-focus','--row-hover','--skeleton','--skeleton-hi','--shadow-color','--shadow-edge','--shadow-lift','--spark-fill','--tile-icon-bg','--login-art-a','--login-art-b','--login-title','--login-art-sub']`
  - `it.each(CLEAN)('%s không dùng token cũ')`: với mỗi tên trong `LEGACY`, CSS không chứa `var(${t})` (so khớp `var(--x)` hoặc `var(--x,` — không bắt nhầm `--bg` trong `--bg-xxx`).
  - `CLEAN = ['controls.css']`.
  - `it('.content h1 dùng trọng số 600')`: rule **đầu tiên** có selector `.content h1` trong `globals.css` (dòng ~136; rule thứ hai nằm trong media query) chứa `font-weight: 600`, và không rule `.content h1` nào chứa `font-weight: 700`.
  - `it('chip chọn bằng aria-selected dùng --solid')`: `controls.css` có selector `.chip[aria-selected='true']` với `var(--solid)`.
  - `it('nút đỏ dùng --red-strong')`: rule `.btn-danger {` trong `controls.css` chứa `var(--red-strong)` và `var(--on-red)`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test legacy-tokens` → FAIL (controls.css còn `--secondary`…, h1 700, chưa có selector).
- [ ] **Step 3:** Sửa `controls.css` theo bảng thay token; thêm `.chip[aria-selected='true']` cùng kiểu `aria-pressed`; nút đỏ theo Global Constraints. `globals.css`: h1 600; thêm `--red-strong`, `--on-red`; đổi `--faint` sáng sang giá trị đạt ≥ 4.5:1 (đo bằng `javascript_tool` trên trang chủ sáng 1440; ghi tỉ lệ đo được vào comment của token).
- [ ] **Step 4:** test → PASS; `pnpm --filter @ts24-htkh/web typecheck test` xanh.
- [ ] **Step 5: Commit** `feat(web): bộ bề mặt trang kính, chip chọn --solid, tiêu đề 600`

### Task 2: Trang chủ

**Files:**
- Modify: `apps/web/src/app/home.css`, `apps/web/src/app/(pages)/(app)/page.tsx`, `apps/web/src/components/shell/nav.ts` (xóa `isActive`), `apps/web/src/components/shell/nav.test.ts`
- Delete (cần đồng ý): `apps/web/src/components/shell/useMediaQuery.ts`
- Test: `apps/web/src/app/(pages)/(app)/page.test.tsx`, `legacy-tokens.css.test.ts`

- [ ] **Step 1: Test fail:**
  - Thêm `'home.css'` vào `CLEAN`.
  - `page.test.tsx`: tiêu đề `Số liệu`/`Lối tắt` vẫn là `heading` (screen reader đọc được) và có class `visually-hidden`. Test lối tắt hiện có (tập link theo vai trò) giữ nguyên, không sửa.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** `page.tsx`: hai `h2.home-sec` thêm `visually-hidden` (No Kicker Rule, nợ 13a); lối tắt giữ `navFor`. `home.css`: thay token, thẻ số liệu và lối tắt theo bộ bề mặt. `nav.ts`: xóa `isActive` và test của nó trong `nav.test.ts`. Xóa `useMediaQuery.ts` (nếu đã được đồng ý).
- [ ] **Step 4:** test → PASS; typecheck xanh.
- [ ] **Step 5: Commit** `feat(web): trang chủ kính, ẩn nhãn nhóm`

### Task 3: KPI (Báo cáo KPI, KPI của tôi, Đơn giá KPI)

**Files:**
- Modify: `apps/web/src/app/kpi.css` (không sửa TSX)
- Test: `legacy-tokens.css.test.ts`

- [ ] **Step 1:** Thêm `'kpi.css'` vào `CLEAN` → FAIL.
- [ ] **Step 2:** `kpi.css`: thay token; `.sent`, `.stat`, thẻ dòng 375px (`.entry-table tr`) theo card; `.kin` theo ô nhập; `.badge` nền `--solid` chữ `--on-solid` (bỏ `--on-accent`).
- [ ] **Step 3:** `pnpm --filter @ts24-htkh/web test` → PASS (cả `KpiEntryScreen`, `MyKpiScreen`, `RatesPanel`, `PeriodPicker`).
- [ ] **Step 4: Commit** `feat(web): trang KPI kính`

### Task 4: Team

**Files:**
- Modify: `apps/web/src/app/team.css` (không sửa TSX; `.tabs` khai báo ở đây cũng dùng cho `reports.css`, `ts24.css` — giữ `.tabs`, chỉ bỏ rule chip chọn)
- Test: `legacy-tokens.css.test.ts`, `glass.css.test.ts` (giữ luật sticky)

- [ ] **Step 1: Test fail:** thêm `'team.css'` vào `CLEAN`; trong `legacy-tokens.css.test.ts` thêm `it('team.css không tự tô chip chọn')`: `team.css` không còn selector `.tabs .chip[aria-selected` (chip chọn lấy từ `controls.css`).
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** `team.css`: xóa rule chip chọn riêng (dùng `controls.css`); thay token; `.team-card`, `.member`, `.trend`, `.scroll-x`, `.fu-card` theo card; `.team-table` theo bảng; `.team-tag` chữ `--muted`.
- [ ] **Step 4:** test → PASS.
- [ ] **Step 5: Commit** `feat(web): trang Team kính, chip tab dùng chung`

### Task 5: Báo cáo tổng hợp và Lịch làm việc

**Files:**
- Modify: `apps/web/src/app/reports.css`, `apps/web/src/app/schedule.css`
- Test: `legacy-tokens.css.test.ts`

- [ ] **Step 1:** Thêm `'reports.css'`, `'schedule.css'` vào `CLEAN` → FAIL.
- [ ] **Step 2:** Thay token; `.notes`, `.rc-wrap`, `.flag-list`, `.sch-wrap`, `.hol-card`, `.week-line` theo card (`.week-line` giữ viền trái 4px `--accent`); `.rc-warn`, `.sch-warn` theo cảnh báo; `.sch-chip` theo chip; token ca `--sch-pm/-off/-peak/-hol(-t)` giữ giá trị, chuyển khai báo lên rule chứa cả bảng và chú giải; `.sch-legend i.p` dùng `var(--sch-pm)` (bỏ hex lặp ở dòng 43).
- [ ] **Step 3:** test → PASS (cả `ReportsScreen`, `ReconcilePanel`, `ScheduleScreen*`).
- [ ] **Step 4: Commit** `feat(web): trang Báo cáo và Lịch kính`

### Task 6: Quản lý tài khoản

**Files:**
- Modify: `apps/web/src/app/accounts.css`
- Test: `legacy-tokens.css.test.ts`

- [ ] **Step 1:** Thêm `'accounts.css'` vào `CLEAN` → FAIL.
- [ ] **Step 2:** Thay token; danh sách tài khoản theo card + bảng; nhóm dòng bo `12px 12px 0 0`/`0 0 12px 12px` đổi sang 16px; menu dòng (`RowMenu`) dùng kiểu popover của 13a (`--glass-strong`, bo 14px).
- [ ] **Step 3:** test → PASS (`AccountsScreen`, `RowMenu`).
- [ ] **Step 4: Commit** `feat(web): trang Tài khoản kính`

### Task 7: TS24 Helpdesk (Tạo từ ảnh, Ticket, Email, Đóng ticket, Cấu hình TS24)

**Files:**
- Modify: `apps/web/src/app/ts24.css`
- Test: `legacy-tokens.css.test.ts`

- [ ] **Step 1:** Thêm `'ts24.css'` vào `CLEAN` → FAIL.
- [ ] **Step 2:** Thay token; vùng thả ảnh/Excel theo card viền nét đứt `1.25px dashed var(--line-2)`; bảng kết quả theo bảng; trạng thái dòng: nền `--green-bg`/`--red-bg`/`--amber-bg` (chưa chắc `?`), chữ `--ink`, màu trạng thái chỉ ở icon/chấm; thẻ Template theo card.
- [ ] **Step 3:** test → PASS (các test trong `features/ts24/`).
- [ ] **Step 4: Commit** `feat(web): trang TS24 kính`

### Task 8: Bỏ alias token cũ

**Files:**
- Modify: `apps/web/src/app/globals.css`, `dialogs.css`, `shell.css`, `login.css`, `motion.css` (chỗ còn token cũ)
- Test: `legacy-tokens.css.test.ts`

- [ ] **Step 1: Test fail:** `CLEAN` = mọi file `.css` trong `app/` (đọc bằng `readdirSync`, như `glass.css.test.ts`); thêm `it('globals.css không khai báo token cũ')`: không có dòng khai báo `  ${t}:` cho mọi `t` trong `LEGACY`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Thay token cũ còn lại theo bảng; xóa khối alias trong `globals.css` (kể cả token khai báo mà không ai dùng: `--accent-hover`, `--shell*`, `--on-shell*`, `--shadow-color`, `--shadow-edge`, `--login-art-*`, `--login-title`); chuyển `--link`, `--avatar-bg`, `--on-avatar` lên khối token chính (giữ comment tỉ lệ). `rg` với toàn bộ `LEGACY` (dạng `var\(--(bg|group|label|…)[,)]`) trên `apps/web/src` → rỗng, cả TSX.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web typecheck test` → PASS.
- [ ] **Step 5: Commit** `refactor(web): bỏ alias token cũ Mốc 8`

### Task 9: Kiểm toàn repo, ảnh chụp, tài liệu, review

**Files:**
- Create: `docs/superpowers/specs/moc-13-shots/13b/*.webp`
- Modify: `docs/architecture.md` (câu "`navFor`/`NAV_ITEMS` còn cho trang chủ tới 13b" đổi thành "`navFor`/`NAV_ITEMS` là nguồn lối tắt trang chủ"; bỏ "tên token cũ giữ làm alias tới Mốc 13b"; ghi 13b), `apps/web/DESIGN.md` (bỏ mục nợ 13b trong "Ghi chú thực trạng", thêm bộ bề mặt trang)

- [ ] **Step 1:** `pnpm turbo lint typecheck test` và `pnpm depcruise` → sạch.
- [ ] **Step 2:** Chạy local (`pnpm supabase start`, `pnpm turbo dev --filter=@ts24-htkh/web`), đăng nhập user seed `head`; chụp webp 1440 và 375 × sáng/tối cho: `/`, `/kpi`, `/kpi/mine`, `/kpi/rates`, `/team`, `/reports`, `/schedule`, `/accounts`, `/ts24/images`, `/ts24/ticket`, `/ts24/email`, `/ts24/close`, `/ts24/settings`. Thêm `/` bằng user `staff`. Chờ hiệu ứng vào trang xong.
- [ ] **Step 3:** Đo tương phản (Review Focus 2, 3) và kiểm 375px không cuộn ngang ngoài bảng; ghi số đo vào `DESIGN.md`. Không đạt thì sửa token, test fail trước nếu là luật kiểm được.
- [ ] **Step 4:** Cập nhật tài liệu; ghi `Tauri: chưa kiểm` nếu chưa chạy `tauri dev`.
- [ ] **Step 5: Commit** `docs: Mốc 13b trang kính, ảnh chụp`
- [ ] **Step 6:** Review cả nhánh so với `main` bằng subagent reviewer; finish review impeccable so với mẫu Task 0 và ảnh 13a; sửa Critical/Important bằng test fail trước. Gửi ảnh cho người dùng duyệt. **Không push, không mở PR khi chưa được đồng ý.** Tag `v0.13.0` chỉ đề xuất sau khi 13b merge, CI xanh, staging ổn.
