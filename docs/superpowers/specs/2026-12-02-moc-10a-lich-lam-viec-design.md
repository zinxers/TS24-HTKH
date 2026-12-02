# Mốc 10a: Lịch làm việc (tạo, sửa, công bố, xuất Excel)

Trạng thái: người dùng đã duyệt ngày 2026-12-02 (spec và mockup).

Mockup: `2026-12-02-moc-10a-lich-lam-viec-mockup.html`.
Mẫu tham khảo: `D:\Downloads\AI\TEMPLATES\TS24-HTKH\Lich\HTKH - Lịch làm việc tháng 12.2026.xlsx` (gọi tắt "file mẫu T12").

## 1. Mục đích

Phòng HTKH đang làm lịch trực mỗi tháng bằng tay trong Excel. Mốc này cho Trưởng phòng **tạo lịch tự động theo luật phòng, sửa tay, công bố, và xuất ra file Excel giống file mẫu T12**. Mọi người xem lịch đã công bố trên web.

Hệ thống cũ HTKH-KPI chỉ xoay thứ Bảy, không có OFF chiều; luật ở mốc này **thay hẳn** luật cũ (`Schedule.js`, `rotateSat`, `seedSat`). Không chép lịch từ Google Sheet.

## 2. Phạm vi

Làm:
- Thuật toán tạo lịch tháng và bộ kiểm luật (hàm thuần, `@ts24-htkh/shared`).
- Bảng `work_schedule`, repository, service, policy, route `/api/v1/schedules/...`.
- Trang `/schedule`: xem, tạo, sửa từng ô, cập nhật nhân sự, tạo lại, lưu nháp, công bố, tải Excel.
- Xuất Excel 2 sheet như file mẫu T12 (`@ts24-htkh/xlsx-report`, mẫu `templates/lich-lam-viec.xlsx`).

Không làm (để Mốc 10b hoặc sau):
- Ngày lễ: tuần có ngày lễ xếp như tuần thường, Trưởng phòng sửa tay.
- Thông báo lịch mới, đưa ngày nghỉ vào KPI theo team, gửi email, lưu file qua Tauri.
- Xóa lịch một tháng.

Chống mục tiêu (làm vậy là hỏng dù chạy được):
- Chặn công bố khi lịch vi phạm luật. Luật chỉ **cảnh báo**; Trưởng phòng quyết.
- Kết quả lệch giữa web và file Excel: cả hai dựng từ cùng một bản lịch.
- Ghi gì vào repo hay Google Sheet của hệ thống cũ.

## 3. Luật nghiệp vụ

Nguồn: người dùng dán ngày 2026-12-02, cộng các quyết định trong buổi brainstorm.

**Tuần của tháng.** Tháng N gồm các tuần có thứ Sáu nằm trong tháng dương lịch N (`scheduleWeeks` có sẵn). Mỗi tuần hiển thị 5 ô: Thứ 3, 4, 5, 6 (cả ngày, có thể OFF chiều) và Thứ 7 (sáng). Thứ 2 luôn làm cả ngày, không hiển thị. Tháng có 4 hoặc 5 tuần.

**Kỳ cao điểm** (theo ngày dương lịch của chính ô đó, kể cả khi ô rơi vào tháng trước):
- ngày 19–21 mọi tháng: TaxOnline;
- ngày 25–31 mọi tháng: iBHXH, iXHD;
- 15/03–30/03 mọi năm: Quyết toán thuế.

**Giờ công.** Mọi người 40h/tuần. Tuần làm sáng thứ Bảy thì OFF đúng một buổi chiều trong Thứ 3–6; tuần nghỉ thứ Bảy thì không OFF chiều.

**Thứ Bảy.** Mỗi người xen kẽ: tuần làm, tuần nghỉ, nối tiếp từ tháng trước. Quản lý (Trưởng phòng + các Phó phòng vai trò `manager`) chia hai cặp luân phiên; yêu cầu đúng 2 Quản lý trực mỗi sáng thứ Bảy.

