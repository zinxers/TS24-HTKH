# Nháp KPI 1000 dòng, gửi theo lượt 300 dòng Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng nạp nháp KPI tới 1000 dòng (lô TS24 không bị chặn), gửi hết bằng một lần xác nhận (web tự chia lượt 300 dòng), xóa toàn bộ nháp có cảnh báo; file Excel KPI 500 dòng, file Excel TS24 300 dòng.

**Architecture:** Chỉ đổi hằng số ở `@ts24-htkh/shared` (server dùng chung) và giao diện `/kpi`. Server vẫn chặn mỗi request ≤ 300 dòng; `KpiEntryScreen` chia ảnh chụp nháp thành lượt và gọi `apiClient.kpi.submit` tuần tự. Không đổi DB, API route, core service.

**Tech Stack:** TypeScript strict, zod, Next.js (React), vitest + Testing Library, pnpm + Turborepo.

**Spec:** `docs/superpowers/specs/2026-12-21-kpi-nhap-khong-gioi-han-design.md`

## Global Constraints

- Nhánh: `feat/kpi-nhap-khong-gioi-han` (đã có, chứa commit spec). Conventional Commits, scope là package (`shared`, `core`, `web`).
- `MAX_ROWS_PER_SUBMIT = 300`; `KPI_EXCEL_MAX_ROWS = 500`; `KPI_DRAFT_MAX_ROWS = 1000`; `TS24_SHEET_MAX_ROWS = 300`. `TS24_LOOKUP_MAX` giữ 200.
- Câu chữ cố định: `Mỗi lần gửi tối đa 300 dòng` · `Tối đa 500 dòng mỗi file` (Excel KPI) · `Tối đa 300 dòng mỗi file` (Excel TS24) · `Bản nháp tối đa 1000 dòng` · `Gửi thành {k} lượt, mỗi lượt tối đa 300 dòng.` · `Đã gửi {x}/{n} dòng. {lỗi}. Bấm Gửi để gửi tiếp.` · `Đang gửi lượt {i}/{k}` · nút `Xóa toàn bộ nháp` · hộp thoại `Xóa {n} dòng nháp?` / `Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.` / nút đỏ `Xóa nháp` · gợi ý chân bảng `Nháp tối đa 1000 dòng · gửi tự chia lượt 300 dòng · thêm dòng không hỏi xác nhận`.
- Câu lỗi lấy từ hằng số (template string), không viết cứng số.
- `appendDraftRows` / `addRows` (lô TS24) **không** kiểm giới hạn.
- Mọi thao tác ghi qua `ConfirmDialog`; giao diện chỉ gọi API qua `lib/api-client.ts`.
- File ≤ ~200 dòng: `KpiEntryScreen.tsx` đang 201 dòng → tách `EntryRow` ra file riêng (Task 4).
- TDD: test fail trước, mỗi task một commit đúng message ghi trong task.
- Trước khi tìm code: `graphify query "<câu hỏi>"`; sau khi sửa code: `graphify update .`.
- Kiểm toàn repo: `pnpm turbo lint typecheck test` và `pnpm depcruise` sạch.

## Review Focus

1. Nháp đúng 300 dòng → một lượt, hộp thoại **không** có câu "Gửi thành … lượt"; 301 dòng → 2 lượt (300 + 1). (Task 4)
2. Lượt 1 có dòng lỗi nghiệp vụ (status `error`) không phải lỗi request → vẫn gửi lượt 2; số "dòng chưa gửi được" cộng dồn qua các lượt. (Task 4)
3. Lượt đầu tiên lỗi request → giữ nguyên câu lỗi server (không có tiền tố "Đã gửi 0/n"), nháp giữ nguyên. (Task 4)
4. 401 ở lượt 2 → gọi `onAuthLost` như hiện nay, lượt 1 đã rời nháp. (Task 4)
5. Nháp đã 1000 dòng, lô TS24 vẫn thêm dòng (`appendDraftRows`) và nút Gửi vẫn gửi được. (Task 3)

---

### Task 1: Giới hạn gửi 300 dòng và file Excel KPI 500 dòng

