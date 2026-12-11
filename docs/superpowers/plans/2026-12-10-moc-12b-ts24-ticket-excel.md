# Mốc 12b: Ticket từ Excel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/ts24/ticket` tạo ticket TS24 từ file Excel (mỗi dòng 1 ticket, đóng ngay sau khi tạo, thêm dòng nháp vào Báo cáo), làm lại y chang bản cũ.

**Architecture:** Trình duyệt gửi nguyên file `.xlsx` lên `POST /api/v1/ts24/excel/ticket`; `Ts24TicketService.readExcel` đọc sheet đầu bằng `readFirstSheet` (`packages/xlsx-report`, `fflate` có sẵn), kiểm dòng bằng `ts24SheetRows` (`packages/shared`, luật nguyên văn bản cũ) và tra khách bằng `lookup` có sẵn. Chạy lô dùng lại `runTicketBatch` của Mốc 11b; `create` thêm cờ `autoClose` để đóng ticket ngay trong cùng request như bản cũ (`autoClose: true`).

**Tech Stack:** TypeScript strict, Next.js route handler, `fflate`, zod, React, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-design.md` mục 5.6 (và 2, 3, 7). Mẫu giao diện đã duyệt: `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-mockup-2.html` (màn Ticket).
**Nguồn luật bản cũ (chỉ đọc):** `D:\Downloads\AI\HTKH-KPI\app\src\Pure.js:1435-1471` (`ts24SheetRows`), `app/src/ui/Ts24.html:566-830` (màn Excel), `app/src/Ts24.js:268-282, 468-482` (`autoClose`), test `app/tests/ts24-pure.test.js:109-160`, `app/tests/client.test.js:733-930`.

**Nhánh:** `feat/moc-12b-ts24-excel` từ `main` (eee352a).

## Global Constraints

- Không bao giờ tự gửi lại `helpdesk.ticket.create` khi kết quả không rõ (`TS24_UNKNOWN`, `unknown`).
- Câu báo lỗi dòng, trạng thái, tổng kết, hộp xác nhận: nguyên văn bản cũ (trích dưới đây). Không đặt câu mới, không dịch nhãn tiếng Anh (`Ticket Type`, `Tags`).
- Lỗi đọc file: `Không đọc được file Excel, vui lòng kiểm tra lại`. File > 5 MB: `File quá lớn (tối đa 5 MB)`. Quá 200 dòng: `Tối đa 200 dòng mỗi file`. File không có dòng dữ liệu: `File không có dòng dữ liệu`.
- `kind = 'excel'` khi ghi `ts24_ticket`; ghi `noi_dung` và `draft` như ảnh.
- Song song `TS24_PARALLEL = 4`; `TS24_AUTH` chờ đăng nhập rồi chạy tiếp; khóa rời trang khi chạy (`useLeaveGuard`).
- Mọi thao tác ghi qua `ConfirmDialog`. Hiệu ứng dùng `motion.css`, `BusyLabel`, `PageSkeleton`; không tự viết hiệu ứng.
- Route mới gọi `requireUser()`; service gọi `Ts24Policy.assert(actor, 'ts24.use')` trước khi đọc file.
- File ≤ 200 dòng; depcruise sạch; giao diện chỉ gọi API qua `lib/api-client.ts`.

## Quyết định lệch spec (người dùng đã duyệt cả 3, 2026-12-10)

1. **Gửi file dạng body nhị phân, không multipart** (spec 5.6 ghi multipart). Lý do: dùng lại `readBytes` có giới hạn byte như route ảnh đại diện; không phải parse multipart. Header `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
2. Ticket (12b) và Email (12c) đóng trên server trong cùng request tạo (`autoClose: true`), như bản cũ. Tạo từ ảnh giữ đóng cuối lô theo nhóm 50 của 11b (`autoClose: false`) để lô ảnh chạy nhanh. Spec 5.4, 5.6, 5.7 đã ghi.
3. **Tổng kết giữ đuôi bản cũ** `; còn N dòng chờ` khi người dùng bấm Dừng hoặc hủy đăng nhập (spec không ghi đuôi này, bản cũ có).

## Review Focus

