# OFF chiều T6 mặc định, xoay T3–T5 chia đều; nút Tính lại 2 lựa chọn: plan thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Tuần thường: người trực T7 OFF chiều T6.
- Tuần có T6 là cao điểm hoặc ngày lễ: OFF chiều xoay tua T3–T5, chia đều trong từng team.
- Nút Tính lại cho chọn tính "từ tuần 1" hoặc "từ 2 tuần cuối tháng trước".

**Architecture:**
- Logic thuần mới nằm ở `packages/shared/src/schedule/pm-assign.ts`. `buildSchedulePlan` và `recalcFromFirstWeek` cùng gọi vào đây.
- Core chỉ thêm `hasPrev` vào `ScheduleView`.
- Web:
  - Bỏ nút Tạo lại.
  - Nút Tính lại mở hộp thoại có 2 lựa chọn, gọi các API đã có: `recalculate` / `regenerate`.

**Tech Stack:** TypeScript strict, vitest, React, Next.js.

**Spec:** `docs/superpowers/specs/2026-12-04-off-chieu-chia-deu-design.md`. Đọc trước, phần **Luật** và **Thuật toán** là nguồn chuẩn. Luật gốc: `docs/specs/lich-lam-viec.md`.

## Global Constraints

- Nhánh `feat/off-chieu-chia-deu`, tạo từ `origin/main`.
  - Checkout đang ở `fix/tao-lai-don-off-chieu`: chạy `git switch main && git pull` trước khi tạo nhánh.
  - Hai file spec và plan này chưa được track: commit chúng đầu tiên.
- Mỗi task một commit, theo Conventional Commits, scope là package.
- Logic thuần không dùng `Date`. Frontend không chứa luật xếp lịch.
- Tuần đặc biệt ⇔ `isPeak(T6) || T6 ∈ holidays`.
  - Tuần thường: `pm = 3` cho người trực T7.
  - Tuần đặc biệt: `pm ∈ {0,1,2}`, chia đều trong team, xoay `(last + 1) % 3`.
- Chữ trên giao diện:
  - Tiêu đề hộp thoại: `` `Tính lại lịch ${label}` ``.
  - Lựa chọn 1: `Từ tuần 1 tháng này`, mô tả `` `Giữ tuần 1, xếp lại tuần 2–${n}.` ``.
  - Lựa chọn 2: `Từ 2 tuần cuối tháng trước`, mô tả `` `Xếp lại cả tháng, nối tiếp lịch ${prevLabel}.` ``. Khi lựa chọn bị tắt: `` `Tháng ${prevLabel} chưa có lịch` ``.
  - Dòng chung: `Chỉnh tay ở các tuần được tính lại sẽ mất.`
  - Nút xác nhận `Tính lại`, kiểu danger.
- Không đụng `placeNewPerson`, `check.ts`, schema DB, staging. Không merge.

## Review Focus

1. **T6 là ngày lễ nhưng không phải cao điểm** (ví dụ 01/01/2027): phải xoay T3–T5, không được để `pm = 3` vào ngày lễ. Test ở Task 1.
2. **T3–T5 đều là cao điểm** (thứ Sáu 28 của tháng có T3 25): chia đều trên T3–T5 và chấp nhận cao điểm. Không được rơi về T6. Test ở Task 1.
3. **Nháp tháng trước được xếp bằng thuật toán cũ** (staging đang có `pm` dồn hoặc tùy ý): tháng mới vẫn đúng hạn mức. Ô `pm = 3` cũ không ảnh hưởng bộ đếm xoay. Test ở Task 1.
4. **Trưởng phòng là một nhóm riêng có `n = 1`:** không lỗi. Chuỗi 13 tháng bao phủ trường hợp này.
5. **Tháng đầu tiên chưa có tháng trước:** tắt lựa chọn 2, lựa chọn 1 vẫn dùng được. Test ở Task 3.

---

### Task 1: thuật toán mới trong shared

**Files:**
- Create: `packages/shared/src/schedule/pm-assign.ts`
- Modify: `packages/shared/src/schedule/build.ts`
  - `buildSchedulePlan` và `recalcFromFirstWeek` chuyển sang gọi hàm mới.
  - Xóa `assignPm`.
  - Giữ `pickDay`, `offCounts`, `plannedPm` nếu `placeNewPerson` còn dùng. Hàm nào không còn ai gọi thì xóa, nhưng grep test trước khi xóa.
- Test: `packages/shared/src/schedule/pm-assign.test.ts` (mới); `build.test.ts` (sửa các test khẳng định hành vi cũ).

**Interfaces:**
- Produces (nội bộ, không export ở `index.ts`): `fillPm(people: SchedulePerson[], weeks: IsoDate[], from: number, prev: SchedulePlan | null, holidays: ReadonlySet<IsoDate>): void`
  - Gán `weeks[w].pm` cho mọi `w ≥ from`, theo mục **Thuật toán** của spec.
  - Ô có `sat = false` nhận `pm = null`.
  - Ô có `w < from` giữ nguyên và được dùng làm lịch sử xoay.
