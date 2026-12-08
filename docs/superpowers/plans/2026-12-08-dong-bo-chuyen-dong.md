# Đồng bộ chuyển động và trạng thái chờ: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa web `apps/web` lên ngang (và hơn) HTKH-KPI về chuyển động vào trang, danh sách, biểu đồ, nút đang chạy, dòng báo; giảm chuyển động đúng nghĩa.

**Architecture:** CSS là chính: token, keyframes và bộ chọn gom ở `src/app/motion.css` (nạp cuối trong `layout.tsx`). TSX chỉ đổi ở `AppShell` (vào trang, thông báo thoát), `Sparkline` (`pathLength`), và nút bận (component nhỏ `BusyLabel`). Thư viện `motion` chỉ còn ở thanh bên, ngăn kéo và thông báo của `AppShell`.

**Tech Stack:** Next.js (App Router), React, CSS thuần, `motion/react` (đã có), vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-08-dong-bo-chuyen-dong-design.md`

## Global Constraints

- Nhịp: `--t-rise: 450ms`, `--rise-y: 20px`, `--t-stagger: 50ms`, `--t-chart: 600ms`, `--t-base: 220ms`, `--t-exit: 150ms`; đường cong `--ease-reveal` (đã có), `--ease-out` (đã có ở `controls.css`).
- Tổng trễ lần lượt ≤ 200ms; không hiệu ứng nào > 600ms. Mọi animation dùng fill `backwards`.
- Không sửa: `src/components/shell/nav.ts`, `src/components/shell/TopBar.tsx`, `src/features/ts24/**`, `src/app/(pages)/(app)/ts24/**`, `src/app/ts24.css`.
- Không làm hiệu ứng khi cuộn, không thêm toast, không thêm dependency.
- Keyframes mới không trùng tên đã có: `fade-in`, `fade-out`, `sheet-in`, `sheet-out`, `pop-in`, `slide-up`, `slide-down`, `spin`, `shimmer`, `row-flash`, `login-in`, `login-fade`.
- Chữ giao diện tiếng Việt có dấu. Mỗi task một commit, Conventional Commits scope `web`.
- Chạy trong worktree `D:\Downloads\AI\TS24-HTKH\.claude\worktrees\motion`, nhánh `feat/motion-dong-bo`. Lần đầu: `pnpm install --frozen-lockfile` ở gốc worktree.

## Review Focus

1. Bật "giảm chuyển động": nội dung vẫn hiện đầy đủ (không kẹt opacity 0), vòng xoay vẫn quay chậm. Test ở Task 5 đọc CSS.
2. Popover/menu trong nội dung (ThemeMenu, RowMenu) mở ngay sau khi đổi trang vẫn đúng vị trí: transform chỉ trên con của `.content`, hết hiệu ứng thì không còn. Kiểm bằng mắt ở Task 6.
3. Đổi kỳ ở bảng team: dòng giữ `key` nên không chạy lại hiệu ứng; không giật. Kiểm bằng mắt ở Task 6.
4. Nút bận lỗi: nút trở lại nhãn cũ, hết `aria-busy`. Test ở Task 3 (`ConfirmDialog` render lại `busy=false`).
5. `notice` của `AppShell` đổi trang thì mất (đang có test); với `AnimatePresence` vẫn phải gỡ khỏi DOM sau khi thoát. Test ở Task 4.

---

### Task 1: Token, vào trang lần lượt (`view-enter`)

**Files:**
- Modify: `apps/web/src/app/motion.css`
- Modify: `apps/web/src/components/shell/AppShell.tsx:124-133`
- Create: `apps/web/src/app/motion.css.test.ts`
- Test: `apps/web/src/components/shell/AppShell.test.tsx`

**Interfaces:**
- Produces: token CSS ở mục Global Constraints; keyframes `rise` (`from { opacity: 0; transform: translateY(var(--rise-y)); }`); class `.view-enter`; helper test `css(name: string): string` trong `motion.css.test.ts` (đọc `src/app/<name>` bằng `readFileSync(new URL(\`./${name}\`, import.meta.url), 'utf8')`).

- [ ] **Step 1: Viết test fail**

`AppShell.test.tsx`, thêm:
```ts
it('nội dung có class view-enter và gắn lại khi đổi đường dẫn', async () => {
  const { rerender } = shell(); // dùng helper sẵn có, mock me() trả USER như các test khác
  const first = (await screen.findByText(/Tên:/)).closest('.content');
  expect(first).toHaveClass('view-enter');
  path.current = '/kpi';
  rerender(<AppShell initialCollapsed={false} userMenu={<span>menu</span>}><Child /></AppShell>);
  const second = (await screen.findByText(/Tên:/)).closest('.content');
  expect(second).toHaveClass('view-enter');
  expect(second).not.toBe(first); // key theo pathname: phần tử mới, CSS chạy lại
});
```
`motion.css.test.ts`:
```ts
it('motion.css có token và view-enter', () => {
  const m = css('motion.css');
  expect(m).toMatch(/--t-rise:\s*450ms/);
  expect(m).toMatch(/--rise-y:\s*20px/);
  expect(m).toMatch(/@keyframes rise\b/);
  expect(m).toMatch(/\.view-enter > \*/);
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/app/motion.css.test.ts src/components/shell/AppShell.test.tsx`
Expected: FAIL (`view-enter` chưa có).

- [ ] **Step 3: Cài đặt**

- `motion.css`: thêm token vào `:root` hiện có, `@keyframes rise`, `.view-enter > * { animation: rise var(--t-rise) var(--ease-reveal) backwards; }`, con 2/3/từ 4 trễ 50/100/150ms.
- `AppShell.tsx`: `motion.div` nội dung đổi thành `<div key={pathname} className="content wide view-enter">`; giữ chú thích về transform. Bỏ `useReducedMotion`, hằng `ENTER` và `motion` nếu không còn dùng (Task 4 sẽ import lại thứ nó cần).

- [ ] **Step 4: Chạy, thấy pass**

Cùng lệnh Step 2. Expected: PASS, các test cũ của `AppShell` vẫn pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/motion.css apps/web/src/app/motion.css.test.ts apps/web/src/components/shell/AppShell.tsx apps/web/src/components/shell/AppShell.test.tsx
git commit -m "feat(web): vào trang các khối nổi lên lần lượt"
```

