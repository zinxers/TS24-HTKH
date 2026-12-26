# Nút Thống kê cho bảng Cả phòng Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trưởng phòng bấm một nút để điền mục I của bảng Cả phòng (WR, MR, QR) từ dữ liệu đã lưu của 3 team.

**Architecture:** Hàm thuần `deptStats` trong `@ts24-htkh/shared` tính trung bình và ghép dòng. `ReportsScreen` tải lại preview, gọi hàm này rồi đưa kết quả vào `draft` đang có; nút Lưu và API lưu giữ nguyên.

**Tech Stack:** TypeScript strict, React (Next.js), Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-26-thong-ke-ca-phong-design.md`

## Global Constraints

- Chỉ WR, MR, QR; chỉ phạm vi Cả phòng; chỉ ô có `section: 'I'`. Không đổi DB, API, mẫu Excel, `packages/core`. Không thêm dependency.
- Thống kê không tự lưu. Mọi thao tác thay dữ liệu trên màn hình qua `ConfirmDialog`.
- Kết quả tối đa 2 chữ số lẻ, dấu `.`: `98.67%`, `0.21h`.
- Không cắt chữ khi vượt `MAX_NOTE_TEXT` (2000).
- Chữ giao diện tiếng Việt có dấu. Vùng chạm 44px ở màn hẹp hoặc màn chạm.
- Nhánh `feat/thong-ke-ca-phong`; mỗi task một commit.

## Review Focus

1. Một team chưa nhập SLA hoặc MTTR: tính trên team còn lại, báo tên team thiếu, không coi là 0 (Task 1, 2).
2. Team ghi lẫn đơn vị (`0,2h`, `12 phút`, `1h30`): quy về giờ trước khi tính (Task 1).
3. SLA ghi `0.98` không có `%`, hoặc `2 ngày`, `<0.2h`: coi là không đọc được và báo, không tính sai âm thầm (Task 1).
4. Team vừa lưu sau khi Trưởng phòng mở trang: dùng bản mới tải lại, không dùng bản cũ (Task 2).
5. Tải lại lỗi mạng: báo lỗi cạnh nút, giữ nguyên chữ đang gõ (Task 2).

---

### Task 1: Hàm `deptStats`

**Files:**
- Modify: `packages/shared/src/report.ts` (thêm `stat` vào `ReportField`)
- Create: `packages/shared/src/report-stats.ts`; export trong `packages/shared/src/index.ts` ngay sau `./report`
- Test: `packages/shared/src/report-stats.test.ts`

**Interfaces:**
- Produces:

```ts
// report.ts, trong ReportField: cách tính khi thống kê Cả phòng; không có = ghép dòng.
stat?: 'percent' | 'hours';

// report-stats.ts
export interface TeamNote { name: string; fields: Record<string, string> }
export interface DeptStats {
  /** Chỉ chứa ô có kết quả; ô vắng mặt thì giữ nguyên chữ Cả phòng. */
  values: Record<string, string>;
  /** Chỉ ô trung bình: team bị bỏ khỏi phép tính, theo thứ tự ô rồi thứ tự team. */
  missing: { label: string; teams: string[] }[];
}
export function deptStats(type: ReportType, teams: readonly TeamNote[]): DeptStats;
```

Gán `stat: 'percent'` cho `sla`, `mrSla`, `qrSla`, `qrRepeat`; `stat: 'hours'` cho `mttr`, `mrMttr`, `qrMttr`.

- [ ] **Step 1: Viết test fail**

```ts
import { describe, expect, it } from 'vitest';
import { deptStats } from './report-stats';

/** 3 team T1, T2, T3 cùng một ô. */
const three = (key: string, ...v: string[]) => v.map((x, i) => ({ name: `T${i + 1}`, fields: { [key]: x } }));