1. MST gõ dạng số trong Excel (ô kiểu `n`, vd `302030265`) và ô MST kiểu text có số 0 đầu (`0302030265`): đọc đúng chuỗi hiển thị, không ra `3.02E+8`. Test ở Task 1.
2. Ô trống giữa dòng (Excel bỏ hẳn thẻ `<c>` của ô trống) làm lệch cột: cột lấy theo `r="B2"`, không theo thứ tự thẻ. Test ở Task 1.
3. Dòng ✗ không bao giờ là dòng mà dòng trùng phía sau trỏ tới; dòng trùng vẫn gửi. Test ở Task 2.
4. Hết phiên TS24 giữa lô: dòng đang chờ không bị gửi hai lần, dòng `unknown` không gửi lại. Test ở Task 6.
5. Đóng ticket lỗi sau khi tạo: dòng vẫn ✓, thêm cảnh báo `Đã tạo ticket … nhưng chưa đóng được: …`, không ném lỗi (ném lỗi sẽ làm client coi là ✗ rồi người dùng tạo lại). Test ở Task 3.

---

### Task 1: `readFirstSheet` đọc sheet đầu + file mẫu

**Files:**
- Create: `packages/xlsx-report/src/read-sheet.ts`, `packages/xlsx-report/src/read-sheet.test.ts`, `templates/ts24-ticket-mau.xlsx`
- Modify: `packages/xlsx-report/src/index.ts` (export)

**Interfaces:**
- Produces: `readFirstSheet(bytes: Uint8Array): string[][]` — ma trận theo dòng/cột Excel (dòng 1 = index 0, cột A = index 0), ô thiếu là `''`. Ném `Error` khi không phải zip/xlsx hợp lệ hoặc không có sheet.

- [ ] **Step 1: Write the failing tests** (`read-sheet.test.ts`). Dựng xlsx tối thiểu trong test bằng `zipSync` (workbook.xml, `xl/_rels/workbook.xml.rels`, sharedStrings.xml, sheet):
  - `đọc chuỗi chia sẻ, inlineStr, số và rich text` → `[['MST','Kênh tiếp nhận','Nội dung hỗ trợ'],['0302030265','PI','a & b']]` (sharedStrings có `&amp;`, một chuỗi rich text `<r><t>a </t></r><r><t>&amp; b</t></r>`).
  - `ô số giữ chuỗi trong <v>`: `<c r="A2"><v>302030265</v></c>` → `'302030265'`.
  - `ô trống bị bỏ thẻ không làm lệch cột`: chỉ có `A2` và `C2` → `['x','','z']`.
  - `sheet đầu theo workbook.xml, không theo tên file`: workbook trỏ sheet đầu tới `worksheets/sheet2.xml` → đọc sheet2.
  - `file không phải xlsx thì ném`: `expect(() => readFirstSheet(new Uint8Array([1,2,3]))).toThrow()`.
  - `file mẫu`: `readFirstSheet(readFileSync('templates/ts24-ticket-mau.xlsx'))[0]` bằng `['MST','Kênh tiếp nhận','Nội dung hỗ trợ']`, dòng 2 bằng `['MST-VD','C','Xóa dòng ví dụ này']` (đọc file theo cách `templates.test.ts` đang làm).
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/xlsx-report test read-sheet` → FAIL (chưa có module).
- [ ] **Step 3: Implement** `read-sheet.ts`: `unzipSync`; lấy `r:id` của `<sheet>` đầu trong `xl/workbook.xml`, tra `Target` trong `xl/_rels/workbook.xml.rels` (đường dẫn tương đối `xl/`, chấp nhận cả `/xl/...`); đọc `<c r t><v>|<is>` bằng regex như `sheet-xml.ts`; `t="s"` tra sharedStrings (nối mọi `<t>` của một `<si>`), `t="inlineStr"` nối `<t>` trong `<is>`, còn lại lấy text `<v>`; giải mã 5 entity XML + `&#x..;`/`&#..;`. Comment `shortcut: ô số lấy nguyên <v>, không áp định dạng số (vd 0000000000); cần thì đọc styles.xml`.
- [ ] **Step 4: Tạo `templates/ts24-ticket-mau.xlsx`** (bằng script tạm ngoài repo, không commit script): 1 sheet tên `Ticket`; A1:C1 = `MST`, `Kênh tiếp nhận`, `Nội dung hỗ trợ`; A2:C2 = `MST-VD`, `C`, `Xóa dòng ví dụ này`; cột A2:A201 định dạng Text (`@`) để MST giữ số 0 đầu; độ rộng cột 18/16/60. Mở thử bằng Excel/LibreOffice được.
- [ ] **Step 5: Run** test → PASS. `pnpm --filter @ts24-htkh/xlsx-report typecheck lint` sạch.
- [ ] **Step 6: Commit** `feat(xlsx-report): readFirstSheet đọc sheet đầu, thêm mẫu ts24-ticket-mau.xlsx`