**OFF chiều.**
- Mỗi người xoay ngày OFF chiều tăng dần T3 → T4 → T5 → T6 → T3 qua các tuần làm thứ Bảy (ví dụ: tuần 1 OFF chiều T3 + làm T7; tuần 2 nghỉ T7; tuần 3 OFF chiều T4 + làm T7).
- Trong mỗi team, người OFF chiều chia đều cho 4 ngày.
- Mỗi buổi chiều **tối đa 2 Quản lý** nghỉ (người dùng chốt, thay mức "≥ 3 Quản lý có mặt" trong văn bản gốc).
- Ngày OFF chiều trùng cao điểm thì đổi sang ngày khác trong tuần. Không còn ngày nào ngoài cao điểm thì vẫn xếp vào ngày có ít người OFF chiều nhất và **cảnh báo** (người dùng chọn phương án A).

## 4. Cách làm đã chọn

| Vấn đề | Phương án | Đánh đổi | Chọn |
|---|---|---|---|
| Xuất Excel | A. Mẫu gốc + code dựng dòng/cột/merge/công thức (như `reconcile-sheet.ts`) | Đúng cho 4 hoặc 5 tuần, giữ style mẫu, không thêm thư viện | **A** (người dùng chọn) |
| | B. Mẫu 5 khối tuần, xóa khối thừa | Ít code hơn, nhưng xóa cột phải dời merge/công thức, dễ hỏng | |
| | C. Thêm `exceljs` | Thêm dependency + ADR, giữ style kém hơn | |
| Lưu lịch | A. Bảng `work_schedule`, mỗi tháng một dòng, `draft`/`published` jsonb | Sửa và công bố nguyên tháng, transaction đơn giản, giống hệ thống cũ | **A** (người dùng chọn) |
| | B. Mỗi ô một dòng | Truy vấn ô linh hoạt, nhưng gấp đôi số dòng cho nháp/công bố, chưa có nhu cầu | |
| Sửa tay | Trưởng phòng sửa từng ô, luật chỉ cảnh báo | | Người dùng chọn |
| Tuần T3–T6 đều cao điểm | Xếp vào ngày ít người nhất + cảnh báo | Giữ đủ 40h, Trưởng phòng chỉnh | Người dùng chọn |

Không thêm package hay dependency, không cần ADR.

## 5. Dữ liệu

Bảng `work_schedule` (migration mới, RLS bật, quyền cho `ts24_app` như các bảng khác):

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `month` | `text` PK | `YYYY-MM`, check định dạng |
| `draft` | `jsonb not null` | bản nháp, luôn có |
| `published` | `jsonb null` | bản công bố gần nhất |
| `created_by`, `created_at` | `uuid` → `app_user`, `timestamptz` | |
| `updated_by`, `updated_at` | như trên | `updated_at` dùng làm khóa lạc quan |
| `published_by`, `published_at` | như trên, null được | |

Bản lịch (`SchedulePlan`, kiểm bằng zod trong `@ts24-htkh/shared`):

```ts
type PmDay = 0 | 1 | 2 | 3;          // Thứ 3..Thứ 6
interface ScheduleWeek { sat: boolean; pm: PmDay | null } // sat = làm sáng T7
interface SchedulePerson {
  userId: string; name: string; role: 'head' | 'manager' | 'staff';
  teamId: string | null; teamName: string | null; // chụp lúc tạo/cập nhật nhân sự
  weeks: ScheduleWeek[];                          // cùng độ dài với plan.weeks
}
interface SchedulePlan { month: string; weeks: IsoDate[] /* các thứ Sáu */; people: SchedulePerson[] }
```

Ô hiển thị suy ra từ dữ liệu: ô T3–T6 là "OFF CHIỀU" nếu `pm` trỏ vào ngày đó, còn lại "Làm việc"; ô T7 là "Làm việc" nếu `sat`, ngược lại "OFF". Mô hình chỉ cho **tối đa một buổi OFF chiều mỗi tuần mỗi người** (quyết định của Claude, khớp luật 40h).

Trạng thái tháng: `none` (chưa có dòng), `draft` (chưa công bố lần nào), `published` (`draft` = `published`), `changed` (đã công bố, nháp khác bản công bố).

## 6. Thuật toán tạo lịch (`buildSchedulePlan`, hàm thuần)

Các mục đánh dấu (C) là quyết định của Claude, người dùng có thể sửa.

Đầu vào: tháng, danh sách người đang hoạt động (không khóa, không xóa mềm), danh sách team theo `sort_order`, bản `draft` của tháng liền trước (có thể không có).

