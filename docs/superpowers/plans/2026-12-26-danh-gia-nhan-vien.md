# Đánh giá nhân viên hằng tháng Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Phó Trưởng phòng chấm điểm team mình trong app, Trưởng phòng sửa, duyệt bảng chung từng tháng và tải Excel đúng mẫu.

**Architecture:** Luật điểm là hàm thuần trong `@ts24-htkh/shared`. Bảng `staff_evaluation` giữ bản đang làm (mỗi người mỗi tháng một dòng), `evaluation_month` giữ việc gửi của từng team và ảnh chụp bản đã duyệt. `EvaluationService` làm theo khuôn `ScheduleService`; file Excel dựng bằng `SheetBuilder` trên style của mẫu.

**Tech Stack:** TypeScript strict, PostgreSQL (postgres.js), Next.js, React, zod, fflate, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-26-danh-gia-nhan-vien-design.md` · **Mẫu giao diện đã duyệt:** `docs/superpowers/specs/2026-12-26-danh-gia-nhan-vien-mockup.html`

## Global Constraints

- **Repo công khai:** không commit file gốc, không ghi tên, mã, điểm thật vào mẫu, test, spec, log hay ảnh chụp. File gốc chỉ đọc: `D:\Downloads\HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx`.
- Điểm tối đa: CSAT 20, QA 20, SLA 15, Solved 10, Re-open 10, Chuẩn hóa 10, Ghi chú 10, Kỷ luật 5. Từ 0, nhiều nhất một chữ số lẻ.
- Xếp loại: ≥ 85 A; 70 đến < 85 là B, hoặc C khi `surplus`; < 70 D.
- Phần công việc tối đa 5.000 ký tự. Mã NV: `^[0-9A-Za-z-]{1,20}$`, dạng chữ.
- Mọi thao tác ghi: `lockActor` → kiểm quyền lại → khóa dòng tháng → ghi. Trên màn hình qua `ConfirmDialog`.
- Không xóa dòng. RLS bật cho bảng mới. Không ghi điểm vào `audit_log`.
- Không thêm dependency. File khoảng 200 dòng thì tách. Chữ giao diện tiếng Việt có dấu.
- Nhánh `feat/danh-gia-nhan-vien` (đã có spec, mẫu, plan). Mỗi task một commit, message đúng như ghi.
- **Không push, không chạy migration trên production khi người dùng chưa đồng ý.** Migration phải chạy trên production trước khi push nhánh (`docs/runbooks/production.md` mục 3), vì Preview dùng chung DB.
- Trước khi tìm trong code: `graphify query "<câu hỏi>"`.

## Review Focus

1. Trưởng phòng đang mở trang thì có người lưu hoặc gửi thêm: Duyệt phải báo 409, không duyệt điều chưa thấy (Task 6).
2. Điểm lẻ cộng ra đúng 85 (ví dụ có 19,9 và 0,1): phải là A, không lệch vì số thực (Task 1).
3. Người bị khóa hoặc đổi team sau khi đã chấm: vẫn nằm ở team cũ của tháng đó, không xuất hiện hai lần (Task 5).
4. Phần công việc bắt đầu bằng `=`, `-` hoặc có `<`, `&`: vào Excel là chữ thường, file mở không báo hỏng (Task 4).
5. Lưu gặp 409: điểm đang gõ không mất khỏi màn hình (Task 8).

---

### Task 1: Luật điểm và schema

**Files:**
- Create: `packages/shared/src/evaluation.ts`, `packages/shared/src/schemas/evaluation.ts`; export cả hai trong `packages/shared/src/index.ts`
- Test: `packages/shared/src/evaluation.test.ts`, `packages/shared/src/schemas/evaluation.test.ts`

**Interfaces:**
- Consumes: `YearMonth`, `IsoDate`, `runningMonthPeriod`, `monthPeriod`, `yearMonthSchema`, `Role`.
- Produces:

```ts
// evaluation.ts
export const SCORE_KEYS = ['csat', 'qa', 'sla', 'solved', 'reopen', 'tagging', 'notes', 'discipline'] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export type Scores = Record<ScoreKey, number | null>;
export const SCORE_MAX: Record<ScoreKey, number>;
export const SCORE_LABEL: Record<ScoreKey, string>; // CSAT, QA Audit, SLA, Solved, Re-open, Chuẩn hóa, Ghi chú, Kỷ luật
export const SCORE_GROUPS: readonly { label: string; max: number; keys: readonly ScoreKey[] }[];
// Chất lượng hỗ trợ 40: csat, qa · Năng suất, tiến độ 35: sla, solved, reopen · Ticket, quy trình 25: tagging, notes, discipline
export const EMPTY_SCORES: Scores;
export const MAX_WORK_TEXT = 5000;
export type Grade = 'A' | 'B' | 'C' | 'D';
export function sumScores(s: Scores, keys?: readonly ScoreKey[]): number; // null tính 0; cộng theo phần mười rồi chia 10
export function gradeOf(total: number, surplus: boolean): Grade;
export function isComplete(s: Scores): boolean;
export function averageScores(list: readonly Scores[]): Scores | null; // null khi rỗng; không làm tròn
export function parseScore(text: string, max: number): number | null | 'invalid'; // '' → null; nhận ',' và '.'
export function latestEndedMonth(today: IsoDate): YearMonth;   // mặc định của trang
export function isEvaluationMonthOpen(month: YearMonth, today: IsoDate): boolean; // <= tháng TS24 đang chạy