### Task 2: `ts24SheetRows` kiểm dòng Excel

**Files:**
- Create: `packages/shared/src/ts24/sheet.ts`, `packages/shared/src/ts24/sheet.test.ts`
- Modify: `packages/shared/src/ts24/ticket.ts` (export `norm` thành `ts24Norm` để dùng chung; sửa chỗ dùng), export qua index của `ts24`.

**Interfaces:**
- Produces:
  - `TS24_EXCEL_MAX_BYTES = 5 * 1024 * 1024`, `TS24_SHEET_MAX_ROWS = 200`.
  - `type Ts24SheetRow = { line: number; mst: string; kenhCode: string; noiDung: string; error: string; dup?: number }`
  - `ts24SheetRows(matrix: string[][]): { rows: Ts24SheetRow[]; error: string }` (chỉ kiểu ticket; 12c thêm email).
  - `type Ts24ExcelRow = Ts24SheetRow & { partner: { id: number; name: string } | null; lookupError: string }` (kết quả API Task 4).

- [ ] **Step 1: Write the failing tests** — chép test bản cũ `ts24-pure.test.js:109-122, 153-160` sang vitest, cùng dữ liệu và kỳ vọng:
  - Đầu vào `[['MST','Kênh','Nội dung'], [' 0302030265 ','pi','a'], ['','',''], ['','C','b'], ['x','PI','c'], [' 0302030265 ','PI','a']]`: dòng trống bị bỏ; `line` là số dòng Excel (2, 4, 5, 6); MST trim; `kenhCode` viết hoa; `rows[1].error === 'Thiếu MST'`; dòng 6 có `dup === 2`.
  - MST 51 ký tự → `'MST quá dài (tối đa 50 ký tự)'`; kênh `X` → `'Kênh tiếp nhận phải là C hoặc PI'`; nội dung trống → `'Thiếu Nội dung hỗ trợ'`; 1001 ký tự → `'Nội dung hỗ trợ tối đa 1000 ký tự'`.
  - 201 dòng dữ liệu → `{ rows: [], error: 'Tối đa 200 dòng mỗi file' }`.
  - `dòng ✗ không bao giờ là dòng mà dòng trùng phía sau trỏ tới`: `[['h'],['1','X','a'],['1','X','a'],['2','C','b'],['2','C','b']]` → dòng 2, 3 đều có lỗi kênh và không có `dup`; dòng 5 có `dup === 4`.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/shared test sheet` → FAIL.
- [ ] **Step 3: Implement** theo đúng `Pure.js:1435-1471` nhánh ticket (bỏ nhánh email): bỏ dòng mọi ô rỗng sau `ts24Norm`; quá 200 → lỗi cả file; thứ tự kiểm MST → kênh → nội dung; khóa trùng `mst|kenhCode|noiDung` chỉ ghi khi dòng hợp lệ.
- [ ] **Step 4: Run** → PASS; `pnpm --filter @ts24-htkh/shared test typecheck lint` sạch.
- [ ] **Step 5: Commit** `feat(shared): ts24SheetRows kiểm dòng Ticket từ Excel như bản cũ`

### Task 3: `create` nhận `kind` và `autoClose`

**Files:**
- Modify: `packages/shared/src/ts24/ticket.ts` (`ts24CreateTicketSchema`), `packages/core/src/modules/ts24/ts24-ticket.service.ts`, `apps/web/src/features/ts24/images/useTicketBatch.ts` (gửi `kind: 'image', autoClose: false`), `apps/web/src/features/ts24/images/ticket-batch.ts` (`BatchResult` thêm `closed?: boolean`), `apps/web/src/lib/api-client.ts` (kiểu trả `createTicket`)
- Test: `packages/core/src/modules/ts24/ts24-ticket.service.test.ts`, `packages/shared/src/ts24/ticket.test.ts`

**Interfaces:**
- Produces: schema thêm `kind: z.enum(['image', 'excel'], 'Loại ticket không hợp lệ')`, `autoClose: z.boolean()`. `create(...)` trả `{ odooId: number; name: string; warning: string; closed: boolean }`.

- [ ] **Step 1: Write the failing tests** (core, dùng fake odoo/session/tickets như test hiện có):
  - `kind excel ghi vào ts24_ticket`: `tickets.insert` nhận `kind: 'excel'`.
  - `autoClose gọi write đóng đúng ticket vừa tạo và markClosed`: odoo nhận `('helpdesk.ticket','write',[[odooId], { close_by: <odooUid của phiên>, stage_id: 1 }])` sau `mail.message create`; trả `closed: true`; `tickets.markClosed(actor.id, [odooId])` được gọi.
  - `autoClose lỗi chỉ là cảnh báo`: write ném → không ném, `closed: false`, `warning` chứa `Đã tạo ticket TICKET/1 nhưng chưa đóng được: `.
  - `autoClose false không đóng`: không có lệnh `write`, `closed: false`.
  - web `useTicketBatch` (ảnh): payload gửi `kind: 'image', autoClose: false`; cuối lô vẫn gọi `closeTickets` theo nhóm 50 như cũ (test ảnh hiện có phải còn xanh).
  - shared: schema thiếu `kind` hoặc `autoClose` → lỗi.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/core test ts24-ticket.service` → FAIL.
