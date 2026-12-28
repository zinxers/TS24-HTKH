# Tải đánh giá tháng trước Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nút **Tải ĐG tháng trước** điền điểm, Loại C, phần công việc của tháng n-1 vào các ô chưa lưu của bảng đang chấm, có cảnh báo khi bảng đã có dữ liệu.

**Architecture:** Chỉ sửa giao diện. Màn hình gọi `apiClient.evaluation.get(tháng n-1)` có sẵn, hàm thuần tính các ô cần điền, rồi điền qua `draft.edit` như người dùng tự gõ. Ghi dữ liệu vẫn chỉ qua nút Lưu hiện có.

**Tech Stack:** TypeScript strict, React, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-28-tai-danh-gia-thang-truoc-design.md`

## Global Constraints

- Không đổi database, API, phân quyền; không thêm dependency.
- Phạm vi điền: team chưa gửi của tháng chưa duyệt, và dòng Trưởng phòng (chỉ phần công việc).
- Không chép và không đổi dấu "Không đánh giá tháng này".
- Chữ cố định: nút `Tải ĐG tháng trước`; hộp hỏi `Thay bằng đánh giá tháng MM/YYYY?`; nút xác nhận `Tải và thay`.
- Tên người trong test và ảnh chụp là dữ liệu giả (repo công khai). Không thử ghi trên Preview: Preview dùng chung DB production.
- File khoảng 200 dòng thì tách: `EvaluationScreen.tsx` đã 222 dòng, nên phần mới nằm ở hook riêng.
- Nhánh `feat/tai-danh-gia-thang-truoc`. Mỗi task một commit, message đúng như ghi. Không push khi người dùng chưa đồng ý.
- Trước khi tìm trong code: `graphify query "<câu hỏi>"`.

## Review Focus

1. Người dùng gõ điểm trong lúc đang tải tháng trước: vẫn phải hỏi trước khi thay (Task 2).
2. Tháng trước chấm dở, một số ô trống: ô trống không xóa số đang có (Task 1).
3. Trưởng phòng đang sửa dở team đã gửi rồi bấm tải: chỗ sửa của team đó giữ nguyên và không làm hiện cảnh báo (Task 1).
4. Bảng tháng 01: tháng trước là tháng 12 năm trước (Task 2).
5. Trưởng phòng vừa bàn giao: Trưởng phòng mới tháng trước là Quản lý thì chỉ nhận phần công việc, không nhận điểm (Task 1).

---

### Task 1: Tính các ô cần điền

**Files:**
- Create: `apps/web/src/features/evaluation/previous-month.ts`
- Modify: `apps/web/src/features/evaluation/useEvaluationDraft.ts` (export `Patch`; tách và export cách đổi điểm thành chữ đang nằm trong `toDraft`)
- Test: `apps/web/src/features/evaluation/previous-month.test.ts`

**Interfaces:**
- Consumes: `EvaluationView`, `EvaluationRow` từ `@ts24-htkh/shared`; `EvaluationDraft`.
- Produces:
  - `scoreText(v: number | null): string` trong `useEvaluationDraft.ts`: null → `''`, `14.5` → `'14,5'`.
  - `fillRows(view: EvaluationView): EvaluationRow[]`: người trong các team `editable && !submitted`; `[]` khi `approvedAt` khác null. Không gồm dòng Trưởng phòng. Rỗng nghĩa là ẩn nút.
  - `hasInput(view: EvaluationView, draft: EvaluationDraft): boolean`: trong `fillRows` và `view.head` có dòng `version !== null` hoặc có trong `draft.toSave()`.
  - `previousFill(view: EvaluationView, previous: EvaluationView, draft: EvaluationDraft): { edits: { userId: string; patch: Patch }[]; filled: number; missing: string[] }`. `filled` là số người trong `fillRows` có điểm tháng trước. `missing` là họ tên người không có, trừ người đang `excluded` trong draft. `filled === 0` thì `edits` rỗng.

- [ ] **Step 1: Viết test fail**

Dùng `renderHook(() => useEvaluationDraft(view))` để có `draft`; `S`, `FULL`, `row`, `team`, `SENT`, `managerView`, `headView` từ `evaluation.fixtures.ts`. `fresh` là dòng `{ scores: S(), version: null }`. Mỗi dòng dưới là một `it`:

```ts
// fillRows
expect(fillRows(managerView()).map((r) => r.userId)).toEqual(['m', 'a']);
expect(fillRows(managerView({ approvedAt: SENT.at }))).toEqual([]);
expect(fillRows(headView())).toEqual([]); // cả hai team đã gửi
// headView với t2 submitted: null → chỉ ['b']

