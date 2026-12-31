# Tự nạp chữ kỳ trước cho kỳ đang chạy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mở kỳ đang chạy ở Báo cáo tổng hợp là có sẵn chữ của kỳ gần nhất để sửa; chỉ nút Lưu mới ghi.

**Architecture:** `ReportService` gửi kèm `previous` cho từng phạm vi chưa lưu của kỳ đang chạy, lấy bằng một truy vấn mới trong `ReportNoteRepository`. `ReportsScreen` dùng `previous.fields` làm chữ nền của form, nháp chỉ giữ ô người dùng đã sửa như hiện nay.

**Tech Stack:** TypeScript strict, PostgreSQL (postgres.js), React (Next.js), Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-31-nap-chu-ky-truoc-design.md`

> **Bổ sung 2026-12-31 (người dùng yêu cầu sau khi duyệt giao diện):** nạp cho cả kỳ vừa kết thúc, không chỉ kỳ đang chạy. Luật hiện hành nằm ở spec; chỗ nào dưới đây ghi "chỉ kỳ đang chạy" là phạm vi ban đầu.

## Global Constraints

- Chỉ kỳ đang chạy (`period.running`) và phạm vi chưa có dòng `report_note`. Kỳ đã kết thúc giữ nguyên như hiện nay.
- Nguồn trong danh sách `reportPeriods(type, today)`: WR 12 tuần, MR 6 tháng, QR 6 quý, YR 6 năm.
- Không migration, không API mới, không đổi phân quyền, không đổi mẫu Excel, không thêm dependency.
- File Excel chỉ dùng chữ đã lưu.
- Câu báo đúng chữ: `Đang dùng chữ của {nhãn kỳ}. Kiểm tra rồi bấm Lưu.`
- Nhánh `feat/nap-chu-ky-truoc`; mỗi task một commit, message đúng như dưới đây.

## Review Focus

1. Xóa một ô đã nạp: ô phải trống và lưu trống, chữ cũ không tự hiện lại (Task 3).
2. Xóa hết rồi Lưu: lần sau mở không nạp lại (Task 2).
3. Kỳ liền trước có dòng nhưng rỗng: lùi tới kỳ có chữ (Task 1, 2).
4. Người khác lưu trước khi mình bấm Lưu bản nạp sẵn: báo xung đột, hiện bản của họ, không đè (Task 3).
5. Bấm Thống kê khi Cả phòng đang dùng chữ nạp sẵn: ô mục I theo số mới, ô khác giữ chữ nạp; team chưa lưu coi như trống (Task 3).

---

### Task 1: Truy vấn chữ gần nhất

**Files:**
- Modify: `packages/db/src/repositories/report-note.repository.ts`
- Test: `packages/db/src/repositories/report-note.repository.db.test.ts`

**Interfaces:**
- Produces:

```ts
export interface ReportNoteLatest { teamId: string | null; periodStart: IsoDate; fields: Record<string, string> }
// ReportNoteRepository
latestBefore(type: ReportType, from: IsoDate, before: IsoDate): Promise<ReportNoteLatest[]>
```

- [ ] **Step 1: Viết test fail** trong `describe('ReportNoteRepository')`, dùng `inRollback` và `fixture` có sẵn

```ts
it('latestBefore: dòng mới nhất có chữ của mỗi phạm vi, trong [from, before)', async () => {
  await inRollback(adminSql(), async (tx) => {
    const { actorId, teamId } = await fixture(tx);
    const repo = new ReportNoteRepository(tx);
    const add = (type: 'WR' | 'MR', periodStart: string, team: string | null, fields: Record<string, string>) =>
      repo.upsert({ type, periodStart: periodStart as IsoDate, teamId: team, actorId, actorName: 'Tên', fields, expectedVersion: null });
    await add('WR', '2031-09-04', null, { sla: 'ngoài khoảng' });
    await add('WR', '2031-09-11', teamId, { sla: 'cũ' });
    await add('WR', '2031-09-18', teamId, { sla: 'gần nhất' });
    await add('WR', '2031-09-25', teamId, {}); // rỗng: bỏ qua
    await add('WR', '2031-10-02', teamId, { sla: 'chính kỳ này' });
    await add('MR', '2031-09-25', teamId, { mrSla: 'loại khác' });
    const get = (from: string) => repo.latestBefore('WR', from as IsoDate, P);
    expect(await get('2031-09-11')).toEqual([{ teamId, periodStart: '2031-09-18', fields: { sla: 'gần nhất' } }]);
    expect(await get('2031-09-04')).toHaveLength(2);
    expect(await get('2031-09-04')).toContainEqual({ teamId: null, periodStart: '2031-09-04', fields: { sla: 'ngoài khoảng' } });
  });
});
```

- [ ] **Step 2: Chạy, thấy fail.** `pnpm --filter @ts24-htkh/db test:db` (cần `pnpm supabase start`). Expected: FAIL `latestBefore is not a function`.
- [ ] **Step 3: Cài `latestBefore`** bằng `select distinct on (team_id) ... order by team_id, period_start desc`, lọc `fields <> '{}'::jsonb`, đọc `period_start::text`. Export `ReportNoteLatest` cùng chỗ với `ReportNoteRow` ở `packages/db/src/index.ts`.
- [ ] **Step 4: Chạy lại lệnh Step 2.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): đọc chữ báo cáo gần nhất của mỗi phạm vi`