- [ ] **Step 3: Implement**: tách lệnh write + `markClosed` của `close()` thành hàm riêng dùng chung (vd `private writeClose(odoo, sid, odooUid, actorId, ids)`); `create` lấy `row` từ `withSession(actor, async (sid, row) => …)`, sau `allSettled` của tên + log note, nếu `input.autoClose` thì gọi `writeClose` trong `try`; lỗi → push `Đã tạo ticket ${name || 'id ' + odooId} nhưng chưa đóng được: ${msgOf(e)}` (nguyên văn `Ts24.js:478`). Insert dùng `input.kind`. Ảnh gửi `kind: 'image', autoClose: false` (giữ đóng cuối lô, không đổi gì khác ở luồng ảnh). Thêm comment một dòng ở `create`: `autoClose` dùng cho Excel/Email (bản cũ); ảnh đóng cuối lô để ít lệnh write (spec 5.4).
- [ ] **Step 4: Run** core + web test (`pnpm turbo test --filter=@ts24-htkh/core --filter=@ts24-htkh/shared --filter=@ts24-htkh/web`) → PASS.
- [ ] **Step 5: Commit** `feat(core): tạo ticket nhận kind và autoClose đóng ngay sau khi tạo`

### Task 4: Service đọc Excel và tải file mẫu

**Files:**
- Modify: `packages/core/src/modules/ts24/ts24-ticket.service.ts` (hoặc tách `ts24-ticket-excel.ts` nếu file vượt 200 dòng, theo kiểu `ts24-ticket-mine.ts`), `packages/core/src/modules/reports/template-store.ts` (`TemplateName` thêm `'ts24-ticket-mau'`), `packages/core/src/container.ts` (truyền `templates` cho `Ts24TicketService`), `packages/core/package.json` nếu chưa phụ thuộc `@ts24-htkh/xlsx-report` (đã có theo kiến trúc).
- Test: `packages/core/src/modules/ts24/ts24-ticket.excel.test.ts`

**Interfaces:**
- Consumes: `readFirstSheet` (Task 1), `ts24SheetRows`, `Ts24ExcelRow` (Task 2), `this.lookup`.
- Produces:
  - `readExcel(actor: CurrentUser, bytes: Uint8Array): Promise<{ rows: Ts24ExcelRow[] }>`
  - `excelTemplate(actor: CurrentUser): Promise<{ fileName: string; bytes: Uint8Array }>` — `fileName = 'TS24-ticket-mau.xlsx'`.