### Task 2: Danh sách lần lượt, biểu đồ, dòng báo vào

**Files:**
- Modify: `apps/web/src/app/motion.css`
- Modify: `apps/web/src/components/Sparkline.tsx`
- Test: `apps/web/src/components/Sparkline.test.tsx`, `apps/web/src/app/motion.css.test.ts`

**Interfaces:**
- Consumes: `rise`, token từ Task 1.
- Produces: keyframes `draw`, `grow-x`, `banner-in`; bộ chọn danh sách (dùng lại ở Task 5).

- [ ] **Step 1: Viết test fail**

`Sparkline.test.tsx`:
```ts
it('nét có pathLength=1 để vẽ dần', () => {
  render(<Sparkline values={[1, 2]} label="x" />);
  expect(screen.getByRole('img', { name: 'x' }).querySelector('polyline')!.getAttribute('pathLength')).toBe('1');
});
```
`motion.css.test.ts`:
```ts
it('danh sách, biểu đồ, dòng báo có hiệu ứng; không áp cho bảng nhập', () => {
  const m = css('motion.css');
  for (const sel of ['.stat-row', '.team-cards', '.home-stats', '.team-table', '.sum-table', '.rate-table', '.rep-table', '.rc-table', '.accounts-table', '.sent-table'])
    expect(m).toContain(sel);
  expect(m).not.toMatch(/entry-table|sch-table|ts24/);
  expect(m).toMatch(/@keyframes draw\b/);
  expect(m).toMatch(/@keyframes grow-x\b/);
  expect(m).toMatch(/\.banner-error\s*\{[^}]*banner-in/);
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/components/Sparkline.test.tsx src/app/motion.css.test.ts`
Expected: FAIL.

