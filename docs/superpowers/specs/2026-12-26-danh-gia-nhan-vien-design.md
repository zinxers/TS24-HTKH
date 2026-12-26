# Đánh giá nhân viên hằng tháng: thiết kế

Người dùng duyệt 2026-12-26. Mẫu giao diện: `2026-12-26-danh-gia-nhan-vien-mockup.html` (dữ liệu giả).

## Mục đích

Mỗi tháng phòng HTKH chấm điểm từng người bằng một file Excel gộp tay từ ba team. Đưa việc này vào app để ba Phó Trưởng phòng chấm trực tiếp, Trưởng phòng duyệt một bảng chung, và điểm luôn được cộng đúng. Trong file tháng 12/2026, 15/19 người có Điểm Group 1 gõ tay không bằng CSAT + QA.

"Phó Trưởng phòng" là vai trò `manager` trong app.

## Người dùng đã quyết định

- Phó Trưởng phòng chấm nhân viên team mình và tự chấm chính mình.
- Trưởng phòng xem bảng gộp cả phòng, sửa được mọi ô, duyệt và là người quyết định cuối cùng.
- Bảng đã duyệt lưu theo từng tháng. Thấy sai thì Trưởng phòng sửa bản đã duyệt rồi duyệt lại.
- Xuất Excel đúng mẫu "HTKH - Bảng đánh giá NV Tháng 12 2026".
- Được sửa bảng có sẵn trong database, ví dụ thêm Mã NV vào `app_user`.
- Lưu bằng hai bảng riêng (xem Phương án).

## Không làm

- Không tự lấy điểm từ ticket, KPI hay CSAT; mọi điểm nhập tay.
- Không nhập lại các tháng cũ từ Excel. Tháng cũ cần có trong app thì gõ tay.
- Không có nút trả bảng về cho Phó Trưởng phòng: Trưởng phòng sửa thẳng.
- Không giữ các bản duyệt trước; nhật ký chỉ ghi ai duyệt, lúc nào.
- Không gửi thông báo, không cho nhân viên xem điểm.

## Điều sẽ làm hỏng tính năng

- Tên, mã, điểm thật lọt vào repo: repo GitHub đang công khai.
- Điểm bản đã duyệt tự đổi khi ai đó đổi tên, đổi team hay nghỉ.
- Hai người lưu cùng lúc mà mất điểm của nhau không báo.

## Quy tắc chấm

| Điểm | Tối đa | Nhóm |
|---|---|---|
| CSAT Cá nhân | 20 | 1 |
| QA Ticket Audit | 20 | 1 |
| Tuân thủ SLA | 15 | 2 |
| Sản lượng Solved | 10 | 2 |
| Tỷ lệ Re-open | 10 | 2 |
| Chuẩn hóa Helpdesk | 10 | 3 |
| Chất lượng Ghi chú | 10 | 3 |
| Kỷ luật & Quy trình, Quản trị (QL) | 5 | 3 |

- Điểm từ 0 đến tối đa, nhiều nhất một chữ số lẻ. Ô nhập nhận dấu `,` và `.`.
- App tự cộng điểm nhóm và tổng; không ai gõ được các ô này.
- **Xếp loại:** từ 85 là A; từ 70 đến dưới 85 là B; dưới 70 là D. Loại C (dư công suất) cùng khung với B nên người chấm tự chọn; đổi tổng ra ngoài khung thì lựa chọn C không còn tác dụng.
- **Điểm Trưởng phòng** là trung bình cả phòng của từng cột, đúng như mẫu. Trưởng phòng chỉ nhập phần công việc của mình.
- **Trung bình phòng** tính trên mọi người được đánh giá trừ Trưởng phòng, không làm tròn khi tính; màn hình hiện một chữ số lẻ.
- **Phần công việc** ("Yêu cầu minh chứng và công việc"): tối đa 5.000 ký tự, không bắt buộc. Người chưa có dòng của tháng thì điền sẵn chữ của dòng gần nhất trước đó, để không phải gõ lại hằng tháng.
- **Không đánh giá tháng này:** đánh dấu cho người nghỉ dài ngày. Người đó không cần điểm, không vào file, không tính trung bình.

## Luồng chạy

1. Mở trang mặc định ở tháng TS24 vừa kết thúc (ngày 26/12/2026 là tháng 12/2026). Xem được tháng trước đó; không mở được tháng TS24 chưa bắt đầu.
2. Phó Trưởng phòng chấm và bấm **Lưu** nhiều lần tùy ý, kể cả khi còn ô trống.
3. **Gửi Trưởng phòng** chỉ chạy khi mọi người trong team đủ 8 điểm hoặc được đánh dấu không đánh giá. Thiếu thì báo rõ tên người. Còn chữ chưa lưu thì phải lưu trước. Gửi xong Phó Trưởng phòng chỉ xem.
4. Trưởng phòng sửa được mọi team bất cứ lúc nào, kể cả trước khi team gửi, và gửi thay được (team vắng Phó Trưởng phòng không làm tắc cả phòng).
5. **Duyệt** chỉ chạy khi mọi team có người đều đã gửi và mọi người vẫn đủ điểm. Người thiếu Mã NV chỉ cảnh báo, không chặn.
6. Sau khi duyệt, Trưởng phòng sửa thì trạng thái là "Đã duyệt, có thay đổi chưa duyệt lại". Bản đã duyệt cũ vẫn nguyên và vẫn tải Excel được cho tới khi **Duyệt lại**.

