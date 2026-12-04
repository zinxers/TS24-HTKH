# Lịch làm việc (trực thứ Bảy, OFF chiều)

Nguồn quy tắc: văn bản người dùng gửi ngày 2026-12-02 và file mẫu "Lịch làm việc tháng 12.2026" (2 sheet: lịch tháng, đối chiếu team và xoay tua). Không có trong hệ thống cũ HTKH-KPI.
Thiết kế: `docs/superpowers/specs/2026-12-02-moc-10a-lich-lam-viec-design.md` (Mốc 10a), plan `docs/superpowers/plans/2026-12-02-moc-10a-lich-lam-viec.md`.
Code: `@ts24-htkh/shared` (`schedule/`: `plan.ts`, `peak.ts`, `build.ts`, `sync.ts`, `check.ts`; `schemas/schedule.ts`), `packages/db/src/repositories/work-schedule.repository.ts`, migration `work_schedule`, `packages/core/src/modules/schedule/`, `@ts24-htkh/xlsx-report` (`schedule-*.ts`), mẫu `templates/lich-lam-viec.xlsx`, route `apps/web/src/app/api/v1/schedules/[month]/`, màn hình `apps/web/src/features/schedule/` tại `/schedule`.
Mốc 10b thêm ngày lễ, dòng "Tuần này" và theo dõi báo cáo (mục cuối). Chưa làm: đổi ca giữa nhân viên, thông báo khi công bố.

## Luật nghiệp vụ

**Tuần của tháng.** Tháng N gồm các tuần có thứ Sáu nằm trong tháng dương lịch N (`scheduleWeeks`). Mỗi tuần có 5 ô: Thứ 3–6 (cả ngày, có thể OFF chiều) và sáng Thứ 7. Thứ 2 luôn làm cả ngày, không hiển thị.

**Kỳ cao điểm** (theo ngày của chính ô đó, kể cả ô rơi vào tháng trước), `peakLabel`:
- 15/03–30/03 mọi năm: Quyết toán thuế (xét trước);
- ngày 19–21 mọi tháng: Cao điểm thuế (TaxOnline);
- ngày 25–31 mọi tháng: Cao điểm iBHXH/iXHD.

**Giờ công.** 40h/tuần: tuần làm sáng Thứ 7 thì OFF đúng một buổi chiều trong Thứ 3–6; tuần nghỉ Thứ 7 thì không OFF chiều.

**Thứ Bảy.** Mỗi người xen kẽ tuần làm, tuần nghỉ, nối tiếp từ tháng trước. Quản lý (Trưởng phòng và Quản lý team) chia hai cặp luân phiên; mỗi sáng Thứ 7 đúng 2 Quản lý trực.

**OFF chiều.** Xoay ngày T3 → T4 → T5 → T6 → T3 qua các tuần làm Thứ 7; trong mỗi team chia đều cho 4 ngày; mỗi buổi chiều tối đa 2 Quản lý nghỉ; trùng cao điểm thì đổi sang ngày khác trong tuần, không còn ngày nào thì xếp vào ngày ít người nhất và cảnh báo.

**Chỉ cảnh báo, không chặn** (`checkSchedulePlan`, sắp theo tuần rồi theo loại):

| Loại | Thông báo |
|---|---|
| `sat-managers` | `T7 12/12: 3 Quản lý trực (yêu cầu 2)` |
| `pm-managers` | `Chiều T4 09/12: 3 Quản lý nghỉ (tối đa 2)` |
| `hours` | `<Họ tên> tuần 2: lệch 40h` (màn hình thêm lý do: làm T7 nhưng không OFF chiều, hoặc ngược lại) |
| `peak` | `<Họ tên> OFF chiều T6 25/12 (cao điểm)` |

## Thuật toán tạo lịch (`buildSchedulePlan`)

- **Thứ tự dòng:** Trưởng phòng; rồi từng team theo `sort_order`: Quản lý, rồi Nhân viên. Trong team giữ thứ tự tháng trước; người mới xếp cuối theo họ tên (`localeCompare('vi')`). Tháng đầu: theo họ tên.
- **Thứ Bảy:** có tháng trước thì tuần 1 = ngược tuần cuối tháng trước, rồi đảo mỗi tuần. Tháng đầu: Quản lý ở vị trí chẵn trong [TP, QL team 1, 2, 3] làm tuần 1; Nhân viên thứ j chẵn trong team làm tuần 1. Người mới: về phía đang ít người trong team, hòa thì xét cả phòng, vẫn hòa thì nghỉ.
- **Ngày OFF chiều dự kiến** (`plannedPm`): có tháng trước thì ngày OFF của tuần làm T7 cuối +1 (mod 4), rồi +1 mỗi tuần làm T7. Ngày OFF tuần cuối tính theo ngày thực tế (kể cả sửa tay), trừ tuần mà ngày xoay tới trùng cao điểm: khi đó lấy ngày xoay tới, để ô bị đẩy không kéo cả nhóm về một ngày ở tháng sau. Không có: người hạng r trong nhóm (team × Quản lý/Nhân viên × phía T7) bắt đầu ở `(r + chỉ số team) mod 4`.
- **Cao điểm và giới hạn Quản lý** (từng tuần, theo thứ tự dòng): giữ ngày dự kiến nếu hợp lệ; không thì chọn ngày hợp lệ ít người OFF nhất, hòa lấy ngày gần nhất sau ngày dự kiến; không ngày nào hợp lệ thì bỏ điều kiện cao điểm.
- Tháng sau nối tiếp từ **nháp** tháng trước (kể cả chỉnh tay).

