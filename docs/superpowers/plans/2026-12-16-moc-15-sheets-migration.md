# Mốc 15: chép dữ liệu Google Sheet sang TS24-HTKH — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Công cụ dòng lệnh `tools/sheets-migration` đọc file `.xlsx` tải từ Sheet `HTKH-KPI-data`, xóa sạch dữ liệu DB (trừ `team`), chép lại toàn bộ trong một transaction và đối chiếu lệch 0.

**Architecture:** Ba lớp trong `tools/sheets-migration/src/`: (1) đọc xlsx thành ma trận chuỗi theo tên tab (`@ts24-htkh/xlsx-report`); (2) hàm thuần đổi từng tab thành `Model` (khóa bằng email và tên team, chưa có id); (3) `runMigration` ghi Model vào PostgreSQL bằng role chủ trong một transaction, rồi đối chiếu bằng câu đọc trong cùng transaction, lệch thì rollback. `main.ts` nối ba lớp, in báo cáo không có dữ liệu cá nhân.

**Tech Stack:** TypeScript strict, `postgres` (qua `createSql` của `@ts24-htkh/db`), `fflate` (trong `xlsx-report`), vitest, tsx.

**Spec:** `docs/superpowers/specs/2026-12-16-moc-15-sheets-migration-design.md`

## Global Constraints

- Sheet chỉ đọc; công cụ chỉ đọc file `.xlsx` trên máy. Không gọi Google API.
- File thật `D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx` chứa dữ liệu cá nhân và mật khẩu chữ thường: **không đưa vào repo, không dùng trong test**. Test chỉ dùng fixture giả (`@example.com`).
- Báo cáo/log không in email, họ tên, mật khẩu, nội dung hỗ trợ, tiêu đề ticket. Chỉ in tên tab, số dòng Sheet, số đếm, lý do lỗi, id team/kỳ.
- Biến môi trường `MIGRATION_DATABASE_URL` (role chủ `postgres`, cổng session/direct, không qua pooler 6543), chỉ trong `.env.local`. Host cho phép: `localhost`, `127.0.0.1`, và host chứa `uakaccibucgboyhbzyzt` (staging). Khác thì từ chối trước khi kết nối.
- Một transaction: lỗi hay lệch ở bất kỳ bước nào → rollback, DB giữ nguyên. Có dòng bị từ chối → không ghi gì.
- Không chép `LICH_LAM_VIEC`, Template TS24, phiên TS24, phiên đăng nhập. `TRUNCATE` mọi bảng `public` trừ `team`.
- Timestamp Sheet là chuỗi `d/M/yyyy H:mm:ss` theo giờ `Asia/Ho_Chi_Minh` (bản cũ `formatTimestamp`/`parseTimestamp` trong `HTKH-KPI/app/src/Pure.js`).
- Tắt riêng trigger `kpi_rate_guard` (`ALTER TABLE … DISABLE/ENABLE TRIGGER` trong transaction); không dùng `session_replication_role`.
- Câu SQL dùng tham số; không ghép chuỗi giá trị. Thông báo lỗi tiếng Việt.
- Mỗi task một commit, Conventional Commits, scope là package (`sheets-migration`, `xlsx-report`, `core`). TDD: test fail trước.
- File vượt ~200 dòng thì tách.
- Lần chép thật lên staging **không** nằm trong plan: chỉ chạy khi người dùng yêu cầu. Plan chỉ chạy `--dry-run` trên file thật ở Task 10.

## Review Focus

1. **Giờ gần nửa đêm và mốc kỳ** (vd `15/12/2026 23:59:59`, `16/12/2026 0:00:01`): phải rơi đúng kỳ tháng 12 / tháng 1 như bản cũ — test ở Task 4 và Task 7.
2. **Chạy hai lần liên tiếp**: lần 2 cho cùng số dòng, không trùng, không lỗi unique — test ở Task 8.
3. **Lỗi giữa chừng** (vd một dòng vi phạm constraint DB lúc chèn): DB còn nguyên dữ liệu trước khi chạy và trigger `kpi_rate_guard` vẫn bật — test ở Task 8.
4. **Email viết hoa/khoảng trắng** ở tab KPI/NHAT_KY khác tab USER: vẫn khớp cùng tài khoản — test ở Task 3 và Task 4.
5. **Ô bắt đầu bằng `'`** (bản cũ chèn `'` trước `= + - @`): bỏ `'` như bản cũ — test ở Task 2.

---

## File Structure

```
tools/sheets-migration/
  package.json, tsconfig.json, eslint.config.js, vitest.config.ts, vitest.db.config.ts, README.md
  src/
    server-only.stub.ts
    model.ts          kiểu Model, Reject, TAB, HEADERS
    cells.ts          normEmail, unquote, parseVnTimestamp, parseSheetDate, checkHeader, dataRows
    users.ts          mapUsers, addPlaceholders
    kpi.ts            mapKpi
    misc.ts           mapRates, mapHolidays
    notes.ts          mapReportNotes
    tickets.ts        mapTickets
    audit.ts          mapAudit
    build.ts          buildModel(sheets, today)
    reconcile.ts      sheetFigures(model), diffFigures(a, b)
    guard.ts          assertAllowedHost(url)
    write.ts          runMigration(sql, model, hasher)  (+ write-insert.ts nếu dài)
    main.ts           run(args, io), entry
    *.test.ts, write.db.test.ts
packages/xlsx-report/src/read-sheet.ts   + readSheets
packages/core/src/index.ts               + export Argon2PasswordHasher
.dependency-cruiser.cjs                  + luật tools/*
docs/runbooks/chep-du-lieu-sheet.md, docs/adr/0015-tools-doc-xlsx-report.md, docs/architecture.md
```

