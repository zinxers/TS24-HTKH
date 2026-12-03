# Mốc 10b: ngày lễ, theo dõi báo cáo, dòng "Tuần này" (design)

Trạng thái: đã duyệt (2026-12-03). Mockup giao diện duyệt riêng trước khi viết plan.

## 1. Mục đích

Mốc 10a đã có lịch làm việc tháng, nhưng tuần có ngày lễ vẫn xếp như tuần thường, Trưởng phòng phải sửa tay.
Mốc 5 làm KPI theo team nhưng bỏ phần ngày nghỉ, vì lúc đó chưa có lịch.
Mốc 10b làm tiếp 3 việc còn thiếu, chuyển từ hệ thống cũ HTKH-KPI:

1. **Ngày lễ:** Trưởng phòng nhập ngày nghỉ lễ. Lịch và file Excel ghi "Nghỉ lễ" vào ô của ngày đó.
2. **Theo dõi báo cáo:** trong trang KPI theo team, xem ai thiếu báo cáo ngày làm việc nào.
   Không tính Chủ nhật, ngày lễ và ngày nghỉ T7 theo lịch.
3. **Dòng "Tuần này":** mỗi người thấy lịch tuần hiện tại của mình ở trang chủ và trang lịch.

Nguồn hệ thống cũ (chỉ đọc):
- `HTKH-KPI/app/src/Holidays.js`: tab NGAY_NGHI.
- `Pure.js`: `workdaysBetween`, `holidayGroups`, `holidayLabel`, `reportFollowUp`, `scheduleDaysOff`, `scheduleCells`, `scheduleMyWeek`.
- Test trong `app/tests/`.

## 2. Phạm vi

Làm trong Mốc 10b:
- Bảng `holiday`, quyền đọc và ghi, route thêm và bỏ ngày lễ, khung quản lý ngày lễ ở trang `/schedule`.
- Tạo lịch, kiểm luật, trang lịch và file Excel đều tính ngày lễ.
- Thẻ "Theo dõi báo cáo" trong trang `/team`.
- Dòng "Tuần này" ở trang chủ và trang `/schedule`.

Không làm:
- Chấm báo "lịch mới đã công bố" và email. Người dùng chọn cách A (2026-12-03).
- Ngày lễ không làm đổi tiền KPI, đối soát hay báo cáo WR/MR/QR. Hệ thống cũ cũng như vậy.
- Danh sách ngày lễ Việt Nam gắn sẵn trong code. Lý do: Tết âm lịch và ngày nghỉ bù thay đổi theo từng năm.
- Đổi ca giữa nhân viên, lưu file qua Tauri.
- 7 lỗi nhỏ còn lại của 10a (M1–M7). Chỉ làm nếu người dùng yêu cầu thêm.

## 3. Quyết định của người dùng (2026-12-03)

1. "Thông báo" làm theo cách A: một dòng "Tuần này", không có chấm báo, không gửi email.
2. Ngày lễ lưu ở bảng riêng `holiday`, không lưu trong `work_schedule`.
3. Người dùng đã nhận các đề xuất sau (cùng tin nhắn với quyết định 2):
   - Khi tạo lịch, ngày OFF chiều tránh ngày lễ.
   - Quản lý ngày lễ ở trang `/schedule`.
   - "Theo dõi báo cáo" nằm trong trang KPI theo team, quyền như Mốc 5.
4. Tuần có T7 trùng lễ **vẫn xếp lịch như tuần thường** (khác `rotateSat` cũ):
   - Nhóm đến lượt vẫn được phân trực T7, kèm cảnh báo nghỉ lễ để Trưởng phòng quyết định.
   - Người trực vẫn được phân OFF chiều.
   - Lượt xen kẽ tính tuần này như một lượt.
5. Tuần có ngày lễ (bất kỳ ngày thứ Hai đến thứ Bảy) được lệch 40h: không cảnh báo `hours`.

## 4. Dữ liệu

Migration mới `holiday`, theo `.claude/rules/database.md`:

```sql
create table public.holiday (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  name text not null check (char_length(name) between 1 and 100),
  created_by uuid not null references public.app_user (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.app_user (id) on delete restrict
);
create unique index ux_holiday_day on public.holiday (day) where deleted_at is null;
```