**Files:**
- Modify: `packages/shared/src/kpi.ts` (cạnh `MAX_ROWS_PER_SUBMIT`)
- Modify: `packages/core/src/modules/kpi/kpi-excel.ts:5,24`
- Modify: `docs/specs/kpi.md` (dòng 41, 60, 156)
- Test: `packages/shared/src/schemas/kpi.test.ts:125`, `packages/core/src/modules/kpi/kpi-excel.test.ts:27`

**Interfaces:**
- Produces: `MAX_ROWS_PER_SUBMIT = 300`, `KPI_EXCEL_MAX_ROWS = 500`, `KPI_DRAFT_MAX_ROWS = 1000` (export từ `@ts24-htkh/shared`, cùng file `kpi.ts`).

- [ ] **Step 1: Sửa test cho đạt chuẩn mới**
  - `kpi.test.ts` test `'1..300 phần tử, phần tử không kiểm ở đây'`: `Array(300)` → success; `Array(301)` → `'Mỗi lần gửi tối đa 300 dòng'`.
  - `kpi-excel.test.ts`: đổi test 201 thành `'501 dòng → quá giới hạn'`, `length: 501` → throw `'Tối đa 500 dòng mỗi file'`; thêm `'500 dòng → đọc được'`: `kpiReadExcel(file(rows500)).rows` có độ dài 500.
- [ ] **Step 2: Chạy, thấy fail**
  Run: `pnpm --filter @ts24-htkh/shared test -- schemas/kpi` và `pnpm --filter @ts24-htkh/core test -- kpi-excel`
  Expected: FAIL (thông báo còn 200).
- [ ] **Step 3: Đổi hằng số**
  `kpi.ts`: `MAX_ROWS_PER_SUBMIT = 300`, thêm `KPI_EXCEL_MAX_ROWS = 500`, `KPI_DRAFT_MAX_ROWS = 1000`. `kpi-excel.ts` dùng `KPI_EXCEL_MAX_ROWS` thay `MAX_ROWS_PER_SUBMIT` (bỏ import cũ nếu thừa). Sửa `docs/specs/kpi.md` dòng 41, 60 (300) và 156 (500).
- [ ] **Step 4: Chạy lại, thấy pass**
  Cùng lệnh Step 2. Expected: PASS. Chạy thêm `pnpm turbo typecheck`.
  Lưu ý: test web `KpiEntryScreen.test.tsx:39` (200 dòng) và `KpiImport.test.tsx:65` sẽ đổi ở Task 3; nếu đỏ ở bước này thì để Task 3 sửa, không sửa ở đây.
- [ ] **Step 5: Commit**
  `git commit -m "feat(shared): gửi KPI tối đa 300 dòng mỗi lần, file Excel KPI 500 dòng"`

### Task 2: File Excel TS24 300 dòng

**Files:**
- Modify: `packages/shared/src/ts24/sheet.ts:5,22,36,80`
- Modify: `apps/web/src/features/ts24/excel/Ts24TicketScreen.tsx:85`, `apps/web/src/features/ts24/email/Ts24EmailScreen.tsx:28` ("tối đa 200 dòng." → "tối đa 300 dòng."; giữ nguyên "Tiêu đề (tối đa 200 ký tự)")
- Modify: `docs/specs/ts24.md:132`
- Test: `packages/shared/src/ts24/sheet.test.ts:32,87`, `packages/core/src/modules/ts24/ts24-ticket.excel.test.ts:51`

**Interfaces:**
- Produces: `TS24_SHEET_MAX_ROWS = 300`; câu lỗi `` `Tối đa ${TS24_SHEET_MAX_ROWS} dòng mỗi file` `` ở cả `ts24SheetRows` và `ts24EmailSheetRows`.

- [ ] **Step 1: Sửa test**
  - `sheet.test.ts`: hai test "quá 200 dòng" → 301 dòng, lỗi `'Tối đa 300 dòng mỗi file'`; thêm `'300 dòng: đọc được'` cho `ts24SheetRows` (`rows` độ dài 300, `error` `''`).
  - `ts24-ticket.excel.test.ts:51`: 301 dòng → `ValidationError('Tối đa 300 dòng mỗi file')`.
