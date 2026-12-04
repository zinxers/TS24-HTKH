# Kế hoạch lịch làm việc năm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trưởng phòng tải file Excel "Đăng ký lịch làm việc năm {Y}" từ trang `/schedule`, mục II điền sẵn từ luật cao điểm, ngày lễ và luật OFF chiều.

**Architecture:** Hàm thuần `yearPlanRows` trong `shared` (dùng lại `isSpecial`, `allowedDays` của `pm-assign.ts`) → `xlsx-report` dựng sheet bằng `SheetBuilder` trên mẫu `templates/ke-hoach-nam.xlsx` → `ScheduleService.yearPlanFile` (policy `schedule.edit`) → route `GET /api/v1/schedules/year-plan/[year]` → hộp thoại chọn năm ở `features/schedule`. Không migration.

**Tech Stack:** TypeScript strict, zod, fflate, vitest, Next.js route handlers, React.

**Spec:** `docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md`

## Global Constraints

- Nhánh `feat/ke-hoach-nam` từ `main` sạch. Mỗi task một commit, Conventional Commits, scope là package.
- Chỉ Trưởng phòng: `SchedulePolicy.assert(actor, 'schedule.edit')`, thông báo `Chỉ Trưởng phòng được sửa lịch`. Không thêm action quyền mới.
- Không lưu DB, không `audit_log`, không `ConfirmDialog` (chỉ tải file).
- Tên file `Ke-hoach-lich-lam-viec-{Y}.xlsx`; tên sheet `Kế hoạch Lịch làm việc {Y}`.
- Câu chữ cột A–F, mục I, III, dòng ký, dòng lưu ý: đúng nguyên văn spec mục 3 và mẫu gốc.
- Sau mỗi task: lint, typecheck, test của package bị đụng xanh; `pnpm depcruise` sạch.
- Thông báo, câu chữ tiếng Việt có dấu; xuống dòng LF.

## Review Focus

1. T6 là lễ đầu năm (01/01), T3–T5 thuộc năm trước → khoảng ngày ghi đủ hai năm (`29/12/2026–01/01/2027`). Test ở Task 2.
2. T6 vừa lễ vừa cao điểm → tính là lễ ở cả cột B và D. Test ở Task 2.
3. Đổi năm nhanh trong hộp thoại → số ngày lễ hiển thị là của năm đang chọn, phản hồi cũ đến muộn bị bỏ. Test ở Task 6.
4. Tải file lỗi (403/500) → lỗi hiện trong hộp thoại, hộp thoại không đóng; 401 → về đăng nhập như nút "Tải Excel" hiện có. Test ở Task 6.
5. Người không phải Trưởng phòng gọi thẳng URL → 403. Test ở Task 4 (service) và Task 5 (route).

---

### Task 1: Mẫu `ke-hoach-nam.xlsx`

**Files:**
- Create: `templates/ke-hoach-nam.xlsx`
- Modify: `packages/xlsx-report/src/templates.test.ts`
- Modify: `packages/core/src/modules/reports/template-store.ts` (thêm `'ke-hoach-nam'` vào `TemplateName`)
- Commit cùng: `docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md`, plan này

**Interfaces:**
- Produces: mẫu 1 sheet, `sheetData` rỗng, giữ `cols`, `pageSetup`, `styles.xml` (cellXfs 0–13 như bảng ở Task 3); `TemplateName` có `'ke-hoach-nam'`.