- Mỗi dòng là một ngày. Một đợt nghỉ nhiều ngày ghi thành nhiều dòng cùng tên, giống tab NGAY_NGHI của hệ thống cũ.
- Bỏ ngày lễ là xóa mềm (`deleted_at`, `deleted_by`).
- RLS: bật RLS. Cấp select, insert, update cho `ts24_app`. Revoke anon và authenticated.
  Làm giống `work_schedule`, rồi chạy `pnpm check:rls`.
- Mỗi lần thêm hoặc bỏ ngày lễ ghi một dòng `audit_log`.
  Nội dung dùng nhãn như `holidayLabel` cũ, ví dụ: "01/01/2027 · Tết Dương lịch", "16/02 → 22/02/2027 · Tết Nguyên đán (7 ngày)".
- Repository `HolidayRepository` có 3 hàm:
  - `between(from, to)`: các ngày lễ còn hiệu lực trong khoảng, sắp theo ngày.
  - `insertMany(days, name, actorId)`
  - `softDeleteDays(days, actorId)`

## 5. Quyền

Thêm vào `permissions.ts`:

| Hành động | Trưởng phòng | Quản lý | Nhân viên |
|---|---|---|---|
| `holiday.view` | có | có | có |
| `holiday.edit` | có | không | không |

- Thông báo lỗi giữ đúng văn bản hệ thống cũ: "Chỉ Trưởng phòng được đổi ngày nghỉ".
- Thay đổi quyền và RLS này cần người dùng duyệt. Duyệt spec là duyệt phần này.
- Test có cả tài khoản bị chặn (Quản lý, Nhân viên sửa ngày lễ → 403) và tài khoản được phép.

## 6. API

| Route | Việc |
|---|---|
| `GET /api/v1/holidays?from=&to=` | Danh sách `{ day, name }` trong khoảng, tối đa 400 ngày. |
| `POST /api/v1/holidays` | Body `{ from, to?, name }`: thêm mọi ngày từ `from` đến `to`. |
| `DELETE /api/v1/holidays?from=&to=` | Bỏ mọi ngày lễ trong khoảng. |

Kiểm tra đầu vào (zod trong `shared`), thông báo giữ như hệ thống cũ:
- Ngày lấy từ `IsoDate`, năm từ 2000 trở lên: "Ngày nghỉ không hợp lệ".
- `to` không được trước `from`: "Đến ngày phải sau hoặc bằng Từ ngày".
- Mỗi đợt tối đa 31 ngày: "Mỗi đợt nghỉ tối đa 31 ngày".
- Tên được chuẩn hóa khoảng trắng, độ dài 1–100: "Vui lòng nhập tên ngày nghỉ".
- Ngày đã là ngày lễ: báo `ConflictError` "Ngày dd/mm/yyyy đã là ngày nghỉ". Trong đợt có một ngày trùng thì không thêm ngày nào.
- Được nhập ngày đã qua, vì có lúc nhập muộn.

## 7. Lịch làm việc với ngày lễ

Ngày lễ **không lưu vào `SchedulePlan`**. Mỗi lần dựng lịch, kiểm luật, hiển thị hay xuất file, hệ thống đọc ngày lễ từ bảng `holiday`.
Nhờ vậy, ngày lễ thêm sau khi tạo lịch vẫn hiện đúng, không phải tạo lại lịch.

Hàm thuần trong `shared`, nhận thêm tham số `holidays: IsoDate[]`:
- `buildSchedulePlan(month, members, prev, holidays)`:
  - `pickDay` coi ngày lễ là ngày không được chọn. Ngày lễ bị chặn chặt hơn ngày cao điểm: không bao giờ chọn, kể cả khi mọi ngày T3–T6 khác đều cao điểm.
  - Tuần mà T3–T6 đều là ngày lễ: `pm = null`.
  - **Tuần có T7 trùng lễ (quyết định 4):** không đổi gì so với 10a. `sat` xoay như thường, người trực T7 vẫn có `pm`, lượt OFF chiều xoay như thường.