---

### Task 1: Đọc xlsx theo tên tab

**Files:**
- Modify: `packages/xlsx-report/src/read-sheet.ts`
- Test: `packages/xlsx-report/src/read-sheet.test.ts`

**Interfaces:**
- Produces: `readSheets(bytes: Uint8Array): Record<string, string[][]>` — mọi sheet của workbook, khóa là tên tab (đã giải mã XML), giá trị là ma trận như `readFirstSheet` (dòng 1 = index 0, ô thiếu = `''`). `readFirstSheet` giữ nguyên hành vi, dùng chung phần giải nén/giải mã ô.

- [ ] **Step 1: Viết test fail** — trong `read-sheet.test.ts`, dựng xlsx 2 sheet bằng `zipSync` của `fflate` (theo cách các test hiện có dựng file), tên tab `USER` và `KPI & Co` (có `&amp;` trong `workbook.xml`):
  - `readSheets(bytes)` có đúng hai khóa `['USER', 'KPI & Co']`.
  - `readSheets(bytes)['KPI & Co']` bằng ma trận của sheet thứ hai (gồm ô shared string và ô số).
  - `readFirstSheet(bytes)` vẫn bằng ma trận sheet `USER`.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/xlsx-report test -- read-sheet` → FAIL (`readSheets` không có).
- [ ] **Step 3: Cài đặt** — tách phần đọc một sheet XML thành hàm nội bộ `parseSheet(xml, shared, pads): string[][]`; `readSheets` duyệt mọi `<sheet name r:id>` trong `workbook.xml`, giải `Target` qua rels như `readFirstSheet`. Giữ giới hạn 50 MB mỗi mục.
- [ ] **Step 4: Chạy lại** → PASS; `pnpm --filter @ts24-htkh/xlsx-report test` toàn bộ PASS.
- [ ] **Step 5: Commit** `feat(xlsx-report): đọc mọi sheet theo tên tab`

---

### Task 2: Khung công cụ, luật phụ thuộc và hàm đọc ô

**Files:**
- Create: `tools/sheets-migration/{package.json,tsconfig.json,eslint.config.js,vitest.config.ts,vitest.db.config.ts}`, `src/server-only.stub.ts`, `src/model.ts`, `src/cells.ts`, `src/cells.test.ts`
- Modify: `.dependency-cruiser.cjs`, test luật depcruise trong `tests/` (theo file test luật hiện có), `pnpm-lock.yaml`

**Interfaces:**
- `package.json`: tên `@ts24-htkh/sheets-migration`, giống `tools/set-password/package.json`; `dependencies`: `@ts24-htkh/core`, `@ts24-htkh/db`, `@ts24-htkh/shared`, `@ts24-htkh/xlsx-report` (`workspace:*`), `tsx`; script `start` = `tsx --env-file-if-exists=../../apps/web/.env.local --conditions=react-server src/main.ts`, `test` (`vitest run`, bỏ `*.db.test.ts`), `test:db` (`vitest run --config vitest.db.config.ts`, chỉ `src/**/*.db.test.ts`, `fileParallelism: false`, alias `server-only`), `lint`, `typecheck`.
- `model.ts` produces:
  ```ts
  export const TAB = { USER: 'USER', KPI: 'KPI', RATES: 'DON_GIA', LOG: 'NHAT_KY', HOLIDAYS: 'NGAY_NGHI', WEEKLY: 'BAO_CAO_TUAN', TS24: 'TICKET_TS24' } as const;
  export const HEADERS: Record<keyof typeof TAB, readonly string[]>; // chép nguyên văn từ HTKH-KPI/app/src/Config.js: USER_HEADERS, DATA_HEADERS, RATE_HEADERS (= 'Áp dụng từ ngày' + KENH + 'Người đổi','Thời điểm đổi'), LOG_HEADERS, HOLIDAY_HEADERS, WEEKLY_HEADERS, TS24_TICKET_HEADERS
  export interface Reject { tab: string; row: number; reason: string } // row = số dòng trên Sheet (1-based)
  export type Role = 'head' | 'manager' | 'staff';
  export interface UserIn { email: string; fullName: string; role: Role; teamName: string | null; status: 'active' | 'locked'; password: string | null; failedLoginCount: number; placeholder: boolean }
  export interface KpiIn { rowId: string; email: string; fullName: string; teamName: string | null; ticket: string; kenh: Kenh; phanLoai: PhanLoai; noiDung: string; createdAt: string /* ISO UTC */ }
  export interface RateIn { effectiveFrom: IsoDate; kenh: Kenh; amount: number; byEmail: string | null }
  export interface HolidayIn { day: IsoDate; name: string; byEmail: string; createdAt: string }
  export interface NoteIn { reportType: ReportType; periodStart: IsoDate; teamName: string | null; fields: Record<string, string>; byEmail: string; byName: string; updatedAt: string; sheetFieldCount: number }
  export interface TicketIn { email: string; odooId: number; name: string; mst: string; kenh: 'C' | 'PI'; title: string; noiDung: string; kind: 'image' | 'email'; status: 'created' | 'closed'; createdAt: string; closedAt: string | null }
  export interface AuditIn { actorEmail: string; action: string; targetEmail: string | null; detail: Record<string, unknown>; createdAt: string }
  export interface Model { users: UserIn[]; kpi: KpiIn[]; rates: RateIn[]; holidays: HolidayIn[]; notes: NoteIn[]; tickets: TicketIn[]; audit: AuditIn[]; rejects: Reject[]; sheetRows: Record<string, number> }
  ```
- `cells.ts` produces:
  - `normEmail(s: string): string` — `trim().toLowerCase()`.
  - `unquote(s: string): string` — bỏ một `'` đầu nếu theo sau là `= + - @` (như `Weekly.js`).
  - `parseVnTimestamp(s: string): string | null` — `^(\d{1,2})/(\d{1,2})/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$` hiểu theo giờ VN (UTC+7, không DST) → ISO UTC; ngày/giờ không hợp lệ (vd 31/02) → null.
  - `parseSheetDate(s: string): IsoDate | null` — nhận `yyyy-MM-dd`, `d/M/yyyy`, hoặc số serial Excel (chuỗi số nguyên) → IsoDate.
  - `checkHeader(tab: string, row: string[], expected: readonly string[]): void` — so `expected.length` ô đầu (đã trim); sai thì `throw new Error(\`Tab ${tab}: dòng tiêu đề không đúng mẫu hệ thống cũ\`)`.
  - `dataRows(matrix: string[][]): { row: number; cells: string[] }[]` — bỏ dòng tiêu đề và dòng trống hoàn toàn; `row` là số dòng Sheet.