- [ ] **Step 1: Viết test fail** trong `templates.test.ts`, `describe('mẫu ke-hoach-nam')`, đọc `../../../templates/ke-hoach-nam.xlsx`:
```ts
it('1 sheet, không sharedStrings, không calcChain, không absPath, sheet trống để code dựng', () => {
  const wb = strFromU8(files['xl/workbook.xml']!);
  expect(wb).toContain('<sheet name="Kế hoạch Lịch làm việc 2027"');
  expect(wb).not.toContain('absPath');
  expect(files['xl/sharedStrings.xml']).toBeUndefined();
  expect(files['xl/calcChain.xml']).toBeUndefined();
  expect(strFromU8(files['xl/_rels/workbook.xml.rels']!)).not.toContain('sharedStrings');
  expect(strFromU8(files['[Content_Types].xml']!)).not.toContain('sharedStrings');
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
  expect(sheet).toContain('<sheetData/>');
  expect(sheet).toContain('<col min="3" max="5" width="34" customWidth="1"/>');
  expect(strFromU8(files['xl/styles.xml']!)).toMatch(/<cellXfs count="14"/);
});
```
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test templates` → FAIL (không có file).
- [ ] **Step 3: Tạo mẫu** từ `D:\Downloads\AI\TEMPLATES\TS24-HTKH\Lich\Ke_hoach_HTKH_2027_CEO_bo_tri_nhan_su.xlsx` (chỉ đọc file gốc) bằng script node tạm trong scratchpad dùng `fflate`: `<sheetData>…</sheetData>` → `<sheetData/>`; khối `<mergeCells …>…</mergeCells>` giữ lại (để `SheetBuilder.apply` thay); xóa `xl/sharedStrings.xml` cùng Relationship và Override; xóa khối `<mc:AlternateContent>` chứa `x15ac:absPath` trong `workbook.xml`. Thêm `'ke-hoach-nam'` vào `TemplateName`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5: Commit** `chore(xlsx-report): mẫu ke-hoach-nam.xlsx cho kế hoạch năm`

### Task 2: `yearPlanRows`, `yearPlanRange`, `yearSchema` (shared)

**Files:**
- Modify: `packages/shared/src/schedule/pm-assign.ts` (thêm `export` cho `isSpecial`, `allowedDays`; không export qua `index.ts`)
- Create: `packages/shared/src/schedule/year-plan.ts`, `packages/shared/src/schedule/year-plan.test.ts`
- Modify: `packages/shared/src/schedule/index.ts` (export `yearPlanRows`, `yearPlanRange`, `type YearPlanRow`)
- Modify: `packages/shared/src/schemas/schedule.ts` (`yearSchema`)

**Interfaces:**
- Produces:
  - `interface YearPlanRow { month: string; peak: string; offer: string; staff: string; lead: string; note: string }` (cột A–F)
  - `yearPlanRange(year: number): HolidayRange` = `{ from: scheduleDay-thứ-Hai của T6 đầu tiên scheduleWeeks('Y-01') (T6 − 4 ngày), to: T6 cuối scheduleWeeks('Y-12') + 1 ngày }`
  - `yearPlanRows(year: number, holidays: Holiday[]): YearPlanRow[]`
  - `yearSchema`: chuỗi `^\d{4}$` → số, chỉ 2026–2100, lỗi `Năm không hợp lệ`.

- [ ] **Step 1: Viết test fail** `year-plan.test.ts` (so chuỗi đầy đủ bằng `toEqual`/`toMatchObject`):
  - `yearPlanRange(2027)` → `{ from: '2026-12-28', to: '2028-01-01' }`.
  - `yearPlanRows(2027, [])`: `rows.map(r => r.month)` = `['01','02','02','03','03','04','05','05','06','07','08','08','09','10','11','11','12']`.
  - Dòng tháng 9 = `{ month: '09', peak: 'Không có', offer: 'Chiều thứ Sáu liền trước ngày trực thứ Bảy.', staff: '50% nhân sự trực sáng thứ Bảy.', lead: 'TP/PP luân phiên; ít nhất 02 Quản lý/buổi.', note: 'Theo quy định chung.' }`.
  - Dòng T2 thứ nhất = `{ month: '02', peak: 'Tuần 3: 19/02/2027 (Cao điểm thuế)', offer: 'Nghỉ luân phiên chiều 16, 17 hoặc 18/02 (04 giờ/người).', staff: 'Đủ nhân sự ngày cao điểm; 50% trực sáng thứ Bảy.', lead: 'TP/PP nghỉ bù không trùng nhau; ít nhất 02 Quản lý/buổi.', note: 'Đề xuất điều chỉnh.' }`.
  - Dòng T2 thứ hai: `peak: 'Tuần 4: 25–26/02/2027 (Cao điểm iBHXH/iXHD)'`, `offer: 'Nghỉ luân phiên chiều 23 hoặc 24/02 (04 giờ/người).'`.
  - Dòng T3 thứ nhất (nhánh trùng cao điểm): `peak: 'Tuần 3: 16–19/03/2027 (Quyết toán thuế)'`, `offer: 'Nghỉ luân phiên chiều 16, 17 hoặc 18/03 (04 giờ/người). Ngày nghỉ bù trùng cao điểm, bố trí đủ người.'`.
  - Lễ đầu năm qua năm: holidays `[{ day: '2027-01-01', name: 'Tết Dương lịch' }]` → 18 dòng; dòng đầu `{ month: '01', peak: 'Tuần 1: 29/12/2026–01/01/2027 (Nghỉ lễ: Tết Dương lịch)', offer: 'Nghỉ luân phiên chiều 29, 30 hoặc 31/12 (04 giờ/người). Ngày nghỉ bù trùng cao điểm, bố trí đủ người.', staff: '50% trực sáng thứ Bảy.', note: 'Đề xuất điều chỉnh.' }`.
  - Khoảng khác tháng cùng năm: holiday `2027-10-01 'Lễ thử'` → dòng T10 đầu `peak: 'Tuần 1: 28/09–01/10/2027 (Nghỉ lễ: Lễ thử)'`.
  - Một ngày nghỉ bù: holiday `2027-04-02 'Lễ thử'` → dòng T4 đầu `{ peak: 'Tuần 1: 02/04/2027 (Nghỉ lễ: Lễ thử)', offer: 'Nghỉ luân phiên chiều 01/04 (04 giờ/người).' }`.
  - T6 vừa lễ vừa cao điểm: holiday `2027-02-19 'Lễ thử'` → dòng T2 đầu `peak: 'Tuần 3: 19/02/2027 (Nghỉ lễ: Lễ thử)'`, `staff: '50% trực sáng thứ Bảy.'`.
  - T3–T5 đều lễ, T7 lễ: holidays `2027-02-09` … `2027-02-13` tên `'Tết Nguyên đán'` → dòng T2 đầu `{ peak: 'Tuần 2: 09–12/02/2027 (Nghỉ lễ: Tết Nguyên đán)', offer: 'Nghỉ lễ, không nghỉ bù chiều.', note: 'Đề xuất điều chỉnh. T7 13/02 trùng lễ.' }`.
  - Khớp lịch tháng: với `yearPlanRows(2027, [])`, mỗi dòng tuần đặc biệt có `offer` dựng lại được từ `allowedDays(friday, new Set())` (dựng chuỗi kỳ vọng bằng hàm định dạng ngày của test, không viết cứng).
  - `yearSchema.parse('2027')` = `2027`; `'2025'`, `'2101'`, `'20x7'` → lỗi `Năm không hợp lệ`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test year-plan` → FAIL.
