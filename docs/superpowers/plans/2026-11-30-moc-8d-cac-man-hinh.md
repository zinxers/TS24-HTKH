# Mốc 8d: thẻ team và giao diện các màn hình Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/team` có thẻ team kèm icon và ảnh minh họa; các màn KPI, KPI của tôi, Đơn giá, Team, Báo cáo, Tài khoản dùng chung nền thẻ, hover hàng, tiêu đề trang và khung chờ của Mốc 8.

**Architecture:** Component mới `features/team/TeamCard.tsx` (chỉ hiển thị) và bảng ảnh `features/team/team-art.ts`. `TeamKpiScreen` giữ nguyên logic tab, chỉ đổi ruột nút. Phần còn lại sửa CSS tại chỗ. Không đổi luồng dữ liệu.

**Tech Stack:** Next 16, React 19, TypeScript strict, Vitest + Testing Library, CSS thuần, `ffmpeg` trên máy (chỉ để cắt ảnh một lần). Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-11-26-moc-8-giao-dien-moi-design.md` mục 4.2 (dòng "Tiêu đề trang"), 4.3, 4.4, 4.7, 4.9.

## Global Constraints

- Không đụng repo `D:\Downloads\AI\HTKH-KPI`. Không đổi API, DB, phân quyền, cookie, CSP, `proxy.ts`, capabilities Tauri.
- Nhánh `feat/moc-8d-cac-man-hinh`. Conventional Commits scope `web` (tài liệu: `docs: …`). LF. Không push `main`.
- `D:\Downloads\AI\TEMPLATES\` chỉ đọc. Không tự xóa file.
- Mockup đã duyệt là nguồn chuẩn cho markup và CSS. Mockup khác plan: sửa plan, commit, rồi mới code.
- Không đổi thao tác, nội dung cột, `ConfirmDialog`, hay text đang được test kiểm, trừ chỗ plan ghi rõ.
- Màu chỉ dùng token. Token mới ghi tỉ lệ tương phản cạnh đó. Chữ ≥ 4.5:1, thành phần ≥ 3:1, sáng và tối.
- `--group` còn dùng cho `.group` của `FormDialog` (`globals.css:84`): không đổi giá trị token, chỉ đổi từng selector của màn hình sang `--card`.
- Chuyển động thẻ bằng CSS như 8c (`home.css`): hover `translateY(-4px)` + `--shadow-lift`, 200ms `var(--ease)`; nhấn `scale(.98)`; `prefers-reduced-motion: reduce` chỉ cần `transform: none` (`shell.css:75` đã tắt mọi `transition`/`animation` bằng `!important`, gồm shimmer `.sk`). Không thêm hiệu ứng vào trang (AppShell đã có).
- 375px: trang không tràn ngang (`scrollWidth <= 375`); bảng vẫn cuộn trong khung của nó.
- File ≤ ~200 dòng. `ReportsScreen.tsx` (298) và `AccountsScreen.tsx` (271) đã vượt từ trước: không tách trong mốc này.

## Review Focus

1. `.tabs`, `.chip`, `.tabs .chip.dept` dùng chung với `ReportsScreen.tsx:259,264`: hàng tab ở `/reports` phải giữ nguyên.
2. Cột dính trái (`.team-table .name`, `.rc-table` cột 1) phải có nền đục, kể cả khi hover hàng: nếu không, chữ cột khác lộ ra dưới khi cuộn ngang.
3. Tên truy cập của tab đúng bằng `shortName` và "Tổng quan phòng"; ảnh và icon trang trí `alt=""`.
4. Team lạ (không có trong bảng ảnh): chữ cái đầu, không request ảnh 404.
5. Thẻ team của Quản lý lấy từ `TeamKpi.team` mà `TeamTable` đã tải, không thêm request.
6. Focus bàn phím thấy rõ trên thẻ (≥ 3:1), không bị `overflow: hidden` cắt mất.
7. Hàng nhóm, hàng tổng, hàng team trong bảng không đổi nền khi hover.

---

### Task 1: Mockup, chờ duyệt

**Files:** Create `docs/superpowers/specs/2026-11-30-moc-8d-cac-man-hinh-mockup.html`

- [ ] **Step 1:** Tạo nhánh từ `main` (`git status` sạch, trừ plan này, `.claude/settings.json`, `.superpowers/`). Commit plan: `docs: plan Mốc 8d`.
- [ ] **Step 2:** Cắt ảnh (Task 2 Step 1) để mockup dùng ảnh thật, nhưng chưa commit.
- [ ] **Step 3:** Mockup 1440px và 375px, sáng và tối, gồm:
  - `/team` Trưởng phòng: 3 thẻ team + thẻ "Tổng quan phòng" (không ảnh), một thẻ đang chọn, bảng team bên dưới.
  - `/team` Quản lý: một thẻ team mình, không bấm được.
  - Một màn bảng: `/accounts` với tiêu đề trang mới, bảng trên `--card`, một hàng đang hover.
  - Thẻ của team lạ (chữ cái đầu).
  - Ảnh 2 có chữ "LIFE INSURANCE" và ảnh 1 có chữ tiếng Anh: ảnh mờ phía phải, che dần bằng mask để không đè lên tên. Bản tối phải kiểm riêng vì ảnh 2, 3 nét xám đậm.
- [ ] **Step 4:** DỪNG. Gửi người dùng duyệt. Hỏi thêm: nhãn nhóm và câu mô tả của từng màn (bảng ở Task 4).
- [ ] **Step 5:** Commit `docs: mockup các màn hình Mốc 8d đã duyệt`.

### Task 2: Ảnh team

**Files:** Create `apps/web/public/teams/{taxonline,ibhxh,ixhd}-{icon,art}.webp`

- [ ] **Step 1:** Cắt ô bo góc ở giữa ảnh 1024×1024. Tọa độ ước lượng từ ảnh xem thu nhỏ, phải mở kết quả ra xem và chỉnh:

```bash
SRC="/d/Downloads/AI/TEMPLATES/TS24-HTKH/Wallpaper-icon"; OUT=apps/web/public/teams; mkdir -p "$OUT"
ffmpeg -y -nostdin -i "$SRC/team 1 icon.png" -vf "crop=572:572:224:222,scale=256:256" -quality 85 "$OUT/taxonline-icon.webp"
ffmpeg -y -nostdin -i "$SRC/team 2 icon.png" -vf "crop=584:584:216:216,scale=256:256" -quality 85 "$OUT/ibhxh-icon.webp"
ffmpeg -y -nostdin -i "$SRC/team 3 icon.png" -vf "crop=572:572:224:222,scale=256:256" -quality 85 "$OUT/ixhd-icon.webp"
ffmpeg -y -nostdin -i "$SRC/team 1 wallpaper.png" -vf "scale='min(800,iw)':-1" -quality 80 "$OUT/taxonline-art.webp"
ffmpeg -y -nostdin -i "$SRC/team 2 wallpaper.png" -vf "crop=870:1122:0:0,scale=600:-1" -quality 80 "$OUT/ibhxh-art.webp"
ffmpeg -y -nostdin -i "$SRC/team 3 wallpaper.png" -vf "scale='min(800,iw)':-1" -quality 80 "$OUT/ixhd-art.webp"
```

Mockup đã duyệt: cắt sát như trên và bo 30%. Ảnh iBHXH chỉ lấy nửa trái để bỏ chữ "LIFE INSURANCE".

- [ ] **Step 2:** Mở cả 6 ảnh kiểm: không còn chữ quảng cáo trên icon, ảnh minh họa còn nền trong suốt. `ffprobe`: icon 256×256, ảnh ≤ 800px rộng. Mục tiêu mỗi file < 80 KB.
- [ ] **Step 3:** Commit `feat(web): ảnh và icon team`.

### Task 3: Thẻ team

**Files:**
- Create: `apps/web/src/features/team/team-art.ts`, `TeamCard.tsx`, `TeamCard.test.tsx`
- Modify: `TeamKpiScreen.tsx`, `TeamKpiScreen.test.tsx`, `TeamTable.tsx`, `TeamTable.test.tsx`, `apps/web/src/app/team.css`

**Interfaces:**

```ts
// team-art.ts — khóa theo shortName, mã ổn định trong DB
export const TEAM_ART: Record<string, { icon: string; art: string } | undefined> = {
  TaxOnline: { icon: '/teams/taxonline-icon.webp', art: '/teams/taxonline-art.webp' },
  iBHXH: { icon: '/teams/ibhxh-icon.webp', art: '/teams/ibhxh-art.webp' },
  iXHD: { icon: '/teams/ixhd-icon.webp', art: '/teams/ixhd-art.webp' },
};
// TeamCard.tsx — ruột thẻ, dùng trong <button role="tab"> hoặc <div>
// icon: thay ảnh/chữ cái đầu (thẻ "Tổng quan phòng": icon tòa nhà, name "So sánh các team")
export function TeamCard({ shortName, name, icon }: { shortName: string; name?: string; icon?: ReactNode }): ReactNode;
```

- [ ] **Step 1: Test hỏng** (`TeamCard.test.tsx`)

```tsx
it.each([['TaxOnline', 'taxonline'], ['iBHXH', 'ibhxh'], ['iXHD', 'ixhd']])('%s dùng đúng ảnh', (shortName, file) => {
  const { container } = render(<TeamCard shortName={shortName} name="Tên đầy đủ" />);
  const imgs = [...container.querySelectorAll('img')];
  expect(imgs.map((i) => i.getAttribute('src'))).toEqual([`/teams/${file}-icon.webp`, `/teams/${file}-art.webp`]);
  expect(imgs.every((i) => i.getAttribute('alt') === '')).toBe(true);
});
it('team lạ: chữ cái đầu, không ảnh', () => {
  const { container } = render(<TeamCard shortName="Khác" name="Team khác" />);
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('.team-card-ic')).toHaveTextContent('K');
});
```

- [ ] **Step 2:** Chạy `pnpm --filter @ts24-htkh/web exec vitest run src/features/team`. Kỳ vọng FAIL vì chưa có module.
- [ ] **Step 3:** Viết `TeamCard`. Icon và ảnh `<img alt="" loading="lazy">` có `width`/`height`; chữ cái đầu `aria-hidden="true"`; tên ngắn và tên đầy đủ là text.
- [ ] **Step 4:** `TeamKpiScreen`, Trưởng phòng: tablist dùng class mới `team-cards` (không dùng `.tabs`/`.chip`), nút `team-card` chứa `TeamCard`. Giữ `id`, `role`, `aria-selected`, `aria-controls`, `tabIndex`, `onTabKey`, `title`. Đặt `aria-label={t.label}` để tên truy cập vẫn đúng `shortName`. Giữ `.tabs` và `.tabs .chip.dept` trong `team.css` (`/reports` còn dùng).
- [ ] **Step 5:** Người khác có `teamId`: `CurrentUser` chỉ có `teamId` (`packages/shared/src/auth.ts:6-12`); `TeamKpi.team` có `name`, `shortName` (`packages/shared/src/kpi-team.ts:22-23`). `TeamTable` nhận thêm `onTeam?: (t: Team) => void`, gọi khi `kpi.team` về. `TeamKpiScreen` giữ state `team`, vẽ `div.team-card` phía trên `PeriodPicker`. Truyền thẳng setState (ổn định), không đưa `onTeam` vào deps của effect. Không thêm request. Lỗi tải: không có thẻ, `alert` như cũ.
- [ ] **Step 6:** Test:
  - `TeamKpiScreen.test.tsx:40` đang so `textContent` của tab với `['TaxOnline', …]`. Ruột thẻ có tên đầy đủ nên test này sẽ đỏ: đổi sang so tên truy cập (`toHaveAccessibleName` hoặc `getAllByRole('tab').map(accessible name)`). Đây là thay đổi kỳ vọng duy nhất được phép ở test tab.
  - Test phím, `aria-controls`, `aria-labelledby`, `tabIndex` cũ phải xanh không sửa.
  - Thêm: Quản lý thấy thẻ team mình sau khi `kpi.team` về, không có tablist; Nhân viên bị 403 vẫn thấy `alert`, không có thẻ.
  - `TeamTable.test.tsx`: `onTeam` được gọi với `team` của dữ liệu.
- [ ] **Step 7:** CSS theo mockup. Lưới `repeat(auto-fit, minmax(220px, 1fr))`; 375px một cột hoặc 2×2 theo mockup. Thẻ chọn viền `--accent` (≥ 3:1 với `--panel`, sáng và tối). Focus: `outline: 2px solid var(--accent); outline-offset: 2px` (`--ring` alpha .45 chỉ khoảng 1.6:1 trên `--panel` sáng, và hover cũng dùng `box-shadow`). Hover/active chỉ cho `button.team-card`, không cho `div.team-card` của Quản lý. Ảnh nằm trong phần tử con `overflow: hidden`.
- [ ] **Step 8:** Test xanh, commit `feat(web): thẻ team ở /team`.

### Task 4: Tiêu đề trang và khung chờ

**Files:** Modify các màn hình trong `features/{kpi,team,reports,accounts}`, `accounts.css` (`.page-head`), `TeamTable.tsx:43`, `DeptOverviewPanel.tsx:60`, `MyKpiScreen.tsx`, `RatesPanel.tsx`, `ReportsScreen.tsx`, test tương ứng.

Markup tiêu đề hiện tại khác nhau:
- `.page-head` ở `KpiEntryScreen:58`, `MyKpiScreen:49`, `AccountsScreen:71`.
- `RatesPanel` dùng `.section-actions` (`h1` ở `:54`).
- `ReportsScreen` dùng `.head-row` (`:194`).
- `TeamKpiScreen` để `h1` trần (`:67`).

Các `.count` đang có là số đếm hoặc trạng thái, không phải mô tả: `KpiEntryScreen:61`, `MyKpiScreen:52` (tên team, có điều kiện), `AccountsScreen:74`. Ngoại lệ: `RatesPanel:55` là câu mô tả. Giữ chúng, đặt cạnh câu mô tả mới theo mockup.

- [ ] **Step 1:** Mỗi màn: nhãn nhóm nhỏ, `h1` (giữ chữ), mô tả một dòng, nút chính bên phải nếu đang có. Đưa cả 6 màn về cùng markup `.page-head`. Nếu markup lặp giống hệt thì dùng `components/PageHead.tsx` (props `group`, `title`, `desc`, `children`). Chữ đề xuất bên dưới; người dùng chốt từng màn ở Task 1 Step 4:

| Màn | Nhãn | `h1` (giữ) | Mô tả |
|---|---|---|---|
| `/kpi` | KPI | Báo cáo KPI | Nhập ticket đã xử lý và gửi báo cáo. |
| `/kpi/mine` | KPI | KPI của tôi | Số ticket và tiền KPI theo kỳ. |
| `/kpi/rates` | KPI | Đơn giá | Mỗi phiên bản áp dụng từ ngày hiệu lực. (câu đang có, thay chỗ cũ) |
| `/team` | KPI | KPI theo team | Kết quả từng thành viên theo kỳ. |
| `/reports` | Báo cáo | Báo cáo tổng hợp | Báo cáo tuần, tháng, quý và đối soát KPI. |
| `/accounts` | Quản trị | Quản lý tài khoản | Thêm, sửa, khóa tài khoản và chuyển Trưởng phòng. |

- [ ] **Step 2:** Khung chờ lần tải đầu (spec 4.3 "dữ liệu màn hình chưa về") cho `TeamTable`, `DeptOverviewPanel`, `MyKpiScreen` (`kpi` null), `RatesPanel` (`versions` null), `ReportsScreen` (`preview` null). `AccountsScreen` đã có `PageSkeleton`.
  - Dùng `.sk-cards` và `.sk-tbl` sẵn có trong `shell.css`, vì `.sk` trần không có chiều cao. Không dùng nguyên `PageSkeleton`: nó có khối tiêu đề, trùng `h1`.
  - Giữ `role="status" aria-busy="true" aria-label="Đang tải"`. Có lỗi tải thì ẩn khung chờ.
  - "Đang tải…" khi tải lại (`TeamTable.tsx:50`, `DeptOverviewPanel.tsx:67`) và tiêu đề `MemberPanel` giữ nguyên.
  - Test: `DeptOverviewPanel.test.tsx:38` đang `getByText('Đang tải…')`, đổi thành `getByRole('status', { name: 'Đang tải' })`. Dòng 51 (tải lại) giữ nguyên. Thêm test khung chờ cho ba màn mới.
- [ ] **Step 3:** Mỗi trang đúng một `h1`.
- [ ] **Step 4:** Test xanh, commit `feat(web): tiêu đề trang và khung chờ các màn hình`.

### Task 5: Thẻ, bảng, hover

**Files:** Modify `kpi.css`, `team.css`, `reports.css`, `accounts.css`, `globals.css` (token).

- [ ] **Step 1:** Bề mặt màn hình đổi từ `--group` sang `--card`, viền `--separator`, bo 16px như `.home-stat`.
  - Áp cho: `.sent`, `.stat`, `.scroll-x`, `.member`, `.trend`, `.notes`, `.rc-wrap`, `.flag-list`, `.table-wrap` (`accounts.css:29`, dùng chung cho entry, sum, sent, rate, accounts), `.entry-table tr` (≤640px).
  - Đổi luôn nền các ô dính và các `linear-gradient(var(--fill)…), var(--group)` cùng khối để khớp màu.
  - Grep lại `var(--group)` sau khi sửa. Chỉ `.group` của dialog được còn.
  - Ở ≤640px, `.entry-wrap` chỉ bỏ nền (`kpi.css:78`), nên viền mới sẽ bao quanh các thẻ `tr`. Thêm `.entry-wrap { border: 0 }` trong khối đó.
- [ ] **Step 2:** Không bọc thêm khung. `.sum-table`, `.rate-table`, `.sent-table` đã nằm trong `.table-wrap` (`MyKpiScreen:91,143`, `RatesPanel:70`) hoặc `.member` (`MemberPanel:44`).
- [ ] **Step 3:** Hover hàng: thêm token `--row-hover`. Giá trị lấy từ mockup, nhạt hơn `--separator`, và phải là màu đục (`color-mix(in srgb, …, var(--card))`).
  - Chỉ trong `@media (hover: hover)`. `transition: background-color 200ms`, không dịch chuyển.
  - Selector: `tbody tr:not(.grp, .team, .sum, .rate):hover` cho `.team-table`, `.sum-table`, `.rate-table`, `.sent-table`, `.rep-table`, `.rc-table`, `.accounts-table` (thay rule cũ).
  - Không áp cho `.entry-table` (đang nhập).
  - Ô dính dùng cùng `background-color: var(--row-hover)` để mờ dần đồng nhịp; gradient không chuyển màu được. Selector phải thắng độ ưu tiên hiện có: `.team-table tbody tr:hover .name`, và `.rc-table tbody tr:not(.team, .sum, .rate):hover td:first-child` thắng `.rc-table td:first-child` (0,2,1).
  - `.accounts-table` và `.sent-table` chỉ hover ở `min-width: 641px`. Ở ≤640px `.table-wrap` thành `overflow: visible` và hàng có `margin-left: 16px`, nên nền hover tràn góc.
- [ ] **Step 4:** `.stat` và `.trend` không bấm được: không hover nhích. Chỉ thẻ team bấm được mới nhích.
- [ ] **Step 5:** Đo tương phản chữ `--secondary`, `--link`, `--success`, `--danger` trên `--card` và trên hàng hover, sáng và tối; ghi cạnh token.
- [ ] **Step 6:** Commit `feat(web): nền thẻ và hover hàng cho các bảng`.

### Task 6: Kiểm tra, review, duyệt

- [ ] **Step 1:** `pnpm turbo lint typecheck test`, `pnpm depcruise`: sạch. `graphify update .`
- [ ] **Step 2:** Chạy web với Supabase local. Chụp `/team` (Trưởng phòng, Quản lý), `/kpi`, `/kpi/mine`, `/kpi/rates`, `/reports` (cả tab Đối soát), `/accounts`: 1440px và 375px, sáng và tối. Kiểm `scrollWidth <= 375`, console sạch, cuộn ngang cột dính, giảm chuyển động, mở một `FormDialog` (không đổi).
- [ ] **Step 3:** App Tauri (`tauri dev`). Máy thiếu Rust thì báo chưa kiểm, không cài.
- [ ] **Step 4:** Subagent review diff theo "Review Focus"; sửa; chạy lại Step 1.
- [ ] **Step 5:** Cập nhật `docs/architecture.md` nếu thêm component dùng chung hoặc thư mục `public/teams`.
- [ ] **Step 6:** DỪNG. Gửi ảnh chụp và danh sách chưa kiểm được. Chỉ push và mở PR khi người dùng duyệt.
