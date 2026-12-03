# Nút "Tính lại" lịch làm việc từ tuần 1: thiết kế ngắn

Ngày: 2026-12-03. Thuộc module `schedule` (Mốc 10a, `docs/specs/lich-lam-viec.md`).

## Vì sao

Khi Trưởng phòng tạo lịch lần đầu (ví dụ tháng 12/2026), chưa có tháng trước để nối tiếp. Vì vậy thuật toán phải đoán tuần 1: ai trực T7, ai OFF chiều ngày nào. Kết quả đoán thường khác với lịch đang chạy thật. Hiện nay Trưởng phòng phải sửa tay từng tuần, rất bất tiện.

Mong muốn: Trưởng phòng chỉ sửa tuần 1 cho khớp thực tế, bấm **Tính lại**, các tuần sau tự xếp đúng luật.

## Mục tiêu

- Giữ nguyên các ô tuần 1 của bản nháp đang sửa, kể cả ô chưa lưu.
- Xếp lại tuần 2 đến tuần cuối của tháng theo luật đang có:
  - T7 đảo mỗi tuần, tính từ tuần 1.
  - Ngày OFF chiều xoay +1 qua mỗi tuần trực T7, bắt đầu từ ngày OFF ở tuần 1.
  - Tránh cao điểm và ngày lễ.
  - Mỗi buổi chiều tối đa 2 Quản lý nghỉ.
- Dùng được ở mọi tháng, không chỉ tháng đầu.

## Ngoài phạm vi

- Không tính lại từ một tuần bất kỳ. Chỉ tính từ tuần 1.
- Không thêm hay bớt người. Danh sách người và thứ tự dòng giữ theo nháp. Việc đổi nhân sự đã có nút Cập nhật nhân sự.
- Không đổi cách tạo tháng, nút Tạo lại hay Công bố.

## Cách làm đã chọn

Người dùng đã chọn cách A trong 3 cách:

- **A (đã chọn).** Thêm API `POST /api/v1/schedules/{month}/recalculate` nhận `{ plan, version }`. Server giữ tuần 1, tính lại các tuần sau rồi lưu nháp. Luật xếp lịch vẫn nằm ở backend, và Trưởng phòng chỉ bấm một lần.
- **B (loại).** Tính ngay trên trình duyệt rồi bấm Lưu nháp. Cách này đưa luật nghiệp vụ vào frontend, trái kiến trúc.
- **C (loại).** Nhập tuần 1 lúc tạo tháng. Cách này chỉ dùng được một lần, sau đó không sửa lại được.

## Thiết kế

### Logic thuần (`packages/shared/src/schedule/`)

Thêm hàm `recalcFromFirstWeek(plan, holidays)`, trả về `SchedulePlan` mới. Với mỗi người:

- Tuần 1 giữ nguyên.
- Với tuần `w ≥ 1`: `sat = w lẻ ? !tuần1.sat : tuần1.sat`.
- Ngày OFF chiều dự kiến:
  - Nếu tuần 1 người đó trực T7 và có OFF chiều: lấy ngày OFF tuần 1, +1 (mod 4), rồi +1 qua mỗi tuần trực T7.
  - Nếu không: dùng cách mặc định của `plannedPm` khi chưa có tháng trước (theo hạng trong nhóm và chỉ số team).
- Chọn ngày thật bằng `pickDay`, đi lần lượt từng tuần theo thứ tự dòng. Số người OFF mỗi ngày phải đếm cả những người đã xếp trong tuần đó.

Nên dùng lại cách "nối tiếp tháng trước" đang có, coi tuần 1 là điểm nối. Không viết lại một thuật toán thứ hai.

Bổ sung sau review (2026-12-03): service truyền thêm nháp tháng trước (nếu có).
- Người không trực T7 tuần 1 nối OFF chiều từ tháng trước, giống Tạo lại.
- Người trực T7 tuần 1 mà ngày OFF dự kiến bị chặn (cao điểm, lễ) thì xoay tiếp từ ngày dự kiến, không từ ngày bị đẩy tới. Nếu không, tháng có tuần 1 chạm cao điểm sẽ dồn gần cả phòng OFF cùng một chiều ở các tuần sau.
- Hệ quả: nháp chưa sửa bấm Tính lại không đổi ô nào.

### Service (`ScheduleService.recalculate`)

- Kiểm quyền bằng `SchedulePolicy.assert(actor, 'schedule.edit')`.
- Kiểm `version`, rồi kiểm plan giống `saveDraft`: đúng tháng, đúng tuần, đúng danh sách người. Sai thì báo lỗi `ValidationError`.
- Chỉ lấy ô từ client. Họ tên, vai trò, team giữ theo nháp đã lưu.
- Gọi `recalcFromFirstWeek` với ngày lễ của tháng (`monthHolidayDays`), rồi lưu nháp. Hai nút Tạo lại và Lưu nháp không ghi `audit_log`, nên nút này cũng không ghi.

### Route

`apps/web/src/app/api/v1/schedules/[month]/recalculate/route.ts`. Route mỏng như `regenerate`: gọi `requireUser()`, kiểm input bằng zod (dùng schema của `draft`), rồi gọi service.

### Giao diện

Nút **Tính lại** nằm cạnh nút Tạo lại, chỉ hiện với Trưởng phòng ở bản nháp. Bấm nút thì hiện `ConfirmDialog`:

```
[Cập nhật nhân sự] [Tạo lại] [Tính lại] [Lưu nháp] [Công bố] [Tải Excel]

┌ Tính lại từ tuần 1 ─────────────────────────────────────┐
│ Giữ nguyên tuần 1, xếp lại tuần 2–5 tháng 12/2026        │
│ theo luật tạo lịch. Chỉnh tay ở các tuần này sẽ mất.    │
│                                   [Hủy]  [Tính lại]     │
└─────────────────────────────────────────────────────────┘
```

- Tháng chỉ có 1 tuần thì ẩn nút.
- Gửi nháp hiện tại, kể cả thay đổi chưa lưu. Xong thì hiển thị nháp server trả về.

## Trường hợp đặc biệt

- **Tuần 1 sai luật**, ví dụ người trực T7 mà không OFF chiều: tuần 1 giữ nguyên và vẫn cảnh báo như hiện nay. Các tuần sau tính theo cách mặc định.
- **Không còn ngày OFF hợp lệ:** xử lý như `pickDay` hiện nay, tức bỏ điều kiện cao điểm và cảnh báo.
- **Lệch `version`:** trả lỗi 409 như các thao tác khác.

## Test

- Shared:
  - Tuần 1 giữ nguyên.
  - T7 các tuần sau đảo đúng.
  - Ngày OFF chiều xoay tiếp từ tuần 1.
  - Tránh ngày lễ và cao điểm.
  - Mỗi chiều tối đa 2 Quản lý nghỉ.
- Service:
  - Nhân viên và Quản lý bị chặn 403.
  - Trưởng phòng làm được.
  - Lệch `version` trả 409.
  - Plan sai tháng hoặc sai danh sách người trả 400.
- Web: có nút, có hộp xác nhận, gửi đúng nháp.

## Để người làm tự quyết

Được tự quyết tên hàm, chỗ tách file và cách dùng lại `plannedPm`/`pickDay`, miễn kết quả đúng luật ở trên.