- [ ] **Step 3: Cài đặt**

- `Sparkline.tsx`: `<polyline className="line" points={line} pathLength={1} />`.
- `motion.css`:
  - Danh sách: `:is(.stat-row, .team-cards) > *, .home-stats > :not(.sk), :is(.team-table, .sum-table, .rate-table, .rep-table, .rc-table, .accounts-table, .sent-table) > tbody > tr` chạy `rise` `--t-rise` `--ease-reveal` `backwards`; con 2/3/4/từ 5 trễ 50/100/150/200ms (`:nth-child`).
  - `.spark .line { stroke-dasharray: 1; animation: draw var(--t-chart) var(--ease-out) 150ms backwards; }`, `@keyframes draw { from { stroke-dashoffset: 1; } }`; `.spark .area` chạy `fade-in` 400ms trễ `calc(150ms + var(--t-chart) - 200ms)`.
  - `.home-meter > span { transform-origin: left center; animation: grow-x var(--t-chart) var(--ease-out) 150ms backwards; }`, `@keyframes grow-x { from { transform: scaleX(0); } }`.
  - `.banner-error { animation: banner-in var(--t-base) var(--ease-out) backwards; }`, `@keyframes banner-in { from { opacity: 0; transform: translateY(-8px); } }`.

- [ ] **Step 4: Chạy, thấy pass**