- [ ] **Step 2: Chạy, thấy fail**
  Run: `pnpm --filter @ts24-htkh/shared test -- ts24/sheet` và `pnpm --filter @ts24-htkh/core test -- ts24-ticket.excel`
  Expected: FAIL.
- [ ] **Step 3: Đổi hằng số, lấy câu lỗi từ hằng số, sửa comment dòng 22 ("giới hạn TS24_SHEET_MAX_ROWS dòng"), mô tả 2 trang, spec ts24.md.**
- [ ] **Step 4: Chạy lại, thấy pass**
  Cùng lệnh Step 2 + `pnpm --filter @ts24-htkh/web test -- ts24`. Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(shared): file Excel TS24 tối đa 300 dòng"`

### Task 3: Nháp tối đa 1000 dòng khi nhập tay

**Files:**
- Modify: `apps/web/src/features/kpi/KpiImport.tsx:3,27,41,57`
- Modify: `apps/web/src/features/kpi/KpiEntryScreen.tsx:3,102,105`
- Modify: `docs/specs/kpi.md:155`
- Test: `apps/web/src/features/kpi/KpiImport.test.tsx:65`, `apps/web/src/features/kpi/KpiEntryScreen.test.tsx:39`, `apps/web/src/features/kpi/useKpiDraft.test.ts`

**Interfaces:**
- Consumes: `KPI_DRAFT_MAX_ROWS` (Task 1).

- [ ] **Step 1: Sửa và thêm test**
  - `KpiImport.test.tsx`: test 199+2 → `'999 dòng nháp + 2 dòng dán: Cộng dồn báo tối đa 1000, không thêm'` (`count: 999`, alert `'Bản nháp tối đa 1000 dòng'`, `onAdd` không gọi). Thêm `'300 dòng nháp + dán 250: Cộng dồn được'` (`onAdd` gọi với 250 dòng, `false`). Thêm `'dán 1001 dòng vào nháp trống: báo tối đa 1000'`.
  - `KpiEntryScreen.test.tsx:39`: `'tắt Thêm dòng khi đủ 1000 dòng'` (1000 dòng trong localStorage → `+ Thêm dòng` disabled); thêm `'999 dòng: Thêm dòng còn bật'`.
  - `useKpiDraft.test.ts`: thêm `'appendDraftRows vẫn thêm khi nháp đã 1000 dòng'` (seed 1000 dòng vào `KEY`, `appendDraftRows('u1', [{ ticket: 'HT/9' }])` → localStorage có 1001 dòng).
- [ ] **Step 2: Chạy, thấy fail**
  Run: `pnpm --filter @ts24-htkh/web test -- features/kpi`
  Expected: FAIL ở các test mới/sửa (trừ test `appendDraftRows`, đã pass sẵn: giữ làm test chặn hồi quy).
- [ ] **Step 3: Đổi giới hạn**
  `KpiImport`: `MAX_MSG` và hai chỗ kiểm dùng `KPI_DRAFT_MAX_ROWS`. `KpiEntryScreen`: `disabled={n >= KPI_DRAFT_MAX_ROWS}`; gợi ý chân bảng đúng câu ở Global Constraints. `docs/specs/kpi.md:155`: "tổng quá 1000 dòng thì không thêm; lô TS24 không bị chặn".
- [ ] **Step 4: Chạy lại, thấy pass**
  Cùng lệnh Step 2. Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): nháp KPI tối đa 1000 dòng khi nhập tay"`

### Task 4: Gửi theo lượt 300 dòng

**Files:**
- Create: `apps/web/src/features/kpi/submit-batches.ts`, `apps/web/src/features/kpi/submit-batches.test.ts`
- Create: `apps/web/src/features/kpi/EntryRow.tsx` (chuyển nguyên `EntryRow` từ `KpiEntryScreen.tsx:144-201`, không đổi hành vi)
- Modify: `apps/web/src/features/kpi/KpiEntryScreen.tsx` (`send`, state tiến độ)
- Modify: `apps/web/src/components/ConfirmDialog.tsx` (prop `busyLabel`)
- Test: `apps/web/src/features/kpi/KpiEntryScreen.test.tsx`

