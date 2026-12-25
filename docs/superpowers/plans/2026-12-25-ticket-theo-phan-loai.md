# Bảng "Ticket theo phân loại" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/team` có bảng số ticket theo phân loại của từng người, ở tab từng team và tab "Tổng quan phòng".

**Architecture:** Tab team dùng `byPhanLoai` API đã trả. `DeptOverview` thêm `people` và `totals.byPhanLoai`, do một hàm thuần gộp từ các bảng team mà `overview()` đã tính. Web có một component bảng dùng chung cho hai tab; phần sắp xếp tách khỏi `TeamTable` để dùng lại.

**Tech Stack:** TypeScript strict, Next.js/React, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-ticket-theo-phan-loai-design.md`

## Global Constraints

- Nhánh `feat/ticket-theo-phan-loai` (đã có, chứa spec và plan). Mỗi task một commit, message đúng như ghi.
- Không migration, không đổi quyền, không đổi file Excel, không thêm dependency.
- Tiêu đề và tên bảng: `Ticket theo phân loại`. Cột: Họ tên · Team (chỉ cả phòng) · Tổng · ba phân loại theo thứ tự `PHAN_LOAI`.
- `team` rỗng hiện `Không thuộc team`; người có `active: false` có nhãn `Không hoạt động`.
- Không phần trăm, không tiền. Tên trong bảng mới không bấm được.
- Hành vi bảng Thành viên không đổi: test cũ của `TeamTable` giữ nguyên và phải đạt.
- Trước lần đọc code đầu tiên chạy `graphify query "<câu hỏi>"`; ghi quy tắc này vào prompt của subagent.

## Review Focus

1. Hai người trùng họ tên: phải là hai hàng, gộp theo `userId` (Task 1).
2. Người có cả dòng của team và dòng không thuộc team (vd Trưởng phòng cũ): một hàng, cộng đủ (Task 1).
3. Tài khoản đã xóa chỉ có dòng không thuộc team: vẫn có tên, không phải ô trống (Task 1).
4. Sắp xếp theo cột Team khi có người không thuộc team: không lỗi, xếp theo chữ đang hiện (Task 2).
5. Đổi kỳ khi mạng chậm: bảng mới cũng phải bị che như các bảng khác, không hiện số kỳ cũ (Task 3).

---

### Task 1: `people` trong tổng quan phòng

**Files:**
- Modify: `packages/shared/src/kpi-team.ts`, `packages/core/src/modules/kpi/team-kpi.service.ts` (`overview`)
- Create: `packages/core/src/modules/kpi/dept-people.ts`
- Test: `packages/core/src/modules/kpi/dept-people.test.ts`, `packages/core/src/modules/kpi/team-kpi.service.test.ts`
- Modify (để typecheck đạt): `apps/web/src/features/team/fixtures.test-utils.ts`

**Interfaces:**
- Consumes: `TeamKpiRow`, `Team`, `PhanLoaiCounts`; `UserStore.listActive({})` (mọi tài khoản chưa xóa); `KpiTeamStore.latestNames(null, range)`.
- Produces, trong `@ts24-htkh/shared`:

```ts
export interface DeptPersonRow {
  userId: string;
  fullName: string;
  avatarKey: string | null;
  /** Tài khoản chưa xóa và không bị khóa; chuyển team vẫn là true. */
  active: boolean;
  /** Team hiện tại; tài khoản đã xóa: team đầu tiên có ticket trong kỳ. null = "Không thuộc team". */
  team: Team | null;
  byPhanLoai: PhanLoaiCounts;
  total: number;
}
// DeptOverview: thêm `people: DeptPersonRow[]`; `totals` thêm `byPhanLoai: PhanLoaiCounts`.
```

- Produces, trong `dept-people.ts`:

```ts
export function deptPeople(input: {
  /** Theo sort_order. */
  tables: { team: Team; rows: TeamKpiRow[] }[];
  noTeamCells: { userId: string; phanLoai: string; count: number }[];
  noTeamNames: { userId: string; fullName: string }[];
  users: Pick<UserListRow, 'id' | 'full_name' | 'team_id' | 'status' | 'avatar_key'>[];
}): DeptPersonRow[];
```

- [ ] **Step 1: Viết test fail cho `deptPeople`.** Trong `dept-people.test.ts` viết helper `row`, `user` cho gọn. Các ca và kết quả:

| Tên test | Vào | Kết quả |
|---|---|---|
| chuyển team: một hàng, cộng ticket, team hiện tại | `u1` có 2 "Hỗ trợ sử dụng" ở A, 1 "Cấu hình phần mềm" ở B; tài khoản `active`, `team_id = B`, tên "Bảo Mới" | một hàng, `total 3`, `byPhanLoai` 2/1/0, `team` = B, `active true`, tên "Bảo Mới" |
| có cả dòng team và dòng không thuộc team | `u1` thuộc A có 2 ở A, `noTeamCells` có 1 | một hàng, `total 3`, `team` = A |
| Trưởng phòng | chỉ có trong `noTeamCells`, tài khoản `team_id null` | `team null`, `active true`, avatar của tài khoản |
| chưa có ticket | hàng của A toàn 0 | có mặt, `total 0` |
| bị khóa | `status 'locked'`, `team_id = A` | `active false`, `team` = A |
| đã xóa, có ticket ở A và B | không có trong `users`; hàng A tên "Bảo", hàng B tên "Bảo Mới" | `active false`, `team` = A, tên "Bảo", `avatarKey null` |
| đã xóa, chỉ có dòng không thuộc team | không có trong `users`, `noTeamNames` có "Cũ" | tên "Cũ", `team null`, `active false` |
| trùng họ tên | `u2`, `u1` cùng tên "An" | hai hàng, thứ tự `u1`, `u2` |
| sắp xếp | "Đạt", "Bảo", "Ánh" | "Ánh", "Bảo", "Đạt" |

- [ ] **Step 2: Viết test fail cho service.** Trong `team-kpi.service.test.ts`:
  - `userStore.listActive` của `Fake`: không truyền `teamId` thì trả mọi user.
  - Tham số `teamId` của helper `user` thành `string | null`; `Fake.users` thêm `user('H', 'Trưởng Phòng H', 'head', null)`.
  - Ca `overview` đang so `o.totals` bằng `toEqual`: thêm `byPhanLoai: { 'Hỗ trợ sử dụng': 5, 'Cấu hình phần mềm': 0, 'Lỗi hệ thống, lỗi tích hợp': 1 }`.
  - Ca mới:

```ts
it('people: mỗi người một hàng, khớp số người và tổng ticket của phòng', async () => {
  const o = await service.overview(H, RANGE);
  expect(o.people.map((p) => [p.fullName, p.team?.shortName ?? null, p.active, p.total])).toEqual([
    ['Ánh', 'TA', true, 0],
    ['Bảo Mới', 'TB', true, 3],
    ['Cường', 'TB', true, 0],
    ['Đạt', 'TA', false, 2],
    ['Trưởng Phòng H', null, true, 1],
  ]);
  expect(o.people).toHaveLength(o.totals.people);
  expect(Object.values(o.totals.byPhanLoai).reduce((a, b) => a + b, 0)).toBe(o.totals.total);
});
```

- [ ] **Step 3:** `pnpm --filter @ts24-htkh/core test dept-people team-kpi.service` → FAIL: chưa có `dept-people`, chưa có `people`.
- [ ] **Step 4: Cài đặt.** Thêm kiểu vào `shared`, viết `deptPeople`. Trong `overview()`, thêm `users.listActive({})` và `latestNames(null, range)` vào `Promise.all` sẵn có; `totals.byPhanLoai` cộng từ `people`. Cách tính `people`, `active` (số người) và các trường cũ giữ nguyên.
- [ ] **Step 5: Cập nhật fixture web.** `export` hàm `phanLoai`; `teamKpi().totals.byPhanLoai` cộng từ `rows`. `overview()` thêm `totals.byPhanLoai` = 18/6/3 và `people`:

| userId | fullName | team | active | ba phân loại | total |
|---|---|---|---|---|---|
| `p1` | Lê Thị An | `TEAMS[0]` | true | 10/2/0 | 12 |
| `p2` | Trần Bình | `TEAMS[1]` | false | 6/1/1 | 8 |
| `p3` | Vũ Cường | `TEAMS[2]` | true | 1/2/1 | 4 |
| `p4` | Phạm Dung | null | true | 1/1/1 | 3 |

- [ ] **Step 6:** Chạy lại lệnh Step 3 → PASS. `pnpm turbo typecheck` → PASS.
- [ ] **Step 7: Commit** `feat(core): số ticket theo phân loại của từng người trong tổng quan phòng`

### Task 2: Component bảng và phần sắp xếp dùng chung

**Files:**
- Create: `apps/web/src/features/team/sortable.tsx`, `apps/web/src/features/team/PhanLoaiTable.tsx`
- Modify: `apps/web/src/features/team/TeamTable.tsx` (dùng `sortable`), `apps/web/src/app/team.css`
- Test: `apps/web/src/features/team/PhanLoaiTable.test.tsx`

**Interfaces:**
- Consumes: `DeptPersonRow` và fixture `overview()` của Task 1.
- Produces:

```tsx
// sortable.tsx
export type Sort = { col: string; desc: boolean } | null;
/** `text`: so theo bảng chữ cái tiếng Việt, bấm lần đầu tăng dần. Cột số bấm lần đầu giảm dần. */
export interface SortCol<R> { name: string; value: (r: R) => string | number; text?: boolean }
export function sortRows<R>(rows: R[], cols: SortCol<R>[], sort: Sort): R[];
/** Hàng `<tr>` tiêu đề; cột đầu có class `name`, cột chữ khác có class `txt`. */
export function SortHead<R>(props: { cols: SortCol<R>[]; sort: Sort; onSort: (next: Sort) => void }): JSX.Element;

