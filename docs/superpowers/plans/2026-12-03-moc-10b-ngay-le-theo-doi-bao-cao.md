# Mốc 10b: Ngày lễ, theo dõi báo cáo, dòng "Tuần này" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trưởng phòng nhập ngày lễ. Lịch, cảnh báo và file Excel tính ngày lễ. Trang `/team` có thẻ "Theo dõi báo cáo". Trang chủ và trang `/schedule` có dòng "Tuần này".

**Architecture:**
- Ngày lễ nằm ở bảng `holiday`, mỗi ngày một dòng, xóa mềm. Ngày lễ không lưu vào `SchedulePlan`: mỗi lần dựng lịch, kiểm luật, xem hay xuất file đều đọc lại bảng này.
- Logic thuần đặt trong `@ts24-htkh/shared`, không dùng `Date`. Gồm: nhãn đợt nghỉ, `pickDay` tránh ngày lễ, `cellText`/`checkSchedulePlan` có ngày lễ, `workdaysBetween`, `reportFollowUp`, `myWeekLine`.
- Lớp `core` có thêm `HolidayService`. `ScheduleService` và `TeamKpiService` nhận thêm `HolidayStore`.

**Tech Stack:** TypeScript strict, zod, postgres.js, Supabase migrations, Next.js route handlers, React, vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao-design.md` (đã duyệt). Mockup: `docs/superpowers/specs/2026-12-03-moc-10b-ngay-le-mockup.html` (đã duyệt).

## Global Constraints

- Làm trên nhánh `feat/moc-10b-ngay-le`. Nhánh này đã có commit spec và mockup.
  - Commit theo Conventional Commits, scope là tên package.
  - Mỗi task một commit, message đúng như ghi ở task.
  - Không push lên `main`.
- Không sửa, không commit gì trong `D:\Downloads\AI\HTKH-KPI`. Thư mục `D:\Downloads\AI\TEMPLATES\` chỉ đọc. Không xóa file của người dùng.
- Không thêm package hay dependency. `pnpm depcruise` phải sạch.
- Chữ hiển thị trong ô phải đúng một trong các giá trị: `Làm việc`, `OFF CHIỀU`, `OFF`, `Nghỉ lễ`.
  - Ô `Nghỉ lễ` chỉ dùng cho ngày lễ từ T3 đến T6.
  - Ô T7 trùng lễ vẫn giữ `Làm việc` hoặc `OFF`.
- Quy tắc tạo lịch khi có lễ (spec quyết định 4, 5):
  - Tuần có T7 trùng lễ vẫn xếp như tuần thường: `sat` xoay đủ lượt, người trực vẫn có `pm`.
  - Tuần có ngày lễ (bất kỳ ngày nào từ thứ Hai đến thứ Bảy) không có cảnh báo `hours`.
  - `pickDay` không bao giờ chọn ngày lễ.
- Các thông báo giữ đúng chữ như sau:
  - `Chỉ Trưởng phòng được đổi ngày nghỉ`
  - `Ngày nghỉ không hợp lệ`
  - `Đến ngày phải sau hoặc bằng Từ ngày`
  - `Mỗi đợt nghỉ tối đa 31 ngày`
  - `Vui lòng nhập tên ngày nghỉ`
  - `Ngày dd/mm/yyyy đã là ngày nghỉ`
- Mọi thao tác ghi trên giao diện phải qua `ConfirmDialog` hoặc `FormDialog`.
  - File vượt khoảng 200 dòng thì tách ra.
  - `.claude/rules/*.md` áp dụng theo từng vùng code.
- Trước khi tìm code: chạy `graphify query`. Sau khi sửa code: chạy `graphify update .`.
- Dữ liệu trong test và fixture chỉ dùng tên giả như `Nhân Viên 1A`, lấy từ `packages/shared/src/schedule/fixtures.ts`.

## Review Focus

1. **Ngày lễ thêm sau khi đã tạo nháp.** Nháp đang có `pm` rơi vào ngày lễ đó.
   Mong đợi: ô ghi `Nghỉ lễ`, hiện cảnh báo `holiday`, không lỗi. Test ở Task 2.
2. **Kỳ KPI vắt qua 2 tháng lịch, chỉ một tháng đã công bố.**
   Mong đợi: T7 của các tuần chưa công bố không tính là ngày làm việc của ai. Test ở Task 6.
3. **Hôm nay là Chủ nhật cuối tháng** (ví dụ `2027-01-31`).
   Mong đợi: `myWeekLine` dùng tuần kế tiếp, tức là lịch tháng sau. Service đọc đúng tháng đó. Test ở Task 3 và Task 5.
4. **Thêm đợt lễ có một ngày đã là lễ.**
   Mong đợi: trả 409 và không thêm ngày nào. Thêm lại một ngày đã bỏ (xóa mềm) thì được. Test ở Task 4 và Task 5.
5. **Người tạo tài khoản giữa kỳ.**
   Mong đợi: những ngày trước khi tạo tài khoản không tính là thiếu báo cáo. Hôm nay là Chủ nhật hoặc ngày lễ thì `todayMissing === null`. Test ở Task 3.

---

### Task 1: Ngày lễ trong shared (kiểu, schema, nhãn)

**Files:**
- Create: `packages/shared/src/holiday.ts`, `packages/shared/src/schemas/holiday.ts`
- Test: `packages/shared/src/holiday.test.ts`, `packages/shared/src/schemas/holiday.test.ts`
- Modify: `packages/shared/src/index.ts` (export hai file mới)

**Interfaces:**
- Produces:
  - `interface Holiday { day: IsoDate; name: string }`
  - `interface HolidayGroup { from: IsoDate; to: IsoDate; name: string; days: number }`
  - `holidayDays(from: IsoDate, to?: IsoDate): IsoDate[]`: trả mọi ngày từ `from` đến `to`, tính cả hai đầu.
  - `holidayGroups(list: Holiday[]): HolidayGroup[]`: gộp các ngày liền nhau cùng tên. Đầu vào đã sắp theo ngày.
  - `holidayLabel(g: HolidayGroup, short?: boolean): string`: chép từ `Pure.js` `holidayLabel`.
  - `holidayAddSchema`: zod `{ from, to?, name }`. Lỗi trả đúng thông báo ở Global Constraints. Tên đi qua `normalizeText` có sẵn trong shared (nếu không có thì dùng `trim` và gộp khoảng trắng).
  - `holidayRangeSchema`: zod `{ from, to }`, `to ≥ from`, tối đa 400 ngày.
  - `type HolidayAdd`, `type HolidayRange`

- [ ] **Step 1: Viết test fail**
  - `holidayLabel`:
    - `{from:'2027-01-01',to:'2027-01-01',name:'Tết Dương lịch',days:1}` → `'01/01/2027 · Tết Dương lịch'`
    - Đợt `2027-02-16`…`2027-02-22` → `'16/02/2027 → 22/02/2027 · Tết Nguyên đán (7 ngày)'`
    - Cùng đợt với `short = true` → `'16/02 → 22/02/2027 · Tết Nguyên đán (7 ngày)'`
  - `holidayGroups`:
    - `[{01/05 A},{02/05 A},{04/05 A},{05/05 B}]` → 3 nhóm.
  - `holidayDays`:
    - `holidayDays('2027-04-30','2027-05-01')` → 2 ngày.
  - Schema:
    - `to` trước `from` → `Đến ngày phải sau hoặc bằng Từ ngày`
    - Đợt 32 ngày → `Mỗi đợt nghỉ tối đa 31 ngày`
    - Năm `1999` → `Ngày nghỉ không hợp lệ`
    - Tên `'   '` → `Vui lòng nhập tên ngày nghỉ`
    - Tên 101 ký tự → bị chặn
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL.
- [ ] **Step 3:** Viết code. Ngày tính bằng `addDays`/`daysBetween`/`parts` của `date.ts`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** `git commit -m "feat(shared): ngày lễ (kiểu, schema, nhãn đợt nghỉ)"`

### Task 2: Lịch có ngày lễ (shared)

**Files:**
- Modify: `packages/shared/src/schedule/build.ts`, `plan.ts`, `check.ts`
- Test: `packages/shared/src/schedule/build.test.ts`, `plan.test.ts` (hoặc file test đang chứa `cellText`), `check.test.ts`

**Interfaces:**
- Consumes: `Holiday` (Task 1)
- Produces:
  - `buildSchedulePlan(month, members, prev, holidays: IsoDate[] = [])`
  - `cellText(w: ScheduleWeek, d: ScheduleDay, holiday = false): 'Làm việc' | 'OFF CHIỀU' | 'OFF' | 'Nghỉ lễ'`
    - Trả `'Nghỉ lễ'` khi `holiday && d < 4`.
    - T7 không đổi gì.
  - `checkSchedulePlan(plan, holidays: Holiday[] = [])`
  - `ScheduleWarningKind` thêm `'holiday'`. Thứ tự sắp: `sat-managers`, `pm-managers`, `hours`, `peak`, `holiday`.

- [ ] **Step 1: Viết test fail**
  - `build`:
    - Lịch tháng 04/2027 với `holidays = ['2027-04-30']` (T6): không ai có `pm = 3` ở tuần thứ Sáu 30/04.
    - Lịch tháng 04/2027 với `holidays = ['2027-05-01']` (T7): kết quả `sat` và `pm` y hệt khi chạy không có lễ.
    - Một tuần cả 4 ngày T3–T6 đều là lễ: mọi `pm` của tuần đó là `null`.
  - `cellText`:
    - `cellText({sat:true,pm:3},3,true) === 'Nghỉ lễ'`
    - `cellText({sat:true,pm:null},4,true) === 'Làm việc'`
  - `check`:
    - **T7 trùng lễ, có 4 người `sat`:** có đúng một cảnh báo `kind: 'holiday', day: 4` với nội dung `T7 01/05 trùng lễ Quốc tế Lao động: 4 người được phân trực`. Tuần đó không có cảnh báo `hours`, kể cả khi sửa tay để một người lệch.
    - **Nháp có `pm = 0` vào ngày lễ T3 01/09** (lễ thêm sau khi tạo lịch): có cảnh báo `Nhân Viên 1A OFF chiều T3 01/09 (ngày lễ)` và không có cảnh báo `peak` cho ô đó.
    - **Ngày lễ rơi vào thứ Hai:** vẫn bỏ cảnh báo `hours` của tuần đó.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL.
- [ ] **Step 3:** Viết code.
  - Trong `pickDay`, thêm tham số `holidays: Set<IsoDate>`:
    - Loại ngày lễ khỏi mọi danh sách ứng viên, kể cả nhánh cho phép cao điểm và nhánh dự phòng cuối.
    - Không còn ngày nào thì trả `null`. Khi đó `buildSchedulePlan` bỏ qua, không đếm vào `off`/`mgrOff`.
  - Tuần "có lễ" là tuần có ít nhất một ngày từ `addDays(friday,-4)` đến `addDays(friday,1)` nằm trong `holidays`.
- [ ] **Step 4:** Chạy lại test shared → PASS. Chạy `pnpm turbo typecheck`: các chỗ gọi cũ vẫn chạy được nhờ tham số mặc định.
- [ ] **Step 5:** `git commit -m "feat(shared): lịch làm việc tính ngày lễ"`

### Task 3: Theo dõi báo cáo và dòng "Tuần này" (shared)

**Files:**
- Create: `packages/shared/src/schedule/follow-up.ts`, `packages/shared/src/schedule/my-week.ts`
- Test: `follow-up.test.ts`, `my-week.test.ts` cùng thư mục
- Modify: `packages/shared/src/schedule/index.ts`

**Interfaces:**
- Consumes: `Holiday` (Task 1), `cellText` (Task 2), `scheduleMonthOf`, `dayOfWeek`
- Produces:
  - `workdaysBetween(from: IsoDate, to: IsoDate, holidays: IsoDate[]): IsoDate[]`: bỏ Chủ nhật và ngày lễ.
  - `scheduleSatOff(plans: SchedulePlan[]): Record<string, IsoDate[]>`: map `userId` → các T7 có `sat = false`.
  - `interface FollowUpRow { userId: string; name: string; days: IsoDate[]; since: IsoDate }`
  - `interface FollowUpPerson { userId: string; name: string; reported: number; workdays: number; missing: number; last8: (boolean | null)[] }`
  - `interface FollowUp { workdays: number; todayMissing: { userId: string; name: string }[] | null; people: FollowUpPerson[] }`
  - `reportFollowUp(rows: FollowUpRow[], from: IsoDate, to: IsoDate, today: IsoDate, holidays: IsoDate[], off: Record<string, IsoDate[]>): FollowUp`
    - Chuyển từ `Pure.js` `reportFollowUp`.
    - Khác bản cũ: thêm `since`. Ngày trước `since` không tính cho người đó.
    - Bỏ trường `todayPeople` của bản cũ.
  - `myWeekLine(plan: SchedulePlan | null, userId: string, today: IsoDate, holidays: Holiday[]): string | null`
    - Trả câu không có tiền tố `Tuần này:`.
    - `myWeekFriday(today: IsoDate): IsoDate` trả thứ Sáu của tuần cần hiện. Chủ nhật thì lấy tuần sau. Service dùng hàm này để chọn tháng: `scheduleMonthOf(myWeekFriday(today))`.

- [ ] **Step 1: Viết test fail**
  - Chuyển các ca `workdaysBetween`/`reportFollowUp` từ `HTKH-KPI/app/tests/*.test.js` (tìm bằng `grep -l reportFollowUp`). Đổi `email` thành `userId`.
  - Thêm ca `since`:
    - Người có `since` là ngày làm việc thứ 3 của kỳ, gửi đủ từ đó: `missing = 0`, `workdays` bằng tổng trừ 2.
  - Thêm ca hôm nay:
    - Hôm nay là ngày lễ: `todayMissing === null`.
    - Hôm nay là Chủ nhật: `todayMissing === null`.
  - Ca ngày nghỉ theo lịch:
    - T7 có trong `off` và người đó không gửi: không tính là thiếu, ô `last8` là `null`.
    - T7 có trong `off` nhưng người đó có gửi: tính là đã gửi.
  - `myWeekLine` dùng nháp T12 từ fixtures:
    - Người có `pm = 1` và `sat` ở tuần thứ Sáu 11/12: `'nghỉ chiều T4 09/12, làm sáng T7 12/12 (08:00 – 12:00)'`
    - Người `sat = false`: `'làm cả tuần, nghỉ T7 12/12'`
    - T6 là lễ và T7 trùng lễ, người có trực:
      `'nghỉ chiều T3 …, nghỉ lễ T6 30/04, làm sáng T7 01/05 (08:00 – 12:00, trùng lễ Quốc tế Lao động)'`
    - `userId` không có trong lịch → `null`. `plan = null` → `null`.
    - `myWeekFriday('2027-01-31') === '2027-02-05'`. `myWeekFriday('2027-01-25') === '2027-01-29'`.
- [ ] **Step 2:** Chạy test → FAIL.
- [ ] **Step 3:** Viết code.
  - Thứ tự các vế trong câu `myWeekLine`:
    1. OFF chiều (bỏ vế này nếu ngày đó là lễ)
    2. Các ngày lễ T3–T6
    3. T7
  - Không có vế OFF chiều và `sat = false` thì vế đầu là `làm cả tuần`.
  - Các vế nối bằng `, `.
- [ ] **Step 4:** Chạy test → PASS.
- [ ] **Step 5:** `git commit -m "feat(shared): theo dõi báo cáo và dòng Tuần này"`

### Task 4: Bảng `holiday` và repository (db)

**Files:**
- Create: `supabase/migrations/<timestamp>_holiday.sql` (tạo bằng `pnpm supabase migration new holiday`), `packages/db/src/repositories/holiday.repository.ts`
- Test: `packages/db/src/repositories/holiday.repository.db.test.ts`
- Modify: `packages/db/src/index.ts` (export), `packages/core/src/unit-of-work.ts` và nơi dựng `Repos` trong db (thêm `holidays`), `packages/db/src/types.gen.ts` (sinh lại)

**Interfaces:**
- Consumes: `Holiday` (Task 1)
- Produces:
  - `HolidayRepository.between(from: IsoDate, to: IsoDate): Promise<Holiday[]>`: sắp theo ngày, chỉ lấy dòng chưa xóa.
  - `HolidayRepository.insertMany(days: IsoDate[], name: string, actorId: string): Promise<void>`
  - `HolidayRepository.softDeleteDays(days: IsoDate[], actorId: string): Promise<number>`: trả số dòng đã xóa.
  - `type HolidayStore = Methods<HolidayRepository, 'between' | 'insertMany' | 'softDeleteDays'>`
  - `Repos.holidays: HolidayStore`

- [ ] **Step 1: Viết migration.**
  - SQL lấy đúng như spec mục 4.
  - Phần cuối làm giống `20261202024528_work_schedule.sql`: grant `select, insert, update` cho `ts24_app`, bật RLS, tạo 3 policy cho `ts24_app`, revoke anon và authenticated.
- [ ] **Step 2: Viết test DB fail.**
  - `insertMany` rồi `between` trả đúng các ngày theo thứ tự.
  - Insert trùng ngày chưa xóa thì lỗi mã `23505`.
  - `softDeleteDays` xong thì `between` không còn ngày đó. Insert lại ngày đó được.
- [ ] **Step 3:** `pnpm supabase db reset` và `pnpm --filter @ts24-htkh/db test:db` → FAIL (chưa có repository).
- [ ] **Step 4:** Viết repository theo mẫu `work-schedule.repository.ts`. Cột `day` đọc ra dạng `IsoDate` (`to_char(day,'YYYY-MM-DD')`).
- [ ] **Step 5:** Chạy lại `test:db` → PASS. `pnpm check:rls` sạch. `pnpm --filter @ts24-htkh/db gen:types`.
- [ ] **Step 6:** `git commit -m "feat(db): bảng holiday và HolidayRepository"`

### Task 5: HolidayService và ScheduleService dùng ngày lễ (core)

**Files:**
- Create: `packages/core/src/modules/holidays/holiday.service.ts`, `holiday.policy.ts`, `holiday.service.test.ts`
- Modify:
  - `packages/core/src/policies/permissions.ts` (+ test)
  - `packages/core/src/modules/schedule/schedule.service.ts`, `schedule-file.ts`, `schedule.service.fakes.ts`, `schedule.service.test.ts`
  - `packages/core/src/container.ts`, `packages/core/src/index.ts`
  - `packages/shared/src/schedule/plan.ts` (`ScheduleView.holidays: Holiday[]`)

**Interfaces:**
- Consumes: Task 1–4
- Produces:
  - `type HolidayAction = 'holiday.view' | 'holiday.edit'`, `canHoliday(actor, action): boolean`
    - Mọi người được `view`. Chỉ `head` được `edit`.
  - `HolidayService.list(actor, range: HolidayRange): Promise<Holiday[]>`
  - `HolidayService.add(actor, input: HolidayAdd): Promise<Holiday[]>`
    - Trả danh sách mới từ `input.from` tới 400 ngày sau.
    - Trong transaction: nếu `between` thấy ngày đã là lễ thì ném `ConflictError('Ngày dd/mm/yyyy đã là ngày nghỉ')` với ngày trùng đầu tiên. Lỗi `23505` cũng đổi thành lỗi này.
    - Ghi audit `holiday.add`, `detail: { label }`.
  - `HolidayService.remove(actor, range: HolidayRange): Promise<void>`
    - Ghi audit `holiday.remove`.
    - Nếu không có ngày nào bị bỏ thì ném `NotFoundError('Không có ngày nghỉ trong khoảng này')`.
  - `ScheduleService`, phần deps thêm `holidays: HolidayStore` và `now?: () => Date`.
    - `create` và `regenerate` truyền các ngày lễ trong khoảng từ thứ Hai tuần đầu đến thứ Bảy tuần cuối của tháng.
    - `view` thêm `holidays` cho cùng khoảng đó.
    - `file` truyền `holidays` vào `scheduleFileData`.
  - `ScheduleService.myWeek(actor): Promise<string | null>`
    - Tính `today = toVnDate(now())`.
    - Tháng là `scheduleMonthOf(myWeekFriday(today))`. Chỉ đọc bản `published` của tháng đó.

- [ ] **Step 1: Viết test fail**
  - `permissions.test.ts`:
    - `holiday.edit`: `head` được, `manager` và `staff` bị chặn.
    - `holiday.view`: cả 3 vai trò đều được.
  - `holiday.service.test.ts` (repository giả):
    - Quản lý gọi `add` → `ForbiddenError` với thông báo `Chỉ Trưởng phòng được đổi ngày nghỉ`.
    - Trưởng phòng thêm đợt 30/04–01/05 → ghi 2 ngày và 1 dòng audit, nhãn `30/04 → 01/05/2027 · …`.
    - Đợt có 1 ngày trùng → `ConflictError`, store không có ngày mới nào.
    - `remove` khoảng trống → `NotFoundError`.
  - `schedule.service.test.ts`:
    - `create` khi có lễ T6 → không ai có `pm` vào ngày lễ.
    - `get` trả `holidays` đúng khoảng.
    - `myWeek` với `now` là Chủ nhật 31/01/2027 → đọc tháng `2027-02`.
    - `myWeek` khi tháng chỉ có nháp → `null`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test` → FAIL.
- [ ] **Step 3:** Viết code. Nối `HolidayRepository` thật trong `container.ts`.
- [ ] **Step 4:** Chạy test core → PASS. Chạy `pnpm turbo typecheck` → sạch.
- [ ] **Step 5:** `git commit -m "feat(core): ngày lễ và lịch làm việc tính ngày lễ"`

### Task 6: Theo dõi báo cáo (core + db)

**Files:**
- Modify:
  - `packages/db/src/repositories/kpi-team.repository.ts` (+ `.db.test.ts`)
  - `packages/core/src/unit-of-work.ts` (`KpiTeamStore` thêm `reportDates`)
  - `packages/core/src/modules/kpi/team-kpi.service.ts` (+ test). Nếu file vượt khoảng 200 dòng, tách phần này sang `team-follow-up.ts`.
  - `packages/core/src/container.ts`

**Interfaces:**
- Consumes: `reportFollowUp`, `scheduleSatOff`, `workdaysBetween` (Task 3); `HolidayStore` (Task 4); `WorkScheduleStore.find`
- Produces:
  - `KpiTeamRepository.reportDates(userIds: string[], range: KpiRange): Promise<{ userId: string; days: IsoDate[] }[]>`
    - Dùng `distinct report_date` từ `kpi_report_priced`, lọc như `daysByUser`.
  - `TeamKpiServiceDeps` thêm `holidays: HolidayStore` và `schedules: Pick<WorkScheduleStore, 'find'>`
  - `TeamKpiService.followUp(actor, teamId: string, range: KpiRange): Promise<FollowUp>`
    - Thứ tự kiểm quyền giống `report()`.
    - `rows` lấy từ `users.listActive({ teamId })` có `status === 'active'`, gồm cả Quản lý. `since = toVnDate(createdAt)`.
      Thêm comment ngay tại đây: `// shortcut: người chuyển team tính cả kỳ ở team mới vì không lưu ngày chuyển, nâng cấp khi có lịch sử team`
    - `to` thực tế là `min(range.to, today)`.
    - Các tháng cần đọc: `scheduleMonthOf` của mọi T7 trong kỳ. Bản lịch dùng là `published` của từng tháng.
    - T7 của tuần không có bản công bố được thêm vào danh sách `holidays` truyền vào `reportFollowUp`, để không tính cho ai.

- [ ] **Step 1: Viết test fail**
  - Test DB:
    - `reportDates` trả ngày VN đúng cho dòng tạo lúc `23:30` UTC, tức ngày hôm sau theo giờ VN.
  - Test service với kỳ 16/12/2026–15/01/2027:
    - Tháng 12 đã công bố, tháng 01 chỉ có nháp. T7 09/01 không tính là ngày làm việc. T7 tháng 12 có `sat = false` là `null` trong `last8`.
    - Nhân viên team khác gọi → `ForbiddenError`. Quản lý team đó gọi thì được.
    - Ngày lễ 01/01 không tính.
- [ ] **Step 2:** Chạy test → FAIL.
- [ ] **Step 3:** Viết code.
- [ ] **Step 4:** Chạy `test`, `test:db` → PASS.
- [ ] **Step 5:** `git commit -m "feat(core): theo dõi báo cáo theo team"`

### Task 7: Excel có ngày lễ (xlsx-report)

**Files:**
- Modify: `packages/xlsx-report/src/schedule-common.ts` (`ScheduleWorkbookData.holidays: Holiday[]`), `schedule-sheet.ts`, `schedule-summary-sheet.ts` (+ test), `packages/core/src/modules/schedule/schedule-file.ts`

**Interfaces:**
- Consumes: `cellText(w,d,holiday)` (Task 2), `Holiday`

- [ ] **Step 1: Viết test fail**
  - Lịch tháng 04/2027 có lễ 30/04 và 01/05:
    - Ô T6 của mọi người ghi `Nghỉ lễ`.
    - Ô T7 giữ `Làm việc` hoặc `OFF`.
  - Chú thích có thêm dòng `Nghỉ lễ` với mô tả `*Nghỉ lễ theo quy định`.
  - Không có lễ thì file y hệt như trước (so với test 10a hiện có).
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/xlsx-report test` → FAIL.
- [ ] **Step 3:** Viết code.
  - Thêm `'Nghỉ lễ': 8` vào `CELL_STYLE`. Chỉ số 8 là kiểu ô `OFF`, đây là quyết định ở spec mục 11. Nếu mẫu có sẵn kiểu riêng cho ngày lễ thì dùng kiểu đó.
  - Mở `templates/lich-lam-viec.xlsx` xem dòng ngay dưới chú thích. Nếu thêm dòng thứ 4 đè lên nội dung khác, dời nội dung đó xuống một dòng và ghi lý do vào commit.
  - Nếu sheet tổng hợp đếm `Làm việc` để ra quân số, ô `Nghỉ lễ` không được đếm.
- [ ] **Step 4:** Chạy test → PASS. Chạy lại test core của `file`.
- [ ] **Step 5:** `git commit -m "feat(xlsx-report): lịch Excel ghi ngày lễ"`

### Task 8: Route API và api-client (web)

**Files:**
- Create:
  - `apps/web/src/app/api/v1/holidays/route.ts` (`GET`, `POST`, `DELETE`)
  - `apps/web/src/app/api/v1/schedules/my-week/route.ts` (`GET`)
  - `apps/web/src/app/api/v1/teams/[id]/kpi/follow-up/route.ts` (`GET`)
  - Test route cùng thư mục, theo mẫu test route lịch của 10a
- Modify: `apps/web/src/lib/api-client.ts`

**Interfaces:**
- Produces:
  - `GET /holidays?from&to` → `{ holidays: Holiday[] }`
  - `POST /holidays` với body `HolidayAdd` → `{ holidays }`
  - `DELETE /holidays?from&to` → `{ ok: true }`
  - `GET /schedules/my-week` → `{ line: string | null }`
    - Thư mục tĩnh `my-week` được Next ưu tiên hơn `[month]`. Test phải chứng minh route này không bị `[month]` bắt.
  - `GET /teams/[id]/kpi/follow-up?from&to` → `{ followUp: FollowUp }`
  - `apiClient.holidays.list(range)`, `.add(input)`, `.remove(range)`
  - `apiClient.schedule.myWeek(): Promise<string | null>`
  - `apiClient.teams.followUp(teamId, range): Promise<FollowUp>` (đặt cạnh lời gọi `kpi` của team hiện có)

- [ ] **Step 1: Viết test fail**
  - Gọi khi chưa đăng nhập → 401.
  - Quản lý gọi `POST /holidays` → 403. Trưởng phòng gọi → 200.
  - Body sai → 400 với thông báo tiếng Việt.
  - `GET /schedules/my-week` trả `{ line }`.
- [ ] **Step 2:** Chạy test web → FAIL.
- [ ] **Step 3:** Viết route theo mẫu `teams/[id]/kpi/route.ts`: `handle`, `requireUser`, `parseVi`.
- [ ] **Step 4:** Chạy test → PASS.
- [ ] **Step 5:** `git commit -m "feat(web): API ngày lễ, dòng Tuần này, theo dõi báo cáo"`

### Task 9: Giao diện lịch: ngày lễ và dòng "Tuần này" (web)

**Files:**
- Create: `apps/web/src/features/schedule/HolidayPanel.tsx`, `HolidayDialog.tsx`, `WeekLine.tsx` (+ test)
- Modify: `ScheduleScreen.tsx`, `ScheduleTable.tsx`, `ScheduleWarnings.tsx` (nếu cần), `edit-cell.ts`, `schedule.css`, `apps/web/src/app/(pages)/(app)/page.tsx`

**Interfaces:**
- Consumes: `ScheduleView.holidays`, `holidayGroups`, `holidayLabel(g, true)`, `apiClient.holidays.*`, `apiClient.schedule.myWeek`, `checkSchedulePlan(plan, view.holidays)`

- [ ] **Step 1: Viết test fail**
  - `ScheduleTable`:
    - Ô T6 ngày lễ hiện `Nghỉ lễ` và không bấm được (bấm vào thì `edit-cell` không đổi).
    - Ô T7 trùng lễ vẫn bấm được.
    - Đầu cột có `Lễ · <tên>`.
  - `HolidayPanel`:
    - Chỉ hiện khi xem được bản nháp (Trưởng phòng).
    - Danh sách gộp đợt. Nút Bỏ mở `ConfirmDialog` có nhãn đợt.
  - `HolidayDialog`:
    - Gửi `{from,to,name}`.
    - Lỗi 409 hiện đúng thông báo của server.
  - `WeekLine`:
    - Có câu thì hiện `Tuần này: <câu>`.
    - `null` thì không hiện gì.
- [ ] **Step 2:** Chạy test web → FAIL.
- [ ] **Step 3:** Làm theo mockup, mục 1, 2, 3 và 5.
  - Thêm, bỏ ngày lễ xong thì tải lại `ScheduleView`.
  - Cảnh báo trên màn hình tính bằng `checkSchedulePlan(plan, view.holidays)`.
  - Trang chủ đặt `WeekLine` trên các thẻ số liệu.
- [ ] **Step 4:** Chạy test → PASS. Chạy dev và chụp `/schedule` cùng trang chủ ở desktop và 375px, sáng và tối, đối chiếu với mockup.
- [ ] **Step 5:** `git commit -m "feat(web): ngày lễ trên trang lịch và dòng Tuần này"`

### Task 10: Thẻ "Theo dõi báo cáo" (web) và tài liệu

**Files:**
- Create: `apps/web/src/features/team/FollowUpCard.tsx` (+ test)
- Modify:
  - `apps/web/src/features/team/TeamKpiScreen.tsx`
  - `docs/architecture.md` (module `holidays`, bảng `holiday`, route mới)
  - `docs/specs/lich-lam-viec.md` (ngày lễ, theo dõi báo cáo, dòng Tuần này; nguồn từ `Pure.js`)

**Interfaces:**
- Consumes: `apiClient.teams.followUp`, `FollowUp`

- [ ] **Step 1: Viết test fail**
  - Hiện `19 ngày làm việc`.
  - Có dòng `Hôm nay còn 2 người chưa gửi: …`. Khi `todayMissing === null` thì không có dòng này.
  - Hàng sắp theo `missing` giảm dần.
  - 8 chấm có nhãn `Đã gửi`, `Chưa gửi`, `Nghỉ theo lịch`.
  - Ở 375px, cột `Đã gửi / Ngày làm` gộp vào dưới tên.
- [ ] **Step 2:** Chạy test → FAIL.
- [ ] **Step 3:** Làm theo mockup, mục 4 và 5. Thẻ đặt dưới bảng team và dùng kỳ đang chọn.
- [ ] **Step 4:** Chạy test → PASS. Chụp `/team` ở desktop và 375px.
- [ ] **Step 5:** Kiểm toàn bộ:
  - `pnpm turbo lint typecheck test`
  - `pnpm depcruise`
  - `pnpm --filter @ts24-htkh/db test:db`
  - `pnpm check:rls`
  - `pnpm turbo build --filter=@ts24-htkh/web`

  Tất cả phải xanh. Sau đó chạy `graphify update .`.
- [ ] **Step 6:** `git commit -m "feat(web): thẻ theo dõi báo cáo; docs: Mốc 10b"`