- [ ] **Step 3: Cài đặt** `year-plan.ts` (không dùng `Date`; dùng `scheduleWeeks`, `scheduleDay`, `addDays`, `parts`, `peakLabel`, `isPeak`):
  - Với `m` = 1…12, `weeks = scheduleWeeks('Y-MM')`; mỗi `friday` ở chỉ số `i` mà `isSpecial(friday, hol)` → một dòng, `Tuần {i+1}`; tháng không có dòng nào → dòng quy định chung.
  - `{khoảng}`: đi lùi từ T6 qua T5, T4, T3 khi ngày là cao điểm hoặc lễ. Một ngày `dd/mm/yyyy`; cùng tháng `dd–dd/mm/yyyy`; khác tháng cùng năm `dd/mm–dd/mm/yyyy`; khác năm `dd/mm/yyyy–dd/mm/yyyy`. Gạch nối là `–` (U+2013).
  - `{lý do}`: T6 trong `hol` → `Nghỉ lễ: {name}`, không thì `peakLabel(T6)`.
  - `offer`: ngày = `allowedDays(friday, hol)`; nối `a, b hoặc c` / `a hoặc b` / `a`; cùng tháng: `dd` từng ngày, `/mm` sau ngày cuối; khác tháng: `dd/mm` từng ngày. Có ngày nào `isPeak` → thêm ` Ngày nghỉ bù trùng cao điểm, bố trí đủ người.` Rỗng → `Nghỉ lễ, không nghỉ bù chiều.`
  - `staff`: T6 trong `hol` → `50% trực sáng thứ Bảy.`; không → `Đủ nhân sự ngày cao điểm; 50% trực sáng thứ Bảy.`
  - `note`: `Đề xuất điều chỉnh.` + ` T7 dd/mm trùng lễ.` khi `scheduleDay(friday, 4)` trong `hol`.
- [ ] **Step 4:** Test PASS; `pnpm --filter @ts24-htkh/shared lint typecheck test`.
- [ ] **Step 5: Commit** `feat(shared): yearPlanRows dựng nội dung kế hoạch năm`