- `cellText(week, day, holiday)` trả thêm `'Nghỉ lễ'` cho ngày lễ thứ Ba đến thứ Sáu, ưu tiên trước mọi giá trị khác.
  T7 trùng lễ **giữ nguyên** "Làm việc" hoặc "OFF", vì lịch trực vẫn được phân; đầu cột đánh dấu ngày lễ.
- `checkSchedulePlan(plan, holidays)`:
  - Tuần có ngày lễ (thứ Hai đến thứ Bảy, quyết định 5): không cảnh báo `hours`. Cảnh báo `sat-managers` vẫn giữ.
  - Thêm loại cảnh báo `holiday`:
    - T7 trùng lễ, một cảnh báo cho mỗi tuần: "T7 13/12 trùng lễ Quốc khánh: 9 người được phân trực".
    - OFF chiều rơi vào ngày lễ (sửa tay, hoặc ngày lễ thêm sau khi tạo lịch): "Nhân Viên 1A OFF chiều T3 01/09 (ngày lễ)".
  - Ngày lễ không bị tính là ngày cao điểm.

Trang `/schedule`:
- Ô ngày lễ T3–T6 ghi "Nghỉ lễ", màu riêng, không bấm được. Ô T7 trùng lễ vẫn bấm được để đổi làm/nghỉ. Đầu cột ghi tên ngày lễ khi rê chuột, và hiện thẳng trên màn hình hẹp.
- Trưởng phòng có thêm khung "Ngày nghỉ lễ":
  - Danh sách các đợt nghỉ từ tháng đang xem trở đi, ngày liền nhau và cùng tên gộp thành một đợt như `holidayGroups`.
  - Nút "Thêm" mở `FormDialog` (Từ ngày, Đến ngày, Tên).
  - Nút "Bỏ" của từng đợt mở `ConfirmDialog`.
- `ScheduleView` thêm trường `holidays: { day, name }[]`: các ngày lễ từ thứ Hai tuần đầu đến thứ Bảy tuần cuối của tháng.

File Excel:
- Ô ngày lễ T3–T6 ghi "Nghỉ lễ"; ô T7 trùng lễ giữ giá trị trực. Phần chú thích thêm dòng "Nghỉ lễ", "*Nghỉ lễ theo quy định".
- File mẫu chưa có kiểu ô cho "Nghỉ lễ" thì dùng lại kiểu ô "OFF" (người làm tự quyết, xem mục 11).

## 8. Theo dõi báo cáo (trang `/team`)

Chuyển `reportFollowUp` và `workdaysBetween` sang `shared`, kèm test chuyển từ `app/tests/`.

**Ngày làm việc.** Gồm mọi ngày trong kỳ đang xem tính đến hôm nay, trừ Chủ nhật và ngày lễ. Ngày tính theo giờ `Asia/Ho_Chi_Minh`.

**Ngày nghỉ theo lịch.** Là ngày T7 mà người đó `sat = false` trong **bản lịch đã công bố**.
- Tuần chưa có lịch công bố thì T7 không tính cho ai (ý kiến của tôi, xem mục 11).
- Người có báo cáo vào ngày nghỉ của mình thì ngày đó vẫn tính là đã báo cáo, giống hệ thống cũ.
- OFF chiều không làm bớt ngày, vì sáng hôm đó vẫn đi làm.

**Màn hình.** Thẻ "Theo dõi báo cáo" nằm dưới bảng team, dùng kỳ đang chọn:
- Dòng tóm tắt: "N ngày làm việc", và "Hôm nay còn X người chưa gửi: tên…" (chỉ hiện khi hôm nay là ngày làm việc).
- Bảng gồm: Họ tên, Đã gửi / Ngày làm, Thiếu, và 8 ô của 8 ngày làm việc gần nhất (đã gửi, chưa gửi, nghỉ theo lịch).
  Sắp xếp người thiếu nhiều nhất lên đầu.
- Chỉ tính người đang hoạt động trong team, gồm cả Quản lý của team. Người đã rời team hay bị khóa không hiện.
- Người mới chỉ tính từ ngày tạo tài khoản (`app_user.created_at`, ngày VN).
  Người chuyển team tính cả kỳ ở team mới, vì hệ thống không lưu ngày chuyển team.
  Viết thành comment `shortcut:` trong code.