- [ ] **Step 1: Write the failing tests**:
  - `tài khoản không có ts24.use bị chặn` ở cả hai hàm (ForbiddenError), không đọc file, không gọi odoo.
  - `file hỏng` → `ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại')`.
  - `quá 200 dòng` → `ValidationError('Tối đa 200 dòng mỗi file')`; `không có dòng dữ liệu` → `ValidationError('File không có dòng dữ liệu')`.
  - `tra khách một lần cho MST hợp lệ không trùng`: lookup nhận đúng danh sách MST duy nhất của dòng không lỗi; dòng ✗ có `partner: null, lookupError: ''`; dòng không thấy khách có `lookupError` từ lookup (hoặc `Không tìm thấy khách hàng có MST <mst>` khi lookup trả `error` rỗng).
  - `không có MST hợp lệ thì không gọi TS24` (không cần phiên).
  - `excelTemplate` trả bytes từ `templates.load('ts24-ticket-mau')`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** theo Interfaces; `Ts24TicketServiceDeps` thêm `templates: TemplateStore`.
- [ ] **Step 4: Run** `pnpm --filter @ts24-htkh/core test typecheck lint` → PASS.
- [ ] **Step 5: Commit** `feat(core): đọc file Excel ticket và tải file mẫu`

### Task 5: Route API + api-client

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/excel/ticket/route.ts` (`POST`, `maxDuration = 60`), `apps/web/src/app/api/v1/ts24/excel/ticket/template/route.ts` (`GET`)
- Modify: `apps/web/next.config.ts` (`outputFileTracingIncludes['/api/v1/ts24/excel/ticket/template'] = ['../../templates/ts24-ticket-mau.xlsx']`), `apps/web/src/lib/api-client.ts`
- Test: route test theo kiểu route test hiện có của ts24 (nếu có), nếu không thì test api-client

**Interfaces:**
- `POST` body = bytes file, header `Content-Type` phải là `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (khác → `ValidationError('Chỉ nhận file Excel .xlsx')`), `readBytes(req, TS24_EXCEL_MAX_BYTES)`; trả `{ rows }`.
- `GET` trả file như `schedules/year-plan/[year]/route.ts` (Content-Disposition có `filename*`).
- api-client: `ts24.excelTicket(file: File): Promise<Ts24ExcelRow[]>`, `ts24.excelTicketTemplate(): Promise<{ blob: Blob; fileName: string }>` (lỗi ném `ApiError`, như `reports.reconcileFile`).