export interface EvaluationRow {
  userId: string; employeeCode: string | null; fullName: string; role: Role;
  scores: Scores; surplus: boolean; excluded: boolean; work: string;
  /** null = chưa có dòng trong DB. */
  version: number | null;
}
export interface EvaluationTeam {
  id: string; name: string;
  submitted: { byName: string; at: string } | null;
  editable: boolean; // theo người đang xem
  rows: EvaluationRow[];
}
export type EvaluationStatus = 'scoring' | 'ready' | 'approved' | 'changed';
export interface EvaluationView {
  month: YearMonth; status: EvaluationStatus;
  /** 0 = tháng chưa có dòng. */
  version: number;
  teams: EvaluationTeam[];
  head: EvaluationRow | null;                       // Phó Trưởng phòng: null
  candidates: { userId: string; fullName: string; teamName: string }[]; // Phó Trưởng phòng: []
  approvedAt: string | null; approvedByName: string | null;
}
export type ApprovedRow = Omit<EvaluationRow, 'version'>;
export interface ApprovedEvaluation {
  month: YearMonth; head: ApprovedRow;
  teams: { id: string; name: string; rows: ApprovedRow[] }[]; // gồm cả người excluded
}

// schemas/evaluation.ts
export const evaluationSaveSchema;    // { rows: 1..100 dòng { userId: uuid, version: int ≥ 1 | null, scores, surplus, excluded, work } }, không trùng userId
export const evaluationSubmitSchema;  // { teamId: uuid }
export const evaluationPersonSchema;  // { userId: uuid }
export const evaluationApproveSchema; // { version: int ≥ 0 }
export type EvaluationSaveInput = z.infer<typeof evaluationSaveSchema>;
```

- [ ] **Step 1: Viết test fail**

```ts
const S = (v: number[]): Scores => Object.fromEntries(SCORE_KEYS.map((k, i) => [k, v[i]!])) as Scores;
it('cộng nhóm và tổng', () => {
  const s = S([16, 16, 14, 8, 8, 9, 8, 5]);
  expect(SCORE_GROUPS.map((g) => sumScores(s, g.keys))).toEqual([32, 30, 22]);
  expect(sumScores(s)).toBe(84);
});
it('điểm lẻ cộng đúng 85 là A', () => {
  const s = S([19.9, 18.1, 14.7, 9.3, 8, 7, 7.9, 0.1]);
  expect(sumScores(s)).toBe(85);
  expect(gradeOf(sumScores(s), false)).toBe('A');
});
it.each([[85, false, 'A'], [85, true, 'A'], [84.9, false, 'B'], [84.9, true, 'C'], [70, false, 'B'], [70, true, 'C'], [69.9, true, 'D']] as const)(
  'gradeOf(%s, %s) = %s', (t, c, g) => expect(gradeOf(t, c)).toBe(g));
it('trung bình không làm tròn; rỗng là null', () => {
  expect(averageScores([S([15, 17, 13, 8, 7, 9, 9, 4]), S([16, 16, 14, 8, 8, 9, 8, 5])])!.csat).toBe(15.5);
  expect(averageScores([])).toBeNull();
});
it.each([['', null], ['14,5', 14.5], ['14.5', 14.5], ['0', 0], ['20', 20], ['20,1', 'invalid'], ['-1', 'invalid'], ['1,25', 'invalid'], ['abc', 'invalid'], ['1e1', 'invalid']] as const)(
  'parseScore(%s)', (t, v) => expect(parseScore(t, 20)).toBe(v));
it('tháng mặc định và tháng mở được', () => {
  expect(latestEndedMonth(isoDate('2026-12-15'))).toBe('2026-11');
  expect(latestEndedMonth(isoDate('2026-12-16'))).toBe('2026-12');
  expect(latestEndedMonth(isoDate('2026-12-26'))).toBe('2026-12');
  expect(isEvaluationMonthOpen('2027-01', isoDate('2026-12-26'))).toBe(true);
  expect(isEvaluationMonthOpen('2027-01', isoDate('2026-12-15'))).toBe(false);
});
```

Schema: nhận điểm `null`; từ chối `csat: 20.1`, `discipline: 5.5`, `csat: 1.25`, `work` 5.001 ký tự, `rows` rỗng, `userId` trùng, `version: 0` ở dòng.

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL (chưa có module).
- [ ] **Step 3:** Viết hai file theo chữ ký trên. Schema kiểm một chữ số lẻ bằng `Math.abs(v * 10 - Math.round(v * 10)) < 1e-9`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** `git commit -m "feat(shared): luật điểm và schema đánh giá nhân viên"`

---

### Task 2: Mã NV trong tài khoản

**Files:**
- Create: `supabase/migrations/<ts>_employee_code.sql` (`pnpm supabase migration new employee_code`)
- Modify: `packages/db/src/repositories/user.repository.ts`, `packages/db/src/index.ts`, `packages/db/src/types.generated.ts` (sinh), `packages/shared/src/schemas/accounts.ts`, `packages/core/src/modules/accounts/account.dto.ts`, `account.service.ts`, `packages/core/src/modules/auth/lock-actor.fakes.ts`, `apps/web/src/features/accounts/AccountDialogs.tsx`, `supabase/seed.sql` (mã giả `1001`...)
- Test: `accounts.db.test.ts`, `account.service.test.ts`, `schemas/accounts.test.ts`, `AccountsScreen.test.tsx` cạnh các file trên; thêm `employeeCode` vào fixture `AccountView`/`UserRow` mà typecheck báo thiếu

**Interfaces:**
- Produces: `UserRow.employee_code: string | null` (thêm vào `columns()` và `listActive`); `UpdateUserPatch.employeeCode?: string | null`; `class EmployeeCodeTakenError extends Error` (export từ db); `AccountView.employeeCode: string | null`; `AccountUpdateInput.employeeCode?: string | null`.

Migration:

```sql
alter table public.app_user add column employee_code text
  constraint app_user_employee_code_check check (employee_code ~ '^[0-9A-Za-z-]{1,20}$');