- Bộ đếm xoay: `last` = ô `pm ∈ {0,1,2}` gần nhất của người đó. Tìm ở `people[i].weeks[0..w-1]` trước; nếu không có thì tìm ở `prev`, khớp theo `userId`, lấy tuần muộn nhất.
- Mặc định khi không có `last`: `(r + teamIdx) % 3`. `r` là hạng theo khóa `teamId|isManager|weeks[0].sat`, cách tính giống `plannedPm` hiện nay.
- Nối hàm mới vào code cũ:
  - `buildSchedulePlan` gọi `fillPm(people, weeks, 0, prev, hol)`.
  - `recalcFromFirstWeek(plan, holidays, prev)` dựng `sat` từ `satSeries(tuần1.sat, n)`, giữ nguyên ô tuần 1, rồi gọi `fillPm(people, weeks, 1, prev, hol)`. Bỏ logic `blocked`/`head` của PR #34.

- [ ] **Step 1: Viết test fail** trong `pm-assign.test.ts`. Dùng `T12` từ `./fixtures` và bộ ngày lễ `HOL = ['2027-01-01', '2027-02-09', '2027-02-10', '2027-04-30', '2027-09-02']`. Trong bộ này, 01/01 và 30/04 là T6 lễ.
  - `'chuỗi 12/2026 → 12/2027'`: lần lượt gọi `buildSchedulePlan(m, T12, prev, HOL)` cho 13 tháng. Kiểm từng tuần:
    - Tuần thường: mọi người `sat` có `pm === 3`.
    - Tuần đặc biệt:
      - Không ai có `pm === 3`.
      - Với mỗi nhóm `teamId`, số người trên mỗi ngày trong `D` nằm trong `[⌊n/k⌋, ⌈n/k⌉]`. `D` tính như spec.
      - Không ai có `pm` trùng ngày lễ.
    - Mỗi chiều có tối đa 2 Quản lý `pm`.
  - `'thứ Sáu 26/02/2027: chỉ T3, T4, chia đều'`: ở tuần `'2027-02-26'`, mọi `pm` thuộc `{0, 1}`. Mỗi team có `|#0 − #1| ≤ 1`.
  - `'thứ Sáu 01/01/2027 (T6 lễ): xoay T3–T5'`: ở tuần đó, mọi người `sat` có `pm ∈ {0,1,2}`, và mỗi team chia đều.
  - `'tuần T3–T5 đều cao điểm: chia đều T3–T5, không về T6'`: chọn từ chuỗi một tuần có `isPeak` ở cả T3, T4, T5 (ví dụ thứ Sáu 28/05/2027: T3 25/05). Kiểm mọi `pm ∈ {0,1,2}` và hạn mức đúng.
  - `'xoay +1 qua tuần đặc biệt, nối tháng'`:
    - Dựng `prev` cho 2027-01. Người `x` (nhân viên) có `pm: 2` ở tuần đặc biệt cuối và `pm: 3` ở tuần thường sau đó. Các người khác cùng team có `pm` khác nhau, để `x` không bị đẩy.
    - Tạo `buildSchedulePlan('2027-02', T12, prev, [])`.
    - Ở tuần đặc biệt đầu tiên của tháng 2 mà `x` trực T7, kiểm `pm === 0`.
  - `'nháp tháng trước dồn (dữ liệu cũ) → vẫn đúng hạn mức'`: `prev` 2027-01, mọi ô `sat` có `pm: 0`. Kiểm hạn mức tháng 2 như test chuỗi.
  - Trong `build.test.ts`, `describe('recalcFromFirstWeek')`:
    - Thêm test: các tuần sau tuần 1 đúng luật trên.
    - Thêm test: sửa ô tuần 1 thành `pm: 1` ở một tuần đặc biệt thì lần đặc biệt kế tiếp có `pm: 2`, nếu team còn chỗ.
    - Bỏ hoặc sửa test của PR #34 về "xoay theo ngày dự kiến".

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/shared test`

  Expected: FAIL. Lý do: `fillPm` chưa có, và tuần thường hiện chưa xếp hết vào T6.

- [ ] **Step 3: Cài `fillPm` và nối vào `build.ts`** theo phần Interfaces.

- [ ] **Step 4: Chạy test, phải pass**

  Run: `pnpm --filter @ts24-htkh/shared test`

  Expected: PASS hết, gồm cả `sync.test.ts`, `check.test.ts`, `my-week.test.ts`. Test cũ nào fail chỉ vì khẳng định ngày cụ thể của thuật toán cũ thì cập nhật giá trị mong đợi, và ghi danh sách các test đã sửa vào báo cáo.

- [ ] **Step 5: Chạy test core**

  Run: `pnpm --filter @ts24-htkh/core test`

  Expected: PASS. Test fail vì ngày OFF đổi thì cập nhật kỳ vọng, không nới luật.

- [ ] **Step 6: Commit**

  `fix(shared): OFF chiều T6 mặc định, tuần T6 cao điểm/lễ xoay T3–T5 chia đều theo team`

### Task 2: `hasPrev` trong `ScheduleView`

**Files:**
- Modify:
  - `packages/shared/src/schedule/plan.ts`: thêm `hasPrev?: boolean` vào `ScheduleView`, kèm comment một dòng.
  - `packages/core/src/modules/schedule/schedule.service.ts`
- Test: `packages/core/src/modules/schedule/schedule.service.test.ts`

**Interfaces:**
- Produces: `ScheduleView.hasPrev`.
  - Chỉ có khi người xem nhận `draft` (Trưởng phòng).
  - Bằng `true` khi `schedules.find(scheduleMonthShift(month, -1))` khác null.
  - Các hàm ghi (trả về view) cũng phải có trường này.

- [ ] **Step 1: Viết test fail** `'hasPrev: chỉ Trưởng phòng, đúng theo tháng trước'`:
  - Tạo 2027-06, rồi 2027-07.
  - `get(H, '2027-07').hasPrev === true`.
  - `get(H, '2027-06').hasPrev === false`.
  - `get(M, '2027-07').hasPrev === undefined`.

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/core test -- schedule.service.test.ts`

  Expected: FAIL.