- `.dependency-cruiser.cjs`: luật mới `tools-chi-import-cho-phep` — `from: '^tools/'`, `to: '^packages/(?!(core|db|shared|xlsx-report)/)'` (severity error).

- [ ] **Step 1: Viết test fail** `cells.test.ts`:
  - `parseVnTimestamp('15/12/2026 23:59:59')` = `'2026-12-15T16:59:59.000Z'`; `parseVnTimestamp('16/12/2026 0:00:01')` = `'2026-12-15T17:00:01.000Z'`; `parseVnTimestamp('1/2/2026 9:05:00')` = `'2026-02-01T02:05:00.000Z'`; `parseVnTimestamp('31/02/2026 1:00:00')` = null; `parseVnTimestamp('abc')` = null.
  - `parseSheetDate('2026-09-02')`, `parseSheetDate('2/9/2026')`, `parseSheetDate('46267')` đều = `'2026-09-02'`; `parseSheetDate('x')` = null.
  - `unquote("'=SUM(1)")` = `'=SUM(1)'`; `unquote("'abc")` = `"'abc"`.
  - `normEmail(' A@Example.COM ')` = `'a@example.com'`.
  - `checkHeader('KPI', ['Timestamp','sai'], HEADERS.KPI)` ném lỗi có chữ `Tab KPI`.
  - `dataRows([['h'], ['a'], ['', ''], ['b']])` = `[{row:2,cells:['a']},{row:4,cells:['b']}]`.
- Test luật depcruise (thêm vào file test luật hiện có trong `tests/`): file trong `tools/` import `@ts24-htkh/platform` bị luật mới chặn; import `@ts24-htkh/xlsx-report` được phép.
- [ ] **Step 2: Chạy** `pnpm install` rồi `pnpm --filter @ts24-htkh/sheets-migration test` → FAIL (hàm chưa có); test luật depcruise FAIL.
- [ ] **Step 3: Cài đặt** `cells.ts`, `model.ts`, luật depcruise.
- [ ] **Step 4: Chạy** test công cụ, test root (`pnpm test:root`) và `pnpm depcruise` → PASS/sạch.
- [ ] **Step 5: Commit** `feat(sheets-migration): khung công cụ và hàm đọc ô` (kèm `pnpm-lock.yaml`)

---

### Task 3: Tài khoản (`USER`) và tài khoản giữ chỗ