**Interfaces:**
- Consumes: `MAX_ROWS_PER_SUBMIT` (Task 1).
- Produces:
  - `export function chunk<T>(items: T[], size: number): T[][]` (lượt cuối ngắn hơn; `[]` → `[]`).
  - `ConfirmDialogProps.busyLabel?: string` (mặc định `'Đang xử lý…'`, truyền vào `BusyLabel`).

- [ ] **Step 1: Viết test**
  - `submit-batches.test.ts`: `chunk(range(650), 300)` → độ dài `[300, 300, 50]`; `chunk(range(300), 300)` → 1 lượt; `chunk([], 300)` → `[]`.
  - `KpiEntryScreen.test.tsx` (seed nháp bằng localStorage, 650 dòng hợp lệ; mock `apiClient.kpi.submit` trả mọi `rowId` của lượt là `ok`):
    - `'650 dòng: hỏi một lần, gửi 3 lượt 300/300/50, nháp trống'`: dialog chứa `'Gửi thành 3 lượt, mỗi lượt tối đa 300 dòng.'`; `submit` gọi 3 lần với độ dài 300, 300, 50; sau cùng nút `'Gửi 0 dòng'` disabled.
    - `'300 dòng: một lượt, không có câu chia lượt'`; `'301 dòng: 2 lượt'`.
    - `'lượt 2 lỗi mạng: dừng, lượt 1 rời nháp, báo Đã gửi 300/650'`: lượt 2 reject `new ApiError('NETWORK', 0, 'Mất kết nối')` → alert `'Đã gửi 300/650 dòng. Mất kết nối. Bấm Gửi để gửi tiếp.'`; `submit` gọi đúng 2 lần; nút `'Gửi 350 dòng'`.
    - `'lượt 1 có dòng lỗi nghiệp vụ: vẫn gửi lượt 2, đếm cộng dồn'`: lượt 1 trả 1 dòng `error`, lượt 2 trả 1 dòng `error` → `'2 dòng chưa gửi được'`, `submit` gọi 3 lần.
    - `'lượt 2 trả 401: gọi onAuthLost'` (theo cách test 401 có sẵn trong file, nếu có; nếu không, kiểm `leave` của `renderWithUser` được gọi).
    - Test có sẵn `'API lỗi 400 hiện thông báo từ server, giữ nháp'` đổi câu thành `'Mỗi lần gửi tối đa 300 dòng'`, vẫn kỳ vọng câu nguyên văn (lượt đầu lỗi không thêm tiền tố).
- [ ] **Step 2: Chạy, thấy fail**
  Run: `pnpm --filter @ts24-htkh/web test -- features/kpi`
  Expected: FAIL (`chunk` chưa có; gửi 1 request).
- [ ] **Step 3: Cài đặt**
  - `ConfirmDialog`: thêm `busyLabel?: string`, dùng thay chuỗi cố định ở dòng 102.
  - `KpiEntryScreen.send`: `const batches = chunk(snapshot, MAX_ROWS_PER_SUBMIT)`; `message` thêm câu chia lượt khi `batches.length > 1`. `run`: vòng `for` tuần tự; trước mỗi lượt `setProgress(\`Đang gửi lượt ${i + 1}/${k}\`)`; sau mỗi lượt `draft.applyResults(results)`, cộng "Vừa gửi" như hiện nay, cộng dồn số lỗi (đặt `setFailed(0)` đầu `run`), cộng `x += batch.length`. Bắt lỗi: `ApiError` 401 hoặc `x === 0` → ném lại nguyên lỗi; còn lại (kể cả lỗi không phải `ApiError`) ném `new ApiError(e instanceof ApiError ? e.code : 'PARTIAL', e instanceof ApiError ? e.status : 0, \`Đã gửi ${x}/${n} dòng. ${errorMessage(e)}. Bấm Gửi để gửi tiếp.\`)` (`errorMessage` từ `lib/errors`). `finally` xóa `progress`. Truyền `<ConfirmDialog {...action.dialogProps} busyLabel={progress ?? undefined} />`.
  - Chuyển `EntryRow` sang `EntryRow.tsx`, `KpiEntryScreen.tsx` import lại.