// PhanLoaiTable.tsx
export type PhanLoaiRow = Pick<TeamKpiRow, 'userId' | 'fullName' | 'avatarKey' | 'active' | 'byPhanLoai' | 'total'> & { team?: Team | null };
/** Tiêu đề và bảng; trả null khi `totals.total === 0`. */
export function PhanLoaiTable(props: {
  rows: PhanLoaiRow[];
  totals: { byPhanLoai: PhanLoaiCounts; total: number };
  showTeam?: boolean;
}): JSX.Element | null;
```

- [ ] **Step 1: Viết test fail** trong `PhanLoaiTable.test.tsx`, dữ liệu từ `overview()`:

```tsx
const { people, totals } = overview();
const table = () => screen.getByRole('table', { name: 'Ticket theo phân loại' });
const heads = () => within(table()).getAllByRole('columnheader').map((h) => h.textContent);
const names = () => [...table().querySelectorAll('tbody th')].map((th) => th.querySelector('.who')!.textContent);
const sortBy = (name: string) => fireEvent.click(within(table()).getByRole('button', { name }));
const cells = (sel: string) => [...table().querySelectorAll(`${sel} td`)].map((td) => td.textContent);

it('cả phòng: có cột Team, Tổng đứng trước ba phân loại, hàng Tổng ở cuối', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  expect(screen.getByRole('heading', { name: 'Ticket theo phân loại' })).toBeInTheDocument();
  expect(heads()).toEqual(['Họ tên', 'Team', 'Tổng', 'Hỗ trợ sử dụng', 'Cấu hình phần mềm', 'Lỗi hệ thống, lỗi tích hợp']);
  expect(cells('tbody tr:nth-child(1)')).toEqual(['TaxOnline', '12', '10', '2', '0']);
  expect(cells('tbody tr:nth-child(4)')[0]).toBe('Không thuộc team');
  expect(cells('tfoot tr')).toEqual(['', '27', '18', '6', '3']);
});