create unique index ux_app_user_employee_code on public.app_user (employee_code) where deleted_at is null;
```

- [ ] **Step 1: Viết test fail**
  - Schema: `employeeCode: ' 0417 '` → `'0417'`; `''` → `null`; `'a b'` và 21 ký tự → lỗi `Mã NV chỉ gồm chữ, số, dấu gạch ngang, tối đa 20 ký tự`; chỉ gửi `employeeCode` vẫn hợp lệ.
  - DB: lưu `'0417'` đọc lại đúng `'0417'`; hai tài khoản chưa xóa trùng mã → `EmployeeCodeTakenError`; xóa mềm một người thì mã dùng lại được.
  - Service: Trưởng phòng sửa mã của người khác và của mình → được, `audit` có `detail.employeeCode = { from, to }`, không xóa phiên; Quản lý → `ForbiddenError`; trùng → `ConflictError('Mã NV đã dùng cho người khác')`.
  - Màn hình: hộp "Sửa tài khoản" có ô `Mã NV` điền sẵn; đổi rồi lưu gửi `{ employeeCode: '1002' }`; không đổi thì không gửi.
- [ ] **Step 2:** `pnpm turbo test --filter=@ts24-htkh/shared --filter=@ts24-htkh/core --filter=@ts24-htkh/web` và `pnpm --filter @ts24-htkh/db test:db` → FAIL ở test mới.
- [ ] **Step 3:** Viết migration, `pnpm supabase db reset`, `pnpm --filter @ts24-htkh/db gen:types`, rồi code. Trong `UserRepository.update` bắt `23505` theo `constraint_name === 'ux_app_user_employee_code'`, như `create` làm với email.
- [ ] **Step 4:** Chạy lại lệnh Step 2 → PASS; `pnpm check:rls` sạch.
- [ ] **Step 5:** `git commit -m "feat(core): thêm Mã NV vào tài khoản"`

---

### Task 3: Hai bảng và `EvaluationRepository`

**Files:**
- Create: `supabase/migrations/<ts>_staff_evaluation.sql`, `packages/db/src/repositories/evaluation.repository.ts`
- Modify: `packages/db/src/index.ts`, `audit-log.repository.ts` (`AuditAction` thêm `'evaluation.submit' | 'evaluation.approve' | 'evaluation.add_person'`), `types.generated.ts`, `packages/core/src/unit-of-work.ts` (`EvaluationStore`, `Repos.evaluations`), `packages/core/src/container.ts` (chỉ phần `uow`), `.claude/rules/database.md` (ngoại lệ khóa `month` của `evaluation_month`)
- Test: `packages/db/src/repositories/evaluation.repository.db.test.ts`

**Interfaces:**
- Consumes: `Scores`, `ApprovedEvaluation`, `YearMonth` (Task 1); `employee_code` (Task 2).
- Produces:

```ts
export interface EvaluationSubmission { by: string; byName: string; at: string }
export interface EvaluationMonthRow {
  month: YearMonth; submissions: Record<string, EvaluationSubmission>;
  approved: ApprovedEvaluation | null; approvedAt: string | null; approvedByName: string | null; version: number;
}
/** Kèm họ tên, Mã NV, vai trò hiện tại từ app_user, kể cả tài khoản đã khóa hay đã xóa. */
export interface EvaluationScoreRow {
  userId: string; teamId: string | null; employeeCode: string | null; fullName: string; role: Role;
  scores: Scores; surplus: boolean; excluded: boolean; work: string; version: number;
}
export interface EvaluationScoreInput {
  userId: string; teamId: string | null; scores: Scores; surplus: boolean; excluded: boolean; work: string;
}
export class EvaluationRepository {
  findMonth(month: YearMonth): Promise<EvaluationMonthRow | null>;
  /** Tạo dòng tháng nếu chưa có rồi khóa tới hết transaction. */
  lockMonth(month: YearMonth): Promise<EvaluationMonthRow>;
  listRows(month: YearMonth): Promise<EvaluationScoreRow[]>;
  /** expected null = thêm mới. false khi version lệch hoặc dòng đã có. */
  saveRow(month: YearMonth, row: EvaluationScoreInput, expected: number | null, actorId: string): Promise<boolean>;
  /** Phần công việc khác rỗng gần nhất trước `month` của từng người. */
  latestWork(month: YearMonth, userIds: string[]): Promise<Map<string, string>>;
  setSubmission(month: YearMonth, teamId: string, s: EvaluationSubmission): Promise<void>;
  setApproved(month: YearMonth, approved: ApprovedEvaluation, actorId: string): Promise<void>;
  bumpMonth(month: YearMonth): Promise<void>; // version + 1
}
```

Dòng tháng mới tạo có `version = 0`. `saveRow`, `setSubmission`, `setApproved` không tự tăng version tháng; service gọi `bumpMonth` đúng một lần mỗi transaction.

Migration: cột đúng như mục Lưu trữ của spec. `month` kiểm `'^\d{4}-(0[1-9]|1[0-2])$'` ở cả hai bảng. Điểm: `csat numeric(3,1) check (csat between 0 and 20)` và tương tự theo Global Constraints. `work text not null default '' check (char_length(work) <= 5000)`. `user_id`, `updated_by`, `approved_by` tham chiếu `app_user`, `team_id` tham chiếu `team`, đều `on delete restrict`. `unique (month, user_id)`; index `(user_id, month desc)`. Trigger `set_updated_at` cho hai bảng. Grant `select, insert, update`, RLS và ba policy mỗi bảng, revoke `anon, authenticated` chép khuôn `20261202024528_work_schedule.sql`.

- [ ] **Step 1: Viết test fail** (dùng `inRollback`, tháng `2031-10`, theo khuôn `work-schedule.repository.db.test.ts`)
  - `lockMonth` gọi hai lần trả cùng dòng, `version` 0, `submissions` `{}`; `findMonth` tháng chưa có → `null`.
  - `saveRow(…, null)` → `true`, đọc lại `scores.csat === 14.5` (kiểu number, không phải chuỗi), `version` 1; `saveRow(…, null)` lần hai → `false`; `saveRow(…, 1)` → `true`, version 2; `saveRow(…, 1)` → `false` và dữ liệu không đổi.
  - `csat = 20.5` → DB ném lỗi check.
  - `listRows` vẫn trả người đã khóa.
  - `latestWork('2031-10', [u])` trả chữ tháng 09, bỏ qua tháng 10 và dòng rỗng.
  - `setSubmission` hai team giữ cả hai; `setApproved` rồi `findMonth` trả đúng ảnh chụp và `approvedByName`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/db test:db` → FAIL.