**Files:**
- Create: `tools/sheets-migration/src/users.ts`, `users.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `dataRows`, `normEmail`, `checkHeader`, `HEADERS.USER`, `UserIn`, `Reject`.
- Produces:
  - `mapUsers(matrix: string[][]): { users: UserIn[]; rejects: Reject[] }` — cột theo `USER_HEADERS`: `Chức vụ` `Trưởng phòng|Quản lý|Nhân Viên` → `head|manager|staff`; `Team` trống → null (bắt buộc null với head, bắt buộc có với người khác); `Trạng thái` `Hoạt động|Khóa` → `active|locked`; `Mật khẩu` trống → null; `Đăng nhập sai` → số nguyên ≥ 0 (trống = 0). Từ chối: vai trò lạ, trạng thái lạ, email rỗng/trùng, head có team, người khác không team, số head ≠ 1 (một reject `row: 1` cho cả tab).
  - `addPlaceholders(users: UserIn[], seen: { email: string; fullName: string; teamName: string | null; at: string }[], firstTeam: string): UserIn[]` — trả thêm các tài khoản cho email trong `seen` chưa có trong `users`: `role 'staff'`, `status 'locked'`, `password null`, `placeholder true`; họ tên và team lấy từ mục `seen` có `at` lớn nhất của email đó; team null → `firstTeam`.
  - `packages/core/src/index.ts` thêm `export { Argon2PasswordHasher, type PasswordHasher } from './modules/auth/password-hasher';`

- [ ] **Step 1: Viết test fail** `users.test.ts` (fixture `@example.com`):
  - 3 dòng hợp lệ (1 head team trống, 1 manager, 1 staff `Khóa`, email `' B@Example.com '`) → 3 users, email chuẩn hóa, role/status đúng, 0 reject.
  - Dòng `Chức vụ = 'Giám đốc'` → reject có `row` đúng và lý do chứa `Chức vụ`.
  - Hai head → reject `row: 1`.
  - `addPlaceholders([], [{email:'x@example.com', fullName:'Cũ', teamName:null, at:'2026-01-01T00:00:00.000Z'}, {email:'x@example.com', fullName:'Mới', teamName:'Team B', at:'2026-02-01T00:00:00.000Z'}], 'Team A')` → một user `fullName 'Mới'`, `teamName 'Team B'`, `locked`, `placeholder true`.
  - Email đã có trong `users` (khác hoa thường) không sinh giữ chỗ.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt** `users.ts`; thêm export ở `core`.
- [ ] **Step 4: Chạy** test công cụ và `pnpm --filter @ts24-htkh/core typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): đổi tab USER và tài khoản giữ chỗ`

---

### Task 4: Báo cáo KPI (`KPI`)

**Files:**
- Create: `tools/sheets-migration/src/kpi.ts`, `kpi.test.ts`

**Interfaces:**
- Consumes: `parseVnTimestamp`, `normEmail`, `checkKpiRow` (`@ts24-htkh/shared`, `schemas/kpi.ts`), `KpiIn`.
- Produces: `mapKpi(matrix: string[][]): { kpi: KpiIn[]; rejects: Reject[] }` — cột theo `DATA_HEADERS`; `createdAt` từ `Timestamp`; `fullName`, `teamName` lấy từ chính dòng (lúc gửi), team trống → null; kiểm `ticket/kenh/phanLoai/noiDung/rowId` bằng `checkKpiRow` (lý do lấy từ thông báo lỗi của nó); Row ID trùng trong tab → reject dòng sau; email rỗng hoặc timestamp không đọc được → reject.

- [ ] **Step 1: Viết test fail** `kpi.test.ts`:
  - Dòng hợp lệ `['16/12/2026 0:00:01',' A@Example.com','Nguyễn A','TICKET/123','Team A','Chat Hoàn Thành','Hỗ trợ sử dụng','Nội dung','abcdefgh-1']` → `{ email:'a@example.com', createdAt:'2026-12-15T17:00:01.000Z', ticket:'TICKET/123', teamName:'Team A', rowId:'abcdefgh-1' }`.
  - Ticket `'123'` → reject lý do có `Ticket`. Kênh lạ → reject. Nội dung rỗng → reject. Timestamp `'abc'` → reject.
  - Hai dòng cùng Row ID → 1 kpi, 1 reject (dòng sau).
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt** `kpi.ts`.
- [ ] **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): đổi tab KPI`

---

### Task 5: Đơn giá, ngày nghỉ, ghi chú báo cáo

**Files:**
- Create: `tools/sheets-migration/src/misc.ts`, `misc.test.ts`, `notes.ts`, `notes.test.ts`

