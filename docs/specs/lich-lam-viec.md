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

**Giờ công.** 40h/tuần: tuần làm sáng Thứ 7 thì OFF đúng một buổi chiều trong Thứ 3–6 (tuần thường là chiều T6, xem OFF chiều); tuần nghỉ Thứ 7 thì không OFF chiều.

**Thứ Bảy.** Mỗi người xen kẽ tuần làm, tuần nghỉ, nối tiếp từ tháng trước. Quản lý (Trưởng phòng và Quản lý team) chia hai cặp luân phiên; mỗi sáng Thứ 7 đúng 2 Quản lý trực.

**OFF chiều** (luật chốt 2026-12-04, [spec](../../docs/superpowers/specs/2026-12-04-off-chieu-chia-deu-design.md)):
- **Tuần thường** (T6 không cao điểm, không lễ): ai trực Thứ 7 thì OFF chiều T6, giống HTKH-KPI.
- **Tuần đặc biệt** (T6 là cao điểm hoặc ngày lễ): OFF chiều xoay tua T3 → T4 → T5 → T3, chia đều trong từng team, chỉ vào ngày T3–T5 không cao điểm, không lễ. T3–T5 đều cao điểm thì chia đều vào T3–T5 không lễ (cảnh báo `peak`); T3–T5 đều là lễ thì không OFF chiều.
- Xoay nối tiếp: mỗi người lấy lần OFF T3–T5 gần nhất (tháng này, rồi nháp tháng trước) +1; ô T6 của tuần thường không làm lệch bộ đếm.
- Mỗi buổi chiều tối đa 2 Quản lý nghỉ.

**Chỉ cảnh báo, không chặn** (`checkSchedulePlan`, sắp theo tuần rồi theo loại):

| Loại | Thông báo |
|---|---|
| `sat-managers` | `T7 12/12: 3 Quản lý trực (yêu cầu 2)` |
| `pm-managers` | `Chiều T4 09/12: 3 Quản lý nghỉ (tối đa 2)` |
| `hours` | `<Họ tên> tuần 2: lệch 40h` (màn hình thêm lý do: làm T7 nhưng không OFF chiều, hoặc ngược lại) |
| `peak` | `<Họ tên> OFF chiều T6 25/12 (cao điểm)` |

## Thuật toán tạo lịch (`buildSchedulePlan`)

- **Thứ tự dòng:** Trưởng phòng; rồi từng team theo `sort_order`: Quản lý, rồi Nhân viên. Trong team (cả Quản lý và Nhân viên) giữ thứ tự tháng trước; người mới xếp cuối theo họ tên (`localeCompare('vi')`). Tháng đầu: theo họ tên.
- **Thứ Bảy:** có tháng trước thì tuần 1 = ngược tuần cuối tháng trước, rồi đảo mỗi tuần. Tháng đầu: Quản lý ở vị trí chẵn trong [TP, QL team 1, 2, 3] làm tuần 1; Nhân viên thứ j chẵn trong team làm tuần 1. Người mới: về phía đang ít người trong team, hòa thì xét cả phòng, vẫn hòa thì nghỉ.
- **OFF chiều** (`fillPm`, `pm-assign.ts`), từng tuần:
  - Tuần thường: người trực T7 nhận `pm = 3`.
  - Tuần đặc biệt: `D` = ngày T3–T5 không lễ, không cao điểm (rỗng thì bỏ điều kiện cao điểm; vẫn rỗng thì `pm = null`). Ngày muốn = `(lần OFF T3–T5 gần nhất + 1) mod 3`; chưa có thì `(hạng trong nhóm team × Quản lý/Nhân viên × phía T7 + chỉ số team) mod 3`. Hạn mức mỗi team mỗi ngày `⌊n/k⌋`, phần dư cho ngày được muốn nhiều hơn (hòa T3 → T5). Theo thứ tự dòng, mỗi người lấy ngày đầu tiên từ ngày muốn trở đi còn hạn mức và (Quản lý) còn dưới 2 Quản lý; không có thì bỏ điều kiện Quản lý.
- **Cập nhật nhân sự** (`placeNewPerson` → `placePm`): người mới theo cùng luật, không đụng ô người khác. Tuần thường T6; tuần đặc biệt chọn ngày trong `D` ít người cùng team OFF nhất (hòa thì ngày xoay tới), giữ tối đa 2 Quản lý nếu được.
- Tháng sau nối tiếp từ **nháp** tháng trước (kể cả chỉnh tay).

## Thao tác (chỉ Trưởng phòng ghi)