- [ ] **Step 3:** Viết migration, `pnpm supabase db reset`, `gen:types`, repository, nối `uow`. `numeric` của postgres.js trả chuỗi: đổi bằng `::float8` trong câu select.
- [ ] **Step 4:** `test:db` PASS, `pnpm check:rls` sạch, `pnpm turbo typecheck` PASS.
- [ ] **Step 5:** `git commit -m "feat(db): bảng đánh giá nhân viên theo tháng"`

---

### Task 4: Mẫu và file Excel

**Files:**
- Create: `templates/danh-gia-nhan-vien.xlsx`, `packages/xlsx-report/src/evaluation-sheet.ts`; export trong `src/index.ts`
- Modify: `packages/core/src/modules/reports/template-store.ts` (`TemplateName` thêm `'danh-gia-nhan-vien'`)
- Test: `packages/xlsx-report/src/evaluation-sheet.test.ts`, thêm `describe('mẫu danh-gia-nhan-vien')` vào `templates.test.ts`

**Interfaces:**
- Consumes: `ApprovedEvaluation`, `sumScores`, `gradeOf`, `averageScores`, `SCORE_GROUPS` (Task 1); `SheetBuilder`.
- Produces: `evaluationWorkbook(template: Uint8Array, d: ApprovedEvaluation): Uint8Array`; `evaluationFileName(month: YearMonth): string` → `HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx`.

**Làm mẫu** (script một lần trong scratchpad, không commit script): từ file gốc, thay `sheetData` của `sheet1.xml` bằng `<sheetData/>`; đổi mọi ô `t="s"` của `sheet2.xml` sang `inlineStr` cùng nội dung; xóa `sharedStrings.xml`, `calcChain.xml`, `xl/metadata` cùng khai báo ở `workbook.xml.rels` và `[Content_Types].xml`; trong `workbook.xml` bỏ khối `mc:AlternateContent` chứa `absPath` và `ext uri="GoogleSheetsCustomDataVersion2"`; trong `docProps/core.xml` để trống `creator`, `lastModifiedBy`.

**Bố cục sheet 1** (chữ cố định chép nguyên văn từ các dòng tương ứng của file gốc; `s` là mã style):

| Dòng | Nội dung | Style A→R | Cao |
|---|---|---|---|
| 1 | A1 tiêu đề, gộp A:R | 59, B–Q 60, R 61 | 24 |
| 2 | `Tháng đánh giá: MM/YYYY \| Bộ phận: Hỗ trợ Khách hàng`, gộp A:R | 62, 60…, R 61 | 15.75 |
| 3 | tiêu đề nhóm, gộp A:D, E:G, H:K, L:O, P:R | 63 64 64 65 · 66 64 65 · 67 64 64 65 · 68 64 64 65 · 69 64 70 | 30 |
| 4 | tiêu đề cột | 2 3 3 3 5 5 5 7 7 7 7 8 8 8 8 3 3 9 | 51 |
| 5 | Trưởng phòng, STT 1; E,F,H,I,J,L,M,N trỏ tới dòng trung bình (`E28`) | 10 11 12 13 16 16 17 16 16 16 20 16 16 16 21 22 23 24 | theo chữ |
| mỗi team | `NHÓM n (tên team)` ở E, gộp E:Q; n là thứ tự team trong file | 29 30 12 13 74 57×11 (F–P) 75 42 | 21.75 |
| Phó Trưởng phòng | | 29 30 12 13 31 31 32 33 33 33 34 35 35 36 37 38 38 24 | theo chữ |
| Nhân viên | | 29 30 13 13 39 39 32 40 40 40 34 36 36 36 37 41 41 24 | theo chữ |
| trung bình (dòng `r`) | `TRUNG BÌNH PHÒNG`, gộp A:D; E–P `AVERAGE(E7:E<r-1>)` | 76 77 77 78 46×12 47 48 | 24 |
| r+1, r+2 | trống | | 15.75 |
| r+3 | tiêu đề bảng quy chuẩn gộp A:E; `Người lập đánh giá` gộp O:P | A 79, B–E 72, O 80, P 72 | 15.75 |
| r+4 | tiêu đề bảng; D gộp D:G; `TP. Hỗ Trợ Khách Hàng` gộp O:P | 49 49 49 81 57 57 58, O 71, P 72 | 28.5 |
| r+5…r+8 | Loại A, B, C, D; D gộp D:G | 50 51 (C: loại A 52, còn lại 55) 56 57 57 58 | 89.25, 69, 69, 69 |