// hasInput
// mọi dòng fresh, kể cả work: 'Chữ điền sẵn' → false
// một dòng version 1 → true
// dòng fresh, draft.edit('a', { text: { csat: '1' } }) → true
// headView: t1 đã gửi và đang sửa 'a', t2 chưa gửi toàn dòng fresh → false

// previousFill: tháng trước An có S(14.5, null, 14, 8, 8, 9, 8, 5), surplus true, excluded true, work 'Trực chat'
expect(fill.edits).toEqual([
  { userId: 'a', patch: { text: { csat: '14,5', sla: '14', solved: '8', reopen: '8', tagging: '9', notes: '8', discipline: '5' }, surplus: true, work: 'Trực chat' } },
]); // không có khóa qa, không có excluded
// work tháng trước '' → patch không có khóa work
// tháng trước 'm' không có điểm nhưng có work → không có trong edits, missing = ['Quản Lý Một']
// 'm' như trên và draft.edit('m', { excluded: true }) → missing = []
// không ai có điểm, head có work → { edits: [], filled: 0 }
// headView, t2 chưa gửi: edits không có 'm', 'a' của t1
// head tháng trước version 1, work 'Điều hành' → edits có { userId: 'h', patch: { work: 'Điều hành' } }
// head tháng trước version null, work 'Chữ điền sẵn' → edits không có 'h'
// 'h' tháng trước là Quản lý trong team, có FULL và work 'Cũ' → patch của 'h' đúng bằng { work: 'Cũ' }
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/evaluation/previous-month.test.ts`
Expected: FAIL, không tìm thấy `./previous-month`.

- [ ] **Step 3: Viết `previous-month.ts` theo các chữ ký trên**

Tìm người của tháng trước theo `userId` trong mọi team và dòng Trưởng phòng của `previous`. Dòng Trưởng phòng hiện tại nhận `work` khi dòng tìm được có `version !== null` và `work` khác rỗng.

- [ ] **Step 4: Chạy lại cả thư mục, thấy đạt**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/evaluation`
Expected: PASS, gồm cả test cũ của `useEvaluationDraft`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/evaluation
git commit -m "feat(web): tính ô cần điền từ đánh giá tháng trước"
```

### Task 2: Nút, cảnh báo và thông báo kết quả

**Files:**
- Create: `apps/web/src/features/evaluation/usePreviousMonth.ts`
- Modify: `apps/web/src/features/evaluation/EvaluationToolbar.tsx`, `apps/web/src/features/evaluation/EvaluationScreen.tsx`
- Test: `apps/web/src/features/evaluation/EvaluationPreviousMonth.test.tsx` (file mới, vì `EvaluationScreen.test.tsx` đã 340 dòng)

**Interfaces:**
- Consumes: `fillRows`, `hasInput`, `previousFill` của Task 1; `useConfirmAction` (`ask`, `setError`); `scheduleMonthShift(month, -1)`.
- Produces:
  - `usePreviousMonth(p: { month: YearMonth; view: EvaluationView | null; draft: EvaluationDraft; ask: (a: PendingAction) => void; setError: (m: string | null) => void; leave: () => void }): { canLoad: boolean; loading: boolean; load: () => Promise<void>; notice: string | null; clearNotice: () => void }`
  - `EvaluationToolbar` thêm prop `canLoadPrevious: boolean`, `loadingPrevious: boolean`, `onLoadPrevious: () => void`.

- [ ] **Step 1: Viết test fail**

`get` mock theo tháng: `mockImplementation(async (m) => (m === '2026-12' ? current : previous))`, giờ giả `2026-12-26T03:00:00Z` như `EvaluationScreen.test.tsx`. Mỗi mục là một `it`:

```ts
// Bảng mới (dòng fresh): bấm nút → không có dialog, get gọi với '2026-11', ô 'CSAT, An' có '16',
//   api.save chưa được gọi, nút Lưu bật
expect(screen.getByText('Đã điền đánh giá tháng 11/2026 cho 2 người. Kiểm tra rồi bấm Lưu.')).toBeInTheDocument();
// Tháng trước thiếu An → thông báo có thêm ' Không có điểm tháng trước: An.'
// Bảng đã lưu: dialog tên 'Thay bằng đánh giá tháng 11/2026?'; Hủy → ô giữ nguyên; 'Tải và thay' → ô đổi
// Dòng fresh, get tháng trước còn treo: type('CSAT, An', '1'), rồi resolve → có dialog, ô vẫn là '1'
// Không ai có điểm, bảng đã lưu: không có dialog, ô giữ nguyên,
//   hiện 'Tháng 11/2026 chưa có đánh giá cho người nào trong bảng.'
// get tháng trước lỗi 500 → role alert, ô giữ nguyên; lỗi 401 → leave (như test tải Excel hoặc test 401 có sẵn)
// Nút không có khi: Quản lý đã gửi; Trưởng phòng mà mọi team đã gửi; tháng đã duyệt
// Trưởng phòng, t2 chưa gửi: ô của Bình đổi, ô của An (t1 đã gửi) giữ nguyên
// Lưu thành công hoặc đổi tháng → thông báo mất
// Giờ giả 2027-01-20 (mặc định tháng 01/2027) → get gọi với '2026-12'
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/evaluation/EvaluationPreviousMonth.test.tsx`
Expected: FAIL, không có nút `Tải ĐG tháng trước`.

- [ ] **Step 3: Viết hook `usePreviousMonth`**

`load`: bật `loading`, xóa lỗi và thông báo cũ, gọi API, tính `previousFill`; `filled === 0` thì chỉ báo; `hasInput` thì `ask`, không thì điền ngay. Ô nhập không bị khóa lúc đang tải, nên sau `await` phải đọc `draft` mới nhất qua ref cập nhật trong `useEffect` (mẫu `finalFocusRef` ở `ConfirmDialog.tsx`), không dùng `draft` lúc bấm. Lỗi 401 gọi `leave()`, lỗi khác `setError(errorMessage(e))`.

Lời hộp hỏi: `Bảng tháng MM/YYYY đã có dữ liệu. Điểm, Loại C và phần công việc sẽ bị thay. Chưa ghi vào hệ thống tới khi bấm Lưu.` Ở đây MM/YYYY là tháng đang chấm; tiêu đề dùng tháng trước.

- [ ] **Step 4: Nối vào màn hình**

Nút `btn btn-secondary` đứng ngay trước nút Lưu, chỉ vẽ khi `canLoadPrevious`, dùng `BusyLabel` với `busyLabel="Đang tải…"`. `loading` cộng vào `busy` của màn hình để khóa đổi tháng, Lưu, Gửi, Duyệt. Thông báo là `<p role="status" className="ev-note">` ngay dưới chỗ `banner-error`. Gọi `clearNotice` khi nạp lại tháng và khi `write` thành công.

- [ ] **Step 5: Chạy lại, thấy đạt**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/evaluation`
Expected: PASS, không có cảnh báo `act`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/evaluation
git commit -m "feat(web): nút tải đánh giá tháng trước"
```

### Task 3: Tài liệu, kiểm toàn repo, duyệt giao diện

**Files:**
- Modify: `docs/specs/danh-gia-nhan-vien.md` (mục Luồng)
- Create: ảnh trong `docs/superpowers/specs/tai-danh-gia-thang-truoc-shots/`

- [ ] **Step 1: Thêm vào mục Luồng của spec** một mục nêu: phạm vi, thứ được chép, khi nào cảnh báo, chỉ ghi khi Lưu; dẫn link tới bản thiết kế.
- [ ] **Step 2: Kiểm toàn repo**

Run: `pnpm turbo lint typecheck test` rồi `pnpm depcruise`
Expected: đều đạt, output sạch. Sau đó `graphify update .`.

- [ ] **Step 3: Commit**

```bash
git add docs/specs/danh-gia-nhan-vien.md
git commit -m "docs(specs): tải đánh giá tháng trước"
```

- [ ] **Step 4: Chụp ảnh với DB local** (`pnpm supabase start`, dữ liệu giả): Quản lý và Trưởng phòng, ở web 1440px, web 375px và app Tauri; gồm hàng nút, hộp cảnh báo, thông báo sau khi điền. Ở 375px không cuộn ngang, nút cao từ 44px. Không chạy được Tauri thì báo ngay.
- [ ] **Step 5: Review cả nhánh so với `main`** bằng một subagent reviewer. Lỗi Critical/Important: viết test fail trước, rồi sửa.
- [ ] **Step 6: Gửi ảnh cho người dùng duyệt.** Duyệt xong thì commit ảnh:

```bash
git add docs/superpowers/specs/tai-danh-gia-thang-truoc-shots
git commit -m "docs(specs): ảnh chụp tải đánh giá tháng trước"
```

Dừng ở đây; push và mở PR khi người dùng đồng ý.