### Task 3: Dựng workbook kế hoạch năm (xlsx-report)

**Files:**
- Create: `packages/xlsx-report/src/year-plan-sheet.ts`, `packages/xlsx-report/src/year-plan-sheet.test.ts`
- Modify: `packages/xlsx-report/src/index.ts`

**Interfaces:**
- Consumes: `YearPlanRow`, `yearPlanRows` (Task 2), mẫu (Task 1).
- Produces: `yearPlanWorkbook(template: Uint8Array, year: number, rows: YearPlanRow[]): Uint8Array`, `yearPlanFileName(year: number): string`.

Bố cục (n = số dòng, L = 9 + n). Style là chỉ số cellXfs của mẫu; ô gộp ghi rõ, A–F đều có ô (chữ ở A, B–F `blank` cùng style) trừ dòng ký:

| Dòng | Nội dung | Style | Cao | Gộp |
|---|---|---|---|---|
| 1 | `ĐĂNG KÝ LỊCH LÀM VIỆC NĂM {Y} – P. HTKH` | 12 | 32.1 | A:F |
| 2 | `I. NGUYÊN TẮC BỐ TRÍ NHÂN SỰ` | 10 | 23.1 | A:F |
| 3–5 | 3 câu mục I, nguyên văn A3–A5 mẫu gốc | 11 | 24.95 | A:F |
| 6 | trống | 1 | — | |
| 7 | `II. KẾ HOẠCH ĐĂNG KÝ 12 THÁNG NĂM {Y}` | 10 | 23.1 | A:F |
| 8 | `Tháng` · `Thời gian cao điểm` · `Phương án nghỉ bù` · `Bố trí nhân sự` · `Bố trí lãnh đạo phòng` · `Ghi chú` | 2 | 32.1 | |
| 9…L−1 | `rows[k]` A–F; k chẵn: A=3, B–F=8; k lẻ: A=5, B–F=7 | | 39 | |
| L | `Lưu ý: Ngày lễ lấy theo danh sách ngày lễ đã nhập trong hệ thống; cần xác nhận trước khi trình. Các tuần không liệt kê áp dụng quy định chung.` | 11 | 24.95 | A:F |
| L+1 | trống | 1 | — | |
| L+2 | `III. NỘI DUNG TRÌNH PHÊ DUYỆT` | 10 | 23.1 | A:F |
| L+3 | đoạn trình, nguyên văn A25 mẫu gốc | 11 | 24.95 | A:F |
| L+4 | trống | 1 | — | |
| L+5 | B `CEO phê duyệt` (9), D `Phòng Nhân sự` (13), E `Trưởng phòng HTKH` (13), F trống (9) | | — | |
| L+6…L+8 | trống | 1 | 18 | |

Dimension `A1:F{L+8}`. Đổi tên sheet trong `workbook.xml` và `docProps/app.xml` từ `Kế hoạch Lịch làm việc 2027` sang năm `Y` (như `scheduleWorkbook`). Chữ trong mẫu gốc dùng màu xanh (style 4, 6) để đánh dấu ví dụ; file dựng dùng chữ đen (7, 8).