- Chức vụ: `head` → `Trưởng phòng`, `manager` → `Phó Trưởng phòng`, `staff` → `Nhân viên`. Bỏ người `excluded`; team không còn ai thì bỏ cả dòng tên team nhưng không đánh số lại các team khác (n theo thứ tự trong `teams`).
- STT chạy liên tục từ 1 (Trưởng phòng). Mã NV `null` thì ô trống.
- G, K, O, P là công thức ở mọi dòng người; Q là `IF(P7>=85, "Loại A", IF(P7>=70, "Loại B", "Loại D"))`; người Loại C ghi chữ `Loại C`. Mọi công thức kèm giá trị đã tính.
- Cao dòng theo chữ cột R: `min(409, max(30, 15 × số dòng))`, số dòng = tổng `max(1, ceil(độ dài / 110))` của từng đoạn.
- Thay `<dataValidations>` bằng bản mới cho các dòng người (trừ Trưởng phòng): E,F 0–20; H 0–15; I,J,L,M 0–10; N 0–5; giữ `prompt`, `type="decimal"` như mẫu.

- [ ] **Step 1: Viết test fail**
  - Mẫu: hai sheet `Bảng Đánh Giá P. HTKH`, `Hướng Dẫn Đánh Giá`; `sheet1` có `<sheetData/>`; không có `sharedStrings`, `calcChain`, `xl/metadata`; hai file khai báo và `workbook.xml` không khớp `/sharedStrings|calcChain|metadata|absPath|GoogleSheets/`; `core.xml` không khớp `/<dc:creator>[^<]|<cp:lastModifiedBy>[^<]/`; `sheet2` không còn `t="s"` và có `QUY CHUẨN VÀ HƯỚNG DẪN ĐÁNH GIÁ`.
  - Workbook với 3 team giả (2 + 1 + 1 người, một Loại C, một `excluded` thêm vào):

```ts
expect(evaluationFileName('2026-12')).toBe('HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx');
expect(cell(x, 'A2')).toContain('Tháng đánh giá: 12/2026 | Bộ phận: Hỗ trợ Khách hàng');
expect(cell(x, 'E6')).toContain('NHÓM 1 (Team Một)');
expect(cell(x, 'B7')).toContain('>0417<');           // giữ số 0 đầu, inlineStr
expect(cell(x, 'G8')).toContain('<f>E8+F8</f>');      // nhân viên cũng là công thức
expect(cell(x, 'P7')).toContain('<f>G7+K7+O7</f>');
expect(cell(x, 'Q8')).toMatch(/inlineStr.*Loại C/);
expect(cell(x, 'E13')).toContain('<f>AVERAGE(E7:E12)</f>');
expect(cell(x, 'E5')).toContain('<f>E13</f>');
expect(cell(x, 'R7')).toContain('=1+1 &lt;b&gt; &amp;'); // chữ, không có <f>
expect(x).not.toContain('Người Nghỉ');                // excluded
expect(x).toContain('sqref="N7:N8 N10 N12"');
```

  - Dòng Trưởng phòng: giá trị kèm công thức của P5 bằng P13; Q5 là loại theo giá trị đó.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test` → FAIL.
- [ ] **Step 3:** Làm mẫu, viết `evaluation-sheet.ts`. Chạy trên mẫu đã commit: `git grep`/giải nén rồi so với mọi họ tên, Mã NV ở cột B, C của file gốc, phải ra 0 kết quả (chạy trong scratchpad).
- [ ] **Step 4:** Test PASS. Xuất một file giả ra scratchpad, mở bằng Excel trên máy: không có hộp báo sửa file, công thức tính đúng, hai sheet nhìn như mẫu. Không mở được Excel thì ghi rõ "chưa kiểm" trong báo cáo.
- [ ] **Step 5:** `git commit -m "feat(xlsx-report): xuất bảng đánh giá nhân viên theo mẫu"`

---

### Task 5: Quyền, xem bảng, lưu điểm

**Files:**
- Modify: `packages/core/src/policies/permissions.ts`, `permissions.test.ts`
- Create: trong `packages/core/src/modules/evaluation/`: `evaluation.policy.ts`, `evaluation-roster.ts`, `evaluation-roster.test.ts`, `evaluation.service.ts`, `evaluation.service.fakes.ts`, `evaluation.service.test.ts`

**Interfaces:**
- Consumes: Task 1, 3; `lockActor`, `UserListRow`, `TeamStore`.
- Produces:

```ts
export type EvaluationAction = 'evaluation.view' | 'evaluation.score' | 'evaluation.approve' | 'evaluation.export';
/** scope = teamId, hoặc 'dept' cho dòng Trưởng phòng, duyệt, xuất. */
export function canEvaluate(actor: CurrentUser, action: EvaluationAction, scope: string): boolean;

// evaluation-roster.ts: hàm thuần, chia người theo mục "Danh sách người" của spec
export interface Roster { head: EvaluationRow; teams: { id: string; name: string; rows: EvaluationRow[] }[];
  candidates: EvaluationView['candidates'];
  /** Trưởng phòng hiện tại đang có dòng ở team và tháng chưa có dòng Trưởng phòng. */
  convertHead: boolean }
export function buildRoster(input: { users: UserListRow[]; teams: TeamRow[]; rows: EvaluationScoreRow[];
  submittedTeamIds: string[]; previousWork: Map<string, string> }): Roster;