Lưu, Gửi, Duyệt đều qua `ConfirmDialog`. Rời trang khi chưa lưu thì hỏi (`useDirtyGuard`).

**Danh sách người:**
- Team chưa gửi: tài khoản đang hoạt động của team, cộng những người đã có dòng của tháng đó ở team đó. Ai đã có dòng thì ở lại team ghi trên dòng, dù sau đó đổi team hay bị khóa.
- Team đã gửi: chỉ những người có dòng. Người vào sau không tự xuất hiện trong tháng cũ. Gửi thì tạo dòng cho mọi người trong danh sách.
- **Thêm người sót:** Trưởng phòng có nút **Thêm người** cho team đã gửi, chọn trong các tài khoản đang hoạt động chưa có dòng của tháng đó; người đó vào team hiện tại của mình và phải đủ điểm mới duyệt được. Thêm nhầm thì đánh dấu không đánh giá.
- Dòng Trưởng phòng: dòng không thuộc team của tháng đó nếu đã có, chưa có thì Trưởng phòng hiện tại. Bàn giao Trưởng phòng giữa tháng: dòng đã có được giữ nguyên người; nếu chưa có mà Trưởng phòng mới đã có dòng ở team thì dòng đó chuyển thành dòng Trưởng phòng (bỏ điểm riêng) ở lần Trưởng phòng ghi đầu tiên.
- Thứ tự: team theo `sort_order`; trong team Phó Trưởng phòng trước, rồi theo họ tên.

## Quyền

| Việc | Trưởng phòng | Phó Trưởng phòng | Nhân viên |
|---|---|---|---|
| Xem | Cả phòng | Team mình; không thấy điểm Trưởng phòng và trung bình phòng | Không |
| Sửa điểm, gửi | Mọi team, mọi lúc | Team mình (cả mình), khi chưa gửi | Không |
| Duyệt, tải Excel | Có | Không | Không |
| Sửa Mã NV | Có | Không, chỉ xem | Không |

Tháng đã duyệt thì Phó Trưởng phòng thấy bản đã duyệt, không thấy chỗ Trưởng phòng đang sửa. Action mới ở `permissions.ts`, kiểm lại trong transaction bằng `lockActor` như Lịch làm việc.

## Lưu trữ

**`app_user.employee_code`** `text null`: chữ, giữ số 0 đầu, 1 đến 20 ký tự chữ, số hoặc `-`. Không trùng giữa các tài khoản chưa xóa. Trưởng phòng nhập trong hộp sửa tài khoản (cả của mình); trùng thì báo 409.

**`staff_evaluation`**: mỗi người mỗi tháng một dòng, là bản đang làm.
- `id`, `month` (`YYYY-MM`), `user_id`, `team_id` (null là dòng Trưởng phòng), duy nhất `(month, user_id)`.
- 8 cột điểm `numeric(3,1) null`, mỗi cột có `check` từ 0 đến tối đa.
- `surplus boolean` (Loại C), `excluded boolean`, `work text`.
- `version`, `updated_by`, `created_at`, `updated_at`.

**`evaluation_month`**: mỗi tháng một dòng, khóa chính `month`.
- `submissions jsonb`: theo `team_id`, gồm người gửi, họ tên lúc gửi, thời điểm.
- `approved jsonb null`: ảnh chụp đầy đủ bản đã duyệt (team, Mã NV, họ tên, chức vụ, điểm, xếp loại, công việc, dòng Trưởng phòng). `approved_by`, `approved_at`.
- `version`, `created_at`, `updated_at`.

