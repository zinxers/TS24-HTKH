# Nút "Tính lại" từ tuần 1: plan thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trưởng phòng sửa tuần 1 của bản nháp, bấm **Tính lại**. Hệ thống giữ nguyên tuần 1 và xếp lại tuần 2 đến hết tháng theo luật tạo lịch.

**Architecture:**
- Logic thuần nằm trong `@ts24-htkh/shared` (`recalcFromFirstWeek`). Hàm dùng lại `plannedPm` và `pickDay` của `build.ts`, coi tuần 1 như "tháng trước".
- `ScheduleService.recalculate` kiểm plan giống `saveDraft`, rồi tính và lưu.
- Route `POST /api/v1/schedules/{month}/recalculate` chỉ làm phần mỏng.
- Giao diện thêm nút cạnh nút Tạo lại, đi qua `ConfirmDialog`.

**Tech Stack:** TypeScript strict, vitest, Next.js route handlers, React.

**Spec:** `docs/superpowers/specs/2026-12-03-tinh-lai-tu-tuan-1-design.md`. Luật gốc nằm ở `docs/specs/lich-lam-viec.md`.

## Global Constraints

- Làm trên nhánh `feat/tinh-lai-tu-tuan-1`. Mỗi task một commit, theo Conventional Commits, scope là package.
- Logic thuần không dùng `Date`.
- Frontend không chứa luật xếp lịch, chỉ gọi `apiClient`.
- Chỉ Trưởng phòng được ghi (`SchedulePolicy.assert(actor, 'schedule.edit')`). Không ghi `audit_log`.
- Chữ trên giao diện:
  - Nút: `Tính lại`.
  - Hộp xác nhận: tiêu đề `Tính lại từ tuần 1`.
  - Nội dung: `` `Giữ nguyên tuần 1, xếp lại tuần 2–${n} ${label} theo luật tạo lịch. Chỉnh tay ở các tuần này sẽ mất.` ``
  - Nút xác nhận `Tính lại`, kiểu `danger`.
- Lỗi plan không khớp dùng đúng thông báo hiện có: `Danh sách người hoặc tuần không khớp bản nháp, tải lại trang`.
- Tháng chỉ có 1 tuần thì ẩn nút.

## Review Focus

1. Tuần 1 có thay đổi chưa lưu: server phải tính theo tuần 1 client gửi lên, không theo nháp đã lưu (test ở Task 2).
2. Tuần 1 sai luật, tức trực T7 mà `pm = null`: không được crash. Các tuần sau tính ngày OFF theo cách mặc định (test ở Task 1).
3. Ngày OFF dự kiến ở tuần sau trùng cao điểm hoặc ngày lễ: phải đổi sang ngày khác (test ở Task 1).
4. Client gửi họ tên, vai trò hoặc team đã sửa: server bỏ qua, giữ theo nháp đã lưu (test ở Task 2).
5. Thay đổi chưa lưu ở tuần 2 trở đi bị ghi đè. Hộp xác nhận đã báo trước điều này (test ở Task 2).

---

### Task 1: `recalcFromFirstWeek` trong shared

**Files:**
- Modify: `packages/shared/src/schedule/build.ts`
- Test: `packages/shared/src/schedule/build.test.ts`

**Interfaces:**
- Produces: `export function recalcFromFirstWeek(plan: SchedulePlan, holidays?: IsoDate[]): SchedulePlan`. Hàm được export qua `index.ts`, vì `export *` đã có sẵn.

