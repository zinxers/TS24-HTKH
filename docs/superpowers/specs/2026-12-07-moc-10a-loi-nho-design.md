# Sửa 7 lỗi nhỏ Mốc 10a (lịch làm việc)

Trạng thái: **đã duyệt** (2026-12-07).

Nguồn: review cả nhánh Mốc 10a (2026-12-02), các mục M1–M7 để lại. Đã kiểm lại trên `main` (f3a8bdf): cả 7 lỗi vẫn còn.

## Phạm vi

Không migration, không thêm dependency, không đổi route API, không đổi ma trận quyền. Giao diện chỉ thêm một hộp xác nhận (M3).

| Mã | Lỗi | Cách sửa | Nơi sửa |
|---|---|---|---|
| M1 | Công bố khi có ô chưa lưu: lưu nháp xong mà công bố lỗi thì lần bấm sau báo 409 giả (vẫn gửi `version` cũ). | Lưu xong thì `apply(view vừa lưu)` trước khi gọi `publish`. Công bố lỗi: màn hình đã ở bản vừa lưu, bấm lại công bố được. | `apps/web/src/features/schedule/ScheduleScreen.tsx` (`onPublish`) |
| M2 | Effect tải lịch phụ thuộc cả object `me`: đổi hồ sơ (tên, ảnh) lúc đang sửa thì mất ô đã sửa. | Effect phụ thuộc `me.id` thay cho `me`. | `ScheduleScreen.tsx` (effect tải lịch) |
| M3 | Tải Excel khi còn ô chưa lưu tải bản nháp trên server, không phải bản đang thấy. | Khi `dirty`, bấm Tải Excel mở `ConfirmDialog` trước. Không có ô chưa lưu thì tải ngay như cũ. File luôn theo bản đã lưu (giống trang Báo cáo, Mốc 6a). | `ScheduleScreen.tsx` (`download`) |
| M4 | API trả `status` `draft`/`changed` cho Nhân viên, Quản lý: lộ việc Trưởng phòng có nháp chưa công bố. | Người không có quyền `schedule.view_draft`: `draft` → `none`, `changed` → `published`. Trưởng phòng giữ như cũ. | `packages/core/src/modules/schedule/schedule.service.ts` (`view`) |
| M5 | `schedulePlanSchema` chưa giới hạn số người, độ dài tên. | `people` tối đa 200; `name`, `teamName` tối đa 100 ký tự (cùng giới hạn họ tên ở `schemas/accounts.ts`). | `packages/shared/src/schemas/schedule.ts` |
| M6 | Quản lý trong team luôn xếp theo tên, không giữ thứ tự tháng trước (lệch khi team có 2 Quản lý). | Quản lý giữ thứ tự tháng trước như Nhân viên; người mới cuối nhóm, theo tên. | `packages/shared/src/schedule/build.ts` (`orderMembers`) |
| M7 | Hai lần tạo tháng "đầu tiên" chạy đồng thời có thể tạo hai tháng không liền nhau. | Đầu transaction `create` gọi `schedules.lockCreate()` = `select pg_advisory_xact_lock(hashtext('work_schedule.create'))`: các lần tạo chạy lần lượt, lần sau thấy tháng lần trước đã tạo. Khóa tự nhả khi transaction kết thúc. | `packages/db/src/repositories/work-schedule.repository.ts`, `packages/core/src/unit-of-work.ts` (`WorkScheduleStore`), `schedule.service.ts` (`create`), fake |

## Chữ giao diện (M3)

`ConfirmDialog`:
- Tiêu đề: `Tải Excel`
- Nội dung: `File tải về là bản nháp đã lưu, không có các ô chưa lưu.`
- Nút xác nhận: `Tải`

Chỉ hiện khi Trưởng phòng đang xem bản nháp và có ô chưa lưu. Đang xem bản công bố thì tải ngay (file theo bản công bố, ô sửa không liên quan).

## Kiểm tra

- Mỗi lỗi một test fail trước (TDD), một commit.
- M4: test cho tài khoản bị chặn (Nhân viên, Quản lý) và tài khoản được phép (Trưởng phòng), cả hai trạng thái `draft` và `changed`.
- M7: test service (fake ghi thứ tự gọi: `lockCreate` trước `find`) và test DB (`lockCreate` chạy được trong transaction).
- Giao diện M3: chụp web desktop, 375px; người dùng duyệt. Tauri chưa dựng nên chưa kiểm.