**Interfaces:**
- Consumes: `parseSheetDate`, `parseVnTimestamp`, `unquote`, `KENH`, `DEFAULT_KPI_RATES`, `REPORT_FIELDS`, `reportFieldsFor`, `DEPT_SCOPE`, `reportPeriods` (`@ts24-htkh/shared`).
- Produces:
  - `mapRates(matrix: string[][] | undefined): { rates: RateIn[]; rejects: Reject[] }` — không có tab hoặc tab rỗng → 11 dòng `2000-01-01` theo `DEFAULT_KPI_RATES`, `byEmail null`. Có tab: luôn có 11 dòng mặc định `2000-01-01`, cộng mỗi dòng × 11 kênh (`effectiveFrom` = `Áp dụng từ ngày`, `amount` số nguyên 0–1.000.000, `byEmail` = `Người đổi`); ngày trùng hoặc số lạ → reject.
  - `mapHolidays(matrix: string[][] | undefined): { holidays: HolidayIn[]; rejects: Reject[] }` — `day` = `parseSheetDate(Ngày)`, `name` 1–100 ký tự, `byEmail` = `Người thêm`, `createdAt` = `Thời điểm`; ngày trùng → reject.
  - `mapReportNotes(matrix: string[][] | undefined, today: IsoDate): { notes: NoteIn[]; rejects: Reject[] }` — `Phạm vi` = `'Cả phòng'` → `teamName null` (scope `DEPT_SCOPE`), khác → tên team; loại báo cáo = loại có `key` trong `REPORT_FIELDS` (key duy nhất trên 3 loại); khóa phải thuộc đúng phần (`summary` cho Cả phòng, `team` cho team) → không thì reject; `periodStart = reportPeriods(type, today)[1].start` (kỳ màn hình Báo cáo mở mặc định — `ReportsScreen.tsx` dùng `[1]`); gom theo (loại, team) thành một `NoteIn`, `fields[key] = unquote(Nội dung)`; `byName/byEmail/updatedAt` lấy từ dòng có `Thời điểm` mới nhất của nhóm (`Người sửa` của bản cũ là họ tên hoặc email: nếu chứa `@` thì là email, không thì là họ tên và `byEmail` = `''` để Task 7 tra theo họ tên — xem code `Weekly.js` để chốt, ghi lại cách chọn trong code); `sheetFieldCount` = số dòng Sheet của nhóm.

- [ ] **Step 1: Viết test fail** `misc.test.ts`, `notes.test.ts`:
  - `mapRates(undefined).rates` có 11 dòng, `effectiveFrom '2000-01-01'`, `amount` của `'Chăm sóc KH'` = 5000.
  - `mapHolidays` với `[['Ngày','Tên ngày nghỉ','Người thêm','Thời điểm'],['2026-09-02','Quốc khánh','a@example.com','01/09/2026 8:00:00']]` → 1 holiday đúng ngày; dòng thứ hai cùng ngày → reject.
  - `mapReportNotes(rows, '2026-12-16')`: hai dòng `Cả phòng`/`sla`, `Cả phòng`/`mttr` → một note WR, `teamName null`, `periodStart = reportPeriods('WR','2026-12-16')[1].start`, `fields` có 2 khóa, `sheetFieldCount 2`; dòng `Team A`/`mrQuyTrinh` → note MR `teamName 'Team A'`; dòng `Cả phòng` với khóa thuộc phần team → reject; khóa lạ → reject; nội dung `"'=x"` → `"=x"`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt** `misc.ts`, `notes.ts`.
- [ ] **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): đổi đơn giá, ngày nghỉ, ghi chú báo cáo`

---

### Task 6: Ticket TS24 và nhật ký

**Files:**
- Create: `tools/sheets-migration/src/tickets.ts`, `tickets.test.ts`, `audit.ts`, `audit.test.ts`

**Interfaces:**
- Produces:
  - `mapTickets(matrix: string[][] | undefined): { tickets: TicketIn[]; rejects: Reject[] }` — cột theo `TS24_TICKET_HEADERS` (dòng đời đầu chỉ 13 cột: `Loại`, `Số dòng nháp` trống); `odooId` số nguyên dương, trùng → reject; `status`: `Đã tạo` → `created`, `Đã đóng` → `closed`, khác → reject; `kind`: `Email` → `email`, `Ticket` hoặc trống → `image`, khác → reject; `kenh`: `Kênh dòng 1` bắt đầu bằng `PI` → `PI`, còn lại → `C`; `closedAt` từ `Thời điểm đóng` (trống → null); `mst = extractMst(title)`.
  - `extractMst(title: string): string` — số MST đầu tiên trong tiêu đề theo `/\b\d{10}(?:-\d{3})?\b/`, không có → `''`.
  - `mapAudit(matrix: string[][] | undefined): { audit: AuditIn[]; rejects: Reject[] }` — bảng đổi thao tác (nguồn chuỗi: `HTKH-KPI/app/src/Accounts.js`, `Holidays.js`, `Ts24.js`):
    | Bản cũ | `action` |
    |---|---|
    | `Thêm tài khoản` | `account.create` |
    | `Sửa tài khoản` | `account.update` |
    | `Đặt mật khẩu` | `account.set_password` |
    | `Xóa tài khoản` | `account.delete` |
    | `Tự sửa họ tên` | `profile.update` |
    | `Thêm ngày nghỉ` | `holiday.add` |
    | `Xóa ngày nghỉ` (nếu có trong `Holidays.js`) | `holiday.remove` |
    | `Gửi mail TS24` | `ts24.mail_send` |
    | khác (gồm `Tạo ticket TS24`, `Đóng ticket TS24`, `Tự đổi mật khẩu…`, `Gửi mail TS24 — không rõ kết quả`) | `legacy` |
    Mọi dòng: `detail = { thaoTac, taiKhoan, chiTiet }` nguyên văn (đã `unquote`); `targetEmail` = `normEmail(Tài khoản)` nếu chứa `@`, không thì null; `actorEmail` rỗng hoặc `Thời điểm` không đọc được → reject.

- [ ] **Step 1: Viết test fail**:
  - Ticket 13 cột `[ts,'a@example.com','A','101','TICKET/9','KH 0101234567-001','nd','Team A','PI Nhận thông tin','', 'Hỗ trợ sử dụng','Đã đóng','16/12/2026 9:00:00']` → `kind 'image'`, `kenh 'PI'`, `status 'closed'`, `closedAt` ISO, `mst '0101234567-001'`.
  - Ticket `Loại 'Email'`, kênh dòng 1 trống → `kind 'email'`, `kenh 'C'`. `Trạng thái 'Lạ'` → reject. `odooId` trùng → reject.
  - Audit `Xóa tài khoản` → `account.delete`, `targetEmail` chuẩn hóa; `Tạo ticket TS24` với Tài khoản `TICKET/9` → `legacy`, `targetEmail null`, `detail.thaoTac 'Tạo ticket TS24'`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt**.
- [ ] **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): đổi ticket TS24 và nhật ký`

