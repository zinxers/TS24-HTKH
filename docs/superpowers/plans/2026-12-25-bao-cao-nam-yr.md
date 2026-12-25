# Báo cáo năm (YR) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang Báo cáo tổng hợp có nút Năm (YR), tự cộng số liệu cả năm theo 3 team như báo cáo tuần và xuất Excel theo mẫu năm.

**Architecture:** YR là giá trị thứ tư của `ReportType`, đi qua đúng luồng WR/MR/QR đang có (`ReportService`, `report_note`, API `/reports/{type}`, `fillReport`). Số liệu cộng trực tiếp từ KPI mỗi lần mở. Thêm một file mẫu, một migration nới ràng buộc, không thêm route, bảng hay package.

**Tech Stack:** TypeScript strict, Next.js, PostgreSQL (Supabase), zod, fflate, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-bao-cao-nam-yr-design.md`

## Global Constraints

- Nhánh `feat/bao-cao-nam`. Mỗi task một commit, message đúng như ghi. Kiểu xuống dòng LF.
- Năm N = 16/12 năm N-1 → hết 15/12 năm N. Nhãn `Năm 2026`.
- Tên team trong mẫu: `Thuế, Kế toán và Hệ thống quản lý` · `Bảo hiểm xã hội và Quản lý nhân sự` · `Hóa đơn điện tử, Hải quan và Chuyển đổi số`.
- Ngày ban hành `E3` = `19.12.2024`; số hiệu `E1` giữ `797/2024/QTBC-TS24`.
- Không commit `YR-TEC-2025.xlsx`, số liệu 2025 hay tên nhân viên có trong file đó.
- Hành vi WR/MR/QR không đổi: mọi test hiện có của chúng phải đạt mà không sửa kỳ vọng.
- Không ghi vào DB production. Migration production và push cần người dùng đồng ý (Task 6).
- Trước khi tìm code: `graphify query "<câu hỏi>"`. Sau khi sửa code: `graphify update .`.

## Review Focus

1. Trước 16/12/2026 danh sách kỳ YR chỉ có một năm (đang chạy): màn hình phải mở năm đó, không lỗi vì thiếu `periods[1]` (test ở Task 5).
2. Đang ở tab Cả phòng của WR rồi bấm YR: form phải là của team đầu tiên, không trống và không lưu nhầm phạm vi `dept` (Task 5).
3. Team không có KPI cả năm: ghi 0, không để trống hay lỗi (Task 3).
4. Chữ dài hơn mẫu (704 ký tự như năm 2025) không bị cắt: dòng tự giãn (Task 3).
5. Quản lý tải file năm: chỉ cột team mình có số, hai cột kia trống chứ không còn số năm 2025 (Task 2 và 3).

---

### Task 1: Kỳ năm TS24

**Files:**
- Modify: `packages/shared/src/period.ts`
- Test: `packages/shared/src/period.test.ts`

**Interfaces:**
- Produces: `yearPeriod(d: IsoDate, offset = 0): Period`; `KPI_DATA_FROM: IsoDate` (= `2026-11-16`, ngày đầu tiên hệ thống có số liệu KPI).

- [ ] **Step 1: Viết test fail**

```ts
it('yearPeriod: 16/12 năm trước .. 15/12, bằng 4 quý cộng lại', () => {
  expect(yearPeriod(d('2026-12-15'))).toEqual(p('2025-12-16', '2026-12-15'));
  expect(yearPeriod(d('2026-12-16'))).toEqual(p('2026-12-16', '2027-12-15'));
  expect(yearPeriod(d('2026-12-25'), -1)).toEqual(p('2025-12-16', '2026-12-15'));
  const y = yearPeriod(d('2027-05-01'));
  expect(quarterPeriod(y.start).start).toBe(y.start);
  expect(quarterPeriod(y.start, 3).end).toBe(y.end);
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL, `yearPeriod` chưa có.
- [ ] **Step 3: Cài đặt** `yearPeriod` và `KPI_DATA_FROM` trong `period.ts`, chỉ dùng `parts`, `makeDate`, `isoDate` từ `./date` (ESLint cấm `Date`).
- [ ] **Step 4:** Chạy lại lệnh trên → PASS.
- [ ] **Step 5: Commit** `feat(shared): kỳ năm TS24`

### Task 2: File mẫu `report-YR.xlsx`

**Files:**
- Create: `templates/report-YR.xlsx`
- Test: `packages/xlsx-report/src/templates.test.ts`

**Interfaces:**
- Produces: mẫu có `xl/worksheets/sheet1.xml`, mọi ô dùng ở Task 3 tồn tại dạng `<c r="...">`.

Nguồn: `D:\Downloads\AI\YR-TEC-2025.xlsx` (chỉ đọc). Dựng bằng script dùng một lần đặt trong thư mục scratchpad của session, không commit script. Không mở và lưu lại bằng Excel hay openpyxl vì sẽ đổi định dạng.

- [ ] **Step 1: Viết test fail** trong `templates.test.ts`

```ts
describe('mẫu report-YR', () => {
  const files = unzipSync(readFileSync(new URL('../../../templates/report-YR.xlsx', import.meta.url)));
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
  const cell = (ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(sheet);
  const text = (ref: string) => (cell(ref)?.[1] ?? '').replace(/<[^>]+>/g, '');
  const TEAMS = ['Thuế, Kế toán và Hệ thống quản lý', 'Bảo hiểm xã hội và Quản lý nhân sự', 'Hóa đơn điện tử, Hải quan và Chuyển đổi số'];

  it('chỉ còn sheet báo cáo, không dữ liệu cũ kèm theo', () => {
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect(wb.match(/<sheet /g)).toHaveLength(1);
    expect(wb).toContain('<sheet name="BM-ANH-10.1"');
    expect(wb).not.toContain('absPath');
    expect(Object.keys(files).filter((n) => /sharedStrings|calcChain|charts\/|sheet[2-5]|drawing[2-5]/.test(n))).toEqual([]);
    for (const n of ['[Content_Types].xml', 'xl/_rels/workbook.xml.rels'])
      expect(strFromU8(files[n]!)).not.toMatch(/sharedStrings|calcChain|charts\/|sheet[2-5]|drawing[2-5]/);
    expect(files['xl/media/image1.png']).toBeDefined();
  });

  it('tên team hiện hành, tiêu đề IV, ngày ban hành đúng', () => {
    for (const row of [11, 25]) expect(['C', 'D', 'E'].map((c) => text(`${c}${row}`))).toEqual(TEAMS);
    for (const row of [33, 39]) expect([0, 1, 2].map((i) => text(`A${row + i}`))).toEqual(TEAMS);
    expect(text('A37')).toBe('IV. Kế hoạch năm tới');
    expect(text('E1')).toBe('797/2024/QTBC-TS24');
    expect(text('E3')).toBe('19.12.2024');
  });

  it('ô số liệu và chữ còn trong mẫu nhưng trống', () => {
    const refs = [12, 13, 14, 15, 16, 17, 18, 19, 20, 26, 27, 28].flatMap((r) => ['C', 'D', 'E'].map((c) => `${c}${r}`));
    refs.push('C33', 'C34', 'C35', 'C39', 'C40', 'C41');
    expect(refs.filter((r) => !cell(r))).toEqual([]);
    expect(refs.filter((r) => text(r) !== '')).toEqual([]);
  });
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test` → FAIL, không đọc được file mẫu.
- [ ] **Step 3: Dựng file mẫu**
  - Chỉ chép: `[Content_Types].xml`, `_rels/.rels`, `docProps/*`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/theme/theme1.xml`, `xl/styles.xml`, `xl/worksheets/sheet1.xml` cùng rels, `xl/drawings/drawing1.xml` cùng rels, `xl/media/image1.png`, `xl/printerSettings/printerSettings1.bin` (kiểm rels của sheet1 trỏ đúng file này).
  - Ô `t="s"` của sheet1 đổi thành `t="inlineStr"`, giữ `s="..."`, đưa nội dung `<si>` vào `<is>`. Sau đó bỏ `sharedStrings.xml`.
  - Gỡ tham chiếu của phần đã bỏ khỏi content types, rels, `<sheets>`; bỏ `definedName` trỏ tới sheet đã bỏ, khối `absPath`, và danh sách tên sheet cũ trong `docProps/app.xml`. Xóa trống `dc:creator`, `cp:lastModifiedBy` trong `docProps/core.xml`.
  - Sửa chữ và xóa trống ô theo test. `A6` và `B5` để trống (Task 3 ghi đè).
  - Dòng 33-35 và 39-41: `ht="49.15"`.
- [ ] **Step 4:** Chạy lại lệnh trên → PASS. Tìm trong toàn bộ file đã giải nén: không còn tên người nào có ở `sharedStrings.xml` gốc, không còn số 98296, 196836, 47423.
- [ ] **Step 5:** Mở file bằng Excel: không có hộp thoại sửa lỗi, logo và khung còn đủ. Không mở được Excel thì ghi rõ là chưa kiểm và báo người dùng.
- [ ] **Step 6: Commit** `feat(xlsx-report): mẫu báo cáo năm report-YR.xlsx`

### Task 3: Loại báo cáo YR từ số liệu đến file

**Files:**
- Modify: `packages/shared/src/period.ts`, `report.ts`, `schemas/report.ts`
- Modify: `packages/xlsx-report/src/layout.ts`
- Modify: `packages/core/src/modules/reports/report-cells.ts`, `report.service.ts`, `template-store.ts`
- Modify: `apps/web/src/features/reports/NotesForm.tsx` (chỉ thêm `SECTIONS.YR` để qua typecheck)
- Test: `period.test.ts`, `report.test.ts`, `schemas/report.test.ts` (shared); `templates.test.ts`, `fill-report.test.ts` (xlsx-report); `report-cells.test.ts`, `report.service.test.ts` (core)

**Interfaces:**
- Consumes: `yearPeriod`, `KPI_DATA_FROM` (Task 1); `templates/report-YR.xlsx` (Task 2).
- Produces:
  - `type ReportType = 'WR' | 'MR' | 'QR' | 'YR'`; `reportPeriods('YR', today)`.
  - `REPORT_FIELDS.YR`: `summary: []`; `team` khóa `yrThoiGian`, `yrDungHan`, `yrTaiPhat`, `yrCaiTien`, `yrKeHoach`.
  - `layout.ts`: `YR_ROWS = { tongDai: 12, chat: 13, email: 14, loi: 15, cauHinh: 16, hoTro: 17, hoanThanh: 18 }`; `LINE_ROWS: Partial<Record<ReportType, Record<keyof typeof WR_ROWS, number>>> = { WR: WR_ROWS, YR: YR_ROWS }`; `ReportLayout.total?: string`.
  - `report-cells.ts`: `reportTotal(type: ReportType, counts: (TeamCounts | null)[]): number`.
  - `TemplateName` có thêm `'report-YR'`.

- [ ] **Step 1: Viết test fail**

shared:

```ts
it('reportPeriods YR: từ năm 2026, tối đa 6 năm, mới nhất trước', () => {
  const y = reportPeriods('YR', d('2026-12-25'));
  expect(y.map((x) => x.label)).toEqual(['Năm 2027', 'Năm 2026']);
  expect(y[0]).toMatchObject({ start: '2026-12-16', end: '2027-12-15', running: true });
  expect(y[1]).toMatchObject({ start: '2025-12-16', end: '2026-12-15', running: false });
  expect(reportPeriods('YR', d('2026-12-15')).map((x) => x.label)).toEqual(['Năm 2026']);
  const later = reportPeriods('YR', d('2035-06-01')).map((x) => x.label);
  expect(later).toEqual(['Năm 2035', 'Năm 2034', 'Năm 2033', 'Năm 2032', 'Năm 2031', 'Năm 2030']);
});

it('YR: chỉ có chữ theo team', () => {
  expect(reportFieldsFor('YR', 'dept')).toEqual([]);
  expect(reportFieldsFor('YR', 'x').map((f) => [f.key, f.section, f.label, f.long])).toEqual([
    ['yrThoiGian', 'II', 'Thời gian xử lý trung bình', true],
    ['yrDungHan', 'II', 'Tỷ lệ xử lý đúng hạn', true],
    ['yrTaiPhat', 'II', 'Tỷ lệ yêu cầu tái phát', true],
    ['yrCaiTien', 'III', 'Đánh giá và đề xuất cải tiến', true],
    ['yrKeHoach', 'IV', 'Kế hoạch năm tới', true],
  ]);
});
// schemas/report.test.ts, trong 'loại báo cáo':
expect(reportTypeSchema.parse('YR')).toBe('YR');
```

xlsx-report: thêm `'YR'` vào `TYPES` của `templates.test.ts` (ô `total` chỉ kiểm khi có; kiểm thêm mọi ô của `YR_ROWS`). Trong `fill-report.test.ts`:

```ts
it('YR: chữ dài 704 ký tự làm dòng cao hơn mẫu', () => {
  const yr = readFileSync(new URL('../../../templates/report-YR.xlsx', import.meta.url));
  const sheet = strFromU8(unzipSync(fillReport(yr, 'YR', { C40: 'a'.repeat(704) }))['xl/worksheets/sheet1.xml']!);
  expect(Number(/<row r="40"[^>]* ht="([\d.]+)"/.exec(sheet)![1])).toBe(113.25); // ceil(704/107) = 7 dòng × 15,75 + 3
});
```

core (`report-cells.test.ts`, dùng `t`, `zero`, `o`, `T1`-`T3` có sẵn):

```ts
describe('reportCells YR', () => {
  it('dòng 12-18 theo team, nhãn, chữ ký; không ghi Đang xử lý, Tồn đọng', () => {
    const c = reportCells('YR', [t, zero, t], o({ label: 'Năm 2026' }));
    expect([12, 13, 14, 15, 16, 17, 18].map((r) => c[`C${r}`])).toEqual([5, 2, 1, 1, 2, 7, 8]);
    expect([12, 13, 14, 15, 16, 17, 18].map((r) => c[`D${r}`])).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(c.A6).toBe('Năm 2026');
    expect(c.D45).toBe('TP. Hỗ Trợ Khách Hàng');
    expect('C19' in c || 'C20' in c || 'undefined' in c).toBe(false);
  });

  it('Quản lý: chỉ cột team mình, ký PP', () => {
    const c = reportCells('YR', [null, t, null], o({ role: 'manager' }));
    expect(c.D18).toBe(8);
    expect('C12' in c || 'E12' in c).toBe(false);
    expect(c.D45).toBe('PP. Hỗ Trợ Khách Hàng');
  });

  it('chữ team: dòng 26-28 theo cột, III và IV theo dòng', () => {
    const c = reportCells('YR', [t, t, t], o({ notes: { [T2]: { yrThoiGian: 'a', yrDungHan: 'b', yrTaiPhat: 'c', yrCaiTien: 'd', yrKeHoach: 'e' } } }));
    expect([c.D26, c.D27, c.D28, c.C34, c.C40]).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

it('reportTotal: WR và YR lấy max(tiếp nhận, phân loại); MR, QR lấy total', () => {
  expect(reportTotal('WR', [t, null, null])).toBe(10);
  expect(reportTotal('YR', [{ ...t, total: 99 }, null, null])).toBe(10);
  expect(reportTotal('QR', [{ ...t, total: 99 }, null, null])).toBe(99);
});
```

core (`report.service.test.ts`, `NOW` là 2026-11-23 nên năm 2026 đang chạy):

```ts
const Y2026 = isoDate('2025-12-16');
it('YR: 7 dòng như WR, cộng cả năm; năm 2025 không chọn được', async () => {
  const p = await new Fake().service().preview(H, 'YR', Y2026);
  expect(p.period.label).toBe('Năm 2026');
  expect(p.rows).toHaveLength(7);
  expect(p.rows[0]!.values).toEqual([3, 10, 0]);
  expect(p.rows[3]!.values).toEqual([4, 10, 0]);
  expect(p.total).toBe(14);
  expect(await err(new Fake().service().preview(H, 'YR', isoDate('2024-12-16')))).toBeInstanceOf(ValidationError);
});
it('YR: Quản lý chỉ thấy team mình, Nhân viên 403', async () => {
  const p = await new Fake().service().preview(M, 'YR', Y2026);
  expect(p.rows[0]!.values).toEqual([3, null, null]);
  expect(await err(new Fake().service().preview(S, 'YR', Y2026))).toBeInstanceOf(ForbiddenError);
});
// trong describe('ReportService.file'):
it('YR: điền được mẫu năm', async () => {
  const out = await new Fake().service(templates).file(H, 'YR', Y2026);
  expect(out.fileName).toBe('YR-TEC-261123.xlsx');
});
```

- [ ] **Step 2:** `pnpm turbo test --filter=@ts24-htkh/shared --filter=@ts24-htkh/xlsx-report --filter=@ts24-htkh/core` → FAIL ở các ca YR.
- [ ] **Step 3: shared.** `reportPeriods('YR')`: `yearPeriod(today, 0..-5)`, bỏ kỳ có `end < KPI_DATA_FROM`; `running` vẫn là phần tử đầu. Thêm `REPORT_FIELDS.YR` và `'YR'` vào `reportTypeSchema`. Sửa tên test "trên cả 3 loại" và chú thích thành 4 loại.
- [ ] **Step 4: xlsx-report.** `REPORT_LAYOUT.YR`: `signer: 'D45'`, không `total`, `merged: 107`, `summary: {}`, `team`: `yrThoiGian` 26, `yrDungHan` 27, `yrTaiPhat` 28, `yrCaiTien` 33 stacked, `yrKeHoach` 39 stacked. Thêm `YR_ROWS`, `LINE_ROWS`, xuất qua `index.ts` nếu file này liệt kê tên.
- [ ] **Step 5: core.** `reportCells` ghi dòng theo `LINE_ROWS[type]`, ghi ô tổng chỉ khi `layout.total` có, lấy số từ `reportTotal`. `preview` lấy `total` từ `reportTotal` (cho `compute` trả thêm `counts`) và dựng dòng bằng `WR_LINES` + `LINE_ROWS[type]`.
- [ ] **Step 6: web.** `SECTIONS.YR = { II: 'II. Hiệu quả xử lý yêu cầu', III: 'III. Đánh giá và đề xuất cải tiến', IV: 'IV. Kế hoạch năm tới' }`.
- [ ] **Step 7:** Chạy lại lệnh ở Step 2 → PASS; `pnpm turbo typecheck lint` và `pnpm depcruise` sạch.
- [ ] **Step 8: Commit** `feat(core): báo cáo năm YR, số liệu như WR và điền mẫu năm`

### Task 4: DB nhận chữ loại YR và đo tốc độ

**Files:**
- Create: `supabase/migrations/<timestamp>_report_note_yr.sql` (tạo bằng `pnpm supabase migration new report_note_yr`)
- Test: `packages/db/src/repositories/report-note.repository.db.test.ts`

**Interfaces:**
- Consumes: `ReportType` có `'YR'` (Task 3).

- [ ] **Step 1: Viết test fail** (dùng `fixture`, `inRollback`, `P` có sẵn)

```ts
it('nhận loại YR, vẫn chặn loại lạ', async () => {
  await inRollback(adminSql(), async (tx) => {
    const { actorId, teamId } = await fixture(tx);
    const repo = new ReportNoteRepository(tx);
    const saved = await repo.upsert({ type: 'YR', periodStart: P, teamId, actorId, actorName: 'Tên', fields: { yrKeHoach: 'x' }, expectedVersion: null });
    expect(saved!.version).toBe(1);
    expect(await repo.list('YR', P)).toHaveLength(1);
    await expect(
      tx`insert into report_note (report_type, period_start, team_id, updated_by, updated_by_name)
         values ('XR', ${P}::date, null, ${actorId}::uuid, 'x')`,
    ).rejects.toMatchObject({ code: '23514' });
  });
});
```

- [ ] **Step 2:** `pnpm supabase start`, rồi `pnpm --filter @ts24-htkh/db test:db` → FAIL, mã 23514.
- [ ] **Step 3: Migration.** Trong một câu `alter table public.report_note`: drop constraint `report_note_report_type_check`, add lại cùng tên với `check (report_type in ('WR', 'MR', 'QR', 'YR'))`. Xác nhận tên ràng buộc trong DB local trước (`\d report_note` hoặc `pg_constraint`).
- [ ] **Step 4:** `pnpm supabase db reset`, chạy lại `test:db` → PASS. `pnpm check:rls` sạch. `pnpm --filter @ts24-htkh/db gen:types` không tạo diff.
- [ ] **Step 5: Đo tốc độ** trên DB local, trong transaction rồi rollback: chèn 300.000 dòng `kpi_report` giả bằng `generate_series`, chia 3 team, khoảng 20 người, rải từ 2026-12-16 đến 2027-12-15 (`set local session_replication_role = replica` để đặt `created_at`, như `kpi-team.repository.db.test.ts`), `analyze kpi_report`, rồi `explain analyze` câu của `teamCells` cho từng team. Ghi thời gian vào báo cáo. Tổng 3 team quá 2 giây thì dừng và báo người dùng, không tự tối ưu.
- [ ] **Step 6: Commit** `feat(db): report_note nhận loại YR`

### Task 5: Nút Năm (YR) trên màn hình

**Files:**
- Modify: `apps/web/src/features/reports/ReportsScreen.tsx`, `apps/web/src/features/reports/fixtures.test-utils.ts`
- Test: `apps/web/src/features/reports/ReportsScreen.test.tsx`

**Interfaces:**
- Consumes: `reportPeriods('YR', today)`, `KPI_DATA_FROM`, `reportFieldsFor('YR', teamId)`.

- [ ] **Step 1: Viết test fail** (mở rộng kiểu của `periods` thêm `'YR'`; `preview` trong fixtures trả dòng WR cho YR và chịu được danh sách chỉ có một kỳ)

```ts
const NOTE = 'Hệ thống chỉ có số liệu từ 16/11/2026. Số năm 2026 chưa đủ, cần bổ sung trong file Excel.';
const pickYear = async () => {
  await asHead();
  fireEvent.click(screen.getByRole('button', { name: 'Năm (YR)' }));
  await screen.findByRole('tab', { name: 'TaxOnline' });
};

it('YR: mặc định năm vừa kết thúc, có ghi chú thiếu số; năm 2027 không có ghi chú', async () => {
  vi.setSystemTime(new Date('2026-12-25T03:00:00Z'));
  await pickYear();
  expect(load).toHaveBeenLastCalledWith('YR', '2025-12-16');
  expect(screen.getByText(NOTE)).toBeInTheDocument();
  expect(screen.getByText(/YR-TEC-261225\.xlsx/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Kỳ'), { target: { value: '2026-12-16' } });
  await waitFor(() => expect(load).toHaveBeenLastCalledWith('YR', '2026-12-16'));
  expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
});

it('YR khi chỉ có một năm đang chạy: mở năm đó, không lỗi', async () => {
  await pickYear(); // giờ giả 2026-11-23
  expect(load).toHaveBeenLastCalledWith('YR', '2025-12-16');
});

it('YR: 3 tab team, không có Cả phòng, lưu đúng team đầu; về WR có lại Cả phòng', async () => {
  const save = vi.spyOn(apiClient.reports, 'saveNotes').mockResolvedValue({ scopes: TEAMS.map((t) => scopeNote(t.id)) });
  await pickYear();
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['TaxOnline', 'iBHXH', 'iXHD']);
  expect(screen.getByRole('tab', { name: 'TaxOnline' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.change(screen.getByLabelText('Kế hoạch năm tới'), { target: { value: 'kế hoạch' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  fireEvent.click(within(confirmDialog()).getByRole('button', { name: 'Lưu' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('YR', { start: '2025-12-16', scope: TEAMS[0]!.id, fields: { yrKeHoach: 'kế hoạch' }, expectedVersion: null }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tuần (WR)' }));
  expect(await screen.findByRole('tab', { name: 'Cả phòng' })).toBeInTheDocument();
});

it('YR: phím → từ tab đầu sang team thứ hai', async () => {
  await pickYear();
  fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'iBHXH' })).toHaveAttribute('aria-selected', 'true');
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test ReportsScreen` → FAIL, không thấy nút Năm (YR).
- [ ] **Step 3: Cài đặt**
  - `TYPES` thêm `{ type: 'YR', label: 'Năm (YR)' }` sau QR; mô tả trang: `Báo cáo tuần, tháng, quý, năm và đối soát KPI.`
  - Kỳ mặc định: `periods[1] ?? periods[0]`, dùng ở cả ba chỗ đang viết `[1]!`.
  - `tabs` của YR không có `DEPT_SCOPE`. Phạm vi hiện hành của Trưởng phòng là `scope` nếu nằm trong `tabs`, không thì `tabs[0]`. Tab, phím mũi tên, `aria-*`, form và lưu đều dùng phạm vi hiện hành này, không dùng thẳng `scope`.
  - Ghi chú `NOTE` là `<p className="muted">` ngay dưới dòng "Từ … đến …", hiện khi `type === 'YR' && period.start < KPI_DATA_FROM`.
- [ ] **Step 4:** Chạy lại lệnh trên → PASS, gồm mọi ca WR/MR/QR cũ.
- [ ] **Step 5: Commit** `feat(web): nút Năm (YR) trong Báo cáo tổng hợp`

### Task 6: Tài liệu, kiểm tra và nghiệm thu

**Files:**
- Modify: `docs/specs/bao-cao-wr-mr-qr.md`, `docs/specs/ky-ts24.md`, `docs/architecture.md`, `docs/GLOSSARY.md`, `README.md`, `CLAUDE.md`, `apps/web/PRODUCT.md`, `apps/web/src/app/(pages)/(app)/page.tsx:22`

- [ ] **Step 1: Cập nhật tài liệu.** Thêm YR vào chỗ đang liệt kê WR/MR/QR ở các file trên. `ky-ts24.md`, `README.md` (bảng Kỳ) và dòng Kỳ TS24 trong `CLAUDE.md` thêm: năm N = 16/12 năm N-1 → hết 15/12 năm N. `bao-cao-wr-mr-qr.md` thêm bảng dòng số liệu YR, "không có chữ Cả phòng", "năm 2026 chỉ có số liệu từ 16/11/2026". Không đổi tên file spec. Ô trang chủ thành `WR/MR/QR/YR, đối soát, xlsx`; nếu test nào khớp chữ cũ thì sửa theo.
- [ ] **Step 2: Kiểm toàn repo.** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web` đạt; `graphify update .`.
- [ ] **Step 3: Commit** `docs: báo cáo năm YR`
- [ ] **Step 4: Chạy thật trên local** (DB seed). Trưởng phòng và Quản lý: chọn YR, nhập chữ, lưu, tải file. Nhân viên: không vào được. Mở file bằng Excel: đúng số, đúng tên team, chữ không bị cắt, in vừa khổ.
- [ ] **Step 5: Chụp màn hình** web desktop, web 375px (5 nút không tràn ngang) và app Tauri (`pnpm --filter @ts24-htkh/desktop dev:desktop`). Gửi người dùng cùng một file YR mẫu từ dữ liệu giả, chờ duyệt.
- [ ] **Step 6: Review cả nhánh** so với `main` bằng một subagent reviewer. Lỗi Critical/Important: viết test fail tái hiện trước rồi sửa.
- [ ] **Step 7: Dừng, xin người dùng đồng ý** từng việc theo thứ tự: chạy migration `report_note_yr` trên production (tương thích với code đang chạy) và ghi vào `docs/runbooks/production.md` như các dòng migration trước; push nhánh và mở PR; merge khi CI xanh. Sau khi production ổn, đề xuất tag `v1.3.0`.