export interface EvaluationServiceDeps { users: Pick<UserStore, 'listActive'>; teams: TeamStore;
  evaluations: EvaluationStore; uow: UnitOfWork; templates: TemplateStore; now?: () => Date }
export class EvaluationService {
  get(actor: CurrentUser, month: YearMonth): Promise<EvaluationView>;
  save(actor: CurrentUser, month: YearMonth, input: EvaluationSaveInput): Promise<EvaluationView>;
}
```

- [ ] **Step 1: Viết test fail**
  - `canEvaluate`: Trưởng phòng mọi action, mọi scope; Quản lý chỉ `view`, `score` với team mình, không `'dept'`; Quản lý `teamId: null` và Nhân viên → `false` hết.
  - `buildRoster`: team chưa gửi gồm người đang hoạt động, Quản lý trước rồi theo họ tên (`localeCompare 'vi'`); người khóa chưa có dòng thì không có, đã có dòng thì còn; **người đổi từ team 1 sang team 2 sau khi có dòng ở team 1 chỉ xuất hiện ở team 1**; team đã gửi không tự thêm người mới, người đó nằm trong `candidates`; người chưa có dòng nhận `previousWork`, `version: null`; bàn giao: Trưởng phòng mới có dòng team, tháng chưa có dòng Trưởng phòng → `head` là người đó, không còn trong team, `convertHead: true`; dòng Trưởng phòng cũ đã có → `head` giữ người cũ.
  - `get`: Nhân viên → `ForbiddenError`; tháng chưa bắt đầu → `ValidationError('Tháng này chưa bắt đầu')` (mọi thao tác ghi cũng vậy); Quản lý chỉ thấy team mình, `head: null`, `candidates: []`; `editable` của Quản lý `false` khi team đã gửi, của Trưởng phòng luôn `true`; không ghi gì vào kho; **tháng đã duyệt thì Quản lý thấy số trong `approved`, không thấy số Trưởng phòng đang sửa**, và `status` là `'approved'`.
  - `status`: chưa đủ team gửi → `scoring`; đủ → `ready`; đã duyệt và khớp → `approved`; sửa một điểm, Loại C, đánh dấu, công việc hoặc thêm người → `changed`; chỉ đổi họ tên hay Mã NV → vẫn `approved`.
  - `save`: Quản lý lưu team mình, `version` tháng tăng 1 dù lưu nhiều dòng; lưu người team khác hoặc người lạ → `ForbiddenError`; team đã gửi → `ForbiddenError('Bảng đã gửi, chỉ Trưởng phòng sửa được')`; một dòng lệch version → `ConflictError('Bảng đánh giá vừa được sửa ở nơi khác, tải lại trang')` và **không dòng nào được ghi**; hai Quản lý khác team lưu lần lượt với view cũ đều thành công; Trưởng phòng lưu được dòng của mình, điểm gửi kèm bị bỏ thành `null`; vai trò bị đổi giữa chừng (kho giả trả `staff`) → chặn; `convertHead` thì lần lưu đầu của Trưởng phòng chuyển dòng về `teamId: null`, điểm `null`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test` → FAIL.
- [ ] **Step 3:** Viết code. `save`: kiểm quyền sơ bộ → transaction: `lockActor`, `lockMonth`, `listRows`, `buildRoster`, kiểm từng dòng, `saveRow`, `bumpMonth` → trả view. Uow giả phải hoàn tác khi ném lỗi (chép kho trước khi chạy).
- [ ] **Step 4:** Test PASS; `pnpm depcruise` sạch.
- [ ] **Step 5:** `git commit -m "feat(core): xem và chấm điểm đánh giá nhân viên"`

---

### Task 6: Gửi, thêm người, duyệt, tải file

**Files:**
- Modify: `evaluation.service.ts` (quá 200 dòng thì tách `evaluation-approve.ts`), `packages/core/src/container.ts`
- Test: `packages/core/src/modules/evaluation/evaluation.service.approve.test.ts`

**Interfaces:**
- Produces:

```ts
submit(actor: CurrentUser, month: YearMonth, teamId: string): Promise<EvaluationView>;
addPerson(actor: CurrentUser, month: YearMonth, userId: string): Promise<EvaluationView>;
approve(actor: CurrentUser, month: YearMonth, version: number): Promise<EvaluationView>;
file(actor: CurrentUser, month: YearMonth): Promise<{ fileName: string; bytes: Uint8Array }>;
// container: evaluationService: EvaluationService
```