it('tab team: không có cột Team', () => {
  render(<PhanLoaiTable rows={people} totals={totals} />);
  expect(heads()).toEqual(['Họ tên', 'Tổng', 'Hỗ trợ sử dụng', 'Cấu hình phần mềm', 'Lỗi hệ thống, lỗi tích hợp']);
  expect(cells('tfoot tr')).toEqual(['27', '18', '6', '3']);
});

it('nhãn Không hoạt động; tên không bấm được; mọi th có scope', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  const off = within(table()).getByRole('row', { name: /Trần Bình/ });
  expect(off).toHaveClass('off');
  expect(off).toHaveTextContent('Không hoạt động');
  expect(table().querySelector('tbody button')).toBeNull();
  for (const th of table().querySelectorAll('th')) expect(th).toHaveAttribute('scope');
});

it('sắp xếp: chưa bấm giữ thứ tự API; số giảm dần trước, chữ tăng dần trước', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  expect(names()).toEqual(['Lê Thị An', 'Trần Bình', 'Vũ Cường', 'Phạm Dung']);
  sortBy('Lỗi hệ thống, lỗi tích hợp'); // bằng nhau giữ thứ tự API
  expect(names()).toEqual(['Trần Bình', 'Vũ Cường', 'Phạm Dung', 'Lê Thị An']);
  sortBy('Tổng');
  sortBy('Tổng');
  expect(names()).toEqual(['Phạm Dung', 'Vũ Cường', 'Trần Bình', 'Lê Thị An']);
  sortBy('Team');
  expect(within(table()).getByRole('columnheader', { name: 'Team' })).toHaveAttribute('aria-sort', 'ascending');
  const teams = [...table().querySelectorAll('tbody td.txt')].map((td) => td.textContent!);
  expect(teams).toEqual([...teams].sort((a, b) => a.localeCompare(b, 'vi')));
});

