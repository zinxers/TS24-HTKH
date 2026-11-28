# Mốc 8c: trang chủ dạng dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/` thành dashboard: lời chào kèm vai trò và kỳ đang chạy, 2–4 thẻ số liệu theo vai trò (có sparkline), lối tắt dạng thẻ nhỏ thay lưới ô Mốc 7.

**Architecture:** `app/(pages)/(app)/page.tsx` (client) lấy người dùng từ `useCurrentUser()`, gọi hook `useHomeStats` trong `features/home/`. Hook gọi endpoint có sẵn qua `lib/api-client.ts`, rồi các hàm thuần trong `features/home/stats.ts` đổi dữ liệu thành mảng `StatCard`. `components/Sparkline.tsx` vẽ SVG tay. CSS viết lại `app/home.css`; hiệu ứng vào trang đã có `AppShell` (motion) lo, thẻ chỉ có hover bằng CSS.

**Tech Stack:** Next 16, React 19, TypeScript strict, Vitest + Testing Library, CSS thuần. Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-11-26-moc-8-giao-dien-moi-design.md` mục 4.3, 4.4, 4.6, 4.9. Mockup đã duyệt (2026-11-28): `docs/superpowers/specs/2026-11-28-moc-8c-trang-chu-mockup.html`.

## Global Constraints

- Không đụng repo `D:\Downloads\AI\HTKH-KPI`. Không đổi API, DB, phân quyền, cookie, `proxy.ts`.
- Nhánh `feat/moc-8c-trang-chu`. Conventional Commits scope `web` (tài liệu: `docs: …`). LF.
- Chỉ dùng `apiClient.kpi.mine`, `apiClient.kpi.overview`, `apiClient.kpi.trend`. Giao diện gọi API chỉ qua `lib/api-client.ts`. `components/` không import `features/`.
- Quyền thật (đã kiểm `packages/core/src/policies/permissions.ts:81`): `overview` và `trend` với `team='all'` chỉ Trưởng phòng; Quản lý chỉ `trend(teamId của mình, …)`; Nhân viên chỉ `mine`. Không gọi endpoint mà vai trò sẽ bị 403.
- Kỳ chỉ tính bằng `@ts24-htkh/shared`: `runningMonthPeriod`, `weekPeriod`, `tsWeekNumber`, `addDays`, `daysBetween`, `toVnDate`. Hôm nay = `toVnDate(new Date())` (như `AppShell.tsx:120`).
- Số hiển thị bằng `fmtNumber` (`lib/format.ts`). Tiền có đơn vị `đ`.
- Màu chỉ dùng token. Token mới thêm vào `globals.css` kèm tỉ lệ tương phản (đã đo ở mockup): `--spark-fill` (trang trí, không cần 3:1), `--tile-icon-bg` (icon `--accent` trên nền này trộn `--card`: 9.9:1 · 6.4:1). Ghi thêm cạnh `--success` / `--danger`: trên `--card` 5.1:1 · 7.8:1 và 5.4:1 · 5.3:1; cạnh `--accent`: nét sparkline trên `--card` 11.4:1 · 8.2:1.
- Hover thẻ số liệu và lối tắt: `translateY(-4px)` + `--shadow-lift`, 200ms `var(--ease)`; nhấn `scale(.98)`. `prefers-reduced-motion: reduce`: không transform, chỉ đổi bóng ≤150ms. (Dùng CSS thay `whileHover` của spec 4.3: cùng hiệu ứng, không cần JS mỗi thẻ.)
- 375px: không tràn ngang (`scrollWidth <= 375`); thẻ số liệu một cột, sparkline bên phải; lối tắt hai cột, ẩn mô tả.
- Tiếng Việt có dấu. File ≤ ~200 dòng.
- Không tự xóa file. `features/home/HomeArt.tsx` hết chỗ dùng sau mốc này: để nguyên, báo người dùng quyết.

## Review Focus

1. Kỳ chưa có báo cáo (`byDay` rỗng, trend toàn 0): thẻ hiện `0`, sparkline phẳng không NaN, câu phụ "Chưa có báo cáo trong kỳ". → test Task 1, Task 2.
2. `byDay` chỉ có ngày có báo cáo: chuỗi sparkline phải điền 0 cho ngày trống từ đầu kỳ tới hôm nay. → test Task 2.
3. Quản lý có `teamId === null`: không gọi `trend`, chỉ có thẻ cá nhân. → test Task 3.
4. Một endpoint lỗi (401/403/mạng): khối thẻ thay bằng một dòng `role="alert"` với `errorMessage`, lời chào và lối tắt vẫn hiện. → test Task 3, Task 4.
5. Tuần trước kỳ so sánh có 0 ticket: không hiện % (tránh chia 0). → test Task 2.

---

### Task 1: `components/Sparkline.tsx`

**Files:**
- Create: `apps/web/src/components/Sparkline.tsx`, `apps/web/src/components/Sparkline.test.tsx`
- Modify: `docs/architecture.md:71` (thêm `Sparkline` vào dòng `src/components/`). Spec 4.6 nói có dòng nhắc `Chart`; đã kiểm `grep -i chart docs/architecture.md`: không có, nên chỉ thêm `Sparkline`.

**Interfaces:**
- Produces: `export function Sparkline({ values, label }: { values: number[]; label: string })` — `<svg className="spark" viewBox="0 0 120 40" role="img" aria-label={label}>` chứa `polygon.area`, `polyline.line`, `circle.end` (r=3, điểm cuối).

- [ ] **Step 1: Viết test hỏng**

```tsx
it('vẽ polyline đủ điểm, chuẩn hóa theo max, có nhãn', () => {
  render(<Sparkline values={[0, 5, 10]} label="Ticket 12 tuần" />);
  const svg = screen.getByRole('img', { name: 'Ticket 12 tuần' });
  expect(svg.querySelector('polyline')!.getAttribute('points')).toBe('0.0,38.0 60.0,21.0 120.0,4.0');
});
it('toàn 0 hoặc một điểm: không NaN', () => {
  const { container } = render(<><Sparkline values={[0, 0]} label="a" /><Sparkline values={[7]} label="b" /></>);
  expect(container.innerHTML).not.toContain('NaN');
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web exec vitest run src/components/Sparkline.test.tsx` → FAIL (không có module).
- [ ] **Step 3: Viết `Sparkline`.** Công thức như mockup: `W=120, H=40, max=Math.max(1, ...values)`; điểm `i`: `x = n===1 ? W : i*W/(n-1)`, `y = H - 2 - v/max*(H-6)`; mỗi số `toFixed(1)`; `polygon` = `0,H` + các điểm + `W,H`. Mảng rỗng: coi như `[0]`.
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(web): Sparkline SVG tay cho thẻ số liệu` (kèm `docs/architecture.md`).

### Task 2: dữ liệu thẻ `features/home/stats.ts`

**Files:**
- Create: `apps/web/src/features/home/stats.ts`, `apps/web/src/features/home/stats.test.ts`

**Interfaces:**
- Consumes: kiểu `MyKpi`, `KpiTrend`, `DeptOverview`, `IsoDate` từ `@ts24-htkh/shared`.
- Produces:

```ts
export interface StatDelta { pct: number; vs: string } // pct số nguyên; vs = 'tuần trước'
export interface StatCard {
  key: string; // mine-month | mine-today | mine-money | team-week | team-money | dept-week | dept-month | dept-money | dept-people
  label: string;
  value: string; // đã fmtNumber; dept-people là `${active}/${people}`
  unit?: 'đ';
  sub: string;
  delta?: StatDelta;
  series?: { values: number[]; label: string };
  meter?: { ratio: number; label: string }; // 0..1, chỉ dept-people
}
export function dailySeries(byDay: MyKpi['byDay'], from: IsoDate, today: IsoDate): number[];
export function mineCards(mine: MyKpi, from: IsoDate, today: IsoDate): StatCard[]; // [mine-month, mine-today, mine-money]
export function weekCards(trend: KpiTrend, scope: 'team' | 'dept'): StatCard[]; // team: [team-week, team-money]; dept: [dept-week]
export function deptMonthCards(overview: DeptOverview, month: KpiTrend): StatCard[]; // [dept-month, dept-money, dept-people]
```

Nội dung thẻ (theo mockup đã duyệt; `prev = periods.at(-2)` là tuần trước, `periods.at(-1)` là tuần đang chạy):

| key | label | value | sub | sparkline |
|---|---|---|---|---|
| mine-month | Ticket kỳ tháng của tôi | `tongSoLuong` | `Trung bình {x}/ngày có báo cáo` (x = tổng / số ngày count>0, 1 chữ số thập phân dấu phẩy, bỏ `,0`); không ngày nào: `Chưa có báo cáo trong kỳ` | `dailySeries`, nhãn `Ticket theo ngày từ dd/mm` |
| mine-today | Hôm nay | count ngày `today` (0 nếu thiếu) | `Ticket đã gửi hôm nay` | — |
| mine-money | KPI tạm tính kỳ tháng | `tongTien`, `đ` | `Theo đơn giá đang áp dụng` | — |
| team-week / dept-week | `Ticket team tuần trước` / `Ticket phòng tuần trước` | `prev.total` | có delta: `so với tuần trước`; không delta: `12 tuần gần nhất` | totals 12 kỳ, nhãn `Ticket 12 tuần` |
| team-money | KPI tạm tính team tuần trước | `prev.money`, `đ` | `12 tuần gần nhất` | money 12 kỳ, nhãn `Tiền KPI 12 tuần` |
| dept-month | Ticket phòng kỳ tháng | `overview.totals.total` | `Kỳ đang chạy · 6 kỳ tháng` | totals của `month`, nhãn `Ticket 6 kỳ tháng` |
| dept-money | KPI tạm tính phòng kỳ tháng | `overview.totals.money`, `đ` | `6 kỳ tháng gần nhất` | money của `month`, nhãn `Tiền KPI 6 kỳ tháng` |
| dept-people | Nhân sự đã báo cáo kỳ này | `${active}/${people}` | `${people-active} người chưa có báo cáo`; bằng nhau: `Mọi người đã báo cáo` | meter `active/people` (people 0 → 0), nhãn `${active} trên ${people} người` |

`delta` của `*-week`: `{ pct: Math.round((prev.total - prev2.total) / prev2.total * 100), vs: 'tuần trước' }` với `prev2 = periods.at(-3)`; bỏ khi `prev2` thiếu hoặc `prev2.total === 0`. Khi thiếu `prev` (ít hơn 2 kỳ): value `0`.

- [ ] **Step 1: Viết test hỏng** (`stats.test.ts`, dùng `trend()`/`overview()` từ `features/team/fixtures.test-utils.ts`; `trend()` chỉ có ngày cho tối đa 2 tuần nên dùng mảng ≤3 phần tử và không kiểm `from/to`):
  - `dailySeries([{ date: '2026-11-17', count: 3 }], '2026-11-16', '2026-11-19')` → `[0, 3, 0, 0]`.
  - `mineCards` với `byDay` rỗng, `tongSoLuong: 0`, from `2026-11-16`, today `2026-11-28` → `mine-month.sub === 'Chưa có báo cáo trong kỳ'`, `series.values` dài 13, toàn 0; `mine-today.value === '0'`.
  - `mineCards` 86 ticket trải trên 13 ngày có báo cáo, `tongTien: 1290000` → sub `Trung bình 6,6/ngày có báo cáo`; `mine-money.value === '1.290.000'`, `unit === 'đ'`.
  - `weekCards(trend('week', [10, 20, 23]), 'team')` → keys `['team-week', 'team-money']`, `team-week.value === '20'`, `delta.pct === 100`.
  - `weekCards(trend('week', [0, 5, 1]), 'dept')` → keys `['dept-week']`, `delta` undefined, sub `12 tuần gần nhất`.
  - `deptMonthCards(overview(), trend('month', [1, 2, 3, 4, 5, 6]))` → `dept-people.value === '4/8'`, `meter.ratio === 0.5`, `sub === '4 người chưa có báo cáo'`; `dept-month.series.values` = `[1,2,3,4,5,6]`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web exec vitest run src/features/home/stats.test.ts` → FAIL.
- [ ] **Step 3:** viết các hàm trong `stats.ts` (thuần, không React).
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(web): dữ liệu thẻ số liệu trang chủ theo vai trò`.

### Task 3: hook `features/home/useHomeStats.ts`

**Files:**
- Create: `apps/web/src/features/home/useHomeStats.ts`, `apps/web/src/features/home/useHomeStats.test.tsx`

**Interfaces:**
- Consumes: Task 2; `apiClient.kpi.{mine, trend, overview}`; `errorMessage` từ `lib/errors`.
- Produces: `export function useHomeStats(user: CurrentUser, today: IsoDate): { cards: StatCard[] | null; error: string | null }` — `cards === null && error === null` là đang tải.

Gọi theo vai trò, `p = runningMonthPeriod(today)`, `range = { from: p.start, to: p.end }`, song song bằng `Promise.all`, chạy lại khi `user.role`/`user.teamId`/`today` đổi, có cờ `stale` như `features/team/TrendCard.tsx`:
- staff, hoặc manager có `teamId === null`: `mine(range)` → `mineCards(mine, p.start, today)`.
- manager có team: `trend(teamId, 'week')` + `mine(range)` → `[...weekCards(w, 'team'), mineCards(...)[0]]` (3 thẻ).
- head: `trend('all', 'week')` + `trend('all', 'month')` + `overview(range)` → `[...weekCards(w, 'dept'), ...deptMonthCards(o, m)]` (4 thẻ).

- [ ] **Step 1: Viết test hỏng** (`renderHook` + `waitFor`, `vi.spyOn(apiClient.kpi, …)`, `today = '2026-11-28'`):
  - staff: `mine` gọi đúng một lần với `{ from: '2026-11-16', to: '2026-12-15' }`; `trend`, `overview` không gọi; `cards.length === 3`.
  - manager `teamId: 't1'`: `trend` gọi với `('t1', 'week')`; `overview` không gọi; keys `['team-week', 'team-money', 'mine-month']`.
  - manager `teamId: null`: `trend` không gọi; keys là 3 thẻ mine.
  - head: `trend` gọi `('all', 'week')` và `('all', 'month')`; `overview` gọi một lần; 4 thẻ.
  - `mine` reject `new ApiError('FORBIDDEN', 403, 'Không có quyền')` → `error === 'Không có quyền'`, `cards === null`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web exec vitest run src/features/home/useHomeStats.test.tsx` → FAIL.
- [ ] **Step 3:** viết hook.
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(web): hook useHomeStats gọi endpoint có sẵn theo vai trò`.

### Task 4: trang `/` mới + CSS + token

**Files:**
- Modify (viết lại): `apps/web/src/app/(pages)/(app)/page.tsx`, `apps/web/src/app/(pages)/(app)/page.test.tsx`, `apps/web/src/app/home.css`
- Create: `apps/web/src/features/home/StatCardView.tsx`
- Modify: `apps/web/src/app/motion.css` (bỏ `@keyframes rise`, 2 khối `.tile` và `.tile` trong media reduce, sửa câu chú thích đầu file; lớp cũ hết dùng; giữ `--ease-reveal` vì nút còn dùng), `apps/web/src/app/globals.css` (token mới + ghi tương phản)

**Interfaces:**
- Consumes: `useHomeStats` (Task 3), `Sparkline` (Task 1), `navFor` từ `components/shell/nav`, `NavGlyph` từ `components/shell/icons`, `ROLE_LABEL` (`features/accounts/labels`), `useCurrentUser`.
- Produces: `export function StatCardView({ card }: { card: StatCard })`.

Markup (lớp theo mockup, đổi tiền tố `home-` để không đụng lớp cũ):
- `<section className="home-hello">`: `<h1>Xin chào, {fullName}</h1>`; `<p>`: `<span className="role">{ROLE_LABEL[role]}</span>`, `Kỳ tháng {M}: dd/mm – dd/mm`, `Tuần {tsWeekNumber(w.start)}: dd/mm – dd/mm` (M = tháng của `runningMonthPeriod(today).end`; `w = weekPeriod(today)`). Bỏ email khỏi lời chào.
- `<h2 className="home-sec">Số liệu</h2>`; `<section className="home-stats" aria-label="Số liệu" aria-busy={loading}>`. Đang tải: số khối bằng số thẻ của vai trò (head 4, còn lại 3) `<div className="home-stat sk" aria-hidden="true" />` (`.sk` của `shell.css`). Lỗi: `<p role="alert" className="banner-error">{error}</p>` (`.banner-error` chỉ có kiểu trong `.content`; trang nằm trong `motion.div.content` của `AppShell.tsx:125` nên đủ).
- Thẻ: `<div className="home-stat">` gồm `.k` (label), `.v` (value + `<small>đ</small>`), `.sub` (có delta: `<span className="home-delta up|down"><span aria-hidden="true">▲|▼</span><span className="visually-hidden">tăng |giảm </span>{abs}%</span> so với {vs}`; pct ≥ 0 là `up`), `.foot` (Sparkline, hoặc meter `<div className="home-meter" role="img" aria-label={label}><span style={{ width: `${ratio * 100}%` }} /></div>`, hoặc không có).
- `<h2 className="home-sec">Lối tắt</h2>`; `<nav className="home-links" aria-label="Lối tắt">`: với mỗi mục `navFor(role)` trừ `href === '/'`, `<Link className="home-link">` gồm `.ic` (`NavGlyph`), `.t` (label), `.d` (mô tả), `.go` `›` aria-hidden. Mô tả cố định theo href: `/kpi` "Nhập ticket kỳ đang chạy", `/kpi/mine` "Các kỳ đã gửi, kết quả", `/kpi/rates` "Đơn giá theo loại việc", `/team` "So sánh team, chi tiết người", `/reports` "WR/MR/QR, đối soát, xlsx", `/accounts` "Thêm, khoá, phân team".
- CSS: chép từ `<style>` của mockup khối giữa comment `/* ---------- trang chủ 8c ---------- */` và `/* ---------- điều khiển mockup */`, trừ `.page`, `.page > *`, `@keyframes rise`, `.note`; trong `@media (max-width: 767px)` chỉ lấy các rule `.hello`, `.stats`, `.stat*`, `.spark`, `.meter`, `.tiles`, `.tile*` (bỏ `.app`, `.side`, `.panel`, `.menu-btn` vì khung đã có); sang `home.css`, đổi `.stat→.home-stat`, `.tile→.home-link`, `.tiles→.home-links`, `.hello→.home-hello`, `.sec→.home-sec`, `.delta→.home-delta`, `.meter→.home-meter`; bỏ animation `rise` (AppShell đã có hiệu ứng vào trang). Thay toàn bộ nội dung cũ của `home.css` (lớp Mốc 7; đã grep: chỉ `page.tsx` dùng).

- [ ] **Step 1: Viết test hỏng** (`page.test.tsx`, `renderWithUser`, `vi.spyOn(apiClient.kpi, …)` trả fixture; `beforeEach` mock cả ba hàm):
  - Lời chào: h1 `Xin chào, Trần Thị Quản Lý Một`; có text `Quản lý`; không còn email trong trang.
  - Lối tắt theo vai trò: staff → href `['/kpi', '/kpi/mine', '/kpi/rates']`; manager và head → `['/kpi', '/kpi/mine', '/kpi/rates', '/team', '/reports', '/accounts']`.
  - Thẻ theo vai trò (`within(getByRole('region', { name: 'Số liệu' }))` + `findByText`): staff có `Ticket kỳ tháng của tôi`, `Hôm nay`, `KPI tạm tính kỳ tháng`; manager có `Ticket team tuần trước`, `KPI tạm tính team tuần trước`, `Ticket kỳ tháng của tôi`; head có `Ticket phòng tuần trước`, `Ticket phòng kỳ tháng`, `KPI tạm tính phòng kỳ tháng`, `Nhân sự đã báo cáo kỳ này`.
  - Head: có `role="img"` tên `Ticket 12 tuần`.
  - Lỗi: `mine` reject → `findByRole('alert')` có thông báo; lối tắt vẫn còn.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web exec vitest run "src/app/(pages)/(app)/page.test.tsx"` → FAIL.
- [ ] **Step 3:** viết `StatCardView.tsx`, `page.tsx`, CSS, token, sửa `motion.css`.
- [ ] **Step 4:** chạy lại → PASS.
- [ ] **Step 5:** commit `feat(web): trang chủ dashboard theo vai trò (Mốc 8c)`.

### Task 5: kiểm tra toàn repo, review, chụp

- [ ] `pnpm turbo lint typecheck test` → đạt, output sạch. `pnpm depcruise` → không vi phạm.
- [ ] `graphify update .` (nếu lệnh có trên máy).
- [ ] Review code bằng subagent (react-reviewer), sửa góp ý, commit `fix(web): …` nếu có.
- [ ] Chụp `/` ở 1440px và 375px, sáng và tối, cả 3 vai trò nếu đăng nhập được (cần `pnpm supabase start`; nếu Supabase lỗi port 54322 thì báo người dùng, không đổi cấu hình hệ thống). Đo `document.documentElement.scrollWidth <= 375`.
- [ ] App Tauri: chỉ chụp nếu chạy được `tauri dev`; không được thì ghi rõ trong báo cáo.
- [ ] Dừng, gửi ảnh, chờ người dùng duyệt rồi mới mở PR. Mô tả PR ghi rõ: hover dùng CSS thay `whileHover` (spec 4.3); `HomeArt.tsx` hết chỗ dùng, chờ người dùng quyết.