- [ ] **Step 1: Write the failing tests**: chưa đăng nhập → 401 ở cả hai route; sai Content-Type → 400; body > 5 MB → 400; được phép → 200 trả `rows` (service giả qua container như test route khác). Nếu repo chưa có test route, viết test cho api-client (fetch giả) gửi đúng header và đường dẫn.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm --filter @ts24-htkh/web test typecheck lint` → PASS; `pnpm depcruise` sạch.
- [ ] **Step 5: Commit** `feat(web): API đọc Excel ticket và tải file mẫu`

### Task 6: Hook chạy lô Excel `useExcelBatch`

**Files:**
- Create: `apps/web/src/features/ts24/excel/useExcelBatch.ts`, `apps/web/src/features/ts24/excel/excel-status.ts` (hàm thuần trạng thái + tổng kết), `apps/web/src/features/ts24/excel/excel-status.test.ts`, `apps/web/src/features/ts24/excel/useExcelBatch.test.ts`

**Interfaces:**
- Consumes: `runTicketBatch`, `BatchItem` (`../images/ticket-batch`), `apiClient.ts24.excelTicket/createTicket`, `ReadyTemplate` (`../images/useTicketBatch`), `isTs24Auth`.
- Produces:
  - `type ExcelRow = BatchItem & Ts24ExcelRow & { closed: boolean }` (`state` = `'err'` khi `error` hoặc không có khách; còn lại `'wait'`).
  - `excelStatus(r: ExcelRow): { text: string; tone: 'wait' | 'warn' | 'run' | 'ok' | 'err' | 'unknown' }`
  - `excelSummary(x: number, z: number, k: number, y: number, left: number): string`
  - `useExcelBatch({ addRows, onAuth })` → `{ rows, phase: 'idle' | 'read' | 'run', progress, summary, error, load(file: File), start(ctx: { template: ReadyTemplate; dateKey: string; fullName: string; count: 1 | 2 }), clear(), stop() }`

- [ ] **Step 1: Write the failing tests**:
  - `excelStatus` nguyên văn bản cũ (`Ts24.html:667-671, 157-162`): lỗi dòng → `✗ Thiếu MST`; không khách → `✗ ` + `lookupError`; `dup: 2` → `{ text: 'Chờ - Trùng dòng 2', tone: 'warn' }`; chờ → `Chờ`; đang chạy → `Đang tạo…`; ok → `✓ TICKET/1 (đã đóng)`, có cảnh báo → `✓ TICKET/1 (đã đóng) — <warning>` tone `warn`; ok không tên → `✓ Đã tạo`; `unknown` → `? ` + error.
  - `excelSummary(3, 2, 6, 1, 0)` === `'Đã tạo 3 ticket (đã đóng 2), thêm 6 dòng nháp vào Báo cáo; lỗi 1 dòng.'`; `left = 2` thêm `'; còn 2 dòng chờ'` trước dấu chấm.
  - hook: `load` file > 5 MB → `error = 'File quá lớn (tối đa 5 MB)'`, không gọi API; `load` file mới thay danh sách cũ, file chậm hơn về sau không ghi đè (bộ đếm như `loads` bản cũ); `start` gửi `kind: 'excel', autoClose: true, draft.count = count`, title `ts24Title(kenhCode, abbrev, mst, dateKey)`, `tiepNhan`/`hoanTat` = `ts24Stamp(dateKey, now)` / `now + 600_000`; dòng ✓ gọi `addRows` ngay với `ts24DraftRows(name, kenh, noiDung, count)` (2 hoặc 1 dòng); dòng `unknown` không gửi lại; `TS24_AUTH` khi `load` → đăng nhập rồi đọc lại một lần.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/web test excel` → FAIL.