Quy tắc ghi:
- Mỗi lần ghi khóa dòng tháng trước (`for update`, chưa có thì tạo), nên các thao tác cùng tháng chạy lần lượt. Bấm Lưu, Gửi hay Duyệt đều tăng `evaluation_month.version`.
- Lưu gửi lên các dòng đã sửa kèm `version` từng dòng (`null` là chưa có dòng). Một dòng lệch thì cả lần lưu không ghi và báo 409. Vì so theo dòng nên ba Phó Trưởng phòng không chặn nhau.
- Duyệt kèm `version` của tháng mà Trưởng phòng đang xem, lệch thì báo 409, để không duyệt điều chưa thấy. Gửi thì kiểm trực tiếp trên dữ liệu đã lưu.
- Bản đang làm lấy Mã NV, họ tên, chức vụ hiện tại từ `app_user`. Duyệt mới đóng băng. Duyệt lại thì người đã có trong bản duyệt trước giữ họ tên, chức vụ cũ; Mã NV lấy mã mới nhất.
- "Có thay đổi" chỉ so điểm, Loại C, đánh dấu không đánh giá và phần công việc, người thêm vào. Chỉ Mã NV đổi thì vẫn bấm Duyệt lại được.
- `audit_log`: `evaluation.submit` (tháng, team), `evaluation.approve` (tháng), `evaluation.add_person` (tháng, người). Không ghi điểm vào nhật ký.
- Không xóa dòng. RLS và quyền `ts24_app` như `work_schedule`.

## Giao diện

- Trang `/evaluation`, là mục riêng "Đánh giá nhân viên" trên thanh bên, ngang cấp và ngay sau Báo cáo tổng hợp, có icon riêng (người dùng quyết định 2026-12-26). Chỉ hiện với Trưởng phòng và Phó Trưởng phòng.
- Trang chủ có ô lối tắt "Đánh giá nhân viên" với phần diễn giải "Chấm điểm, duyệt, xuất Excel", cùng kiểu các ô khác.
- Điện thoại: thanh đáy thành 7 nút, bỏ khe giữa các nút để mỗi nút vẫn từ 44px ở màn 375px.
- Máy tính: một bảng, cột tên dính trái; "Công việc" mở phần chữ ngay dưới dòng. Trưởng phòng thấy cả phòng trong một bảng, có dòng tên team, trạng thái từng team ở trên.
- Dưới 768px: mỗi người một thẻ, không cuộn ngang.
- Ô sai (vượt mức, không phải số) báo tại ô và không lưu được.

## File Excel

- Tên file `HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx`; chỉ tải bản đã duyệt.
- Sheet 1 dựng lại theo số người thực tế bằng `SheetBuilder` trên style của mẫu: tiêu đề tháng, dòng Trưởng phòng, dòng `NHÓM n (tên team)`, từng người, trung bình phòng, bảng quy chuẩn, chỗ ký. Sheet 2 "Hướng Dẫn Đánh Giá" giữ nguyên.
- Giữ công thức như mẫu, viết riêng từng ô: điểm nhóm (**mọi dòng**, kể cả những ô mẫu gõ tay), tổng, xếp loại, trung bình, dòng Trưởng phòng trỏ tới dòng trung bình. Người Loại C ghi chữ `Loại C` vì công thức mẫu không trả được C.
- Dời theo dòng mới: ô gộp và kiểm tra dữ liệu nhập (0–20, 0–15, 0–10, 0–5). Bỏ `calcChain.xml` cùng khai báo của nó, nếu không Excel báo file hỏng.
- Mã NV ghi dạng chữ. Dòng cao theo độ dài phần công việc, tối đa 409 điểm (giới hạn của Excel).
- **Mẫu đưa vào repo** (`templates/danh-gia-nhan-vien.xlsx`) phải bỏ sạch dữ liệu thật ở cả ô, `sharedStrings.xml` và `docProps`. Có test kiểm mẫu chỉ còn chữ cố định; không ghi tên thật vào test. File gốc không commit.

## Phương án

1. **Hai bảng: điểm từng người và tháng (người dùng chọn):** ba người chấm cùng lúc không đè nhau, database tự chặn điểm vượt mức, dễ xem một người qua nhiều tháng. Đổi lại thêm hai bảng.
2. **Một bảng, mỗi tháng một dòng như Lịch làm việc:** ít bảng, nhưng hai Phó Trưởng phòng lưu cùng lúc thì người sau bị xung đột.
3. **Không thêm bảng, để trong `app_user`:** không được, vì đó là thông tin hiện tại, không giữ được theo tháng.

## Triển khai

- Migration chỉ thêm (cột, hai bảng), chạy trước khi push nhánh dùng nó, theo runbook production và chỉ khi người dùng đồng ý. Preview dùng chung DB production nên không thử ghi trên Preview.
- Sau khi lên production, Trưởng phòng nhập Mã NV một lần.
- Cập nhật `docs/architecture.md`, `docs/GLOSSARY.md`, thêm `docs/specs/danh-gia-nhan-vien.md`. Không cần ADR vì không đổi kiến trúc.

## Để người thực hiện quyết định

Các điểm tôi tự chọn, người dùng xem khi duyệt: người nghỉ dài ngày được bỏ qua, điền sẵn phần công việc của tháng trước, nút Thêm người, Trưởng phòng gửi thay được, thiếu Mã NV không chặn duyệt.

Tên route API, tên hàm, cách chia file, câu chữ thông báo, chiều cao dòng cụ thể.