---

### Task 7: Dựng Model và số liệu đối chiếu phía Sheet

**Files:**
- Create: `tools/sheets-migration/src/build.ts`, `build.test.ts`, `reconcile.ts`, `reconcile.test.ts`

**Interfaces:**
- Consumes: mọi `map*` ở Task 3–6, `addPlaceholders`, `checkHeader`, `monthPeriod`/`weekPeriod`, `toVnDate`, `DEFAULT_KPI_RATES`.
- Produces:
  - `buildModel(sheets: Record<string, string[][]>, today: IsoDate, firstTeam: string): Model` — thiếu tab `USER` hoặc `KPI` → `throw new Error('Thiếu tab USER/KPI')`; kiểm tiêu đề mọi tab có mặt (bỏ qua `LICH_LAM_VIEC` và tab lạ); gọi các `map*`; gom `seen` từ email của KPI (kèm họ tên, team, `createdAt`) và email của các tab khác (họ tên nếu có, team null) để `addPlaceholders`; email không có trong users nào sau bước này là bất khả (mọi email đều có tài khoản). Ghi chú báo cáo có `byEmail ''` → tra họ tên trong users, không thấy → reject. `sheetRows[tab]` = số dòng dữ liệu của tab (0 nếu thiếu).
  - `interface Figures { counts: Record<string, number>; kpiTotals: Record<string, number> }` — `counts` khóa: `app_user`, `app_user:head|manager|staff`, `app_user:locked`, `kpi_report`, `kpi_rate`, `holiday`, `report_note_fields`, `ts24_ticket`, `audit_log`. `kpiTotals` khóa `${email}|M|${periodStart}` và `${email}|W|${periodStart}` → tổng tiền.
  - `sheetFigures(model: Model): Figures` — tính từ Model; tiền = đơn giá hiệu lực tại ngày VN của `createdAt` (`RateIn` có `effectiveFrom` lớn nhất ≤ ngày); kỳ tháng = `monthPeriod(ngày).start`, tuần = `weekPeriod(ngày).start`.
  - `diffFigures(sheet: Figures, db: Figures): { key: string; sheet: number; db: number }[]` — mọi khóa có ở một trong hai mà giá trị khác (thiếu = 0); rỗng = đạt.

- [ ] **Step 1: Viết test fail**:
  - `buildModel` với fixture đủ tab: KPI của `old@example.com` (không có trong USER) → users có thêm giữ chỗ; `sheetRows.KPI` đúng; thiếu tab KPI → ném lỗi.
  - `sheetFigures`: hai dòng KPI `Chăm sóc KH` của cùng người lúc `15/12/2026 23:59:59` và `16/12/2026 0:00:01` → `kpiTotals['a@example.com|M|2026-11-16'] = 5000` và `['a@example.com|M|2026-12-16'] = 5000`.
  - `diffFigures({counts:{a:1},kpiTotals:{}}, {counts:{a:1,b:2},kpiTotals:{}})` = `[{key:'b',sheet:0,db:2}]`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt**.
