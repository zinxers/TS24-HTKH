# Mốc 10a: Lịch làm việc Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trưởng phòng tạo lịch làm việc tháng theo luật phòng, sửa tay từng ô, công bố, xuất Excel 2 sheet như file mẫu T12; mọi người xem bản công bố ở `/schedule`.

**Architecture:** Thuật toán tạo lịch, cập nhật nhân sự, bộ kiểm luật và kỳ cao điểm là hàm thuần trong `@ts24-htkh/shared` (dùng chung web và server). Bảng `work_schedule` mỗi tháng một dòng (`draft`/`published` jsonb, khóa lạc quan bằng `version`). `ScheduleService` trong `core`; file Excel dựng ở `xlsx-report` từ mẫu `templates/lich-lam-viec.xlsx`, cùng cách `reconcile-sheet.ts`.

**Tech Stack:** TypeScript strict, zod, postgres.js, Supabase migrations, Next.js route handlers, React, fflate, vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-moc-10a-lich-lam-viec-design.md` (đã duyệt, gồm mục 13). Mockup: `docs/superpowers/specs/2026-12-02-moc-10a-lich-lam-viec-mockup.html`.

## Global Constraints

- Nhánh `feat/moc-10a-lich-lam-viec` (đã có commit spec). Conventional Commits, scope là package. Mỗi task một commit đúng message ghi ở task. Không push `main`.
- Không sửa, không commit gì trong `D:\Downloads\AI\HTKH-KPI`; `D:\Downloads\AI\TEMPLATES\` chỉ đọc. Không xóa file người dùng.
- Không thêm package hay dependency. `pnpm depcruise` sạch.
- Kỳ cao điểm: ngày 19–21 mọi tháng; ngày 25–31 mọi tháng; 15/03–30/03. Theo ngày dương lịch của chính ô.
- Mỗi chiều tối đa 2 Quản lý OFF; đúng 2 Quản lý làm sáng T7; Quản lý = vai trò `head` hoặc `manager`.
- Luật chỉ cảnh báo, không chặn lưu hay công bố.
- Chữ hiển thị ô đúng: `Làm việc`, `OFF CHIỀU`, `OFF`. Thông báo lỗi tiếng Việt, không lộ SQL/stack.
- Khóa lạc quan dùng cột `version integer` như `report_note` (thay cho so `updated_at` ghi ở spec mục 13: cùng mục đích, tránh lỗi độ chính xác micro giây). Thông báo 409: `Lịch vừa được sửa ở nơi khác, tải lại trang`.
- Mọi thao tác ghi trên giao diện qua `ConfirmDialog`. File vượt khoảng 200 dòng thì tách. `.claude/rules/*.md` áp dụng theo vùng code.
- `graphify query` trước khi tìm code; `graphify update .` sau khi sửa code.

## Review Focus

1. Tháng có 5 tuần (01/2027: thứ Sáu 1, 8, 15, 22, 29): web, kiểm luật và Excel đúng 25 ô ngày; merge và công thức đúng cột. Test ở Task 2 và Task 6.
2. Ô T3 nằm ở tháng trước (tuần có thứ Sáu ngày 1: Thứ 3 là 29 tháng trước, cao điểm): cao điểm tính theo ngày của ô. Test ở Task 1.
3. Người bị khóa giữa hai tháng và người mới: tạo tháng sau không lỗi, người cũ bị bỏ, người mới được xếp. Test ở Task 3.
4. Hai tab cùng sửa nháp: tab cũ lưu/công bố/tạo lại/cập nhật nhân sự đều nhận 409, không ghi đè. Test ở Task 5.
5. PUT nháp có tập `userId` hoặc số tuần khác nháp hiện tại: 400, nháp không đổi. Test ở Task 5.

---

### Task 1: Kiểu, schema và kỳ cao điểm (shared)

**Files:**
- Create: `packages/shared/src/schedule/plan.ts`, `packages/shared/src/schedule/peak.ts`, `packages/shared/src/schedule/index.ts`, `packages/shared/src/schemas/schedule.ts`
- Test: `packages/shared/src/schedule/peak.test.ts`, `packages/shared/src/schemas/schedule.test.ts`
- Modify: `packages/shared/src/index.ts` (export `./schedule`, `./schemas/schedule`), `packages/shared/eslint.config.js` (thêm `src/schedule/*.ts` vào mục chặn `Date`)

**Interfaces:**
- Produces:
  - `type PmDay = 0 | 1 | 2 | 3` (Thứ 3..Thứ 6); `type ScheduleDay = 0 | 1 | 2 | 3 | 4` (4 = Thứ 7); `type ScheduleRole = 'head' | 'manager' | 'staff'`
  - `interface ScheduleWeek { sat: boolean; pm: PmDay | null }`
  - `interface SchedulePerson { userId: string; name: string; role: ScheduleRole; teamId: string | null; teamName: string | null; weeks: ScheduleWeek[] }`
  - `interface SchedulePlan { month: YearMonth; weeks: IsoDate[]; people: SchedulePerson[] }`
  - `type ScheduleStatus = 'none' | 'draft' | 'published' | 'changed'`
  - `isManager(p: { role: ScheduleRole }): boolean`
  - `scheduleDay(friday: IsoDate, d: ScheduleDay): IsoDate` (0 = T3 = thứ Sáu − 3 ngày … 4 = T7)
  - `peakLabel(d: IsoDate): string | null` — `'Quyết toán thuế'` (15–30/03, ưu tiên khi trùng), `'Cao điểm thuế'` (19–21), `'Cao điểm iBHXH/iXHD'` (25–31); `isPeak(d) = peakLabel(d) !== null`
  - `cellText(w: ScheduleWeek, d: ScheduleDay): 'Làm việc' | 'OFF CHIỀU' | 'OFF'`
  - zod: `yearMonthSchema` (`/^\d{4}-(0[1-9]|1[0-2])$/`, thông báo `Tháng không hợp lệ`), `schedulePlanSchema`, `scheduleDraftPutSchema = { plan, version: int ≥ 1 }`, `scheduleVersionSchema = { version }`, `scheduleFileQuerySchema = { version: 'published' | 'draft' }` (mặc định `published`)

- [ ] **Step 1: Viết test fail**
  - `peak.test.ts`: `isPeak` true cho `'2026-12-19'`, `'2026-12-21'`, `'2026-12-25'`, `'2026-12-31'`, `'2026-03-15'`, `'2026-03-30'`; false cho `'2026-12-18'`, `'2026-12-22'`, `'2026-12-24'`, `'2026-03-14'`, `'2026-04-15'`. `scheduleDay('2027-01-01', 0) === '2026-12-29'` và `isPeak` của nó true. `scheduleDay('2026-12-04', 4) === '2026-12-05'`. `cellText({sat:true,pm:1},1) === 'OFF CHIỀU'`, `cellText({sat:true,pm:1},0) === 'Làm việc'`, `cellText({sat:false,pm:null},4) === 'OFF'`.
  - `schedule.test.ts`: `schedulePlanSchema` từ chối `pm: 4`; từ chối người có `weeks.length` khác `plan.weeks.length`; `yearMonthSchema` từ chối `'2026-13'`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL (module chưa có).
- [ ] **Step 3:** Viết các file. Dùng hàm trong `date.ts`, không dùng `Date`. `schedulePlanSchema` kiểm độ dài bằng `.superRefine`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/shared lint typecheck test` → PASS.
- [ ] **Step 5:** Commit `feat(shared): kiểu lịch làm việc, schema và kỳ cao điểm`

### Task 2: Thuật toán tạo lịch (shared)

**Files:**
- Create: `packages/shared/src/schedule/build.ts`, `packages/shared/src/schedule/fixtures.ts` (21 người như file mẫu T12, chỉ dùng trong test; không export từ `index.ts`)
- Test: `packages/shared/src/schedule/build.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `interface ScheduleMember { userId: string; name: string; role: ScheduleRole; teamId: string | null; teamName: string | null; teamOrder: number /* sort_order; Trưởng phòng = 0 */ }`
  - `buildSchedulePlan(month: YearMonth, members: ScheduleMember[], prev: SchedulePlan | null): SchedulePlan`
  - `plannedPm(plan: SchedulePlan, prev: SchedulePlan | null): (PmDay | null)[][]` — ngày OFF chiều dự kiến trước bước xử lý cao điểm, `[người][tuần]` (dùng ở Task 6)
  - `placeNewPerson(plan: SchedulePlan, member: ScheduleMember): ScheduleWeek[]` (dùng ở Task 3)

Thuật toán đúng spec mục 6; thứ tự áp dụng:
```
thứ tự dòng: head; rồi theo teamOrder: manager (theo tên), staff (giữ thứ tự prev; người mới cuối, theo tên 'vi')
sat: có trong prev → sat[0] = !(sat tuần cuối prev), rồi đảo mỗi tuần
     tháng đầu: danh sách QL [head, QL team 1, team 2, ...], vị trí chẵn làm T7 tuần 1;
                NV vị trí j trong team, j chẵn làm T7 tuần 1
     người mới khi có prev: làm T7 tuần 1 nếu phía "làm tuần 1" trong team ít người hơn; hòa → xét cả phòng; vẫn hòa → nghỉ