- [ ] **Step 1: Viết test fail**
  - `submit`: Quản lý team mình được, team khác `ForbiddenError`; Trưởng phòng gửi thay được; thiếu điểm → `ValidationError` có tên từng người thiếu (`Chưa đủ điểm: An, Bình`); người `excluded` không cần điểm; đã gửi rồi → `ConflictError('Team này đã gửi')`; audit `evaluation.submit` với `{ month, teamId }`.
  - `addPerson`: chỉ Trưởng phòng; chỉ nhận người trong `candidates`, khác thì `ValidationError`; tạo dòng ở team hiện tại, công việc điền từ tháng trước; audit `evaluation.add_person`, `targetId` là người đó.
  - `approve`: Quản lý → `ForbiddenError`; team có người chưa gửi → `ValidationError` nêu tên team; người thêm sau chưa đủ điểm → `ValidationError` nêu tên; không còn ai được đánh giá → `ValidationError('Không có ai được đánh giá')`; **`version` cũ (Quản lý vừa lưu hoặc gửi sau khi Trưởng phòng mở trang) → `ConflictError`, không ghi**; thiếu Mã NV vẫn duyệt được; dòng Trưởng phòng chưa có thì được tạo; audit `evaluation.approve` `{ month }`, không có điểm.
  - Duyệt lại: người đổi họ tên, vai trò, team sau lần duyệt trước giữ họ tên và vai trò cũ trong ảnh chụp; Mã NV lấy mới nhất, mã hiện tại `null` thì giữ mã cũ; tên team giữ của bản trước.
  - `file`: Quản lý, Nhân viên → `ForbiddenError`; chưa duyệt → `NotFoundError('Tháng này chưa được duyệt')`; đang có thay đổi chưa duyệt lại thì file vẫn mang điểm bản đã duyệt.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test` → FAIL.
- [ ] **Step 3:** Viết code cùng khuôn transaction của `save`; mọi thao tác ghi gọi `bumpMonth` một lần; nối container.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** `git commit -m "feat(core): gửi, duyệt và xuất bảng đánh giá nhân viên"`

---

### Task 7: API và api-client

**Files:**
- Create: `apps/web/src/app/api/v1/evaluations/[month]/route.ts` (GET), `rows/route.ts` (PUT), `submit/route.ts`, `people/route.ts`, `approve/route.ts` (POST), `file/route.ts` (GET); `apps/web/src/lib/api-client-evaluation.ts`
- Modify: `apps/web/src/lib/api-client.ts` (`evaluation: evaluationApi`), `apps/web/next.config.ts` (`'/api/v1/evaluations/[month]/file': ['../../templates/danh-gia-nhan-vien.xlsx']`)
- Test: `apps/web/src/app/api/v1/evaluations.route.test.ts`, thêm vào `api-client.test.ts`

**Interfaces:**
- Produces: mọi route trừ `file` trả `{ evaluation: EvaluationView }`.

```ts
export const evaluationApi: {
  get(month: YearMonth): Promise<EvaluationView>;
  save(month: YearMonth, rows: EvaluationSaveInput['rows']): Promise<EvaluationView>;
  submit(month: YearMonth, teamId: string): Promise<EvaluationView>;
  addPerson(month: YearMonth, userId: string): Promise<EvaluationView>;
  approve(month: YearMonth, version: number): Promise<EvaluationView>;
  file(month: YearMonth): Promise<{ blob: Blob; fileName: string }>;
};
```

- [ ] **Step 1: Viết test fail** theo khuôn `schedules.route.test.ts`: mỗi route gọi đúng hàm service với đúng tham số; chưa đăng nhập → 401; tháng `2026-13` → 400; điểm 20.5 → 400 và service không bị gọi; `ForbiddenError` → 403; `ConflictError` → 409; `file` có `filename*=UTF-8''` chứa tên tiếng Việt và `filename="danh-gia-nhan-vien-2026-12.xlsx"`. api-client: đường dẫn, method, body của từng hàm.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test` → FAIL.
- [ ] **Step 3:** Viết route mỏng (`handle` → `requireUser` → `parseVi` → service); `file` dùng `xlsxResponse(result, asciiName)`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** `git commit -m "feat(web): API đánh giá nhân viên"`

---

### Task 8: Màn hình

**Files:**
- Create: `apps/web/src/app/(pages)/(app)/evaluation/page.tsx`, `apps/web/src/app/evaluation.css`; trong `apps/web/src/features/evaluation/`: `EvaluationScreen.tsx`, `EvaluationTable.tsx`, `EvaluationPersonRow.tsx`, `EvaluationToolbar.tsx`, `AddPersonDialog.tsx`, `useEvaluationDraft.ts`, `EvaluationScreen.test.tsx`, `useEvaluationDraft.test.ts`
- Modify: `apps/web/src/app/layout.tsx` (import css sau `schedule.css`), `apps/web/src/components/shell/nav.ts`, `icons.tsx`, `nav.test.ts`, `Rail.test.tsx`, `apps/web/src/app/shell.css`, `touch-target.css.test.ts`; trang chủ `apps/web/src/app/(pages)/(app)/page.tsx`, `page.test.tsx`

**Interfaces:**
- Consumes: Task 1, 7; `useCurrentUser`, `useConfirmAction`, `useDirtyGuard`, `LoadError`, `PageHead`, `FormDialog`, `saveBlob`.
- Produces:

```ts
export interface DraftRow { text: Record<ScoreKey, string>; surplus: boolean; excluded: boolean; work: string }
/** Chỉ giữ dòng đã sửa; điểm giữ dạng chữ người dùng gõ. */
export function useEvaluationDraft(view: EvaluationView | null): {
  rowOf(row: EvaluationRow): DraftRow; edit(userId: string, patch: Partial<DraftRow>): void;
  dirty: boolean; invalid: boolean; toSave(): EvaluationSaveInput['rows']; reset(): void };
```

- Thanh bên: cả `NAV_ITEMS` và `NAV_SECTIONS` thêm `{ href: '/evaluation', label: 'Đánh giá nhân viên', icon: 'evaluation', lead: true }` ngay sau Báo cáo tổng hợp, là mục riêng, không có `tabs`. Mục `/reports` giữ nguyên.
- Icon mới `evaluation` trong `NavIcon` và `PATHS`: `<path d="M9 4H6v17h12V4h-3M9 3h6v3H9V3Zm0 10 2 2 4-4" />`.
- Trang chủ: ô lối tắt tự có nhờ `navFor`; thêm phần diễn giải `LINK_DESC['/evaluation'] = 'Chấm điểm, duyệt, xuất Excel'`.
- Thanh đáy điện thoại có 7 mục với Trưởng phòng, Phó Trưởng phòng: trong khối màn hẹp của `shell.css` đặt `.rail { gap: 0 }` (đang 12px làm nút bị bóp dưới 44px); 7 nút 46px vừa màn 375px.
- Bố cục, chữ, cột, thẻ dưới 768px theo mẫu đã duyệt. CSS dùng token có sẵn (`--fs-*`, `--r-*`), lớp `.ev-*`; vùng chạm 44px trong khối `@media (max-width: 767px), (pointer: coarse)`.