**Thứ tự người** (cũng là thứ tự dòng trên web và Excel): Trưởng phòng; rồi từng team theo `sort_order`: Quản lý của team, rồi Nhân viên. Trong một team: giữ thứ tự tháng trước, người mới xếp cuối theo họ tên (`localeCompare('vi')`). Tháng đầu tiên: theo họ tên. (C)

**Thứ Bảy.**
- Có tháng trước và người đã có trong tháng trước: `sat[0] = !sat cuối tháng trước`, sau đó đảo mỗi tuần.
- Tháng đầu tiên, Quản lý: xếp danh sách Quản lý [Trưởng phòng, Quản lý team 1, team 2, team 3...], người ở vị trí chẵn (0, 2, …) làm T7 tuần 1. Với phòng hiện tại: tuần 1 Trưởng phòng + PP team 2 trực, tuần 2 PP team 1 + PP team 3 (khớp ví dụ của người dùng). (C)
- Tháng đầu tiên, Nhân viên: trong từng team, người thứ j (đếm từ 0) làm T7 tuần 1 nếu j chẵn. (C)
- Người mới khi đã có tháng trước: làm T7 tuần 1 nếu phía "làm T7 tuần 1" trong team đang ít người hơn; hòa thì xét cả phòng; vẫn hòa thì nghỉ (giữ luật `placeNewSat` cũ). (C)

**Ngày OFF chiều dự kiến** (chỉ ở tuần `sat = true`):
- Có tháng trước: lấy `pm` của tuần làm T7 cuối cùng tháng trước, +1 (mod 4) cho lần đầu, rồi +1 mỗi tuần làm T7.
- Không có (tháng đầu hoặc người mới): trong nhóm cùng team, cùng nhóm Quản lý/Nhân viên, cùng phía T7, người có thứ hạng r (0, 1, …) bắt đầu ở ngày `(r + chỉ số team) mod 4`. Trưởng phòng tính như Quản lý, chỉ số team 0. (C)

**Xử lý cao điểm và giới hạn Quản lý** (từng tuần, duyệt người theo thứ tự dòng): (C)
1. Ngày dự kiến không cao điểm và (nếu là Quản lý) chiều đó chưa có 2 Quản lý OFF: giữ.
2. Ngược lại: chọn trong các ngày còn lại của tuần ngày hợp lệ (không cao điểm, chưa đủ 2 Quản lý nếu là Quản lý) có ít người OFF chiều nhất; hòa thì ngày gần nhất sau ngày dự kiến (vòng tròn).
3. Không ngày nào hợp lệ: bỏ điều kiện cao điểm, chọn ngày ít người OFF chiều nhất (vẫn giữ giới hạn Quản lý nếu được). Bộ kiểm luật sẽ cảnh báo.

Ngày đã đổi vì cao điểm vẫn là ngày thực tế; tháng sau nối tiếp từ ngày thực tế (+1). (C)

**Cập nhật nhân sự** (chỉ sửa nháp): thêm người mới đang hoạt động (theo luật người mới, rồi xếp ngày OFF chiều như trên cho riêng họ), bỏ người đã khóa/xóa, cập nhật họ tên và team. Không đụng ô của người cũ.

**Tạo lại**: dựng lại toàn bộ nháp bằng `buildSchedulePlan`, bỏ mọi chỉnh tay.

**Tạo tháng mới**: chỉ được khi chưa có lịch tháng đó, và (nếu hệ thống đã có ít nhất một tháng) tháng liền trước đã có lịch. Ngược lại `ValidationError("Phải tạo lịch tháng liền trước trước")` hoặc `ConflictError("Tháng này đã có lịch")`. Tháng sau đọc **nháp** tháng trước (như hệ thống cũ). (C)

## 7. Bộ kiểm luật (`checkSchedulePlan`, hàm thuần)

Trả danh sách cảnh báo `{ kind, week, day?, userId?, message }`, dùng ở màn hình (cập nhật ngay khi sửa ô) và hộp xác nhận công bố. Không chặn lưu hay công bố.