### Task 2: Service gửi kèm `previous`

**Files:**
- Modify: `packages/shared/src/schemas/report.ts`, `packages/core/src/unit-of-work.ts`, `packages/core/src/modules/reports/report.service.ts`, `packages/core/src/modules/reports/report.service.fakes.ts`
- Create: `packages/core/src/modules/reports/report.service.previous.test.ts`
- Modify (thêm `previous: null` vào so sánh `toEqual` và dữ liệu mẫu): `report.service.test.ts`, `report.service.save-notes.test.ts`, `apps/web/src/features/reports/fixtures.test-utils.ts`, `apps/web/src/features/reports/NotesForm.test.tsx`

**Interfaces:**
- Consumes: `latestBefore` (Task 1); `ReportNoteStore` thêm `'latestBefore'` vào danh sách method.
- Produces:

```ts
export interface ReportNoteScope {
  // các trường đang có giữ nguyên
  /** Chữ kỳ gần nhất để điền sẵn; chỉ khác null khi kỳ đang chạy và phạm vi chưa lưu lần nào. */
  previous: { label: string; fields: Record<string, string> } | null;
}
```

- [ ] **Step 1: Thêm kiểu `previous`, method vào `ReportNoteStore`, và `latestBefore` cho `Fake`** (lọc `this.notes` theo cùng luật Task 1). Thêm `previous: null` vào các test liệt kê ở trên.
- [ ] **Step 2: Viết test fail** ở `report.service.previous.test.ts`

```ts
const W1 = isoDate('2026-11-13');
const W2 = isoDate('2026-11-06');
const label = (start: string) => reportPeriods('WR', isoDate('2026-11-23')).find((p) => p.start === start)!.label;
const prev = (n: ReportNotes, scope: string) => n.scopes.find((s) => s.scope === scope)!.previous;

it('kỳ đang chạy chưa lưu: mỗi phạm vi nhận chữ kỳ gần nhất có chữ, fields vẫn rỗng', async () => {
  const f = new Fake();
  f.seed('WR', W1, null, { sla: '98%' }, 1);
  f.seed('WR', W1, T1, {}, 2); // đã lưu trống: lùi tiếp
  f.seed('WR', W2, T1, { sla: '97%', keHoach: 'k' }, 1);
  const { notes } = await f.service().preview(H, 'WR', WEEK);
  expect(notes.scopes[0]).toMatchObject({ fields: {}, version: null, previous: { label: label(W1), fields: { sla: '98%' } } });
  expect(prev(notes, T1)).toEqual({ label: label(W2), fields: { sla: '97%', keHoach: 'k' } });
  expect(prev(notes, T2)).toBeNull();
});
it('đã lưu (kể cả lưu trống) thì previous null', async () => {
  const f = new Fake();
  f.seed('WR', W1, T1, { sla: '98%' }, 1);
  f.seed('WR', WEEK, T1, {}, 1);
  expect(prev(await f.service().notes(H, 'WR', WEEK), T1)).toBeNull();
});
it('kỳ đã kết thúc: previous null', async () => {
  const f = new Fake();
  f.seed('WR', W2, T1, { sla: '98%' }, 1);
  expect(prev(await f.service().notes(H, 'WR', W1), T1)).toBeNull();
});
it('kỳ cũ hơn danh sách 12 tuần: không lấy', async () => {
  const f = new Fake();
  f.seed('WR', isoDate('2026-08-28'), T1, { sla: '98%' }, 1);
  expect(prev(await f.service().notes(H, 'WR', WEEK), T1)).toBeNull();
});
it('bỏ khóa không còn trong biểu mẫu', async () => {
  const f = new Fake();
  f.seed('WR', W1, T1, { sla: '98%', khoaCu: 'x' }, 1);
  expect(prev(await f.service().notes(H, 'WR', WEEK), T1)!.fields).toEqual({ sla: '98%' });
});
it('Quản lý chỉ nhận chữ team mình; Nhân viên 403', async () => {
  const f = new Fake();
  f.seed('WR', W1, null, { sla: 'mật phòng' }, 1);
  f.seed('WR', W1, T1, { sla: 'của T1' }, 1);
  f.seed('WR', W1, T2, { sla: 'mật T2' }, 1);
  const notes = await f.service().notes(M, 'WR', WEEK);
  expect(notes.scopes.map((s) => s.scope)).toEqual([T1]);
  expect(JSON.stringify(notes)).not.toContain('mật');
  expect(await err(f.service().notes(S, 'WR', WEEK))).toBeInstanceOf(ForbiddenError);
});
it('lưu trống khi chưa có dòng: tạo dòng, không nạp lại; phạm vi khác vẫn có previous', async () => {
  const f = new Fake();
  f.seed('WR', W1, T1, { sla: '98%' }, 1);
  f.seed('WR', W1, T2, { sla: '97%' }, 1);
  const out = await f.service().saveNotes(H, 'WR', { start: WEEK, scope: T1, fields: { sla: '' }, expectedVersion: null });
  expect(out.scopes.find((s) => s.scope === T1)).toMatchObject({ fields: {}, version: 1, previous: null });
  expect(prev(out, T2)).toEqual({ label: label(W1), fields: { sla: '97%' } });
});
it('file không dùng chữ nạp sẵn', async () => {
  const f = new Fake();
  const templates = new FsTemplateStore(path.resolve(process.cwd(), '..', '..', 'templates'));
  const empty = await f.service(templates).file(H, 'WR', WEEK);
  f.seed('WR', W1, null, { sla: 'CHU-KY-TRUOC' }, 1);
  expect((await f.service(templates).file(H, 'WR', WEEK)).bytes).toEqual(empty.bytes);
});
```