- [ ] **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): dựng Model và số liệu đối chiếu`

---

### Task 8: Ghi vào DB trong một transaction

**Files:**
- Create: `tools/sheets-migration/src/guard.ts`, `guard.test.ts`, `write.ts` (tách `write-insert.ts` nếu > 200 dòng), `write.db.test.ts`
- Modify: `.github/workflows/ci.yml` (thêm `pnpm --filter @ts24-htkh/sheets-migration test:db` ngay sau bước `pnpm --filter @ts24-htkh/db test:db`)

**Interfaces:**
- Consumes: `Model`, `Figures`, `diffFigures`, `sheetFigures`, `PasswordHasher` (`@ts24-htkh/core`), `Sql`/`createSql` (`@ts24-htkh/db`).
- Produces:
  - `assertAllowedHost(url: string): string` — trả `host:port`; host không phải `localhost`, `127.0.0.1`, hoặc không chứa `uakaccibucgboyhbzyzt` → `throw new Error('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy')`; cổng `6543` → ném lỗi `'Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct'`.
  - `KNOWN_TABLES = ['app_user','user_session','audit_log','kpi_report','kpi_rate','report_note','work_schedule','holiday','ts24_session','ts24_template','ts24_ticket'] as const`
  - `runMigration(sql: Sql, model: Model, hasher: PasswordHasher): Promise<{ ok: boolean; diff: { key: string; sheet: number; db: number }[] }>` — `model.rejects.length > 0` → ném lỗi, không kết nối. Băm mật khẩu **trước** khi mở transaction. Trong `sql.begin`:
    1. Đọc `pg_tables` schema `public`; bảng ngoài `KNOWN_TABLES ∪ {'team'}` → ném lỗi nêu tên bảng.
    2. `TRUNCATE` các bảng `KNOWN_TABLES` `RESTART IDENTITY CASCADE`.
    3. Đọc `team (id, name, sort_order)`; tên team trong Model không có → ném lỗi.
    4. Chèn `app_user` (trả `id, email` → map); `ALTER TABLE public.kpi_rate DISABLE TRIGGER kpi_rate_guard` → chèn `kpi_rate` → `ENABLE TRIGGER kpi_rate_guard`; chèn `holiday`, `report_note`, `kpi_report`, `ts24_ticket`, `audit_log` theo lô 1.000 dòng (`sql(rows, …cols)` của `postgres`), giữ nguyên `created_at`/`updated_at` từ Model.
    5. Tính `Figures` phía DB bằng SQL: đếm các bảng; `report_note_fields` = tổng `jsonb_object_keys(fields)`; `kpiTotals` từ view `kpi_report_priced` join `app_user` lấy email, kỳ tháng/tuần tính trong TS bằng `monthPeriod`/`weekPeriod` trên `report_date` (gom trong TS, không viết lại luật kỳ bằng SQL).
    6. `diff = diffFigures(sheetFigures(model), dbFigures)`; diff khác rỗng → ném lỗi riêng `ReconcileError` mang `diff` để rollback; ngoài transaction bắt `ReconcileError` → trả `{ ok: false, diff }`. Đạt → `{ ok: true, diff: [] }`.

- [ ] **Step 1: Viết test fail** `guard.test.ts`: `postgresql://postgres:x@127.0.0.1:54322/postgres` → `'127.0.0.1:54322'`; host `db.example.com` → ném; staging host cổng `6543` → ném lỗi pooler; staging host cổng `5432` → trả.
- [ ] **Step 2: Viết test DB fail** `write.db.test.ts` (dùng `postgresql://postgres:postgres@127.0.0.1:54322/postgres`, cần `pnpm supabase start`; hasher giả `{ hash: async (p) => 'h:' + p, verify: async () => false }`; mỗi test tự dọn bằng chính `runMigration`):
  - `runMigration` với Model fixture (2 user, 3 KPI, 1 holiday, 1 note, 1 ticket, 2 audit) → `ok true`; số dòng mỗi bảng đúng; `kpi_rate` 11 dòng; `user_session` rỗng.
  - Chạy lần hai cùng Model → `ok true`, số dòng không đổi (Review Focus 2).
  - Model có một dòng KPI `noiDung` 1.001 ký tự lách qua map (dựng Model tay) → `runMigration` ném lỗi; dữ liệu của lần chạy trước còn nguyên; `select tgenabled from pg_trigger where tgname='kpi_rate_guard'` = `'O'` (Review Focus 3).
  - Model có `rejects` khác rỗng → ném lỗi, DB không đổi.
  - Sau khi chạy: `insert into kpi_rate (effective_from,kenh,amount) values ('2001-01-01','Chăm sóc KH',1)` bằng role chủ vẫn bị trigger chặn.
- [ ] **Step 3: Chạy** `pnpm --filter @ts24-htkh/sheets-migration test` và `test:db` → FAIL.
- [ ] **Step 4: Cài đặt** `guard.ts`, `write.ts`.
- [ ] **Step 5: Chạy lại** cả hai → PASS. Chạy `pnpm --filter @ts24-htkh/db test:db` và `pnpm check:rls` sau đó → vẫn PASS (test công cụ không phá dữ liệu test của db; nếu có, chạy `pnpm supabase db reset` trước bộ test db và ghi chú trong README).
- [ ] **Step 6: Commit** `feat(sheets-migration): ghi DB trong một transaction và đối chiếu`

---

### Task 9: Lệnh `start` và báo cáo

**Files:**
- Create: `tools/sheets-migration/src/main.ts`, `main.test.ts`