- [ ] **Step 1: Viết test fail** `year-plan-sheet.test.ts`:
  - `yearPlanFileName(2027)` = `'Ke-hoach-lich-lam-viec-2027.xlsx'`.
  - Workbook năm 2028: `workbook.xml` chứa `<sheet name="Kế hoạch Lịch làm việc 2028"`.
  - Workbook 2027 với `yearPlanRows(2027, [])`: sheet chứa `<dimension ref="A1:F34"/>`; `ĐĂNG KÝ LỊCH LÀM VIỆC NĂM 2027 – P. HTKH`; `II. KẾ HOẠCH ĐĂNG KÝ 12 THÁNG NĂM 2027`; `<c r="A9" s="3"`, `<c r="B9" s="8"`, `<c r="A10" s="5"`, `<c r="B10" s="7"`; ô A25 chứa `12`; A26 chứa `Lưu ý: Ngày lễ lấy theo`; A28 chứa `III. NỘI DUNG TRÌNH PHÊ DUYỆT`; `<c r="B31" s="9"` chứa `CEO phê duyệt`; `<c r="E31" s="13"` chứa `Trưởng phòng HTKH`; `<mergeCells count="9">` gồm `A26:F26`, `A28:F28`, `A29:F29`.
  - 1 dòng đầu vào → dimension `A1:F18`, `CEO phê duyệt` ở `B15`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test year-plan` → FAIL.
- [ ] **Step 3: Cài đặt** `year-plan-sheet.ts` bằng `SheetBuilder` và `fflate` (khuôn `schedule-workbook.ts`). Hằng câu chữ mục I, III, dòng lưu ý, tiêu đề cột đặt trong file này.
- [ ] **Step 4:** Test PASS; lint, typecheck.
- [ ] **Step 5: Commit** `feat(xlsx-report): dựng file kế hoạch năm từ mẫu`

### Task 4: `ScheduleService.yearPlanFile` (core)

**Files:**
- Modify: `packages/core/src/modules/schedule/schedule.service.ts`
- Modify: `packages/core/src/modules/schedule/schedule.service.fakes.ts` (template fake đọc `templates/${name}.xlsx` theo `name`)
- Modify: `packages/core/src/modules/schedule/schedule.service.file.test.ts`

**Interfaces:**
- Consumes: `yearPlanRows`, `yearPlanRange` (Task 2); `yearPlanWorkbook`, `yearPlanFileName` (Task 3).
- Produces: `yearPlanFile(actor: CurrentUser, year: number): Promise<{ fileName: string; bytes: Uint8Array }>`.

- [ ] **Step 1: Viết test fail** `describe('ScheduleService.yearPlanFile')` (bắt `rows` bằng `vi.mock` bọc `yearPlanWorkbook`, như đang bọc `scheduleWorkbook`):
  - `M`, `S` → `new ForbiddenError('Chỉ Trưởng phòng được sửa lịch')`.
  - `H`, 2027, không lễ → `fileName` `'Ke-hoach-lich-lam-viec-2027.xlsx'`, `bytes.length > 0`, rows dài 17.
  - Fake có lễ `2027-01-01` và `2028-01-03` → rows 2027 dài 18 (lễ ngoài `yearPlanRange` không tính).
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test schedule.service.file` → FAIL.
- [ ] **Step 3: Cài đặt:** `SchedulePolicy.assert(actor, 'schedule.edit')` → song song `templates.load('ke-hoach-nam')` và `holidays.between(range.from, range.to)` → `yearPlanWorkbook(template, year, yearPlanRows(year, holidays))`.
- [ ] **Step 4:** Test PASS; `pnpm --filter @ts24-htkh/core lint typecheck test`.
- [ ] **Step 5: Commit** `feat(core): ScheduleService.yearPlanFile cho Trưởng phòng`

### Task 5: Route `GET /api/v1/schedules/year-plan/[year]` và api-client

**Files:**
- Create: `apps/web/src/app/api/v1/schedules/year-plan/[year]/route.ts`
- Modify: `apps/web/src/app/api/v1/schedules.route.test.ts`
- Modify: `apps/web/next.config.ts` (`'/api/v1/schedules/year-plan/[year]': ['../../templates/ke-hoach-nam.xlsx']`)
- Modify: `apps/web/src/lib/api-client.ts`

**Interfaces:**
- Consumes: `yearSchema` (Task 2), `scheduleService.yearPlanFile` (Task 4).
- Produces: `apiClient.schedule.yearPlanFile(year: number): Promise<{ blob: Blob; fileName: string }>` (như `schedule.file`; tên mặc định `ke-hoach-nam.xlsx`).