- [ ] **Step 4: Chạy lại, thấy pass**
  Cùng lệnh Step 2. Expected: PASS. `wc -l apps/web/src/features/kpi/KpiEntryScreen.tsx` ≤ ~200.
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): gửi nháp KPI theo lượt 300 dòng"`

### Task 5: Xóa toàn bộ nháp

**Files:**
- Modify: `apps/web/src/features/kpi/useKpiDraft.ts` (thêm `clearRows`)
- Modify: `apps/web/src/features/kpi/KpiEntryScreen.tsx` (nút ở `entry-foot`, sau `+ Thêm dòng`)
- Test: `apps/web/src/features/kpi/useKpiDraft.test.ts`, `apps/web/src/features/kpi/KpiEntryScreen.test.tsx`

**Interfaces:**
- Produces: `useKpiDraft(...).clearRows: () => void` (đặt `[]`; effect sẵn có ghi localStorage `[]`).

- [ ] **Step 1: Viết test**
  - `useKpiDraft.test.ts`: `'clearRows xóa hết và lưu máy'` → `rows` `[]`, `localStorage.getItem(KEY)` là `'[]'`.
  - `KpiEntryScreen.test.tsx`:
    - `'Xóa toàn bộ nháp tắt khi nháp trống'`.
    - `'Xóa toàn bộ nháp hỏi xác nhận, Hủy giữ nguyên'`: 3 dòng → dialog tiêu đề `'Xóa 3 dòng nháp?'`, có câu cảnh báo đúng Global Constraints, nút `'Xóa nháp'` có class `btn-danger`; bấm `'Hủy'` → vẫn 3 dòng.
    - `'Xóa nháp làm bảng trống'`: bấm `'Xóa nháp'` → không còn `'Ticket dòng 1'`, nút `'Gửi 0 dòng'` disabled, localStorage `'[]'`.
- [ ] **Step 2: Chạy, thấy fail**
  Run: `pnpm --filter @ts24-htkh/web test -- features/kpi`
  Expected: FAIL.
- [ ] **Step 3: Cài đặt**
  `clearRows: () => setRows([])`. Nút `className="btn btn-secondary"`, `disabled={n === 0 || action.busy}`, `onClick` gọi `action.ask({ title, message, confirmLabel: 'Xóa nháp', danger: true, run: async () => draft.clearRows() })`; bấm xóa cũng đặt `setFailed(0)` để banner cũ không còn.
- [ ] **Step 4: Chạy lại, thấy pass**
  Cùng lệnh Step 2. Expected: PASS.
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): nút xóa toàn bộ nháp KPI"`

### Task 6: Kiểm tra toàn nhánh, ảnh chụp, review

- [ ] `graphify update .`
- [ ] `pnpm turbo lint typecheck test` và `pnpm depcruise`: tất cả sạch.
- [ ] Chạy web local (`pnpm supabase start`, `pnpm turbo dev --filter=@ts24-htkh/web`), seed nháp 650 dòng qua localStorage, chụp `/kpi` (chân bảng có `Xóa toàn bộ nháp`; hộp thoại gửi 3 lượt; hộp thoại xóa) ở 1440 sáng/tối và 375px; lưu `docs/superpowers/specs/kpi-nhap-shots/`. Thử gửi 650 dòng thật trên DB local: 3 request 200, nháp trống.
- [ ] App Tauri: `pnpm --filter @ts24-htkh/desktop dev:desktop`, chụp `/kpi`.
- [ ] Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: test tái hiện trước, rồi sửa.
- [ ] Commit ảnh: `git commit -m "docs: ảnh chụp nháp KPI gửi theo lượt"`. Chờ người dùng duyệt ảnh trước khi mở PR.