- [ ] **Step 1: Viết test fail**
  - Hook: gõ lại đúng giá trị cũ thì `dirty` false; `toSave` chỉ có dòng đã sửa, `'14,5'` → `14.5`, `''` → `null`, kèm `version`; `'21'` ở CSAT → `invalid` true.
  - Màn hình Quản lý: thấy team mình, không có "Trung bình phòng", nút Duyệt, Tải Excel, Thêm người; sửa điểm thì điểm nhóm, tổng, loại đổi ngay; tổng 70 đến < 85 có ô chọn Loại B/Loại C, ngoài khung chỉ có nhãn; ô sai có `aria-invalid` và nút Lưu tắt; Lưu qua `ConfirmDialog` mới gọi API; Gửi khi còn sửa chưa lưu bị tắt kèm chữ `Lưu trước khi gửi`; đã gửi thì không còn ô nhập, hiện `Đã gửi Trưởng phòng`.
  - Màn hình Trưởng phòng: dòng Trưởng phòng và dòng trung bình tính theo điểm đang gõ, bỏ người `excluded`; Duyệt chỉ bật ở `ready`, `approved`, `changed` khi không có sửa chưa lưu; nhãn `Duyệt lại` khi đã có bản duyệt; cảnh báo `1 người chưa có Mã NV`; tải Excel gọi `saveBlob`; Gửi thay hiện cho từng team chưa gửi; Thêm người chỉ hiện khi `candidates` có người.
  - **Lưu gặp 409:** báo lỗi, ô vẫn giữ số vừa gõ; tải lại view để lấy version mới rồi lưu lại được.
  - Nhân viên mở thẳng URL: hiện lỗi quyền từ API, không hiện bảng. Tháng sau bị khóa khi tháng kế chưa bắt đầu. Rời trang khi `dirty` thì hỏi.
  - Nav: `navFor('manager')` có 10 mục; `sectionsFor('manager')` và `sectionsFor('head')` có 7 mục, `/evaluation` ngay sau `/reports`; `navFor('staff')`, `sectionsFor('staff')` không đổi; `activeSection('/evaluation')?.href` là `/evaluation`. Rail của `head` có 7 link.
  - Trang chủ: Trưởng phòng và Phó Trưởng phòng có ô "Đánh giá nhân viên" dẫn tới `/evaluation` kèm chữ `Chấm điểm, duyệt, xuất Excel`; số ô có mô tả từ 8 thành 9; Nhân viên vẫn 5 ô, không có ô này.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test` → FAIL.
- [ ] **Step 3:** Viết màn hình.
- [ ] **Step 4:** Test PASS. Chạy web local với seed, đi hết luồng: hai Quản lý chấm và gửi, Trưởng phòng gửi thay team 3, duyệt, tải file, sửa, duyệt lại.
- [ ] **Step 5:** Chụp vào `docs/superpowers/specs/danh-gia-nhan-vien-shots/` bằng dữ liệu seed: 1440 và 375px, sáng và tối, cả hai vai trò; kèm trang chủ và thanh bên ở 1440 và 375px (đo nút thanh đáy ≥ 44px); mở app Tauri (`pnpm --filter @ts24-htkh/desktop dev:desktop`) thử tải file.
- [ ] **Step 6:** `git commit -m "feat(web): màn hình đánh giá nhân viên"`

---

### Task 9: Tài liệu và kiểm toàn repo

**Files:**
- Create: `docs/specs/danh-gia-nhan-vien.md` (luật điểm, xếp loại, danh sách người, quyền, ánh xạ ô Excel)
- Modify: `docs/architecture.md` (module `evaluation`, hai bảng, route, màn hình), `docs/GLOSSARY.md` (Đánh giá nhân viên, Dư công suất, Mã NV), `CLAUDE.md` mục Quy tắc nghiệp vụ (một dòng trỏ tới spec)

- [ ] **Step 1:** Viết tài liệu theo code đã có.
- [ ] **Step 2:** `pnpm supabase db reset`, rồi `pnpm turbo lint typecheck test`, `pnpm --filter @ts24-htkh/db test:db`, `pnpm depcruise`, `pnpm check:rls`, `pnpm test:restore`, `pnpm turbo build --filter=@ts24-htkh/web`: tất cả đạt, output sạch. `graphify update .`
- [ ] **Step 3:** `git commit -m "docs: đánh giá nhân viên hằng tháng"`
- [ ] **Step 4:** Subagent reviewer đọc cả nhánh so với `main`, kèm spec và Review Focus. Lỗi Critical/Important: viết test fail tái hiện trước, rồi sửa.
- [ ] **Step 5:** Dừng, báo người dùng: ảnh chụp để duyệt, cái chưa kiểm, và xin phép theo thứ tự (1) chạy hai migration trên production rồi kiểm RLS, (2) push và mở PR. Sau khi chạy migration, ghi tên và ngày vào `docs/runbooks/production.md` mục 1. Nhắc Trưởng phòng nhập Mã NV sau khi merge và cập nhật Whiteboard.
