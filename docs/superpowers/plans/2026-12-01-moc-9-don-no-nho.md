# Mốc 9: dọn nợ nhỏ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sửa các nợ nhỏ của Mốc 6b và 8d theo spec đã duyệt.

**Architecture:** Chỉ sửa tại chỗ trong `apps/web`, cộng test ở `packages/db`, `packages/shared`, `packages/xlsx-report`. Không đổi API, DB, phân quyền.

**Tech Stack:** Next 16, React 19, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-moc-9-don-no-nho-design.md`, mockup cùng tên.

## Global Constraints

- Nhánh `fix/moc-9-don-no-nho` (đã có, chứa spec và plan). Mỗi task một commit, message đúng như ghi.
- Task 1–4: test fail trước. Task 6 chỉ siết test, không đổi code sản phẩm; nếu test mới fail thì dừng và báo.
- Việc 4 không có code. Không sửa HTKH-KPI, không migration, không dependency, không ghi staging.
- Chữ giao diện tiếng Việt có dấu. Trước khi đọc code chạy `graphify query`; sau khi sửa chạy `graphify update .` (kết quả nằm ngoài git).

## Review Focus

- Tải file đối soát ở chế độ StrictMode (mount, unmount, mount): vẫn lưu file. Test ở Task 2.
- `/team` tải lỗi: khung xương không kẹt lại. Test ở Task 3.
- `/team` lỗi khi đổi kỳ sau khi đã có thẻ: thẻ giữ nguyên. Test ở Task 3.
- Nhân viên có ticket ở hai khối team: đếm một người. Test ở Task 4.
- Nhân viên chỉ có Nhận thông tin (`total` = 0): vẫn được đếm. Test ở Task 4.

---

### Task 1: `reconcileFile` chịu được header hỏng

**Files:** Modify `apps/web/src/lib/api-client.ts:126-135`; Test `apps/web/src/lib/api-client.test.ts`

**Interfaces:** Chữ ký `reconcileFile(range)` không đổi.

- [ ] **Step 1: Viết test.** Stub `fetch` trả `new Response('x', { status: 200, headers: { 'content-disposition': cd } })`, gọi `apiClient.reports.reconcileFile({ from, to })` và kiểm `fileName`:

| `cd` | `fileName` |
|---|---|
| `attachment; filename="a.xlsx"; filename*=UTF-8''%C4%90%E1%BB%91i.xlsx` | `Đối.xlsx` |
| `attachment; filename="a.xlsx"; filename*=UTF-8''%E0%A4%A` | `a.xlsx` |
| `attachment; filename*=UTF-8''%E0%A4%A` | `doi-soat.xlsx` |
| `attachment; filename="a.xlsx"` | `a.xlsx` |
| không có header | `doi-soat.xlsx` |

Thêm một test: 403 thì reject bằng `ApiError` có `status` 403.

- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test src/lib/api-client.test.ts`. Expected: hai dòng `%E0%A4%A` FAIL với `URIError`.
- [ ] **Step 3: Sửa.** Bắt lỗi chỉ quanh `decodeURIComponent`; lỗi thì coi như không có `filename*`.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): tải đối soát không lỗi khi filename* hỏng`

### Task 2: `ReconcilePanel` không lưu file sau unmount

**Files:** Modify `apps/web/src/features/reports/ReconcilePanel.tsx`; Test `ReconcilePanel.test.tsx`

- [ ] **Step 1: Viết test**, dùng promise treo cho `reconcileFile`, bấm Tải, `unmount()`, rồi giải quyết promise:
  - thành công: `HTMLAnchorElement.prototype.click` không được gọi;
  - reject `ApiError` 401: `onUnauthorized` được gọi một lần;
  - trong `<StrictMode>`, không unmount: `click` được gọi.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test src/features/reports/ReconcilePanel.test.tsx`. Expected: test đầu FAIL (hai test sau giữ hành vi, có thể PASS sẵn).
- [ ] **Step 3: Sửa.** `mounted` là `useRef(false)`; effect đặt `true` khi mount, `false` khi cleanup. Sau unmount bỏ qua `saveBlob`, `setError`, `setDownloading`; 401 vẫn gọi `onUnauthorized`. Không đổi guard `stale` của effect tải dữ liệu.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): rời tab đối soát thì không lưu file đang tải`

### Task 3: `/team` giữ chỗ thẻ team cho Quản lý

**Files:** Modify `apps/web/src/features/team/TeamKpiScreen.tsx`, `TeamTable.tsx`, `apps/web/src/app/team.css`; Test `TeamKpiScreen.test.tsx`, `TeamTable.test.tsx`

**Interfaces:** `TeamTable` prop `onTeam?: (team: Team | null) => void`; `null` = tải lỗi. `ownTeam: Team | null | undefined`; `undefined` = đang chờ, `null` = lỗi.

- [ ] **Step 1: Viết test.**
  - `TeamTable`: `apiClient.kpi.team` reject thì `onTeam` được gọi đúng một lần với `null`.
  - Quản lý, `kpi.team` treo: có `div.team-card[aria-hidden="true"]`; giải quyết xong: còn đúng một `div.team-card`, không `aria-hidden`, có chữ `iBHXH`.
  - Quản lý, `kpi.team` reject: `div.team-card` biến mất, có `role="alert"`.
  - Quản lý đã có thẻ, đổi kỳ và lần tải sau reject: thẻ `iBHXH` vẫn còn.
  - Nhân viên có `teamId`: không có `div.team-card` khi đang tải. Trưởng phòng: không có `div.team-card`.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test src/features/team`. Expected: test khung giữ chỗ và `onTeam(null)` FAIL.