describe('deptStats: trung bình', () => {
  it.each([
    ['WR', 'mttr', ['0.2h', '0.22h', '0.21h'], '0.21h'],
    ['WR', 'mttr', ['0,2 giờ', '12 phút', '0.2'], '0.2h'],
    ['MR', 'mrMttr', ['1h30', '1 giờ 30 phút', '90p'], '1.5h'],
    ['WR', 'sla', ['98%', '99 %', '99'], '98.67%'],
    ['MR', 'mrSla', ['100%', '100%', '100%'], '100%'],
    ['QR', 'qrRepeat', ['0%', '0', '3%'], '1%'],
  ] as const)('%s %s %j = %s', (type, key, v, want) => {
    expect(deptStats(type, three(key, ...v)).values[key]).toBe(want);
  });

  it('team trống hoặc không đọc được: tính trên team còn lại và báo tên', () => {
    const r = deptStats('QR', three('qrSla', '98%', '', 'tốt'));
    expect(r.values.qrSla).toBe('98%');
    expect(r.missing).toContainEqual({ label: 'SLA trung bình', teams: ['T2', 'T3'] });
  });

  it.each([
    ['sla', '0.98'], ['sla', '120%'], ['sla', '98/100'], ['sla', '<98%'],
    ['mttr', '2 ngày'], ['mttr', '<0.2h'], ['mttr', '1.234,5h'],
  ])('%s "%s" không đọc được: không có trong values', (key, v) => {
    const r = deptStats('WR', three(key, v, v, v));
    expect(r.values).not.toHaveProperty(key);
    expect(r.missing.some((m) => m.teams.join() === 'T1,T2,T3')).toBe(true);
  });
});

describe('deptStats: ghép dòng', () => {
  it('ô dài: tên team một dòng, nội dung dòng sau, bỏ team trống', () => {
    expect(deptStats('WR', three('vanDe', '- A\n- B', '  ', '- C')).values.vanDe).toBe('T1:\n- A\n- B\nT3:\n- C');
  });

  it('Backlog một dòng, nối bằng "; "', () => {
    expect(deptStats('MR', three('mrBacklog', '5 ticket', '3', '2')).values.mrBacklog).toBe('T1: 5 ticket; T2: 3; T3: 2');
  });

  it('không cắt khi vượt 2.000 ký tự', () => {
    const long = 'a'.repeat(1000);
    expect(deptStats('QR', three('qrXuHuong', long, long, long)).values.qrXuHuong!.length).toBeGreaterThan(3000);
  });

  it('cả 3 team trống: không có trong values, không báo thiếu', () => {
    const r = deptStats('WR', three('ceo', '', '', ''));
    expect(r.values).toEqual({});
    expect(r.missing.map((m) => m.label)).toEqual(['SLA đạt', 'MTTR']);
  });
});