- [ ] **Step 3: Cài đặt.** Thêm vào chỗ service gắn `draft`/`version`. Nếu view được dựng chung một chỗ thì chỉ sửa ở đó.

- [ ] **Step 4: Chạy test, phải pass**

  Run: `pnpm --filter @ts24-htkh/core test`

  Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(core): ScheduleView.hasPrev cho Trưởng phòng`

### Task 3: hộp thoại Tính lại 2 lựa chọn, bỏ Tạo lại, docs, đóng PR #35

**Files:**
- Modify:
  - `apps/web/src/features/schedule/ScheduleToolbar.tsx`: bỏ nút `Tạo lại` và `edit.onRegenerate`.
  - `apps/web/src/features/schedule/ScheduleScreen.tsx`. Nếu file vượt khoảng 200 dòng thì tách hộp thoại ra `RecalcDialog.tsx`, dùng component dialog có sẵn trong `apps/web/src/components/`.
- Test: `apps/web/src/features/schedule/ScheduleScreen.test.tsx`
- Docs:
  - `docs/specs/lich-lam-viec.md`:
    - Viết lại **Giờ công**, **OFF chiều** và mục thuật toán theo spec mới, có link tới spec.
    - Bảng Thao tác: gộp `Tạo lại` vào `Tính lại` (2 lựa chọn).
  - `docs/architecture.md`: dòng module `schedule` thêm `pm-assign.ts`.

**Interfaces:**
- Consumes:
  - `ScheduleView.hasPrev` (Task 2)
  - `apiClient.schedule.recalculate(month, plan, version)`
  - `apiClient.schedule.regenerate(month, version)`

- [ ] **Step 1: Viết test fail:**
  - Danh sách nút (khoảng dòng 90): có `Tính lại`, không có `Tạo lại`.
  - `'Tính lại → Từ tuần 1 → gọi recalculate với plan đang sửa'`.
  - `'Tính lại → Từ 2 tuần cuối tháng trước → gọi regenerate'` (`hasPrev: true`).
  - `'hasPrev false → lựa chọn 2 bị tắt, có dòng "Tháng … chưa có lịch"'`.
  - `'tháng 1 tuần → lựa chọn 1 bị tắt'`. Nếu đồng thời `hasPrev` là `false` thì không hiện nút `Tính lại`.

- [ ] **Step 2: Chạy test, phải fail**

  Run: `pnpm --filter @ts24-htkh/web test -- ScheduleScreen`

  Expected: FAIL.

- [ ] **Step 3: Cài hộp thoại, sửa toolbar, cập nhật docs.**
  - Mặc định chọn lựa chọn 1 nếu lựa chọn này bật, ngược lại chọn lựa chọn 2.
  - Lựa chọn 1 gửi `edited ?? draft`, như PR #34.

- [ ] **Step 4: Kiểm toàn repo**

  Run: `pnpm turbo lint typecheck test` và `pnpm depcruise`

  Expected: PASS hết, depcruise sạch.

- [ ] **Step 5: Kiểm trên trình duyệt local**
  - Chạy `pnpm supabase start` và `pnpm turbo dev --filter=@ts24-htkh/web`, đăng nhập Trưởng phòng bằng dữ liệu seed.
  - Thêm ngày lễ 01/01/2027. Tạo lịch 12/2026, rồi 01/2027 và 02/2027.
  - Kiểm tuần thường: OFF T6. Kiểm tuần 01/01 và 26/02: chia đều T3–T5.
  - Thử cả 2 lựa chọn Tính lại.
  - Chụp ảnh desktop và 375px vào scratchpad: hộp thoại và bảng.
  - Nếu Supabase không start vì WinNAT (cổng 54322): dừng lại và báo người dùng chạy `net stop winnat` rồi `net start winnat` bằng quyền admin.

- [ ] **Step 6: Commit**

  `feat(web): nút Tính lại 2 lựa chọn, bỏ Tạo lại; docs: luật OFF chiều mới`

- [ ] **Step 7: Đóng PR #35** (người dùng đã duyệt trong spec):

  `gh pr close 35 --comment "Thay bằng luật OFF chiều mới (spec 2026-12-04-off-chieu-chia-deu)."`

  Không xóa nhánh.