| Thao tác | API | Ghi chú |
|---|---|---|
| Xem | `GET /api/v1/schedules/{YYYY-MM}` | Mọi vai trò xem bản công bố; chỉ Trưởng phòng nhận `draft`, `version`, `firstMonth`, `hasPrev`. Nhân viên, Quản lý chỉ nhận `status` `published` hoặc `none` (không biết có nháp) |
| Tạo tháng | `POST …/{month}` | Tháng đầu tiên tạo được bất kỳ; sau đó chỉ tạo tháng liền sau tháng đã có. Các lần tạo chạy lần lượt (`pg_advisory_xact_lock`), không tạo hai tháng không liền nhau. Ghi `audit_log` `schedule.create` |
| Lưu nháp | `PUT …/draft` `{ plan, version }` | Chỉ nhận ô (`weeks`) từ client; họ tên, vai trò, team giữ theo nháp đã lưu |
| Tính lại → Từ tuần 1 tháng này | `POST …/recalculate` `{ plan, version }` | Giữ tuần 1 (kể cả ô chưa lưu), xếp lại tuần 2 trở đi theo luật; tắt khi tháng chỉ 1 tuần |
| Tính lại → Từ 2 tuần cuối tháng trước | `POST …/regenerate` `{ version }` | Xếp lại cả tháng nối tiếp nháp tháng trước, bỏ mọi chỉnh tay; tắt khi tháng trước chưa có lịch (`hasPrev`) |
| Cập nhật nhân sự | `POST …/sync-people` `{ version }` | Thêm người mới, bỏ người khóa/xóa, cập nhật họ tên, team; không đụng ô người cũ |
| Công bố | `POST …/publish` `{ version }` | Chép nháp sang bản công bố. Ghi `audit_log` `schedule.publish` |
| Tải Excel | `GET …/file?version=published\|draft` | Bản nháp chỉ Trưởng phòng. File theo bản đã lưu: đang xem nháp mà còn ô chưa lưu thì hỏi trước (`Tải Excel` → `Tải`) |

Khóa lạc quan bằng `version`: lệch thì 409 `Lịch vừa được sửa ở nơi khác, tải lại trang`. Trạng thái: `none`, `draft` (chưa công bố), `published`, `changed` (nháp khác bản công bố); hai trạng thái nháp chỉ Trưởng phòng thấy. Công bố khi còn ô chưa lưu: lưu nháp trước, màn hình nhận ngay bản vừa lưu nên công bố lỗi thì bấm lại được, không báo 409 giả.

Mọi vai trò thấy trạng thái cạnh tên tháng; người không phải Trưởng phòng chỉ thấy "Đã công bố" hoặc "Chưa công bố", và ở tháng chưa công bố có nút tới tháng liền trước nếu tháng đó đã công bố. Từ 1024px bảng gọn: ẩn cột Chức vụ, ô ghi `Làm`, `½` (OFF CHIỀU), `OFF`, `Lễ`; màn hẹp giữ chữ đủ và gom Tải Excel, Kế hoạch năm, Cập nhật nhân sự, Tính lại vào nút "Thêm".

Hàng trạng thái ngay trên bảng nháp luôn có mặt: số cảnh báo (bấm để xem danh sách) hoặc "Không có cảnh báo", số ô sửa chưa lưu và nút Bỏ thay đổi; sửa ô không làm bảng đổi chỗ, kể cả khi danh sách cảnh báo đang mở (giữ chiều cao lúc vừa mở, dài hơn thì cuộn bên trong). Xem Bản công bố khi còn ô chưa lưu thì số ô chưa lưu hiện ở thanh công cụ. Tháng chưa công bố: Trưởng phòng thấy lời mời sang Bản nháp, người khác thấy "Lịch tháng này chưa được công bố."

Bàn phím trong bảng đang sửa (`features/schedule/useCellGrid.ts`): cả bảng là một điểm Tab. ← → ↑ ↓ sang ô kề, qua ranh giới tuần và bỏ qua dòng tên team, tới mép thì đứng yên; Home, End về đầu, cuối hàng; Ctrl+Home, Ctrl+End về ô đầu, cuối bảng; Enter hoặc Space đổi ca, focus ở lại ô. Ô Nghỉ lễ đi tới được nhưng không đổi được. Ô bấm chuột hoặc mở từ cảnh báo thành điểm Tab. Bản chỉ xem là bảng thường. Giới hạn: hàng quân số và hai cột tổng không nằm trong đường đi phím mũi tên; bộ đọc màn hình phải chuyển sang chế độ duyệt để đọc.

## File Excel

Dựng từ `templates/lich-lam-viec.xlsx` (style, cột, biểu đồ của mẫu T12; dữ liệu dựng lại bằng code, 4 hoặc 5 tuần). Tên file `Lich-lam-viec-T{m}.{yyyy}.xlsx`, sheet 1 `Lịch T{m}.{yyyy}`, sheet 2 `Đối chiếu Team & Xoay tua`. Tên team dùng tên ngắn. Cột "T7 tháng trước" lấy từ bản công bố tháng trước khi tải bản công bố (chưa công bố thì để trống; riêng Trưởng phòng tải thì lấy nháp), từ nháp tháng trước khi tải bản nháp. "Đổi ngày OFF chiều" đếm người trực T7 có `pm` khác T6 (tuần đặc biệt, gồm cả sửa tay). Công thức có giá trị cache; Excel tính lại khi mở.