| Loại | Điều kiện | Ví dụ thông báo |
|---|---|---|
| `sat-managers` | số Quản lý làm T7 trong tuần ≠ 2 | "T7 12/12: 3 Quản lý trực (yêu cầu 2)" |
| `pm-managers` | > 2 Quản lý OFF cùng một chiều | "Chiều T4 09/12: 3 Quản lý nghỉ (tối đa 2)" |
| `hours` | làm T7 mà không OFF chiều, hoặc nghỉ T7 mà có OFF chiều | "Nhân Viên 1A tuần 2: lệch 40h" |
| `peak` | OFF chiều vào ngày cao điểm | "Nhân Viên 1A OFF chiều T6 25/12 (cao điểm)" |

Không cảnh báo về chia đều theo team; dòng tổng quân số trên bảng cho Trưởng phòng tự nhìn. (C)

## 8. Quyền

`SchedulePolicy` (thêm `canSchedule` vào ma trận `permissions.ts`):

| Hành động | Trưởng phòng | Quản lý | Nhân viên |
|---|---|---|---|
| Xem bản công bố, tải Excel bản công bố | có | có | có |
| Xem nháp, tải Excel bản nháp | có | không | không |
| Tạo, sửa, cập nhật nhân sự, tạo lại, công bố | có | không | không |

`audit_log` ghi khi tạo tháng và khi công bố (`schedule.create`, `schedule.publish`). (C)

## 9. API (`/api/v1/schedules/[month]`)

| Route | Việc | Lỗi |
|---|---|---|
| `GET` | `{ status, published, draft? (chỉ Trưởng phòng), draftUpdatedAt?, publishedAt?, publishedBy? }` | 400 tháng sai |
| `POST` | tạo tháng | 403, 409, 400 |
| `PUT draft` | body `{ plan, updatedAt }`; tập `userId` và `weeks` phải khớp nháp hiện tại | 409 nếu `updatedAt` cũ ("Lịch vừa được sửa ở nơi khác, tải lại trang") |
| `POST regenerate`, `POST sync-people` | trả nháp mới | 403, 404 |
| `POST publish` | body `{ updatedAt }`; chép nháp sang bản công bố | 403, 404, 409 |
| `GET file?version=published\|draft` | file `.xlsx`, tên `Lich-lam-viec-T12.2026.xlsx` | 403 (nháp, không phải Trưởng phòng), 404 |

Mọi route gọi `requireUser()`, input kiểm bằng zod (`parseVi`).

## 10. Màn hình `/schedule`

- Mục "Lịch làm việc" trên thanh bên, mọi vai trò thấy.
- Đầu trang: chọn tháng (lùi/tiến), nhãn trạng thái, nút "Tải Excel".
- Bảng giống sheet 1 của file mẫu: cột STT, Team, Chức vụ, Họ tên, rồi từng tuần 5 ô; cột cuối "Số T7 làm", "Số buổi OFF chiều". Dòng cuối: quân số làm việc mỗi ô, số Quản lý có mặt mỗi ô. Ô cao điểm có dấu trên tiêu đề.
- Màu ô theo file mẫu: Làm việc, OFF CHIỀU, OFF.
- Trưởng phòng thấy thêm: chuyển "Bản công bố / Bản nháp"; ở bản nháp bấm ô T3–T6 để đặt OFF chiều tuần đó vào ngày ấy (bấm lại để bỏ), bấm ô T7 để đổi làm/nghỉ; khung cảnh báo (bấm một cảnh báo thì cuộn tới ô); nút "Lưu nháp", "Cập nhật nhân sự", "Tạo lại", "Công bố". Các nút ghi đều qua `ConfirmDialog`; hộp "Công bố" nêu số cảnh báo còn lại. Rời trang khi có sửa chưa lưu thì hỏi.
- Nhân viên, Quản lý: chỉ bản công bố; chưa công bố thì "Tháng này chưa có lịch".
- 375px: bảng cuộn ngang, cột Họ tên dính trái.

## 11. Xuất Excel

Mẫu `templates/lich-lam-viec.xlsx`: file mẫu T12 bỏ dữ liệu, giữ style, độ rộng cột, chiều cao dòng. Code dựng `sheetData`, `mergeCells`, `dimension` như `reconcile-sheet.ts`, nên đúng cho 4 hoặc 5 tuần. Công thức ghi kèm giá trị đã tính.