it('không ai có ticket: không hiện gì', () => {
  const { container } = render(<PhanLoaiTable rows={people} totals={{ ...totals, total: 0 }} showTeam />);
  expect(container).toBeEmptyDOMElement();
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test PhanLoaiTable` → FAIL: chưa có file.
- [ ] **Step 3: Tách `sortable.tsx`** từ `sortRows`, `sortBy` và `<thead>` của `TeamTable`; giữ nguyên markup nút, mũi tên và `aria-sort`. `TeamTable` chuyển sang dùng nó, cột "Họ tên" là `SortCol` có `text: true`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web test TeamTable` → PASS, không sửa test nào.
- [ ] **Step 5: Viết `PhanLoaiTable`.** Bảng nằm trong `.scroll-x`, class `team-table narrow phan-loai`. Ô tên dùng `.with-avatar`, `Avatar` 28 và `.team-tag` như bảng Thành viên, họ tên trong `<span className="who">`. Ô Team có class `txt`, hiện `shortName`, `title` là tên đầy đủ. Ô số có class `num`, dùng `fmtNumber`.
  CSS trong `team.css`: `.team-table .txt { text-align: left; }`; hai quy tắc riêng của `.team-table.members` ở 375px và ở màn cảm ứng (`.avatar` không co, `padding-block: 2px` cho tiêu đề) áp thêm cho `.team-table.phan-loai`.
- [ ] **Step 6:** `pnpm --filter @ts24-htkh/web test PhanLoaiTable TeamTable` → PASS.
- [ ] **Step 7: Commit** `feat(web): bảng ticket theo phân loại, tách phần sắp xếp dùng chung`

### Task 3: Gắn bảng vào hai tab

**Files:**
- Modify: `apps/web/src/features/team/TeamTable.tsx`, `apps/web/src/features/team/DeptOverviewPanel.tsx`
- Test: `apps/web/src/features/team/TeamTable.test.tsx`, `apps/web/src/features/team/DeptOverviewPanel.test.tsx`

**Interfaces:**
- Consumes: `PhanLoaiTable` của Task 2; fixture `overview()`, `phanLoai()` của Task 1.

- [ ] **Step 1: Viết test fail.**

`TeamTable.test.tsx`:

```tsx
describe('TeamTable: ticket theo phân loại', () => {
  const NAME = { name: 'Ticket theo phân loại' };

  it('bảng nằm sau bảng Thành viên, không có cột Team', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 3, byPhanLoai: phanLoai(1) })]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    const table = await screen.findByRole('table', NAME);
    expect(within(table).queryByRole('columnheader', { name: 'Team' })).toBeNull();
    expect(within(table).getByRole('row', { name: /Lê Thị An/ })).toHaveTextContent(/3111$/);
    const members = screen.getByRole('table', { name: 'Thành viên' });
    expect(members.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('team chưa có ticket trong kỳ: không có bảng', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 0, money: 0, days: 2 })]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    await screen.findByRole('table', { name: 'Thành viên' });
    expect(screen.queryByRole('table', NAME)).toBeNull();
  });

  it('đổi kỳ khi mạng chậm: bảng cũng bị che', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 3, byPhanLoai: phanLoai(1) })]));
    const { rerender } = render(<TeamTable teamId="t1" range={RANGE} />);
    await screen.findByRole('table', NAME);
    team.mockReturnValue(new Promise(() => undefined));
    rerender(<TeamTable teamId="t1" range={{ start: '2026-11-16', end: '2026-12-15' } as never} />);
    expect(screen.getByRole('table', { ...NAME, hidden: true }).closest('.stale')).toHaveAttribute('inert');
  });
});
```

`DeptOverviewPanel.test.tsx`:

```tsx
it('ticket theo phân loại của cả phòng: có cột Team, nằm sau bảng nhóm kênh, bị che khi đổi kỳ', async () => {
  const { rerender } = render(<DeptOverviewPanel range={RANGE} />);
  const table = await screen.findByRole('table', { name: 'Ticket theo phân loại' });
  expect(within(table).getByRole('row', { name: /Phạm Dung/ })).toHaveTextContent('Không thuộc team');
  expect(within(table).getByRole('row', { name: /^Tổng/ })).toHaveTextContent('27');
  const groups = screen.getByRole('table', { name: 'Nhóm kênh × team' });
  expect(groups.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  vi.mocked(apiClient.kpi.overview).mockReturnValue(new Promise(() => undefined));
  rerender(<DeptOverviewPanel range={{ start: '2026-09-16', end: '2026-10-15' } as never} />);
  expect(table.closest('.stale')).toHaveAttribute('inert');
});
```

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test TeamTable DeptOverviewPanel` → FAIL: không thấy bảng "Ticket theo phân loại".
- [ ] **Step 3: Gắn bảng** trong khối `stale` có sẵn, trước `TrendCard`: `TeamTable` đặt sau phần Thành viên và `MemberPanel`; `DeptOverviewPanel` đặt sau bảng Nhóm kênh × team, có `showTeam`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web test` → PASS toàn bộ. Test cũ nào tìm tên người trên cả trang mà nay gặp hai kết quả thì giới hạn vào bảng Thành viên, không đổi điều test kiểm.
- [ ] **Step 5: Commit** `feat(web): ticket theo phân loại ở tab team và Tổng quan phòng`

### Task 4: Kiểm tra và nghiệm thu

- [ ] **Step 1: Toàn repo.** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web` đạt; `graphify update .`.
- [ ] **Step 2: Chạy thật trên local** (DB seed). Trưởng phòng: ba tab team và Tổng quan phòng; hàng Tổng khớp thẻ "Ticket cả phòng". Quản lý: chỉ thấy team mình. Nhân viên: bị chặn.
- [ ] **Step 3: Chụp màn hình** hai tab, sáng và tối, ở web desktop, web 375px (cuộn trong khung, trang không tràn ngang, cột Họ tên đứng yên) và app Tauri (`pnpm --filter @ts24-htkh/desktop dev:desktop`).
- [ ] **Step 4: Review cả nhánh** so với `main` bằng một subagent reviewer. Lỗi Critical/Important: viết test fail tái hiện trước rồi sửa.
- [ ] **Step 5: Dừng, gửi ảnh cho người dùng duyệt.** Sau đó xin đồng ý từng việc: push nhánh và mở PR; merge khi CI xanh. Khi production ổn, đề xuất tag `v1.4.0`.