**Interfaces:**
- Consumes: `readSheets`, `buildModel`, `sheetFigures`, `assertAllowedHost`, `runMigration`, `Argon2PasswordHasher`, `createSql`, `toVnDate`.
- Produces:
  ```ts
  export interface Io {
    readFile(path: string): Uint8Array;
    env(name: string): string | undefined;
    print(line: string): void;
    today(): IsoDate;
    migrate(url: string, model: Model): Promise<{ ok: boolean; diff: { key: string; sheet: number; db: number }[] }>;
  }
  export async function run(args: string[], io: Io): Promise<number>;
  ```
  - Cú pháp: `start <file.xlsx> [--dry-run]`; sai → in `Cách dùng: pnpm --filter @ts24-htkh/sheets-migration start <file.xlsx> [--dry-run]`, trả 1.
  - Luôn in: số dòng đọc từng tab (`sheetRows`), số dòng sẽ ghi từng bảng (`sheetFigures(model).counts`), số tài khoản giữ chỗ, danh sách reject dạng `TAB dòng N: lý do`.
  - Reject khác rỗng → in `Có dòng bị từ chối: không ghi gì.` trả 1.
  - `--dry-run` → in `Chạy thử: không ghi gì.` trả 0, không đọc `MIGRATION_DATABASE_URL`.
  - Chạy thật: thiếu `MIGRATION_DATABASE_URL` → in hướng dẫn, trả 1; in `Cơ sở dữ liệu: <host:port>` (từ `assertAllowedHost`); `migrate`; `ok` → in `Đối chiếu lệch 0: đã chép xong.` trả 0; không → in bảng `mục | Sheet | DB` (khóa `kpiTotals` thay email bằng số thứ tự người `#n` để không in email) và `Đối chiếu lệch: đã hoàn tác, DB giữ nguyên.` trả 1.
  - Entry (cuối file, chỉ khi chạy trực tiếp): `process.exitCode = await run(process.argv.slice(2), nodeIo)`, `nodeIo.migrate` dùng `createSql(url)` + `runMigration(sql, model, new Argon2PasswordHasher())` rồi `sql.end()`.

- [ ] **Step 1: Viết test fail** `main.test.ts` với `Io` giả (fixture xlsx dựng bằng `zipSync`, hoặc giả `readFile` trả bytes dựng trong test):
  - Không tham số → 1, in `Cách dùng`.
  - `--dry-run` → 0, `migrate` không được gọi, đầu ra không chứa chuỗi `@example.com` hay mật khẩu fixture.
  - Có reject → 1, `migrate` không được gọi.
  - Chạy thật, `env` trả URL `db.example.com` → 1 (từ chối host), `migrate` không được gọi.
  - `migrate` trả `{ ok:false, diff:[{key:'a@example.com|M|2026-11-16',sheet:5000,db:0}] }` → 1, đầu ra không chứa `a@example.com`, có `#1`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt** `main.ts`.
- [ ] **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `feat(sheets-migration): lệnh start, chạy thử và báo cáo`

---

### Task 10: Tài liệu, chạy thử trên file thật, kiểm toàn repo

**Files:**
- Create: `docs/runbooks/chep-du-lieu-sheet.md`, `docs/adr/0015-tools-doc-xlsx-report.md` (số ADR kế tiếp; kiểm `docs/adr/` trước)
- Modify: `tools/sheets-migration/README.md`, `docs/architecture.md`, `.env.example` (thêm dòng `MIGRATION_DATABASE_URL=`), spec Mốc 15 (trạng thái "đã làm")

- [ ] **Step 1: Viết tài liệu**
  - Runbook: tải Sheet (Tệp → Tải xuống → .xlsx, lưu ngoài repo); đặt `MIGRATION_DATABASE_URL` trong `apps/web/.env.local` (lấy chuỗi role `postgres` cổng session 5432 ở Supabase → Connect; không commit); chạy `--dry-run`, đọc báo cáo; chạy thật (xóa không hoàn tác: chỉ khi được duyệt); sau đó xóa sạch bucket `avatars` trên Supabase, báo mọi người đăng nhập lại và tự thiết lập Template/phiên TS24, Trưởng phòng tạo lại lịch; kiểm một tài khoản đăng nhập bằng mật khẩu cũ và số KPI tháng hiện tại khớp hệ thống cũ.
  - ADR: tools được import `xlsx-report` (để đọc file Sheet tải về), luật depcruise mới cho `tools/*`.
  - `architecture.md`: bỏ nhãn "(chưa dựng)" của `sheets-migration`, mô tả ngắn (đọc .xlsx, `MIGRATION_DATABASE_URL`, runbook); mục 2 đổi `tools/* ──► core, db, shared, xlsx-report`.
  - README công cụ: lệnh, biến môi trường, link runbook.
- [ ] **Step 2: Chạy thử trên file thật (không ghi)**
  Run: `pnpm --filter @ts24-htkh/sheets-migration start "D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx" --dry-run`
  Expected: mã thoát 0; `KPI` 28.069 dòng, `USER` 21, `TICKET_TS24` 15.229, `NHAT_KY` 31.898, `BAO_CAO_TUAN` 95, `NGAY_NGHI` 1; 0 reject; không có email/họ tên trong đầu ra. Có reject → báo người dùng danh sách (tab, dòng, lý do), không tự sửa file.
- [ ] **Step 3: Kiểm toàn repo**
  Run: `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm --filter @ts24-htkh/db test:db`, `pnpm --filter @ts24-htkh/sheets-migration test:db`, `pnpm check:rls`
  Expected: tất cả đạt, đầu ra sạch.
- [ ] **Step 4: Commit** `docs(sheets-migration): runbook, ADR và kiến trúc cho chép dữ liệu Sheet`

Sau Task 10: review cả nhánh so với `main` bằng subagent reviewer, sửa lỗi Critical/Important theo TDD, rồi dừng chờ người dùng quyết chạy thật lên staging.