Cùng lệnh Step 2. Expected: PASS (cả test cũ của Sparkline).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/motion.css apps/web/src/app/motion.css.test.ts apps/web/src/components/Sparkline.tsx apps/web/src/components/Sparkline.test.tsx
git commit -m "feat(web): danh sách, biểu đồ và dòng báo hiện dần"
```

### Task 3: Nút đang chạy

**Files:**
- Create: `apps/web/src/components/BusyLabel.tsx`, `apps/web/src/components/BusyLabel.test.tsx`
- Modify: `apps/web/src/app/globals.css:135-147` (`.spinner`)
- Modify: `apps/web/src/components/ConfirmDialog.tsx:84-91`, `apps/web/src/components/FormDialog.tsx` (prop + nút gửi)
- Modify: `apps/web/src/features/schedule/YearPlanDialog.tsx`, `apps/web/src/features/schedule/ScheduleScreen.tsx`, `apps/web/src/features/schedule/ScheduleToolbar.tsx`, `apps/web/src/features/profile/LogoutButton.tsx`
- Test: `apps/web/src/components/ConfirmDialog.test.tsx`, test của `FormDialog` (tạo `FormDialog.test.tsx` nếu chưa có)

**Interfaces:**
- Produces: `export function BusyLabel({ busy, label, busyLabel }: { busy: boolean; label: ReactNode; busyLabel: string }): JSX.Element` — bận: `<><span className="spinner" aria-hidden="true" />{busyLabel}</>`, không bận: `label`. Nút chứa nó tự đặt `disabled` và `aria-busy={busy}`.
- `FormDialog` thêm prop tùy chọn `busyLabel?: string` (mặc định `'Đang xử lý…'`); nút gửi có `aria-busy={busy}`.

- [ ] **Step 1: Viết test fail**

```ts
// BusyLabel.test.tsx
it('bận: vòng xoay ẩn với trình đọc màn hình + chữ đang chạy', () => {
  const { container } = render(<button><BusyLabel busy label="Lưu" busyLabel="Đang lưu…" /></button>);
  expect(screen.getByRole('button')).toHaveTextContent('Đang lưu…');
  expect(container.querySelector('.spinner')).toHaveAttribute('aria-hidden', 'true');
});
it('không bận: chỉ nhãn', () => {
  const { container } = render(<button><BusyLabel busy={false} label="Lưu" busyLabel="Đang lưu…" /></button>);
  expect(screen.getByRole('button')).toHaveTextContent('Lưu');
  expect(container.querySelector('.spinner')).toBeNull();
});
// ConfirmDialog.test.tsx
it('bận có vòng xoay; hết bận trở lại nhãn, bỏ aria-busy', () => {
  // render busy=true → nút xác nhận có .spinner, text 'Đang xử lý…', aria-busy="true"
  // rerender busy=false → text = confirmLabel, không .spinner, aria-busy="false"
});
// FormDialog.test.tsx
it('bận: nút gửi có aria-busy và busyLabel', () => {
  // render busy busyLabel="Đang tạo file…" → nút submit text 'Đang tạo file…', aria-busy="true"
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/components/BusyLabel.test.tsx src/components/ConfirmDialog.test.tsx src/components/FormDialog.test.tsx`
Expected: FAIL (`BusyLabel` chưa có).

- [ ] **Step 3: Cài đặt**

- `BusyLabel.tsx` theo Interfaces.
- `.spinner` ở `globals.css`: cỡ 14px, `border: 2px solid currentColor; border-right-color: transparent;` (bỏ màu `--on-accent`); giữ `spin 0.8s`. Kiểm lại nút đăng nhập vẫn đúng màu (chữ nút là `--on-accent`).
- `ConfirmDialog`, `FormDialog`: dùng `BusyLabel`.
- `YearPlanDialog`: `busyLabel="Đang tạo file…"`.
- `LogoutButton`: `aria-busy={pending}`, `BusyLabel` "Đang đăng xuất…".
- `ScheduleScreen`/`ScheduleToolbar`: nút được bấm hiện `BusyLabel`, các nút còn lại vẫn chỉ `disabled`. "Tải Excel" bận khi `downloading` ("Đang tạo file…"). Với các thao tác của `actions`, giữ thêm state `pending: string | null` (tên thao tác vừa bấm) ở chỗ gọi, đặt lại `null` khi xong hoặc lỗi; chữ: Lưu nháp → "Đang lưu…", Công bố → "Đang công bố…", Tạo lịch → "Đang tạo lịch…", các nút khác → "Đang xử lý…".

- [ ] **Step 4: Chạy, thấy pass**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/components src/features/schedule src/features/profile`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components apps/web/src/app/globals.css apps/web/src/features/schedule apps/web/src/features/profile
git commit -m "feat(web): nút đang chạy có vòng xoay và chữ báo"
```

### Task 4: Thông báo của khung app trượt ra

**Files:**
- Modify: `apps/web/src/components/shell/AppShell.tsx:126-130`
- Test: `apps/web/src/components/shell/AppShell.test.tsx`

**Interfaces:**
- Consumes: `.banner-error` có hiệu ứng vào (Task 2).

- [ ] **Step 1: Viết test fail**

```ts
it('thông báo chung có data-notice; đổi trang thì gỡ khỏi DOM sau khi thoát', async () => {
  // shell(); click 'báo lỗi' → const n = getByRole('alert'); expect(n).toHaveTextContent('Lỗi X'); expect(n).toHaveAttribute('data-notice')
  // path.current = '/kpi'; rerender → await waitFor(() => expect(screen.queryByText('Lỗi X')).toBeNull())
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/components/shell/AppShell.test.tsx`
Expected: FAIL (`data-notice` chưa có).

- [ ] **Step 3: Cài đặt**

Bọc `notice` bằng `<AnimatePresence initial={false}>{notice && <motion.p key="notice" data-notice role="alert" className="banner-error" exit={{ opacity: 0, y: -6, transition: { duration: 0.15, ease: [0.4, 0, 1, 1] } }}>…</motion.p>}</AnimatePresence>`. Hiệu ứng vào vẫn do CSS `.banner-error`. `MotionConfig reducedMotion="user"` sẵn có lo phần giảm chuyển động (motion tự bỏ `y`, giữ opacity).

- [ ] **Step 4: Chạy, thấy pass**

Cùng lệnh Step 2. Expected: PASS, test cũ "thông báo mất khi đổi trang" vẫn pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/shell/AppShell.tsx apps/web/src/components/shell/AppShell.test.tsx
git commit -m "feat(web): thông báo chung trượt ra khi đóng"
```

### Task 5: Giảm chuyển động đúng nghĩa

**Files:**
- Modify: `apps/web/src/app/motion.css` (khối `@media (prefers-reduced-motion: reduce)` cuối file)
- Modify: `apps/web/src/app/shell.css:78-80`, `apps/web/src/app/globals.css:226-230`
- Test: `apps/web/src/app/motion.css.test.ts`

**Interfaces:**
- Consumes: mọi token, keyframes, bộ chọn từ Task 1–3.

- [ ] **Step 1: Viết test fail**

```ts
it('giảm chuyển động: bớt di chuyển, không tắt hết', () => {
  const m = css('motion.css');
  const rm = m.slice(m.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  expect(rm).toMatch(/--rise-y:\s*0(px)?/);
  expect(rm).toMatch(/--t-rise:\s*200ms/);
  expect(rm).toMatch(/\.spinner[^{]*\{[^}]*2\.4s/);
  expect(css('shell.css')).not.toMatch(/animation:\s*none\s*!important/);
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/app/motion.css.test.ts`
Expected: FAIL.

- [ ] **Step 3: Cài đặt**

- `shell.css`: trong khối giảm chuyển động bỏ `*, *::before, *::after, .drawer::backdrop { transition: none !important; animation: none !important; }`; thay bằng quy tắc hẹp giữ đúng ý cũ: `.drawer, .drawer::backdrop { transition: none !important; }`, `.sk { animation: none; }` (shimmer đứng yên). Dòng `.nav a:hover .i …` giữ.
- `globals.css`: bỏ khối `.spinner { animation-duration: 2.4s }` (dời sang `motion.css`).
- `motion.css` khối cuối: `:root { --rise-y: 0px; --t-rise: 200ms; }`; mọi phần tử của `.view-enter` và bộ chọn danh sách `animation-delay: 0ms`; `.spark .line`, `.home-meter > span` đổi sang `animation: fade-in 200ms ease backwards` (nét: `stroke-dasharray: none`); `.spark .area` trễ 0; `.banner-error` dùng `fade-in`; `.spinner { animation-duration: 2.4s; }`. Khối transition của nút đang có giữ nguyên.
- Kiểm `team.css`, `home.css`, `dialogs.css`, `controls.css`, `login.css`, `accounts.css`: các khối giảm chuyển động riêng vẫn đúng khi không còn khối toàn cục (hover không nhấc, hộp thoại chỉ mờ, row-flash tắt); popover/drawer không còn trượt.

- [ ] **Step 4: Chạy, thấy pass**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/app`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/motion.css apps/web/src/app/motion.css.test.ts apps/web/src/app/shell.css apps/web/src/app/globals.css
git commit -m "feat(web): giảm chuyển động bớt di chuyển, giữ báo hiệu"
```

### Task 6: Kiểm toàn repo, chụp màn, tài liệu

**Files:**
- Modify: `docs/architecture.md` (mục 3, dòng token bố cục: thêm một câu về `motion.css` là nơi gom token và hiệu ứng chuyển động)

- [ ] **Step 1: Kiểm toàn repo**

Run (gốc worktree): `pnpm turbo lint typecheck test` rồi `pnpm depcruise`
Expected: tất cả đạt, output sạch.

- [ ] **Step 2: Chạy web và chụp**

`pnpm supabase start` (dùng DB local đang chạy nếu có), `pnpm turbo dev --filter=@ts24-htkh/web`. Đăng nhập tài khoản seed (xem `supabase/seed.sql`). Chụp desktop và 375px: trang chủ, `/team`, `/schedule`, `/accounts`; nút đang chạy (Lưu nháp lịch); giả lập `prefers-reduced-motion: reduce` và chụp lại. Kiểm Review Focus 2 và 3 bằng mắt.

- [ ] **Step 3: Cập nhật `docs/architecture.md`, `graphify update .`, commit**

```bash
git add docs/architecture.md graphify-out
git commit -m "docs: ghi motion.css là nơi gom chuyển động"
```