pm dự kiến: có prev và có tuần làm T7 trong prev → (pm của tuần làm T7 cuối prev + 1) mod 4, +1 mỗi tuần làm T7 tiếp theo
            không có: nhóm (team, QL|NV, phía T7 tuần 1), hạng r → bắt đầu (r + teamOrder) mod 4, +1 mỗi tuần làm T7
mỗi tuần, duyệt theo thứ tự dòng:
  giữ ngày dự kiến nếu không cao điểm và (không phải QL hoặc số QL OFF chiều đó < 2)
  ngược lại chọn ngày hợp lệ có ít người OFF nhất; hòa → ngày gần nhất sau ngày dự kiến (vòng tròn)
  không ngày nào hợp lệ → bỏ điều kiện cao điểm (giữ điều kiện QL nếu được), ngày ít người OFF nhất
```

- [ ] **Step 1: Viết test fail** `build.test.ts`, dùng `fixtures.ts`:
  - `buildSchedulePlan('2026-12', T12, null)`: `weeks` = `['2026-12-04','2026-12-11','2026-12-18','2026-12-25']`; mỗi tuần đúng 2 QL `sat`; tuần 1 hai QL làm T7 là Trưởng phòng và QL team 2; mọi người mọi tuần `sat === (pm !== null)`; mỗi chiều ≤ 2 QL `pm`; không ai `pm` vào `2026-12-25`; tuần 1–3, trong mỗi nhóm (team × QL/NV) những người `sat`, số người theo từng ngày chênh nhau ≤ 1.
  - `buildSchedulePlan('2027-01', T12, dec)`: 5 tuần; `sat[0] === !dec…sat[3]` cho mọi người; người có `pm` tuần làm T7 cuối tháng 12 là `d`, nếu ngày `(d+1)%4` của tuần làm T7 đầu tháng 1 không cao điểm thì `pm === (d+1)%4`; tuần `2027-01-29` (T3–T6 = 26–29/01, đều cao điểm) vẫn có `pm` cho người làm T7 và ≤ 2 QL mỗi chiều.
  - Thứ tự dòng: dòng 0 là Trưởng phòng, rồi QL team 1, NV team 1, …; tháng 1 giữ đúng thứ tự NV như `dec`.
  - `plannedPm(dec, null)` khác `pm` thực tế đúng ở các ô bị đổi vì cao điểm (tuần 4), và bằng `pm` ở tuần 1.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test -- build` → FAIL.