## Ngày lễ, dòng "Tuần này", theo dõi báo cáo (Mốc 10b)

Thiết kế: `docs/superpowers/specs/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao-design.md`, plan `docs/superpowers/plans/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao.md`. Nguồn quy tắc: hệ thống cũ HTKH-KPI (`Pure.js`: `holidayLabel`, `workdaysBetween`, `reportFollowUp`, `scheduleMyWeek`) và quyết định của người dùng ngày 2026-12-03.

- **Ngày lễ** lưu ở bảng `holiday`, mỗi ngày một dòng; giao diện gộp ngày liền nhau cùng tên thành đợt (`holidayGroups`, nhãn `holidayLabel`). Chỉ Trưởng phòng thêm, bỏ; mỗi đợt tối đa 31 ngày; trùng ngày đã là lễ thì chặn cả đợt (409). Thêm, bỏ ghi `audit_log` (`holiday.add`, `holiday.remove`).
- **Lịch:** ngày lễ không lưu vào `SchedulePlan`, đọc lại mỗi lần dựng, kiểm, hiển thị, xuất file. Thuật toán không chọn OFF chiều vào ngày lễ; tuần T3–T6 đều là lễ thì `pm = null`. Ô ngày lễ T3–T6 ghi "Nghỉ lễ" (không bấm được); T7 trùng lễ giữ lịch trực, đầu cột ghi `Lễ · <tên>`. Tuần có ngày lễ (thứ Hai → thứ Bảy) không cảnh báo lệch 40h; cảnh báo `holiday`: T7 trùng lễ có người trực, OFF chiều rơi vào ngày lễ. File Excel ghi "Nghỉ lễ" và thêm dòng chú thích "*Nghỉ lễ theo quy định".
- **Dòng "Tuần này"** (`myWeekLine`): tuần thứ Hai → thứ Bảy chứa hôm nay (Chủ nhật lấy tuần sau), chỉ theo bản công bố; hiện ở đầu trang chủ và `/schedule`.
- **Theo dõi báo cáo** (`/team`, ngay dưới bộ chọn kỳ, theo kỳ đang chọn; câu "Hôm nay còn … chưa gửi" nằm ngoài phần gập, bảng từng người gập sẵn, mở sẵn khi không có câu "Hôm nay" vì kỳ không chứa hôm nay, hoặc hôm nay là Chủ nhật, ngày lễ, cả team nghỉ): ngày làm việc = mọi ngày trong kỳ đến hôm nay, trừ Chủ nhật và ngày lễ; T7 mà người đó nghỉ theo bản công bố không tính (trừ khi có gửi). Tuần chưa có bản công bố thì T7 không tính cho ai. Người mới tính từ ngày tạo tài khoản; người chuyển team tính cả kỳ. Bảng: Đã gửi / Ngày làm, Thiếu, 8 ngày làm việc gần nhất.

## Kế hoạch năm trình CEO

Spec: `docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md`.

- **Nút "Kế hoạch năm"** trên `/schedule`, chỉ Trưởng phòng thấy, có cả khi tháng chưa có lịch. Hộp thoại chọn năm nay hoặc năm sau (mặc định năm sau, theo giờ Việt Nam), hiện số ngày lễ đã nhập trong năm; chưa có ngày lễ thì cảnh báo nhưng vẫn cho tải. Chỉ tải file, không lưu gì, không qua `ConfirmDialog`, không ghi `audit_log`.
- **Quyền:** `GET /api/v1/schedules/year-plan/{năm}` (năm 2026–2100) gọi `ScheduleService.yearPlanFile`, kiểm `schedule.edit` (403 `Chỉ Trưởng phòng được sửa lịch`).
- **Dòng mục II** (`yearPlanRows`): mỗi tuần có T6 là cao điểm hoặc ngày lễ (`isSpecial`) một dòng; ngày nghỉ bù theo `allowedDays` của luật OFF chiều, nên khớp lịch tháng. Tháng không có tuần đặc biệt có một dòng "quy định chung". T6 vừa lễ vừa cao điểm tính là lễ. Ngày lễ đọc trong `yearPlanRange` (thứ Hai tuần đầu tháng 1 → thứ Bảy tuần cuối tháng 12).
- **File:** dựng từ `templates/ke-hoach-nam.xlsx`, tên `Ke-hoach-lich-lam-viec-{năm}.xlsx`, sheet `Kế hoạch Lịch làm việc {năm}`. Câu chữ là bản đề xuất; Trưởng phòng sửa trong Excel trước khi trình.