- [ ] **Step 3: Chạy, thấy fail.** `pnpm --filter @ts24-htkh/core test -- report.service`. Expected: các test có `previous` khác null và test lưu trống FAIL.
- [ ] **Step 4: Sửa `ReportService`.** `private readNotes(type: ReportType, period: ReportPeriod, scopes: ReportScope[]): Promise<ReportNotes>` nhận kỳ từ `findPeriod` ở cả 3 nơi gọi. Khi `period.running`, gọi `latestBefore(type, <start của kỳ cũ nhất trong reportPeriods>, period.start)`; nhãn lấy từ `reportPeriods`; lọc khóa theo `reportFieldsFor(type, scope)`, lọc xong rỗng thì `null`. Trong `saveNotes`, chỉ bỏ qua ghi khi đã có dòng: `if (cur && sameFields(before, fields)) return me;`.
- [ ] **Step 5: Chạy** `pnpm turbo typecheck test --filter=@ts24-htkh/core --filter=@ts24-htkh/web`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): gửi kèm chữ kỳ trước cho kỳ đang chạy`

### Task 3: Màn hình điền sẵn

**Files:**
- Modify: `apps/web/src/features/reports/ReportsScreen.tsx`, `apps/web/src/features/reports/NotesForm.tsx`, `docs/specs/bao-cao-wr-mr-qr.md`
- Create: `apps/web/src/features/reports/ReportsScreen.previous.test.tsx` (dựng như `ReportsScreen.stats.test.tsx`: giờ giả `2026-11-23T03:00:00Z`, mock router, `apiClient.reports`)

**Interfaces:**
- Consumes: `ReportNoteScope.previous` (Task 2).
- Produces: `NotesForm` thêm prop `previousLabel?: string`; có thì hiện câu báo ở đầu form (`<p className="muted notes-note">`) và nút Lưu bấm được dù `dirty` là false.

- [ ] **Step 1: Viết test fail.** Mỗi test mở trang, đổi ô "Kỳ" sang `reportPeriods('WR', TODAY)[0]`. Mặc định Cả phòng là `scopeNote(DEPT_SCOPE, { previous: { label: 'Tuần 46 tháng 11/2026', fields: { sla: '98%', mttr: '0.2h', ceo: 'giữ' } } })`, 3 team trống.

| Tên test | Thao tác | Kiểm |
|---|---|---|
| điền sẵn và báo kỳ nguồn | mở kỳ đang chạy | `SLA đạt` = `98%`; có `Đang dùng chữ của Tuần 46 tháng 11/2026. Kiểm tra rồi bấm Lưu.`; nút Lưu bật |
| lưu không cần sửa | Lưu, xác nhận | `saveNotes` nhận `fields: { sla: '98%', mttr: '0.2h', ceo: 'giữ' }`, `expectedVersion: null`; trả về version 1 thì câu báo mất, nút Lưu tắt |
| xóa ô đã nạp | đổi `SLA đạt` thành `''`, Lưu | ô vẫn `''`; `saveNotes` nhận `sla: ''` |
| chưa sửa thì không hỏi | bấm tab `iBHXH`; phát `beforeunload` | không có dialog; `defaultPrevented` là false |
| đã sửa thì hỏi | gõ `99%`, bấm tab `iBHXH` | dialog `Bỏ nội dung chưa lưu?` |
| tải file khi chưa lưu | không sửa, bấm `Tải file xlsx` | dialog `Tải file khi chưa lưu?` có câu `File dùng nội dung chữ đã lưu; chữ trên màn hình chưa lưu sẽ không có trong file.`; chưa gọi `file` |
| 409 khi lưu bản nạp sẵn | `saveNotes` lỗi 409; lần tải sau trả version 1, `sla: 'người khác'`, `previous: null` | hiện `Nội dung vừa được người khác sửa, vui lòng tải lại`; `SLA đạt` = `người khác`; câu báo mất |
| Thống kê trên bản nạp sẵn | 3 team lưu `sla` `98%`, `99%`, `99%`; team 1 có thêm `previous.fields.mttr = '9h'`; bấm Thống kê | `SLA đạt` = `98.67%`; `MTTR` = `0.2h`; ô CEO = `giữ` |
| Thống kê ra số bằng số nạp sẵn sau khi đã sửa | gõ `SLA đạt` = `50%`; 3 team lưu `98%`; Thống kê | `SLA đạt` = `98%` |

- [ ] **Step 2: Chạy, thấy fail.** `pnpm --filter @ts24-htkh/web test -- ReportsScreen.previous`. Expected: FAIL ở test điền sẵn (`SLA đạt` rỗng).
- [ ] **Step 3: Cài đặt.** Hàm cấp module trong `ReportsScreen.tsx`:

```ts
/** Chữ nền của form: bản đã lưu, hoặc chữ kỳ trước khi chưa lưu lần nào. */
const baseOf = (n?: ReportNoteScope) => n?.previous?.fields ?? n?.fields ?? {};
```

`baseOf` thay chữ đã lưu ở `saved` và ở lần `mergeDraft` của `runStats` (phạm vi Cả phòng); số của 3 team vẫn đọc `fields`. `dirty` giữ nghĩa "người dùng đã sửa" cho `guard` và `useDirtyGuard`. `save` và `onDownload` xét `dirty || meta.previous`. Thay câu của hộp xác nhận tải file bằng câu trong bảng trên.
- [ ] **Step 4: Chạy** `pnpm --filter @ts24-htkh/web test -- features/reports`. Expected: PASS, kể cả test cũ.
- [ ] **Step 5: Cập nhật `docs/specs/bao-cao-wr-mr-qr.md`:** mục "Nội dung chữ" thêm luật nạp chữ kỳ trước (kỳ đang chạy, chưa lưu lần nào, kỳ gần nhất có chữ, chỉ Lưu mới ghi, lưu trống thì không nạp lại); sửa "Không có thay đổi thì không ghi" thành "Đã có dòng mà không có thay đổi thì không ghi"; mục Thống kê ghi chữ nạp sẵn chưa lưu coi như trống.
- [ ] **Step 6: Commit** `feat(web): điền sẵn chữ kỳ trước cho kỳ đang chạy`

### Task 4: Kiểm toàn nhánh

- [ ] **Step 1:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm --filter @ts24-htkh/db test:db`. Expected: đạt hết, output sạch.
- [ ] **Step 2:** Subagent reviewer xem cả nhánh so với `main`. Lỗi Critical/Important: viết test fail trước rồi sửa, commit riêng.
- [ ] **Step 3:** Chạy web với DB local, chụp kỳ đang chạy ở 1440px và 375px (sáng, tối), và app Tauri nếu máy chạy được. Lưu một bản ở kỳ trước để có dữ liệu nạp. Gửi ảnh, chờ người dùng duyệt.
- [ ] **Step 4:** `graphify update .`. Không push, không mở PR khi người dùng chưa đồng ý.