it('chỉ ô mục I: bỏ KPI tháng mục II và chữ riêng của team; YR rỗng', () => {
  const all = { mrSla: '98%', mrKpiSla: '98%', mrKpiRepeat: '3%', mrHeThong: 'x', mrXuHuong: 'tăng' };
  expect(Object.keys(deptStats('MR', [{ name: 'T1', fields: all }]).values)).toEqual(['mrSla', 'mrXuHuong']);
  expect(deptStats('YR', [{ name: 'T1', fields: { yrKeHoach: 'x' } }])).toEqual({ values: {}, missing: [] });
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/shared exec vitest run src/report-stats.test.ts`
Expected: FAIL, không tìm thấy `./report-stats`.

- [ ] **Step 3: Viết `stat` và `deptStats`**

Duyệt `REPORT_FIELDS[type].summary` có `section === 'I'`. Đọc số phải khớp toàn bộ chuỗi đã trim, không phân biệt hoa thường; số là `\d+([.,]\d+)?`.
- `percent`: số, `%` tùy chọn. Không đọc được khi > 100, hoặc khi thiếu `%` mà 0 < số ≤ 1.
- `hours`: số trần = giờ; `h`, `giờ`, `tiếng` = giờ; `phút`, `ph`, `p`, `m` = phút; dạng ghép giờ rồi phút, đơn vị phút tùy chọn (`1h30`).

- [ ] **Step 4: Chạy lại, đạt**

Run: `pnpm --filter @ts24-htkh/shared exec vitest run src/report-stats.test.ts src/report.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/report.ts packages/shared/src/report-stats.ts packages/shared/src/report-stats.test.ts packages/shared/src/index.ts
git commit -m "feat(shared): thống kê mục I Cả phòng từ chữ của 3 team"
```

### Task 2: Nút Thống kê trên màn hình

**Files:**
- Modify: `apps/web/src/features/reports/NotesForm.tsx`, `apps/web/src/features/reports/ReportsScreen.tsx`, `apps/web/src/app/reports.css`
- Modify: `docs/specs/bao-cao-wr-mr-qr.md` (thêm mục "Thống kê Cả phòng" sau "Nội dung chữ": bảng ô, quy tắc đọc số, team thiếu, chỉ Lưu mới ghi)
- Test: `apps/web/src/features/reports/ReportsScreen.stats.test.tsx` (file mới; file test cũ đã 347 dòng)

**Interfaces:**
- Consumes: `deptStats(type, teams: { name, fields }[]): { values, missing }` từ `@ts24-htkh/shared`; `apiClient.reports.preview(type, start)`; `actions.ask`.
- Produces: `NotesForm` thêm prop `stats?: { onRun: () => void; note: string | null; error: string | null }`; không truyền thì không có nút.

Câu chữ cố định:

| Chỗ | Chữ |
|---|---|
| Nút | `Thống kê` |
| Tiêu đề hộp | `Thống kê từ 3 team?` |
| Lời nhắn | `Các ô mục I của Cả phòng sẽ được thay bằng số liệu đã lưu của 3 team. Bấm Lưu sau đó mới ghi lại.` |
| Nút xác nhận | `Thống kê` |
| Xong, đủ số | `Đã điền mục I từ dữ liệu đã lưu của 3 team. Kiểm tra rồi bấm Lưu.` |
| Xong, thiếu số | câu trên + ` Chưa tính được: SLA đạt (iBHXH); MTTR (iBHXH, iXHD). Ô trống hoặc không đúng dạng 98%, 0.2h.` |
| `values` rỗng | `3 team chưa có dữ liệu mục I để thống kê.` |

- [ ] **Step 1: Viết test fail**

Dựng như `ReportsScreen.test.tsx` (mock `next/navigation`, giờ giả `2026-11-23T03:00:00Z`, `HEAD`, `MANAGER`, `asHead`, `confirmDialog`). `TEAMS` là TaxOnline, iBHXH, iXHD. `scopes(dept, t1, t2, t3)` tạo 4 `scopeNote`, phạm vi Cả phòng có `version: 3`. `run()` bấm nút Thống kê rồi bấm Thống kê trong hộp thoại.

```tsx
const mttr = () => screen.getByLabelText('MTTR', { selector: 'input' });
const DEPT = { sla: 'cũ', mttr: 'cũ', ceo: 'giữ' };

it('mở trang hiện bản lưu cuối; bấm nút hỏi trước, Hủy thì không đổi', async () => {
  // load trả scopes(DEPT, {sla:'98%'}, {}, {})
  expect(screen.getByLabelText('SLA đạt')).toHaveValue('cũ');
  fireEvent.click(screen.getByRole('button', { name: 'Thống kê' }));
  const ask = screen.getByRole('dialog', { name: 'Thống kê từ 3 team?' });
  fireEvent.click(within(ask).getByRole('button', { name: 'Hủy' }));
  expect(screen.getByLabelText('SLA đạt')).toHaveValue('cũ');
  expect(load).toHaveBeenCalledTimes(1);
});

it('dùng bản team vừa lưu, không tự lưu; Lưu gửi giá trị mới và version mới', async () => {
  // lần 1: scopes(DEPT, {}, {}, {}); lần 2: Cả phòng version 4,
  // team {sla:'98%',mttr:'0.2h',backlog:'5'}, {sla:'99%',mttr:'0.22h',backlog:'3'}, {sla:'99%',mttr:'0.21h',backlog:'2'}
  await run();
  await waitFor(() => expect(screen.getByLabelText('SLA đạt')).toHaveValue('98.67%'));
  expect(mttr()).toHaveValue('0.21h');
  expect(screen.getByLabelText('Backlog cuối tuần')).toHaveValue('TaxOnline: 5; iBHXH: 3; iXHD: 2');
  expect(screen.getByLabelText('Hỗ trợ cần từ CEO (nếu có)')).toHaveValue('giữ');
  expect(screen.getByRole('status')).toHaveTextContent('Kiểm tra rồi bấm Lưu.');
  expect(save).not.toHaveBeenCalled();
  // bấm Lưu và xác nhận
  expect(save.mock.calls[0]![1]).toMatchObject({ scope: DEPT_SCOPE, expectedVersion: 4, fields: { sla: '98.67%', mttr: '0.21h', ceo: 'giữ' } });
});

it('thiếu số: báo tên ô và team', async () => {
  // team {sla:'98%',mttr:'0.2h'}, {mttr:'chậm'}, {sla:'100%'}
  await run();
  expect(await screen.findByRole('status')).toHaveTextContent('Chưa tính được: SLA đạt (iBHXH); MTTR (iBHXH, iXHD).');
  expect(screen.getByLabelText('SLA đạt')).toHaveValue('99%');
});

it('3 team chưa có gì: giữ nguyên ô, báo chưa có dữ liệu, Lưu vẫn tắt', async () => {
  await run();
  expect(await screen.findByRole('status')).toHaveTextContent('3 team chưa có dữ liệu mục I để thống kê.');
  expect(screen.getByLabelText('SLA đạt')).toHaveValue('cũ');
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
});

it('tải lại lỗi: báo ở mục I, giữ chữ đang gõ', async () => {
  // gõ SLA 'của tôi', lần tải 2 reject ApiError('INTERNAL', 500, 'Lỗi hệ thống')
  await run();
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Lỗi hệ thống');
  expect(alert.closest('section')).toContainElement(screen.getByLabelText('SLA đạt'));
  expect(screen.getByLabelText('SLA đạt')).toHaveValue('của tôi');
});

it('đổi tab thì thông báo thống kê mất', async () => {
  // 3 team trống nên không có chữ chưa lưu
  await run();
  await screen.findByRole('status');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  expect(screen.queryByText(/3 team chưa có dữ liệu/)).not.toBeInTheDocument();
});

it.each(['Tuần (WR)', 'Tháng (MR)', 'Quý (QR)'])('%s: nút chỉ có ở tab Cả phòng', async (label) => {
  fireEvent.click(screen.getByRole('button', { name: label }));
  await screen.findByRole('tab', { name: 'Cả phòng' });
  expect(screen.getByRole('button', { name: 'Thống kê' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  expect(screen.queryByRole('button', { name: 'Thống kê' })).not.toBeInTheDocument();
});

it('Năm (YR) và Quản lý: không có nút', async () => {
  expect(screen.queryByRole('button', { name: 'Thống kê' })).not.toBeInTheDocument(); // kiểm cả hai trường hợp
});
```

- [ ] **Step 2: Chạy, thấy fail**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/reports/ReportsScreen.stats.test.tsx`
Expected: FAIL, không thấy nút `Thống kê`.

- [ ] **Step 3: Viết code**

- `NotesForm`: ở mục I, khi có `stats`, tiêu đề và nút (`btn btn-secondary`, tắt khi `busy`) nằm chung một hàng `.notes-head`, tự xuống dòng ở 375px. `stats.error` (`role="alert"`, `banner-error`) và `stats.note` (`role="status"`, `muted`) nằm ngay dưới hàng này, trong cùng `<section>`.
- `ReportsScreen`: chỉ truyền `stats` khi `curScope === DEPT_SCOPE`. `errorAt` thêm giá trị `'stats'`. `run` gọi preview mới, tính `deptStats` với `teams` theo thứ tự `preview.teams` (tên là `shortName`), `setPreview`, rồi trộn `values` vào `draft`. Khi trộn, so với bản Cả phòng **vừa tải**: ô giống bản đã lưu thì bỏ khỏi `draft`; ô đang gõ ngoài mục I giữ nguyên. Dùng chung quy tắc bỏ key này với `onChange`, không chép lại.
- Xóa thông báo thống kê khi đổi loại, kỳ, tab (trong `guard`) và khi lưu xong.

- [ ] **Step 4: Chạy lại, đạt**

Run: `pnpm --filter @ts24-htkh/web exec vitest run src/features/reports src/app`
Expected: PASS, gồm test cũ và test vùng chạm.

- [ ] **Step 5: Cập nhật `docs/specs/bao-cao-wr-mr-qr.md`, chạy `graphify update .`, commit**

```bash
git add apps/web/src/features/reports apps/web/src/app/reports.css docs/specs/bao-cao-wr-mr-qr.md
git commit -m "feat(web): nút Thống kê điền mục I bảng Cả phòng"
```

### Task 3: Kiểm toàn repo, review, nghiệm thu

- [ ] **Step 1:** `pnpm turbo lint typecheck test` và `pnpm depcruise`. Expected: đạt, không cảnh báo mới.
- [ ] **Step 2:** Một subagent reviewer xem cả nhánh so với `main`. Lỗi Critical/Important: viết test fail tái hiện trước, sửa, commit `fix(...)`.
- [ ] **Step 3:** Chạy web local với DB local, nhập chữ 3 team bằng dữ liệu giả, bấm Thống kê ở WR, MR, QR. Chụp desktop 1440 và 375px, sáng và tối; chụp app Tauri (`dev:desktop`).
- [ ] **Step 4:** Lưu Cả phòng rồi tải xlsx của WR, MR, QR; kiểm ô mục I khớp màn hình, chữ ghép không bị che.
- [ ] **Step 5:** Gửi ảnh cho người dùng duyệt. Dừng: push, mở PR và merge chỉ khi người dùng đồng ý.