Sheet 1 "Lịch T12.2026": tiêu đề, dòng quy tắc (nêu kỳ cao điểm), tiêu đề tuần "TUẦN k (dd/mm - dd/mm)" kèm "[Cao điểm …]" nếu có, dòng người như mẫu (cột Team để trống ở dòng Trưởng phòng, dùng tên ngắn của team như trang `/team`), cột Y/Z/AA công thức như mẫu, dòng quân số và dòng số Quản lý (COUNTIF/IF như mẫu, tham chiếu đúng dòng Quản lý), chú thích 3 ký hiệu, "Người lập lịch / TP. Hỗ Trợ Khách Hàng".

Sheet 2 "Đối chiếu Team & Xoay tua": ba khối như mẫu, nhưng mọi số dùng công thức (file mẫu có chỗ ghi tay lệch). Cột "T7 Tk (dd/mm)" lấy ô T7 tuần cuối của bản nháp tháng trước; không có thì để trống. Cột "Xử lý cao điểm & xoay tua" liệt kê ngày cao điểm của tuần và số người bị đổi ngày OFF chiều; không có thì "—". (C)

Kết quả khác file mẫu T12 ở chỗ file mẫu sai luật (vd chiều 24/12 có 6 người OFF, chiều 16/12 không ai). Test so cấu trúc (ô, style, merge, công thức), không so từng ô với file mẫu.

## 12. Test

- `shared`: tạo lịch T12/2026 tháng đầu với 21 người như file mẫu: đúng 2 Quản lý T7 mỗi tuần, không ai lệch 40h, không OFF chiều ngày cao điểm khi còn ngày khác, mỗi chiều ≤ 2 Quản lý, mỗi team chênh lệch số OFF chiều giữa các ngày ≤ 1 (khi không có cao điểm). Tháng 1/2027 nối tiếp: T7 đảo, ngày OFF chiều +1, tuần 29/01 (cả T3–T6 cao điểm) có cảnh báo `peak`. Người mới, người bị khóa. Mỗi loại cảnh báo.
- `core`: policy (Trưởng phòng được, Quản lý và Nhân viên bị chặn từng hành động), tạo tháng không liền kề, 409 khi `updatedAt` cũ, nháp không lộ cho người không phải Trưởng phòng.
- `db`: repository với DB thật; RLS.
- `xlsx-report`: tháng 4 tuần và 5 tuần: merge, công thức, style đúng mẫu; mở lại được bằng `unzipSync`.
- `web`: màn hình theo vai trò, sửa ô cập nhật cảnh báo, hộp xác nhận.

## 13. Làm rõ sau builder check (quyết định của Claude)

- **Chia đều (test mục 12):** đo theo từng tuần, trong từng nhóm (team × Quản lý/Nhân viên) những người làm T7 tuần đó: chênh lệch số OFF chiều giữa các ngày ≤ 1 khi tuần không có cao điểm. Đây là test bắt buộc cho tháng đầu; tháng nối tiếp chỉ là mục tiêu (sửa tay có thể làm lệch).
- **"Số người bị đổi ngày" ở sheet 2:** khi xuất, tính lại ngày dự kiến bằng cùng thuật toán rồi so với `pm` thực tế; số này gồm cả sửa tay. Không thêm trường vào `SchedulePlan`.
- **Khóa lạc quan:** `POST regenerate`, `POST sync-people` cũng nhận `{ updatedAt }` và trả 409 như `PUT draft`. `updated_at` trả về client dạng chuỗi ISO giữ đủ micro giây, so sánh bằng chuỗi.
- **Thứ tự tháng:** tháng đầu tiên tạo được bất kỳ tháng nào. Sau đó chỉ tạo được tháng liền sau tháng đã có; tháng trước tháng đầu tiên không tạo được (Trưởng phòng nên chọn tháng đầu cẩn thận, hộp xác nhận nói rõ điều này). Công bố không phụ thuộc tháng khác.
- **Dựng mẫu:** `templates/lich-lam-viec.xlsx` dựng một lần bằng script tạm từ file mẫu T12 (bỏ giá trị, giữ style/cột/dòng), commit file kết quả; bố cục 3 khối sheet 2 đọc trực tiếp từ file mẫu khi lập plan.

## 14. Để người làm plan quyết

- Chia file, tên hàm, cấu trúc component.
- Cách vẽ bảng trên web (bảng HTML thường; không thêm thư viện lưới).
- Cách tính giá trị cache cho công thức Excel.