- [ ] **Step 3:** Viết `build.ts`, tách hàm nhỏ (`orderMembers`, `satSeries`, `startPm`, `placeWeek`).
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/shared lint typecheck test` → PASS.
- [ ] **Step 5:** Commit `feat(shared): thuật toán tạo lịch làm việc tháng`

### Task 3: Cập nhật nhân sự và bộ kiểm luật (shared)

**Files:**
- Create: `packages/shared/src/schedule/sync.ts`, `packages/shared/src/schedule/check.ts`
- Test: `packages/shared/src/schedule/sync.test.ts`, `packages/shared/src/schedule/check.test.ts`

**Interfaces:**
- Consumes: Task 1, Task 2 (`ScheduleMember`, `placeNewPerson`).
- Produces:
  - `syncSchedulePeople(plan: SchedulePlan, members: ScheduleMember[]): SchedulePlan` — thêm người mới (qua `placeNewPerson`), bỏ người không còn trong `members`, cập nhật `name`/`role`/`teamId`/`teamName`; ô người cũ giữ nguyên; sắp lại thứ tự dòng theo luật Task 2.
  - `type ScheduleWarningKind = 'sat-managers' | 'pm-managers' | 'hours' | 'peak'`
  - `interface ScheduleWarning { kind: ScheduleWarningKind; week: number; day?: ScheduleDay; userId?: string; message: string }`
  - `checkSchedulePlan(plan: SchedulePlan): ScheduleWarning[]` — sắp theo tuần, rồi theo thứ tự kind ở trên.

- [ ] **Step 1: Viết test fail**
  - `sync.test.ts`: bỏ 1 NV khỏi `members` → mất khỏi plan; thêm 1 NV team 2 → dòng cuối team 2, `sat === (pm !== null)` mọi tuần, ô người khác giống hệt trước; đổi tên một người → `name` đổi, ô không đổi.
  - `check.test.ts` (đúng chữ):
    - 3 QL làm T7 tuần 2 tháng 12 → `{kind:'sat-managers', week:1, day:4, message:'T7 12/12: 3 Quản lý trực (yêu cầu 2)'}`
    - 3 QL `pm=1` tuần 2 → `message:'Chiều T4 09/12: 3 Quản lý nghỉ (tối đa 2)'`
    - `sat:true, pm:null` tuần 2 → `{kind:'hours', userId, message:'Nhân Viên 1A tuần 2: lệch 40h'}`; `sat:false, pm:0` cũng `hours`
    - `pm=3` tuần 4 → `{kind:'peak', message:'Nhân Viên 1A OFF chiều T6 25/12 (cao điểm)'}`
    - plan từ `buildSchedulePlan('2026-12', T12, null)` → `[]`
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test -- sync check` → FAIL.
- [ ] **Step 3:** Viết `sync.ts`, `check.ts`; export từ `schedule/index.ts`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/shared lint typecheck test` → PASS.
- [ ] **Step 5:** Commit `feat(shared): cập nhật nhân sự và kiểm luật lịch làm việc`

### Task 4: Bảng `work_schedule` và repository (db)

**Files:**
- Create: `supabase/migrations/<timestamp>_work_schedule.sql` (bằng `pnpm supabase migration new work_schedule`), `packages/db/src/repositories/work-schedule.repository.ts`
- Test: `packages/db/src/repositories/work-schedule.repository.db.test.ts`
- Modify: `packages/db/src/index.ts` (export), `packages/db/src/types.generated.ts` (sinh lại), `packages/db/src/repositories/audit-log.repository.ts` (`AuditAction` thêm `'schedule.create' | 'schedule.publish'`)

**Interfaces:**
- Produces:
  - `interface WorkScheduleRow { month: YearMonth; draft: SchedulePlan; published: SchedulePlan | null; version: number; updatedAt: string; publishedAt: string | null; publishedByName: string | null }`
  - `class WorkScheduleRepository { constructor(sql: Sql); find(month: YearMonth): Promise<WorkScheduleRow | null>; latestMonth(): Promise<YearMonth | null>; insert(month: YearMonth, draft: SchedulePlan, actorId: string): Promise<WorkScheduleRow>; saveDraft(month: YearMonth, draft: SchedulePlan, actorId: string, expectedVersion: number): Promise<WorkScheduleRow | null>; publish(month: YearMonth, actorId: string, expectedVersion: number): Promise<WorkScheduleRow | null> }` — `null` khi `version` lệch.

Migration (cột theo spec mục 5, thêm `version`; quyền như `report_note`):
```sql
create table public.work_schedule (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  draft jsonb not null,
  published jsonb,
  version integer not null default 1,
  created_by uuid not null references public.app_user (id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.app_user (id),
  updated_at timestamptz not null default now(),
  published_by uuid references public.app_user (id),
  published_at timestamptz
);
-- grant select, insert, update cho ts24_app; enable RLS; policy select/insert/update cho ts24_app; revoke all từ anon, authenticated
```
`saveDraft`/`publish`: `update … where month = $1 and version = $expected`, tăng `version`, `returning`; 0 dòng → `null`. `publish` chép `draft` sang `published`, đặt `published_by`, `published_at`. `publishedByName` lấy tên từ `app_user` (tên cột theo `user.repository.ts`).

- [ ] **Step 1: Viết test fail** (DB thật): insert → `version 1`, `published null`; `saveDraft(…, 1)` → `version 2`; gọi lại `saveDraft(…, 1)` → `null`, nháp không đổi; `publish(…, 2)` → `published` bằng nháp, `version 3`; `latestMonth()` trả tháng lớn nhất; insert trùng tháng ném lỗi.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/db test:db` → FAIL.
- [ ] **Step 3:** Viết migration, `pnpm supabase db reset`, `pnpm --filter @ts24-htkh/db gen:types`, viết repository.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/db test:db`, `pnpm check:rls`, `pnpm --filter @ts24-htkh/db lint typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(db): bảng work_schedule và WorkScheduleRepository`

### Task 5: Quyền và ScheduleService (core)

**Files:**
- Modify: `packages/core/src/policies/permissions.ts`, `packages/core/src/container.ts`, `packages/core/src/index.ts`
- Create: `packages/core/src/modules/schedule/schedule.policy.ts`, `schedule.service.ts`, `schedule.service.fakes.ts`
- Test: `packages/core/src/policies/permissions.test.ts`, `packages/core/src/modules/schedule/schedule.policy.test.ts`, `schedule.service.test.ts`

**Interfaces:**
- Consumes: Task 2–4; repository người dùng và team sẵn có (danh sách người đang hoạt động, team theo `sort_order`; thiếu hàm đọc thì thêm vào repository tương ứng, kèm test DB).
- Produces:
  - `type ScheduleAction = 'schedule.view' | 'schedule.view_draft' | 'schedule.edit'`; `canSchedule(actor: CurrentUser, action: ScheduleAction): boolean` — `view` mọi vai trò, còn lại chỉ `head`.
  - `SchedulePolicy.assert(actor, action)` ném `ForbiddenError`: `view_draft` → `'Chỉ Trưởng phòng được xem bản nháp'`, `edit` → `'Chỉ Trưởng phòng được sửa lịch'`.
  - `interface ScheduleView { month: YearMonth; status: ScheduleStatus; published: SchedulePlan | null; draft?: SchedulePlan; version?: number; publishedAt: string | null; publishedByName: string | null }` (`draft`, `version` chỉ có với Trưởng phòng)
  - `class ScheduleService`: `get(actor, month): Promise<ScheduleView>`; `create(actor, month)`, `saveDraft(actor, month, plan, version)`, `regenerate(actor, month, version)`, `syncPeople(actor, month, version)`, `publish(actor, month, version)` đều trả `Promise<ScheduleView>`.
  - Lỗi: tạo trùng `ConflictError('Tháng này đã có lịch')`; đã có tháng nào đó mà tháng liền trước chưa có `ValidationError('Phải tạo lịch tháng liền trước trước')`; không có lịch `NotFoundError('Tháng này chưa có lịch')`; version lệch `ConflictError('Lịch vừa được sửa ở nơi khác, tải lại trang')`; PUT có tập `userId` hoặc `weeks` khác nháp `ValidationError('Danh sách người hoặc tuần không khớp bản nháp, tải lại trang')`.
  - `status`: không có dòng → `none`; `published` null → `draft`; `draft` giống hệt `published` → `published`; còn lại `changed`.
  - `create` dùng nháp tháng liền trước làm `prev`; `audit_log` `schedule.create` khi tạo, `schedule.publish` khi công bố (`targetId` null, `detail: { month }`).

- [ ] **Step 1: Viết test fail**
  - `permissions.test.ts`, `schedule.policy.test.ts`: `head` được cả 3; `manager`, `staff` được `view`, bị chặn `view_draft` và `edit`.
  - `schedule.service.test.ts` (fakes theo kiểu `report.service.fakes.ts`): staff `get` không có `draft`/`version`; head `get` có; manager gọi từng hàm ghi → `ForbiddenError`; tạo 2027-06 khi chưa có tháng nào → OK; tạo 2027-08 khi chỉ có 2027-06 → `ValidationError`; tạo trùng → `ConflictError`; `saveDraft`, `regenerate`, `syncPeople`, `publish` với version cũ → `ConflictError` và nháp không đổi; `saveDraft` thiếu 1 người → `ValidationError`; `publish` ghi audit `schedule.publish`; `create` tháng 2027-07 gọi `buildSchedulePlan` với `prev` là nháp 2027-06.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test -- schedule permissions` → FAIL.
- [ ] **Step 3:** Viết policy và service; nối `scheduleService` trong `container.ts` (thêm vào interface `Container`).
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/core lint typecheck test`, `pnpm depcruise` → PASS.
- [ ] **Step 5:** Commit `feat(core): ScheduleService và quyền lịch làm việc`

### Task 6: Xuất Excel (xlsx-report + core)

**Files:**
- Create: `templates/lich-lam-viec.xlsx`, `packages/xlsx-report/src/schedule-sheet.ts`, `packages/xlsx-report/src/schedule-summary-sheet.ts`
- Test: `packages/xlsx-report/src/schedule-sheet.test.ts`, `packages/xlsx-report/src/schedule-summary-sheet.test.ts`, `packages/core/src/modules/schedule/schedule.service.file.test.ts`
- Modify: `packages/xlsx-report/src/index.ts`, `packages/xlsx-report/src/templates.test.ts` (có mẫu mới), `packages/core/src/modules/schedule/schedule.service.ts` (thêm `file`), `packages/core/src/modules/reports/template-store.ts` (đọc được mẫu mới), `apps/web/next.config.ts` (`outputFileTracingIncludes` có mẫu mới)

Mẫu `templates/lich-lam-viec.xlsx`: dựng một lần bằng script tạm trong scratchpad từ file mẫu T12 (bỏ mọi giá trị và công thức ở 2 sheet, bỏ `sharedStrings` không dùng; giữ `styles.xml`, `<cols>`, chiều cao dòng, tên sheet đổi được). Script không commit.

**Interfaces:**
- Consumes: Task 1–3 (`cellText`, `peakLabel`, `scheduleDay`, `plannedPm`, `isManager`), Task 5.
- Produces:
  - `interface ScheduleWorkbookData { plan: SchedulePlan; prevLastSat: Record<string, boolean>; prevLastSatLabel: string | null /* vd 'T7 T11 (28/11)' */; planned: (PmDay | null)[][] }`
  - `scheduleWorkbook(template: Uint8Array, d: ScheduleWorkbookData): Uint8Array`
  - `scheduleFileName(month: YearMonth): string` → `'Lich-lam-viec-T12.2026.xlsx'`
  - `ScheduleService.file(actor, month, which: 'published' | 'draft'): Promise<{ fileName: string; bytes: Uint8Array }>` — `published` cần `view` và bản công bố có (`NotFoundError('Tháng này chưa có lịch')`); `draft` cần `view_draft`.

Bố cục theo file mẫu T12; mã style `s` lấy từ mẫu. Với `n` tuần: A STT, B Team, C Chức vụ, D Họ tên, `5n` cột ngày từ E, rồi 3 cột "Số sáng T7 làm việc", "Số buổi OFF chiều", "Giờ công chuẩn/tuần". Sheet 1 tên `Lịch T{m}.{yyyy}` (vd `Lịch T12.2026`, `Lịch T1.2027`); dòng 1 `BẢNG PHÂN CÔNG LỊCH LÀM VIỆC THÁNG {mm}/{yyyy} - P. HTKH`; dòng 2 quy tắc; dòng 3–4 tiêu đề tuần/ngày (nhãn từ `peakLabel`); dòng người (Team trống ở dòng Trưởng phòng; tên ngắn team như trang `/team`); dòng `Quân số làm việc / trực ca (người)` (COUNTIF) và `Số Quản lý trực` (cộng IF đúng các dòng QL); chú thích 3 ký hiệu, `Người lập lịch` / `TP. Hỗ Trợ Khách Hàng`. Sheet 2 `Đối chiếu Team & Xoay tua`: 3 khối như mẫu, mọi số là công thức tham chiếu sheet 1; cột "Xử lý cao điểm & xoay tua" = các nhãn cao điểm trong tuần + `; đổi ngày OFF chiều: k người` (k = số ô `planned` khác `pm`), không có gì → `—`. Công thức ghi kèm giá trị đã tính như `reconcile-sheet.ts`.

- [ ] **Step 1: Viết test fail**
  - Tháng 12/2026 (4 tuần, 21 người): sheet 1 có merge `A1:AA1`, `E3:I3`, `T3:X3`; `D5` = tên Trưởng phòng; `Y5` có công thức `IF(I5="Làm việc",1,0)+IF(N5="Làm việc",1,0)+IF(S5="Làm việc",1,0)+IF(X5="Làm việc",1,0)`; `E26` có `COUNTIF(E5:E25,"Làm việc")` và giá trị bằng số người làm việc ô đó; ô `OFF CHIỀU` dùng đúng style của ô `OFF CHIỀU` trong mẫu.
  - Tháng 01/2027 (5 tuần): merge tuần 5 `Y3:AC3`; 3 cột tổng ở `AD`, `AE`, `AF`; sheet tên `Lịch T1.2027`.
  - Sheet 2: dòng tuần 1 tháng 12 liệt kê đúng 2 QL trực T7; ô "Xử lý cao điểm" tuần 4 tháng 12 chứa `Cao điểm iBHXH/iXHD`.
  - File `unzipSync` lại được, đủ 2 sheet.
  - `schedule.service.file.test.ts`: staff tải `draft` → `ForbiddenError`; tải `published` khi chưa công bố → `NotFoundError`; head tải `draft` → bytes không rỗng.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test` và `pnpm --filter @ts24-htkh/core test -- schedule.service.file` → FAIL.
- [ ] **Step 3:** Dựng mẫu; viết 2 file sheet, `scheduleWorkbook`, `ScheduleService.file`.
- [ ] **Step 4:** `pnpm turbo lint typecheck test --filter=@ts24-htkh/xlsx-report --filter=@ts24-htkh/core` → PASS. Mở file xuất (tháng 12/2026 từ fixture) bằng Excel một lần, chụp màn hình cho báo cáo.
- [ ] **Step 5:** Commit `feat(xlsx-report): xuất Excel lịch làm việc theo mẫu`

### Task 7: Route API và api-client (web)

**Files:**
- Create: `apps/web/src/app/api/v1/schedules/[month]/route.ts` (`GET`, `POST`), `[month]/draft/route.ts` (`PUT`), `[month]/regenerate/route.ts` (`POST`), `[month]/sync-people/route.ts` (`POST`), `[month]/publish/route.ts` (`POST`), `[month]/file/route.ts` (`GET`, header như `reports/reconcile/file/route.ts`)
- Modify: `apps/web/src/lib/api-client.ts`
- Test: route test theo mẫu route sẵn có; `apps/web/src/lib/api-client.test.ts`

**Interfaces:**
- Consumes: Task 5–6.
- Produces: `apiClient.schedule = { get(month): Promise<ScheduleView>; create(month); saveDraft(month, plan, version); regenerate(month, version); syncPeople(month, version); publish(month, version); file(month, which): Promise<{ fileName: string; blob: Blob }> }` (hàm ghi trả `Promise<ScheduleView>`).

- [ ] **Step 1: Viết test fail**: tháng `2026-13` → 400 `Tháng không hợp lệ`; chưa đăng nhập → 401; staff `PUT draft` → 403; head `PUT draft` version cũ → 409; staff `GET file?version=draft` → 403; api-client gọi đúng URL/body và đọc `filename*`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test -- schedules api-client` → FAIL.
- [ ] **Step 3:** Viết route mỏng: `requireUser()` → `parseVi(...)` → `getContainer().scheduleService.*`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web lint typecheck test`, `pnpm depcruise` → PASS.
- [ ] **Step 5:** Commit `feat(web): API lịch làm việc`

### Task 8: Màn hình `/schedule` (web)

**Files:**
- Create: `apps/web/src/app/(pages)/(app)/schedule/page.tsx`, `apps/web/src/features/schedule/ScheduleScreen.tsx`, `ScheduleTable.tsx`, `ScheduleToolbar.tsx`, `ScheduleWarnings.tsx`, `edit-cell.ts`
- Modify: `apps/web/src/components/shell/nav.ts`, `nav.test.ts` (mục `{ href: '/schedule', label: 'Lịch làm việc', icon: 'schedule' }`, mọi vai trò, sau `/kpi/rates`), icon trong `NavIcon`
- Test: `apps/web/src/features/schedule/edit-cell.test.ts`, `ScheduleScreen.test.tsx`

**Interfaces:**
- Consumes: Task 1, 3, 7.
- Produces: `toggleCell(plan: SchedulePlan, userId: string, week: number, day: ScheduleDay): SchedulePlan` — T3–T6: `pm === day` thì `pm = null`, ngược lại `pm = day`; T7: đảo `sat`. Không tự sửa phần khác (để cảnh báo `hours` hiện ra).

Theo mockup đã duyệt: chọn tháng (‹ ›; mặc định `scheduleMonthOf(hôm nay)`), nhãn trạng thái, `Bản công bố / Bản nháp` (chỉ head), bảng (Họ tên dính trái, dòng nhóm team, 2 dòng tổng), khung cảnh báo (bấm → cuộn và focus ô), nút `Cập nhật nhân sự`, `Tạo lại`, `Lưu nháp`, `Công bố` (head, qua `ConfirmDialog`; hộp Công bố ghi `Còn {n} cảnh báo`), `Tải Excel`, và `Tạo lịch tháng mm/yyyy` khi `none` (hộp xác nhận tháng đầu tiên ghi `Tháng đầu tiên: sau này không tạo được lịch các tháng trước tháng này.`). Nhân viên/Quản lý chỉ thấy bản công bố; không có → `Tháng này chưa có lịch`. Có sửa chưa lưu thì `beforeunload` hỏi. Ô sửa được là `<button>` có `aria-label` (vd `Nhân Viên 1A, Thứ 4 09/12: Làm việc`).

- [ ] **Step 1: Viết test fail**: `toggleCell` 3 trường hợp; `ScheduleScreen`: staff không thấy nút ghi và không thấy `Bản nháp`; head bấm ô T3 → ô thành `OFF CHIỀU`, khung cảnh báo đổi; bấm `Công bố` mở `ConfirmDialog` có `Còn 1 cảnh báo`; lỗi 409 hiện `Lịch vừa được sửa ở nơi khác, tải lại trang`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test -- schedule nav` → FAIL.
- [ ] **Step 3:** Viết component theo mockup, dùng token `globals.css`, `PageHead`, `ConfirmDialog` sẵn có.
- [ ] **Step 4:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web` → PASS. Chạy `pnpm supabase start` và web local; chụp `/schedule` ở 1440px và 375px, sáng và tối, Trưởng phòng (nháp) và Nhân viên (bản công bố). **Dừng, gửi ảnh cho người dùng duyệt.**
- [ ] **Step 5:** Commit `feat(web): màn hình lịch làm việc`

### Task 9: Tài liệu

**Files:**
- Create: `docs/specs/lich-lam-viec.md` (luật nghiệp vụ spec mục 3 và thuật toán mục 6; nguồn: văn bản người dùng 2026-12-02, file mẫu T12)
- Modify: `docs/architecture.md` (cây thư mục: `(app)/schedule`, `features/schedule`, `modules/schedule`, `work-schedule.repository.ts`, migration `work_schedule`, `templates/lich-lam-viec.xlsx`; bỏ "schedule (chưa dựng)"; đoạn mô tả module như `reports`)

- [ ] **Step 1:** Viết hai file, chạy `graphify update .`.
- [ ] **Step 2:** `pnpm turbo lint typecheck test` → PASS.
- [ ] **Step 3:** Commit `docs: tài liệu lịch làm việc Mốc 10a`

### Sau các task

- Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: viết test fail tái hiện rồi sửa.
- Báo cáo tiếng Việt: đã làm, chưa kiểm (Tauri, staging), người dùng cần tự kiểm (mở file Excel thật, so với cách phòng đang xếp).