- [ ] **Step 1: Viết test fail** trong `schedules.route.test.ts` (thêm `yearPlanFile: vi.fn()` vào mock, import route mới, `ctx` với `{ year }`):
  - 401 khi `authenticate` ném `AuthError`.
  - 400 với `'20x7'` và `'2025'`, thông báo `Năm không hợp lệ` (dạng lỗi `handle` hiện có).
  - 403 khi service ném `ForbiddenError('Chỉ Trưởng phòng được sửa lịch')`.
  - 200: `yearPlanFile` được gọi với `(HEAD, 2027)`; `Content-Type` xlsx, `Content-Disposition` chứa `Ke-hoach-lich-lam-viec-2027.xlsx`, `Cache-Control: no-store`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test schedules.route` → FAIL.
- [ ] **Step 3: Cài đặt** route theo khuôn `schedules/[month]/file/route.ts`; thêm `next.config.ts`, `apiClient.schedule.yearPlanFile`.
- [ ] **Step 4:** Test PASS; `pnpm --filter @ts24-htkh/web lint typecheck`; `pnpm depcruise`.
- [ ] **Step 5: Commit** `feat(web): route tải file kế hoạch năm`

### Task 6: Nút "Kế hoạch năm" và hộp thoại chọn năm

**Files:**
- Create: `apps/web/src/features/schedule/YearPlanDialog.tsx`
- Modify: `apps/web/src/features/schedule/ScheduleScreen.tsx` (nút `btn btn-secondary` trong `PageHead` cạnh "Tải Excel", chỉ khi `isHead`, hiện cả khi tháng chưa có lịch)
- Modify: `apps/web/src/features/schedule/ScheduleScreen.test.tsx`

**Interfaces:**
- Consumes: `apiClient.schedule.yearPlanFile` (Task 5), `apiClient.holidays.list`, `yearPlanRange` (Task 2), `toVnDate`, `saveBlob`, `FormDialog`, `Field`.
- Produces: `YearPlanDialog({ onClose: () => void; onAuthLost: () => void })`.

Hành vi: `FormDialog` tiêu đề `Kế hoạch năm`, nút gửi `Tải Excel`. `select` "Năm" gồm năm nay và năm sau theo `toVnDate(new Date())`, mặc định năm sau. Mỗi lần đổi năm gọi `holidays.list(yearPlanRange(y))`, bỏ phản hồi của năm không còn được chọn. Hiện `Đã nhập {N} ngày lễ trong năm {Y}.`; N = 0 → `Năm {Y} chưa có ngày lễ nào; bảng sẽ không có tuần nghỉ lễ.` Gửi → tải, `saveBlob`, đóng. `ApiError` 401 → `onAuthLost` (trang truyền `leave`); lỗi khác → `error` của `FormDialog`, hộp thoại còn mở, `busy` khi đang tải.

- [ ] **Step 1: Viết test fail** trong `ScheduleScreen.test.tsx` (theo cách mock `apiClient` sẵn có):
  - Trưởng phòng thấy nút `Kế hoạch năm`; Quản lý, Nhân viên không thấy.
  - Mở hộp thoại → năm chọn mặc định là năm sau; `holidays.list` trả `[]` → thấy `Năm {Y} chưa có ngày lễ nào; bảng sẽ không có tuần nghỉ lễ.`
  - Phản hồi `holidays.list` của năm sau đến sau khi đã đổi sang năm nay (trả 2 ngày lễ cho năm nay) → thấy `Đã nhập 2 ngày lễ trong năm {năm nay}.` và không thấy cảnh báo năm sau.
  - `Tải Excel` → `schedule.yearPlanFile` gọi với năm đang chọn; hộp thoại đóng.
  - `yearPlanFile` ném `ApiError` 403 → thông báo lỗi hiện, hộp thoại còn mở.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test ScheduleScreen` → FAIL.
- [ ] **Step 3: Cài đặt** `YearPlanDialog.tsx`, nối vào `ScheduleScreen.tsx` (chỉ state mở/đóng và nút).
- [ ] **Step 4:** Test PASS; lint, typecheck.
- [ ] **Step 5: Commit** `feat(web): nút Kế hoạch năm trên trang Lịch làm việc`

### Task 7: Tài liệu và kiểm tra toàn bộ

**Files:**
- Modify: `docs/specs/lich-lam-viec.md` (mục "Kế hoạch năm": nút, quyền, quy tắc dòng, link spec)
- Modify: `docs/architecture.md` (module `schedule`: `year-plan.ts`, `year-plan-sheet.ts`, route `schedules/year-plan/[year]`, `YearPlanDialog.tsx`; `ke-hoach-nam.xlsx` trong danh sách `templates/`)
- Modify: spec: `Trạng thái: đã duyệt`

- [ ] **Step 1:** Cập nhật tài liệu.
- [ ] **Step 2:** `pnpm turbo lint typecheck test` xanh; `pnpm depcruise` sạch; `graphify update .`.
- [ ] **Step 3:** Chạy web local, Trưởng phòng tải file 2027, kiểm bố cục (Excel nếu có); chụp `/schedule` desktop và 375px có nút và hộp thoại; Nhân viên không thấy nút.
- [ ] **Step 4: Commit** `docs(schedule): kế hoạch năm trình CEO`
- [ ] **Step 5:** Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: test fail trước rồi sửa.