- Kỳ nằm vắt qua 2 hoặc nhiều tháng lịch: đọc bản công bố của mọi tháng có tuần thuộc kỳ. Mỗi tuần thuộc tháng của ngày thứ Sáu.
  Kết quả tính trực tiếp mỗi lần xem, nên công bố lại lịch thì các kỳ cũ cũng tính lại theo lịch mới.

**API.** Hàm `TeamKpiService.followUp(actor, teamId, range)` và route `GET /api/v1/teams/[id]/kpi/follow-up?...`.
Tham số kỳ giống route `kpi` hiện có. Quyền giống `team.kpi.view`.
Ngày có báo cáo lấy từ `kpi_report.created_at` (đổi sang ngày giờ VN) của các dòng thuộc team, gom theo người.

## 9. Dòng "Tuần này"

Hàm thuần `myWeekLine(plan, userId, today, holidays)` trong `shared`, chuyển từ `scheduleMyWeek`:
- Tuần hiện tại là tuần thứ Hai → thứ Bảy chứa hôm nay. Chủ nhật thì lấy tuần kế tiếp.
- Ví dụ: "Tuần này: nghỉ chiều T4 09/12, làm sáng T7 13/12 (08:00 – 12:00)".
- Tuần nghỉ T7: "Tuần này: làm cả tuần, nghỉ T7 13/12".
- Ngày lễ T3–T6 ghi "nghỉ lễ T…". T7 trùng lễ giữ lịch trực, thêm "(trùng lễ <tên>)".
- Chỉ đọc **bản đã công bố** của tháng chứa tuần đó. Chưa có bản công bố, hoặc người đó không có trong lịch, thì không hiện dòng.

Nơi hiện: đầu trang chủ (lớp `features/home`) và đầu trang `/schedule`.
Route `GET /api/v1/schedules/my-week` trả `{ line: string | null }`. Mọi người đã đăng nhập đều gọi được và chỉ thấy lịch của mình.

## 10. Kiểm tra

- Test thuần trong `shared`:
  - `pickDay` tránh ngày lễ.
  - Tuần T7 trùng lễ.
  - `cellText` với ngày lễ.
  - `checkSchedulePlan` với ngày lễ.
  - `reportFollowUp` và `workdaysBetween`, chuyển từ test cũ.
  - `myWeekLine` với Chủ nhật, tuần có lễ, người không có trong lịch.
- Test service (fakes):
  - Quyền `holiday.*`.
  - Đợt nghỉ trùng ngày.
  - `followUp` khi chưa có lịch công bố.
  - Audit log.
- Test DB:
  - `HolidayRepository`, unique khi xóa mềm.
  - RLS bằng `check:rls`.
- Giao diện: mẫu (mockup) duyệt trước khi làm. Chụp web desktop và 375px. App Tauri ghi rõ là chưa kiểm.

## 11. Quyết định người làm tự chọn (người dùng kiểm khi đọc)

- Tuần chưa có lịch công bố: T7 không tính là ngày làm việc trong phần theo dõi báo cáo.
- Ô "Nghỉ lễ" trong Excel dùng lại kiểu ô "OFF" nếu file mẫu không có kiểu riêng.
- Đợt nghỉ trùng với ngày đã là lễ: chặn cả đợt, không thêm một phần.
- `GET /holidays` giới hạn 400 ngày cho mỗi lần đọc.
- Ô ngày lễ T3–T6 luôn ghi "Nghỉ lễ", kể cả khi nháp đã lưu `pm` vào ngày đó. Cảnh báo `holiday` báo cho Trưởng phòng.
- Cảnh báo T7 trùng lễ gộp thành một dòng mỗi tuần, không tách theo từng người.
- Dòng "Tuần này" với T7 trùng lễ: "làm sáng T7 13/12 (trùng lễ Quốc khánh)".
- Theo dõi báo cáo: tính cả Quản lý của team. Người mới tính từ ngày tạo tài khoản. Người chuyển team tính cả kỳ.
- Nhãn trong audit log chép đúng theo `holidayLabel` của `Pure.js`.