- [ ] **Step 1: Viết test fail** trong `describe('recalcFromFirstWeek')`. Dùng `dec`, `T12`, `eachWeekInvariants` đang có trong file.
  - `'giữ nguyên tuần 1 và danh sách người'`:
    - Sửa tay tuần 1 của `dec`.
    - `r.people.map(p => p.weeks[0])` bằng đúng tuần 1 đã sửa.
    - `r.people.map(p => p.userId)` giữ nguyên thứ tự.
  - `'T7 đảo từ tuần 1'`:
    - Đảo `sat` tuần 1 của một nhân viên `x`, thành `{ sat: !s, pm: s ? null : 0 }`.
    - Kiểm `x.weeks.map(w => w.sat)` bằng `[!s, s, !s, s]`.
  - `'OFF chiều xoay tiếp từ tuần 1'`:
    - Đặt tuần 1 của nhân viên `x` là `{ sat: true, pm: 2 }`.
    - Tuần 2 phải là `{ sat: false, pm: null }`.
    - Tuần 3 (thứ Sáu 18/12, không cao điểm) phải là `{ sat: true, pm: 3 }`.
  - `'tuần 1 trực T7 mà pm null: không lỗi, tuần sau vẫn có OFF'`:
    - Đặt tuần 1 là `{ sat: true, pm: null }`.
    - Tuần 3 phải có `sat === true` và `pm !== null`.
  - `'tránh cao điểm và ngày lễ'`:
    - `recalcFromFirstWeek(dec)`: ở tuần 4 (thứ Sáu 25/12, `pm` 3 là cao điểm) không ai có `pm === 3`, tức đếm được `0` người.
    - `recalcFromFirstWeek(dec, ['2026-12-16'])` (T4 tuần 3): không ai có `weeks[2].pm === 1`.
  - `'nháp chưa sửa vẫn đúng luật'`: `eachWeekInvariants(recalcFromFirstWeek(dec))`.
  - `'tháng chỉ 1 tuần trả nguyên plan'`:
    - Lấy `one = { ...dec, weeks: dec.weeks.slice(0, 1), people: dec.people.map(p => ({ ...p, weeks: p.weeks.slice(0, 1) })) }`.
    - Kiểm `recalcFromFirstWeek(one)` bằng `toEqual(one)`.
  - `'không đổi plan đầu vào'`: `structuredClone` `dec` trước khi gọi hàm, rồi so sánh với `dec` sau khi gọi.

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/shared test -- build.test.ts`

  Kết quả mong đợi: FAIL, vì `recalcFromFirstWeek` chưa export.

- [ ] **Step 3: Cài đặt.**
  - Tách vòng gán `pm` theo tuần của `buildSchedulePlan` (đoạn `weeks.forEach((friday, w) => …)`) thành hàm nội bộ:
    `assignPm(people: SchedulePerson[], weeks: IsoDate[], expected: (PmDay | null)[][], hol: ReadonlySet<IsoDate>): void`.
    `buildSchedulePlan` gọi lại hàm này, hành vi không đổi.
  - `recalcFromFirstWeek` làm theo thứ tự:
    1. Lấy `n = plan.weeks.length`. Nếu `n <= 1`, trả `structuredClone(plan)`.
    2. Tạo `head` là "tháng trước": `weeks: plan.weeks.slice(0, 1)`, mỗi người `weeks: [p.weeks[0]]`.
    3. Tạo `tail`: `weeks: plan.weeks.slice(1)`, mỗi người `weeks = satSeries(!p.weeks[0].sat, n - 1).map(sat => ({ sat, pm: null }))`.
    4. Tính `expected = plannedPm(tail, head)`.
    5. Gọi `assignPm(tail.people, tail.weeks, expected, new Set(holidays))`.
    6. Ghép `[p.weeks[0], ...tail.people[i].weeks]` cho từng người.
  - Trường hợp "tuần 1 trực T7 mà `pm = null`": `plannedPm` không tìm thấy `last` nên tự lùi về hạng trong nhóm. Không cần xử lý riêng.

- [ ] **Step 4: Chạy test, phải pass**

  Run: `pnpm --filter @ts24-htkh/shared test`

  Kết quả mong đợi: PASS hết, kể cả các test `buildSchedulePlan` cũ.

- [ ] **Step 5: Commit**

  `feat(shared): tính lại lịch từ tuần 1`

### Task 2: `ScheduleService.recalculate`

**Files:**
- Modify: `packages/core/src/modules/schedule/schedule.service.ts`
- Test: `packages/core/src/modules/schedule/schedule.service.test.ts`

**Interfaces:**
- Consumes: `recalcFromFirstWeek` (Task 1).
- Produces: `recalculate(actor: CurrentUser, month: YearMonth, plan: SchedulePlan, version: number): Promise<ScheduleView>`.

- [ ] **Step 1: Viết test fail.** Dùng các helper `created()` và `err()` đang có.
  - Thêm `svc.recalculate(M, '2027-06', view.draft!, 1)` vào test `'Quản lý gọi hàm ghi → ForbiddenError'`.
  - Thêm `svc.recalculate(H, '2027-06', view.draft!, 1)` vào test `'version cũ → ConflictError, nháp không đổi'`.
  - Thêm `recalculate` với `missing` và với `weeks` vào test `'PUT thiếu người hoặc sai số tuần → ValidationError'`.
  - Test mới `'recalculate giữ tuần 1 client gửi (chưa lưu), xếp lại các tuần sau, bỏ họ tên client sửa'`:
    - Lấy `edited = structuredClone(view.draft!)`.
    - Đảo tuần 1 của một nhân viên.
    - Sửa tay một ô ở tuần 3 của một người khác.
    - Đổi `name` của một người thành `'Tên Sửa'`.
    - Kết quả phải bằng `recalcFromFirstWeek(<edited với họ tên giữ như nháp>, [])`.
    - `version` là `2`, và không còn tên `'Tên Sửa'`.
  - Test mới `'recalculate tránh ngày lễ của tháng'`:
    - Thêm ngày lễ theo cách test `'create khi có lễ T3–T6'` đang làm.
    - Kiểm không ai OFF chiều vào ngày lễ đó ở tuần 2 trở đi.

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/core test -- schedule.service.test.ts`

  Kết quả mong đợi: FAIL với lỗi `recalculate is not a function`.

