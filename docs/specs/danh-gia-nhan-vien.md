# Đánh giá nhân viên hằng tháng

Nguồn quy tắc: file "HTKH - Bảng đánh giá NV Tháng 12 2026" của phòng (chứa dữ liệu thật, không nằm trong repo) và các quyết định của người dùng ngày 2026-12-26. Không có trong hệ thống cũ HTKH-KPI.
Thiết kế: `docs/superpowers/specs/2026-12-26-danh-gia-nhan-vien-design.md`, plan `docs/superpowers/plans/2026-12-26-danh-gia-nhan-vien.md`, ảnh chụp `docs/superpowers/specs/danh-gia-nhan-vien-shots/`.
Code: `@ts24-htkh/shared` (`evaluation.ts`, `schemas/evaluation.ts`), `packages/db/src/repositories/evaluation.repository.ts`, migration `employee_code` và `staff_evaluation`, `packages/core/src/modules/evaluation/`, `@ts24-htkh/xlsx-report` (`evaluation-*.ts`), mẫu `templates/danh-gia-nhan-vien.xlsx`, route `apps/web/src/app/api/v1/evaluations/[month]/`, màn hình `apps/web/src/features/evaluation/` tại `/evaluation`.

"Phó Trưởng phòng" là vai trò `manager` trong app.

## Luật điểm

| Điểm | Khóa | Tối đa | Nhóm |
|---|---|---|---|
| CSAT Cá nhân | `csat` | 20 | 1 |
| QA Ticket Audit | `qa` | 20 | 1 |
| Tuân thủ SLA | `sla` | 15 | 2 |
| Sản lượng Solved | `solved` | 10 | 2 |
| Tỷ lệ Re-open | `reopen` | 10 | 2 |
| Chuẩn hóa Helpdesk | `tagging` | 10 | 3 |
| Chất lượng Ghi chú | `notes` | 10 | 3 |
| Kỷ luật & Quy trình, Quản trị (QL) | `discipline` | 5 | 3 |

- Từ 0 đến tối đa, nhiều nhất một chữ số lẻ; ô nhập nhận `,` và `.`. Kiểm ở giao diện, schema và `check` của DB.
- App tự cộng điểm nhóm và tổng. Phép cộng chỉ khử sai số số thực, không làm tròn.
- **Xếp loại:** từ 85 là A; từ 70 đến dưới 85 là B, hoặc C khi người chấm chọn dư công suất; dưới 70 là D. Trên màn hình, người chưa đủ 8 điểm thì chưa xếp loại (hiện "–").
- **Trung bình phòng** tính từng cột trên mọi người được đánh giá, trừ Trưởng phòng; bỏ ô trống như `AVERAGE` của Excel. Điểm Trưởng phòng là trung bình phòng, Trưởng phòng chỉ nhập phần công việc.
- **Phần công việc** tối đa 5.000 ký tự, không bắt buộc. Người chưa có dòng của tháng được điền sẵn chữ của dòng gần nhất trước đó trong cùng team; tháng đã duyệt thì lấy chữ của bản đã duyệt. Vừa chuyển team thì để trống.
- **Không đánh giá tháng này** (`excluded`): không cần điểm, không vào file, không tính trung bình.

## Luồng

1. Trang mở ở tháng TS24 vừa kết thúc; xem được tới tháng TS24 đang chạy.
2. Phó Trưởng phòng chấm, **Lưu** nhiều lần, rồi **Gửi Trưởng phòng** khi mọi người đủ điểm. Gửi xong chỉ xem.
3. Trưởng phòng sửa mọi team bất cứ lúc nào, gửi thay được, **Duyệt** khi mọi team có người đều đã gửi và đủ điểm. Thiếu Mã NV chỉ cảnh báo.
4. Sửa sau khi duyệt: bản đã duyệt giữ nguyên và vẫn tải được cho tới khi **Duyệt lại**.
5. **Tải ĐG tháng trước** điền điểm, Loại C và phần công việc của tháng liền trước vào các team chưa gửi của tháng chưa duyệt; dòng Trưởng phòng chỉ nhận phần công việc. Không chép dấu không đánh giá, ô tháng trước để trống thì giữ số đang có. Bảng đã lưu hoặc đang gõ dở thì hỏi trước khi thay. Chỉ điền trên màn hình, ghi khi bấm **Lưu**. Thiết kế: `docs/superpowers/specs/2026-12-28-tai-danh-gia-thang-truoc-design.md`.

Trạng thái: `scoring` (đang chấm) → `ready` (gửi đủ) → `approved` (đã duyệt) → `changed` (có thay đổi chưa duyệt lại). `changed` chỉ so điểm, Loại C, đánh dấu không đánh giá, phần công việc và danh sách người.