## Thao tác (chỉ Trưởng phòng ghi)

| Thao tác | API | Ghi chú |
|---|---|---|
| Xem | `GET /api/v1/schedules/{YYYY-MM}` | Mọi vai trò xem bản công bố; chỉ Trưởng phòng nhận `draft`, `version`, `firstMonth` |
| Tạo tháng | `POST …/{month}` | Tháng đầu tiên tạo được bất kỳ; sau đó chỉ tạo tháng liền sau tháng đã có. Ghi `audit_log` `schedule.create` |
| Lưu nháp | `PUT …/draft` `{ plan, version }` | Chỉ nhận ô (`weeks`) từ client; họ tên, vai trò, team giữ theo nháp đã lưu |
| Tạo lại | `POST …/regenerate` `{ version }` | Bỏ mọi chỉnh tay |
| Tính lại | `POST …/recalculate` `{ plan, version }` | Giữ tuần 1 (kể cả ô chưa lưu), xếp lại tuần 2 trở đi theo luật; ẩn khi tháng chỉ 1 tuần |
| Cập nhật nhân sự | `POST …/sync-people` `{ version }` | Thêm người mới, bỏ người khóa/xóa, cập nhật họ tên, team; không đụng ô người cũ |
| Công bố | `POST …/publish` `{ version }` | Chép nháp sang bản công bố. Ghi `audit_log` `schedule.publish` |
| Tải Excel | `GET …/file?version=published\|draft` | Bản nháp chỉ Trưởng phòng |

Khóa lạc quan bằng `version`: lệch thì 409 `Lịch vừa được sửa ở nơi khác, tải lại trang`. Trạng thái: `none`, `draft` (chưa công bố), `published`, `changed` (nháp khác bản công bố).

## File Excel

Dựng từ `templates/lich-lam-viec.xlsx` (style, cột, biểu đồ của mẫu T12; dữ liệu dựng lại bằng code, 4 hoặc 5 tuần). Tên file `Lich-lam-viec-T{m}.{yyyy}.xlsx`, sheet 1 `Lịch T{m}.{yyyy}`, sheet 2 `Đối chiếu Team & Xoay tua`. Tên team dùng tên ngắn. Cột "T7 tháng trước" lấy từ bản công bố tháng trước khi tải bản công bố (chưa công bố thì lấy nháp), từ nháp tháng trước khi tải bản nháp. "Số người bị đổi ngày" so `pm` thực tế với `plannedPm` (gồm cả sửa tay). Công thức có giá trị cache; Excel tính lại khi mở.

## Ngày lễ, dòng "Tuần này", theo dõi báo cáo (Mốc 10b)

Thiết kế: `docs/superpowers/specs/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao-design.md`, plan `docs/superpowers/plans/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao.md`. Nguồn quy tắc: hệ thống cũ HTKH-KPI (`Pure.js`: `holidayLabel`, `workdaysBetween`, `reportFollowUp`, `scheduleMyWeek`) và quyết định của người dùng ngày 2026-12-03.

- **Ngày lễ** lưu ở bảng `holiday`, mỗi ngày một dòng; giao diện gộp ngày liền nhau cùng tên thành đợt (`holidayGroups`, nhãn `holidayLabel`). Chỉ Trưởng phòng thêm, bỏ; mỗi đợt tối đa 31 ngày; trùng ngày đã là lễ thì chặn cả đợt (409). Thêm, bỏ ghi `audit_log` (`holiday.add`, `holiday.remove`).
- **Lịch:** ngày lễ không lưu vào `SchedulePlan`, đọc lại mỗi lần dựng, kiểm, hiển thị, xuất file. Thuật toán không chọn OFF chiều vào ngày lễ; tuần T3–T6 đều là lễ thì `pm = null`. Ô ngày lễ T3–T6 ghi "Nghỉ lễ" (không bấm được); T7 trùng lễ giữ lịch trực, đầu cột ghi `Lễ · <tên>`. Tuần có ngày lễ (thứ Hai → thứ Bảy) không cảnh báo lệch 40h; cảnh báo `holiday`: T7 trùng lễ có người trực, OFF chiều rơi vào ngày lễ. File Excel ghi "Nghỉ lễ" và thêm dòng chú thích "*Nghỉ lễ theo quy định".
- **Dòng "Tuần này"** (`myWeekLine`): tuần thứ Hai → thứ Bảy chứa hôm nay (Chủ nhật lấy tuần sau), chỉ theo bản công bố; hiện ở đầu trang chủ và `/schedule`.
- **Theo dõi báo cáo** (`/team`, dưới bảng team, theo kỳ đang chọn): ngày làm việc = mọi ngày trong kỳ đến hôm nay, trừ Chủ nhật và ngày lễ; T7 mà người đó nghỉ theo bản công bố không tính (trừ khi có gửi). Tuần chưa có bản công bố thì T7 không tính cho ai. Người mới tính từ ngày tạo tài khoản; người chuyển team tính cả kỳ. Bảng: Đã gửi / Ngày làm, Thiếu, 8 ngày làm việc gần nhất.
