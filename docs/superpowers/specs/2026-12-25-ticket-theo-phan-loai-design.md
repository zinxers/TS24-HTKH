# Bảng "Ticket theo phân loại" trong KPI theo team (design)

Trạng thái: đã duyệt (2026-12-25).

## 1. Mục đích

Trang `/team` chưa cho thấy mỗi người xử lý bao nhiêu ticket của từng phân loại (`PHAN_LOAI`).
Thêm bảng này ở tab từng team và tab "Tổng quan phòng".
Lý do theo cách hiểu của Claude, người dùng chưa xác nhận: thấy ai xử lý nhiều loại ticket nào để phân việc, đào tạo.

## 2. Phạm vi

Trong phạm vi:
- Tab team: bảng mỗi người một hàng, ba cột phân loại, cột Tổng, hàng tổng.
- Tab "Tổng quan phòng": cùng bảng đó cho cả phòng, một danh sách chung, thêm cột Team.

Ngoài phạm vi: phần trăm, tiền, biểu đồ, đổi file Excel team (đã có ba cột phân loại), nút xuất Excel ở tab Tổng quan phòng,
đổi quyền, migration.

## 3. Cách làm đã cân nhắc

Người dùng chọn (2026-12-25):
- **Bảng cả phòng:** một danh sách chung có cột Team. Không chọn chia nhóm theo team: có tổng phụ nhưng gần như lặp lại ba tab team.
- **Vị trí:** bảng riêng. Không chọn nút chuyển "Theo kênh | Theo phân loại" trên bảng Thành viên: trang ngắn hơn nhưng
  mỗi lần chỉ thấy một loại số, và tab Tổng quan phòng vẫn cần bảng riêng.

Đã loại: thêm ba cột vào bảng Thành viên, vì bảng đã có 10 cột.

Dữ liệu (Claude chọn): thêm `people` vào `DeptOverview`. `overview()` đã tính bảng của từng team, nên route riêng sẽ tính lại.

## 4. Dữ liệu

Tab team dùng `TeamKpi.rows[].byPhanLoai` và `totals.byPhanLoai` có sẵn. API team không đổi.

`DeptOverview` thêm:
- `people: { userId, fullName, avatarKey, active, team: Team | null, byPhanLoai, total }[]`
- `totals.byPhanLoai`

Quy tắc của `people`:
- Tập người = người trong bảng của mọi team, cộng người có dòng `team_id` rỗng trong kỳ. Gồm cả người chưa có ticket.
  Vì vậy `people.length === totals.people`.
- Mỗi người một hàng. Ticket ở nhiều team và ticket không thuộc team được cộng lại.
- `team` là team hiện tại của tài khoản; `null` hiện "Không thuộc team" (vd Trưởng phòng).
  Tài khoản đã xóa mềm: lấy team đầu tiên theo `sort_order` mà người đó có ticket trong kỳ, không có thì `null`.
- `fullName`: tên hiện tại của tài khoản; đã xóa mềm thì dùng tên chụp trên dòng, như bảng team.
- `active`: tài khoản chưa xóa và `status = 'active'`. Người chuyển team vẫn là đang hoạt động.
- Sắp xếp theo `fullName` (`localeCompare('vi')`), rồi `userId`.
- Tổng ba phân loại của `totals.byPhanLoai` bằng `totals.total`.

Quyền không đổi: `team.kpi.view` cho tab team, `dept.kpi.view` cho tab Tổng quan phòng.
Trang chủ cũng gọi `overview` nên phản hồi lớn thêm một ít (khoảng 21 người); chấp nhận.

## 5. Giao diện

Một component dùng chung cho hai tab, tiêu đề "Ticket theo phân loại".
- Vị trí: tab team ngay dưới bảng Thành viên và phần chi tiết người được bấm; tab Tổng quan phòng ngay dưới bảng Nhóm kênh × team.
  Cả hai đều trên phần xu hướng.
- Cột: Họ tên · Team (chỉ cả phòng, `shortName`) · Tổng · Hỗ trợ sử dụng · Cấu hình phần mềm · Lỗi hệ thống, lỗi tích hợp.
  Tổng đứng đầu các cột số như bảng Thành viên, để thấy được ở 375px.
- Bấm tiêu đề cột để sắp xếp, cùng cách hoạt động và `aria-sort` với bảng Thành viên. Tách phần sắp xếp thành phần dùng chung.
  Hàng tổng luôn ở cuối.
- Có avatar và nhãn "Không hoạt động" như bảng Thành viên. Tên là chữ thường, không bấm được.
- 375px: cuộn ngang trong khung, cột Họ tên cố định.
- Đang tải kỳ mới: che số như các bảng khác.
- Không ai có ticket trong kỳ: ẩn bảng.
- Dùng lại class CSS của `team-table`.

## 6. Test

- Core: người chuyển team chỉ có một hàng và ticket được cộng; Trưởng phòng có `team: null`; người chưa có ticket có mặt với số 0;
  tài khoản xóa mềm; tài khoản bị khóa; `people.length === totals.people`; tổng phân loại bằng `totals.total`.
- Phân quyền: Nhân viên và Quản lý gọi `overview` vẫn 403; Trưởng phòng được.
- Web: hai tab hiện đúng số và hàng tổng; cột Team chỉ có ở cả phòng; sắp xếp; ẩn khi không có ticket; bảng Thành viên không đổi.
- Chụp web desktop, web 375px và app Tauri để người dùng duyệt.

## 7. Để người làm chọn

Tên component và file, cách tách phần sắp xếp, cách gộp dữ liệu trong service. `team-kpi.service.ts` đã hơn 200 dòng
nên phần gộp `people` đặt ở file riêng dạng hàm thuần.