## Danh sách người (`buildRoster`)

- Ai đã có dòng của tháng thì ở lại team ghi trên dòng, dù sau đó đổi team hay bị khóa.
- Team chưa gửi: thêm mọi tài khoản đang hoạt động của team. Team đã gửi, hoặc tháng đã duyệt: không tự thêm; Trưởng phòng dùng **Thêm người**.
- Dòng Trưởng phòng là dòng có `team_id` null. Chưa có thì là Trưởng phòng hiện tại; nếu người đó đang có dòng ở team thì lần Trưởng phòng ghi đầu tiên chuyển dòng đó thành dòng Trưởng phòng.
- Thứ tự: team theo `sort_order`; trong team Phó Trưởng phòng trước, rồi theo họ tên.

## Quyền (`canEvaluate`, `EvaluationPolicy`)

| Việc | Trưởng phòng | Phó Trưởng phòng | Nhân viên |
|---|---|---|---|
| Xem | Cả phòng | Team mình, không thấy điểm Trưởng phòng và trung bình phòng | Không |
| Chấm, gửi | Mọi team, mọi lúc | Team mình, khi chưa gửi và tháng chưa duyệt | Không |
| Thêm người, duyệt, tải Excel | Có | Không | Không |

Tháng đã duyệt thì Phó Trưởng phòng thấy bản đã duyệt, không thấy chỗ Trưởng phòng đang sửa.

## Lưu trữ và chống ghi đè

- `staff_evaluation`: mỗi người mỗi tháng một dòng, có `version` riêng. Lưu gửi kèm `version` từng dòng; một dòng lệch thì cả lần lưu không ghi và trả 409.
- `evaluation_month`: việc gửi của từng team, ảnh chụp bản đã duyệt, `version` của tháng. Mọi thao tác ghi khóa dòng này trước khi đọc bảng và tăng `version` một lần. Duyệt gửi kèm `version` đang xem nên không duyệt điều chưa thấy.
- Ảnh chụp đóng băng họ tên, chức vụ, tên team. Duyệt lại giữ các giá trị này của bản trước, riêng Mã NV lấy mã mới nhất (bị gỡ thì giữ mã cũ).
- Màn hình chỉ giữ các ô khác với bản đã lưu. Gặp 409 thì tải bảng mới, ô đang gõ còn nguyên, ô khác theo bản mới. Người đang chấm vừa rời bảng (đổi team, bị khóa) thì API trả 403: màn hình cũng tải bảng mới, nêu tên người đó và giữ số đang gõ của người khác.
- `audit_log`: `evaluation.submit`, `evaluation.approve`, `evaluation.add_person`; không ghi điểm.
- Mã NV: `app_user.employee_code`, dạng chữ, 1 đến 20 ký tự chữ, số hoặc `-`, không trùng giữa các tài khoản chưa xóa. Trưởng phòng nhập ở hộp sửa tài khoản.

## File Excel

Tên `HTKH - Bảng đánh giá NV Tháng MM YYYY.xlsx`, chỉ lấy bản đã duyệt. Sheet 1 dựng theo số người thực tế trên style của mẫu; sheet 2 giữ nguyên.

| Dòng | Nội dung |
|---|---|
| 1–4 | Tên bảng, tháng đánh giá, tiêu đề nhóm, tiêu đề cột |
| 5 | Trưởng phòng; ô điểm trỏ tới dòng trung bình |
| 6 trở đi | Mỗi team: dòng `NHÓM n (tên team)` rồi từng người |
| Ngay sau người cuối | Trung bình phòng (`AVERAGE`) |
| Sau đó | Bảng quy chuẩn xếp loại, chỗ ký |

| Cột | Nội dung |
|---|---|
| A–D | STT, Mã NV (dạng chữ), họ tên, chức vụ |
| E, F, G | CSAT, QA, Điểm Group 1 |
| H, I, J, K | SLA, Solved, Re-open, Điểm Group 2 |
| L, M, N, O | Chuẩn hóa, Ghi chú, Kỷ luật, Điểm Group 3 |
| P, Q, R | Tổng, xếp loại, yêu cầu minh chứng và công việc |

- Điểm nhóm, tổng, xếp loại, trung bình là công thức. Người Loại C ghi chữ `Loại C` vì công thức của mẫu không trả được C.
- Phần công việc luôn ghi dạng chữ, kể cả khi bắt đầu bằng `=`.
- Mẫu trong repo đã bỏ dữ liệu thật; test chỉ cho phép chữ cố định. Không commit file gốc.