- [ ] **Step 3: Sửa.** Chỉ `me.role === 'manager' && me.teamId && ownTeam === undefined` mới hiện khung. Khung là `div.team-card` `aria-hidden="true"`, gồm ô vuông 56px và hai vạch, dùng class `sk` có sẵn. Cập nhật bằng `setOwnTeam((cur) => team ?? cur ?? null)`: lỗi sau khi đã có thẻ thì giữ thẻ. Kích thước lấy từ luật `div.team-card` có sẵn, không đặt chiều cao mới.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Đo trên trình duyệt** (Quản lý, mạng chậm, 1440px và 375px): vị trí trên của `PeriodPicker` trước và sau khi tải bằng nhau. Lệch thì sửa khung.
- [ ] **Step 6: Commit** `fix(web): giữ chỗ thẻ team cho Quản lý khi tải`

### Task 4: Ô "Nhân viên có ticket"

**Files:** Modify `apps/web/src/features/reports/ReconcilePanel.tsx`; `docs/specs/doi-soat.md` (chỉ khi có mô tả ô này); Test `ReconcilePanel.test.tsx`

- [ ] **Step 1: Viết test** với một `Reconcile` gồm: Quản lý; A 0 ticket; B chỉ có `PI Nhận thông tin` = 1, `total` 0; C có `Chăm sóc KH` = 1 ở team 1 và ở team 2 (cùng `userId`). Expected: ô nhãn `Nhân viên có ticket` hiện `2`; không còn chữ `Nhân viên có dòng`.
- [ ] **Step 2: Chạy** test của file. Expected: FAIL.
- [ ] **Step 3: Sửa.** Đếm `userId` khác nhau của dòng không phải Quản lý có ít nhất một giá trị trong `counts` lớn hơn 0. Bảng không đổi.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): ô đối soát chỉ đếm nhân viên có ticket`

### Task 5: CSS 375px

**Files:** Modify `apps/web/src/app/reports.css:55`, `apps/web/src/app/kpi.css` (khối `@media (max-width: 640px)`)

- [ ] **Step 1:** `reports.css`: `min-width: 1066px` đổi thành `1126px`.
- [ ] **Step 2:** `kpi.css`, trong khối 640px, sau luật `.entry-table tr`: `.entry-table tr.has-error { border-color: var(--danger); background: var(--card); }`. Không đổi luật desktop.
- [ ] **Step 3: Kiểm bằng trình duyệt** 375px, sáng và tối: `getComputedStyle` của `tr.has-error` có nền bằng `--card`; ở 1440px nền vẫn là hồng 5%. Bảng đối soát rộng 1126px ở 375px như trước.
- [ ] **Step 4: Commit** `fix(web): nền thẻ lỗi /kpi và min-width bảng đối soát ở 375px`

### Task 6: Siết test

**Files (chỉ test):** `apps/web/src/features/reports/ReportsScreen.test.tsx`, `apps/web/src/app/api/v1/reconcile.route.test.ts`, `packages/db/src/repositories/reconcile.repository.db.test.ts`, `packages/shared/src/reconcile.test.ts`, `packages/xlsx-report/src/reconcile-sheet.test.ts`

- [ ] **Step 1:** `ReportsScreen.test`: tách thành "chip Đối soát KPI có với Trưởng phòng" (`getByRole`) và "không có với Quản lý" (chờ bảng `Số liệu theo team` rồi `queryByRole(...)` là `null`).
- [ ] **Step 2:** `reconcile.route.test`, test 403: `authenticate` trả `{ ...USER, role: 'manager', teamId: 't1' }`; thêm `expect(reconcileService.assertCanView).toHaveBeenCalledWith(<người đó>)`.
- [ ] **Step 3:** `reconcile.repository.db.test`: lọc `head` vào biến, `expect(heads.length).toBeGreaterThan(0)` rồi mới kiểm `inactive`.
- [ ] **Step 4:** `reconcile.test`: với `{ from: '2026-11-03', to: '2026-11-03' }`, `reconcileFileName` là `'HTKH - Đối soát KPI 03.11.2026-03.11.2026.xlsx'`, bản ASCII là `'HTKH - Doi soat KPI 03.11.2026-03.11.2026.xlsx'`.
- [ ] **Step 5:** `reconcile-sheet.test`: khối team 1 là hàng 8–10. `O9` có `s="34"`, `R9` có `s="32"`, cả hai không chứa `<v>` hay `<is>`.
- [ ] **Step 6: Chạy** `pnpm turbo test` và `pnpm --filter @ts24-htkh/db test:db` (cần `pnpm supabase start`). Expected: PASS.
- [ ] **Step 7: Commit** `test: siết test đối soát`

### Task 7: Kiểm toàn repo và review

- [ ] **Step 1:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`. Expected: đạt, output sạch. Chạy `graphify update .`.
- [ ] **Step 2:** Một subagent reviewer xem cả nhánh so với `main`. Critical/Important: test fail trước, rồi sửa, mỗi lỗi một commit.
- [ ] **Step 3:** Chụp desktop 1440px và 375px, sáng và tối: `/kpi` có hàng lỗi, `/team` (Quản lý) đang tải và tải xong, tab Đối soát. Dữ liệu giả từ `supabase/seed.sql`. Trình người dùng duyệt.
- [ ] **Step 4:** Dừng, báo cáo. Không push hay mở PR khi người dùng chưa đồng ý. Báo rõ: chưa kiểm Tauri, staging, cảm ứng.