- [ ] **Step 3: Implement.** Kiểm `ts24DraftRows` đã nhận `count` chưa; chưa thì thêm tham số `count: 1 | 2 = 2` (bản cũ `Pure.js:1427`) kèm test ở shared.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(web): hook chạy lô Ticket từ Excel`

### Task 7: Màn `/ts24/ticket`

**Files:**
- Create: `apps/web/src/features/ts24/excel/Ts24TicketScreen.tsx`, `apps/web/src/features/ts24/excel/ExcelTable.tsx`, `apps/web/src/features/ts24/excel/ExcelDropZone.tsx` (hoặc dùng lại `ImageDropZone` nếu nhận được `accept`), `apps/web/src/features/ts24/excel/Ts24TicketScreen.test.tsx`
- Modify: `apps/web/src/app/(pages)/(app)/ts24/ticket/page.tsx`, CSS ts24 hiện có (thêm lớp thẻ dưới 768px)

**Interfaces:**
- Consumes: `useExcelBatch` (Task 6); bố cục, đăng nhập, cảnh báo thiếu team, dải đang chạy, nút Dừng lấy theo `Ts24ImagesScreen.tsx`.

Thứ tự trên màn (mẫu `mockup-2`, chữ nguyên văn `Ts24.html:573-588`):
- `PageHead` group `TS24 Helpdesk`, title `Ticket`, desc `Mỗi dòng tạo 1 ticket trên TS24, đóng ngay sau khi tạo và thêm dòng nháp vào Báo cáo. Sheet đầu tiên, dòng 1 là tiêu đề; cột A MST, B Kênh tiếp nhận (C hoặc PI), C Nội dung hỗ trợ (tối đa 1000 ký tự); tối đa 200 dòng.`
- `TemplateSummary kind="ticket"` (có `Sửa template`).
- `Ticket Type`, `Tags` (`OdooSelect`), ghi chú `Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt này, không đổi Template.`
- `Ngày áp dụng` (gợi ý `Ngày trong tiêu đề và log note của cả đợt`; ngày tương lai cảnh báo `Ngày áp dụng ở tương lai — kiểm tra lại`) và `Dòng nháp mỗi ticket` (`2 dòng (tiếp nhận + hoàn thành)` mặc định / `1 dòng (chỉ hoàn thành)`).
- Vùng thả `Kéo file Excel vào đây hoặc` + `Chọn file` (`accept=".xlsx"`) + `Tải file mẫu`. Tải mẫu lỗi: `Không tạo được file mẫu, vui lòng thử lại`.
- Bảng `Dòng · MST · Kênh · Khách · Nội dung · Trạng thái`; dưới 768px mỗi dòng một thẻ.
- Nút `Tạo N ticket` (N = số dòng `wait`) → `ConfirmDialog` title `Tạo ticket từ Excel`, nút `Tạo N ticket`, nội dung (`Ts24.html:806-810`):
  `Tạo N ticket trên TS24 (mỗi dòng 1 ticket)?` / `Ngày áp dụng: dd/mm/yyyy[ — cảnh báo].` / `Mỗi ticket TS24 sẽ gửi email báo đã nhận yêu cầu cho khách.` / `Ticket sẽ được đóng ngay sau khi tạo.` / `Mỗi ticket thêm 2 dòng nháp (tiếp nhận + hoàn thành) vào Báo cáo.` (hoặc `1 dòng nháp (chỉ hoàn thành)`) / khi có trùng: dòng trống rồi `Trùng MST, Kênh và Nội dung trong file (vẫn tạo):` và `Dòng 3, 7`.
- Khi chạy: khóa chọn file, ô chọn, ngày, số dòng nháp, `Sửa template`; `useLeaveGuard`.

- [ ] **Step 1: Write the failing tests** (theo kiểu `Ts24ImagesScreen.test.tsx`): nhãn `Ticket Type`, `Tags`, `Ngày áp dụng`, `Dòng nháp mỗi ticket` đúng nguyên văn; chọn file → bảng hiện `Chờ - Trùng dòng 2`; nút `Tạo 2 ticket`; hộp xác nhận chứa `Ticket sẽ được đóng ngay sau khi tạo.` và `Trùng MST, Kênh và Nội dung trong file (vẫn tạo):`; hủy xác nhận không gọi `createTicket`; chọn `1 dòng (chỉ hoàn thành)` → gửi `draft.count === 1`; tổng kết sau lô đúng `excelSummary`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm --filter @ts24-htkh/web test typecheck lint` → PASS.
- [ ] **Step 5: Commit** `feat(web): màn Ticket từ Excel tại /ts24/ticket`

### Task 8: Tài liệu, kiểm toàn repo, chạy thử

**Files:**
- Modify: `docs/architecture.md` (đoạn Mốc 12b: `read-sheet.ts`, `sheet.ts`, `readExcel`/`excelTemplate`, route `ts24/excel/ticket`, `features/ts24/excel/`; cây `templates/` thêm `ts24-ticket-mau.xlsx`), `docs/specs/ts24.md` (mục API mốc 12b, ghi `autoClose` và quyết định body nhị phân), `apps/web/src/app/(pages)/(app)/ts24/ticket/page.tsx` bỏ "Đang làm ở mốc 12b" (đã ở Task 7).

- [ ] **Step 1:** `pnpm turbo lint typecheck test` và `pnpm depcruise` sạch; `graphify update .`.
- [ ] **Step 2:** Chụp `/ts24/ticket` web desktop và 375px (có bảng với dòng ✗, dòng trùng, dòng ✓) cho người dùng duyệt.
- [ ] **Step 3:** Chỉ khi người dùng đồng ý: chạy thử thật một lô Excel nhỏ (2–3 dòng, MST người dùng chỉ định) trên TS24; ghi kết quả vào `docs/specs/ts24.md`.
- [ ] **Step 4: Commit** `docs: Mốc 12b Ticket từ Excel`
- [ ] **Step 5:** Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: viết test fail trước rồi sửa.
- [ ] **Step 6:** Báo chưa kiểm: Tauri, staging (route mới cần `outputFileTracingIncludes` chạy đúng trên Vercel).