- [ ] **Step 3: Cài đặt.**
  - Tách phần kiểm và trộn ô của `saveDraft` thành hàm private `mergeCells(row, month, plan): SchedulePlan`. Giữ thông báo `MSG.mismatch`. `saveDraft` gọi lại hàm này.
  - `recalculate` làm theo thứ tự:
    1. `SchedulePolicy.assert`.
    2. `current(month, version)`.
    3. `mergeCells`.
    4. `recalcFromFirstWeek(merged, await monthHolidayDays(this.deps.holidays, month))`.
    5. `this.save(...)`.

- [ ] **Step 4: Chạy test, phải pass**

  Run: `pnpm --filter @ts24-htkh/core test`

  Kết quả mong đợi: PASS.

- [ ] **Step 5: Commit**

  `feat(core): ScheduleService.recalculate giữ tuần 1`

### Task 3: Route, api-client, nút giao diện, tài liệu

**Files:**
- Create: `apps/web/src/app/api/v1/schedules/[month]/recalculate/route.ts`
- Modify:
  - `apps/web/src/lib/api-client.ts`
  - `apps/web/src/features/schedule/ScheduleToolbar.tsx`
  - `apps/web/src/features/schedule/ScheduleScreen.tsx`
- Test:
  - `apps/web/src/features/schedule/ScheduleScreen.test.tsx`
  - Test route, chỉ khi các route `schedules/*` khác đã có test. Khi đó làm theo đúng mẫu.
- Docs:
  - `docs/specs/lich-lam-viec.md`: thêm một dòng vào bảng Thao tác.
  - `docs/architecture.md`: thêm `recalculate` vào danh sách route của module `schedule`.

**Interfaces:**
- Consumes: `scheduleService.recalculate` (Task 2).
- Produces:
  - Route `POST /api/v1/schedules/{month}/recalculate`, body `{ plan, version }`, trả `{ schedule: ScheduleView }`.
  - `apiClient.schedule.recalculate(month: YearMonth, plan: SchedulePlan, version: number): Promise<ScheduleView>`.
  - `ScheduleToolbar` nhận thêm `edit.onRecalculate: () => void` và `edit.canRecalculate: boolean`.

- [ ] **Step 1: Viết test fail** trong `ScheduleScreen.test.tsx`.
  - Thêm `'Tính lại'` vào danh sách nút ở khoảng dòng 90.
  - Test mới: bấm `Tính lại`.
    - Hộp xác nhận hiện đúng nội dung. Với tháng 12/2026, nội dung có `tuần 2–4`.
    - Bấm xác nhận thì gọi `recalculate` với plan đang sửa (kể cả ô chưa lưu) và `version`.
    - Sau đó màn hình hiện nháp server trả về.
  - Test mới: tháng chỉ có 1 tuần thì không có nút `Tính lại`.

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/web test -- ScheduleScreen`

  Kết quả mong đợi: FAIL, vì chưa có nút `Tính lại`.

- [ ] **Step 3: Cài đặt.**
  - Route: chép `regenerate/route.ts`. Đổi phần parse thành `scheduleDraftPutSchema` (như `draft/route.ts`), và gọi `recalculate(user, month, plan, version)`.
  - `apiClient`: viết giống `saveDraft`, nhưng gửi `postJson` tới `/schedules/${month}/recalculate`.
  - Screen:
    - Thêm `onRecalculate` vào `edit`, theo mẫu `onRegenerate`.
    - Plan gửi đi là `edited ?? <nháp hiện tại>`, dùng đúng tên biến trong file.
    - Đặt `canRecalculate` bằng `số tuần > 1`.
  - Toolbar: thêm nút ngay sau `Tạo lại`, với `className="btn btn-secondary"` và `disabled={p.busy}`. Chỉ render khi `canRecalculate` đúng.
  - Docs: cập nhật hai file đã nêu.

- [ ] **Step 4: Kiểm toàn repo**

  Run: `pnpm turbo lint typecheck test` và `pnpm depcruise`.

  Kết quả mong đợi: tất cả PASS, depcruise sạch.

- [ ] **Step 5: Kiểm trên trình duyệt.**
  1. Chạy `pnpm supabase start` và `pnpm turbo dev --filter=@ts24-htkh/web`.
  2. Đăng nhập Trưởng phòng bằng dữ liệu seed.
  3. Tạo tháng, sửa tuần 1, bấm Tính lại.
  4. Kiểm tuần 2 trở đi đã đổi theo tuần 1.
  5. Chụp ảnh desktop và 375px cho người dùng duyệt.

  Tauri chưa dựng nên không kiểm.

- [ ] **Step 6: Commit**

  `feat(web): nút Tính lại lịch từ tuần 1; docs: thao tác recalculate`
