# Kế hoạch lịch làm việc năm trình CEO

Ngày: 2026-12-04 · Trạng thái: chờ duyệt · Mẫu gốc: `D:\Downloads\AI\TEMPLATES\TS24-HTKH\Lich\Ke_hoach_HTKH_2027_CEO_bo_tri_nhan_su.xlsx`

## 1. Mục đích

Mỗi năm Trưởng phòng HTKH trình CEO bảng "Đăng ký lịch làm việc năm" để xin duyệt nguyên tắc trực sáng thứ Bảy và phương án nghỉ bù linh hoạt ở các tuần cao điểm, lễ. Hiện bảng làm tay. Hệ thống đã có đủ luật (kỳ cao điểm `peakLabel`, bảng `holiday`, luật OFF chiều chốt 2026-12-04) để điền sẵn bảng, nên Trưởng phòng chỉ cần tải file, chỉnh câu chữ trong Excel nếu muốn, rồi in ký.

**Mục tiêu**
- Trưởng phòng bấm nút ở trang Lịch làm việc, chọn năm, tải về file `.xlsx` đúng bố cục mẫu, đã điền mục II từ luật hiện hành.
- Nội dung bảng khớp với luật OFF chiều mà lịch tháng đang dùng (cùng một nguồn code).

**Không làm**
- Không lưu bảng kế hoạch vào DB, không có màn hình sửa từng ô, không có quy trình duyệt trong app (người dùng chọn phương án C: sửa trong Excel).
- Không đổi luật cao điểm, luật OFF chiều, hay lịch tháng.
- Không ghi `audit_log` (chỉ đọc, giống tải Excel lịch tháng).

**Thất bại dù chạy được**
- Bảng ghi ngày nghỉ bù khác với ngày thuật toán lịch tháng sẽ xếp.
- Người không phải Trưởng phòng tải được file.

## 2. Phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| **Dựng sheet bằng code ở server từ style của mẫu (chọn)** | Cùng cách file lịch tháng (`SheetBuilder`); số dòng thay đổi theo năm | Phải ánh xạ style index của mẫu |
| Điền thẳng vào mẫu bằng sửa XML ô (như WR/MR) | Ít code dựng | Mẫu có đúng 12 dòng; năm 2027 cần ~20 dòng, phải chèn dời dòng, dễ vỡ |
| Tạo file ở trình duyệt | Không cần route | Luật nghiệp vụ nằm ở giao diện, trái kiến trúc |

Về nội dung (ai quyết định câu chữ), người dùng chọn **C**: máy điền sẵn, Trưởng phòng sửa trong Excel. Loại bỏ A (không sửa được) và B (cần bảng DB và màn hình sửa, quá nặng cho văn bản mỗi năm một lần).

## 3. Quy tắc dựng nội dung

**Phạm vi năm.** Tháng 1–12 của năm `Y`, mỗi tháng gồm các tuần `scheduleWeeks('Y-MM')` (tuần thuộc tháng có thứ Sáu nằm trong tháng). Ngày lễ đọc từ bảng `holiday` khoảng thứ Hai tuần đầu tháng 1 tới thứ Bảy tuần cuối tháng 12.

**Tuần đặc biệt** = thứ Sáu là cao điểm hoặc ngày lễ: dùng đúng `isSpecial` của `pm-assign.ts`. Ngày nghỉ bù được xếp = `allowedDays` của `pm-assign.ts` (T3–T5 không lễ, không cao điểm; hết thì chấp nhận cao điểm; T3–T5 đều lễ thì rỗng). Hai hàm này được export khỏi `pm-assign.ts` để hàm kế hoạch năm dùng lại, không viết lại luật.

**Dòng mục II.** Mỗi tuần đặc biệt một dòng, theo thứ tự ngày. Tháng không có tuần đặc biệt có một dòng "quy định chung". Cột A lặp số tháng `01`…`12` ở mọi dòng của tháng đó (như mẫu, không gộp ô).

| Cột | Tuần đặc biệt | Tháng không có tuần đặc biệt |
|---|---|---|
| A Tháng | `02` | `09` |
| B Thời gian cao điểm | `Tuần {i}: {khoảng} ({lý do})` | `Không có` |
| C Phương án nghỉ bù | xem dưới | `Chiều thứ Sáu liền trước ngày trực thứ Bảy.` |
| D Bố trí nhân sự | T6 cao điểm: `Đủ nhân sự ngày cao điểm; 50% trực sáng thứ Bảy.` · T6 chỉ là lễ: `50% trực sáng thứ Bảy.` | `50% nhân sự trực sáng thứ Bảy.` |
| E Bố trí lãnh đạo phòng | `TP/PP nghỉ bù không trùng nhau; ít nhất 02 Quản lý/buổi.` | `TP/PP luân phiên; ít nhất 02 Quản lý/buổi.` |
| F Ghi chú | `Đề xuất điều chỉnh.` (thêm ` T7 {dd/mm} trùng lễ.` nếu T7 tuần đó là lễ) | `Theo quy định chung.` |

- `{i}`: thứ tự tuần trong tháng (1-based theo `scheduleWeeks`).
- `{khoảng}`: chuỗi ngày liền nhau trong T3–T6 kết thúc ở T6 mà đều là cao điểm hoặc lễ. Một ngày: `19/02/2027`; nhiều ngày cùng tháng: `25–26/02/2027`; khác tháng: `30/03–02/04/2027`.
- `{lý do}`: T6 là lễ thì `Nghỉ lễ: {tên lễ}`; không thì `peakLabel(T6)`. Ví dụ `Tuần 3: 19/02/2027 (Cao điểm thuế)`.
- Cột C:
  - Có ngày: `Nghỉ luân phiên chiều {ngày} (04 giờ/người).` Ngày cùng tháng: `16, 17 hoặc 18/02`; một ngày: `16/02`; khác tháng: `30/03 hoặc 01/04`.
  - Ngày được xếp là cao điểm (nhánh "hết thì chấp nhận cao điểm"): thêm ` Ngày nghỉ bù trùng cao điểm, bố trí đủ người.`
  - Rỗng (T3–T5 đều lễ): `Nghỉ lễ, không nghỉ bù chiều.`

Ví dụ năm 2027 theo luật hiện tại (chưa tính lễ): thứ Sáu đặc biệt ở mọi tháng trừ tháng 9 (T1: 29; T2: 19, 26; T3: 19, 26; T4: 30; T5: 21, 28; T6: 25; T7: 30; T8: 20, 27; T10: 29; T11: 19, 26; T12: 31) → 16 dòng + 1 dòng tháng 9 = 17 dòng.

**T6 vừa lễ vừa cao điểm:** lễ thắng ở cả cột B (`Nghỉ lễ: {tên}`) và cột D (biến thể "chỉ là lễ"), vì T6 đó không ai làm.

**Khoảng ngày lễ dùng chung.** Hàm thuần `yearPlanRange(year)` trong `shared` trả `{ from: thứ Hai tuần đầu tháng 1, to: thứ Bảy tuần cuối tháng 12 }`. Service dùng nó để đọc ngày lễ, hộp thoại web dùng nó để đếm ngày lễ, nên cảnh báo luôn khớp với file (khoảng ≤ 371 ngày, trong giới hạn `MAX_RANGE_DAYS` của `GET /holidays`).

**Các mục khác của sheet** giữ câu chữ mẫu, thay năm:
- A1 `ĐĂNG KÝ LỊCH LÀM VIỆC NĂM {Y} – P. HTKH`; A7 `II. KẾ HOẠCH ĐĂNG KÝ 12 THÁNG NĂM {Y}`; tên sheet `Kế hoạch Lịch làm việc {Y}`.
- Mục I (A2–A5), mục III (tiêu đề và đoạn trình), dòng ký `CEO phê duyệt` · `Phòng Nhân sự` · `Trưởng phòng HTKH`: giữ nguyên chữ, dời xuống theo số dòng mục II (khoảng cách giữa các khối giữ như mẫu).
- Dòng lưu ý sau bảng (mẫu là A22) đổi thành: `Lưu ý: Ngày lễ lấy theo danh sách ngày lễ đã nhập trong hệ thống; cần xác nhận trước khi trình. Các tuần không liệt kê áp dụng quy định chung.`

**File.** Tên `Ke-hoach-lich-lam-viec-{Y}.xlsx` (ASCII). Style, độ rộng cột, ô gộp lấy theo mẫu.

## 4. Kiến trúc

| Lớp | Thay đổi |
|---|---|
| `templates/ke-hoach-nam.xlsx` | File mới, chép từ mẫu gốc `D:\Downloads\AI\TEMPLATES\TS24-HTKH\Lich\Ke_hoach_HTKH_2027_CEO_bo_tri_nhan_su.xlsx` (1 sheet A1:F30; cột A=8, B=25, C–E=34, F=22; gộp A1:F1…A5:F5, A7:F7, A22:F22, A24:F24, A25:F25; dòng ký 27 ở B, D, E) (bỏ `x15ac:absPath` chứa đường dẫn máy). Thêm vào `outputFileTracingIncludes` của route mới và `templates.test.ts`. |
| `packages/shared/src/schedule/year-plan.ts` | Hàm thuần `yearPlanRows(year, holidays: Holiday[]): YearPlanRow[]` (mỗi dòng 6 chuỗi A–F). Dùng `isSpecial`, `allowedDays` (export khỏi file `pm-assign.ts`, không qua `index.ts`; đổi `Holiday[]` sang `Set` ngày), `peakLabel`, `scheduleWeeks`. `index.ts` export `yearPlanRows`, `yearPlanRange`, `YearPlanRow`, `yearSchema`. Schema zod `yearSchema` (số nguyên 2026–2100). |
| `packages/xlsx-report/src/year-plan-sheet.ts` | Dựng sheet bằng `SheetBuilder` từ style của mẫu; export hàm dựng workbook và `yearPlanFileName(year)`. |
| `packages/core/src/modules/schedule/schedule.service.ts` | `yearPlanFile(actor, year)`: `SchedulePolicy.assert(actor, 'schedule.edit')` → đọc ngày lễ cả năm từ `HolidayStore` → `yearPlanRows` → dựng workbook. Không thêm quyền mới: `schedule.edit` = chỉ Trưởng phòng. |
| `apps/web/src/app/api/v1/schedules/year-plan/[year]/route.ts` | `GET`: `requireUser()` → `parseVi(yearSchema)` → service → trả file như route `[month]/file` (cùng header). Segment tĩnh `year-plan` không đụng `[month]` (giống `my-week`). |
| `apps/web/src/lib/api-client.ts` | `schedule.yearPlanFile(year)` (giống `schedule.file`). |
| `apps/web/src/features/schedule/` | Nút `Kế hoạch năm` trên thanh công cụ, chỉ hiện khi `isHead`. Bấm mở hộp thoại: chọn năm (năm nay hoặc năm sau theo `Asia/Ho_Chi_Minh`, mặc định năm sau), hiện số ngày lễ đã nhập trong năm đó (`apiClient.holidays.list`); 0 ngày thì cảnh báo `Năm {Y} chưa có ngày lễ nào; bảng sẽ không có tuần nghỉ lễ.` nhưng vẫn cho tải. Nút `Tải Excel` → `saveBlob`. Chỉ tải file nên không qua `ConfirmDialog`. Bố cục 375px: nút vào action sheet như các nút khác của trang. |
| Docs | `docs/specs/lich-lam-viec.md` thêm mục "Kế hoạch năm" (link spec này); `docs/architecture.md` cập nhật module `schedule`. Không cần ADR (không thêm package, không đổi luật phụ thuộc). |

Không migration, không đổi RLS, không đổi phân quyền.

## 5. Kiểm thử

- `shared`: `yearPlanRows(2027, [])` ra đúng 17 dòng, tháng 9 là dòng quy định chung; định dạng `{khoảng}` (một ngày, nhiều ngày, qua tháng); T6 là lễ; T3–T5 đều lễ; nhánh nghỉ bù trùng cao điểm (tuần tháng 3 Quyết toán thuế); T7 trùng lễ; ngày nghỉ bù trùng `allowedDays`.
- `xlsx-report`: tiêu đề có năm, dòng ký nằm sau bảng đúng khoảng cách, số dòng II bằng số dòng đầu vào, tên sheet, tên file.
- `core`: Trưởng phòng tải được; Quản lý, Nhân viên bị `ForbiddenError`; ngày lễ cả năm được truyền vào.
- Route: 401 chưa đăng nhập, 403 không phải Trưởng phòng, 400 năm sai, 200 có header file.
- Web: nút chỉ hiện với Trưởng phòng; cảnh báo khi 0 ngày lễ.
- Giao diện: chụp web desktop, 375px; mở file trong Excel xem bố cục giống mẫu.

## 6. Quyết định của Claude (người dùng kiểm khi đọc)

1. Mỗi tuần đặc biệt một dòng; tháng không có tuần đặc biệt một dòng "quy định chung".
2. Câu chữ các cột theo bảng mục 3 (lấy từ dòng ví dụ của mẫu).
3. Mục I, III, dòng ký giữ nguyên chữ mẫu; dòng lưu ý sau bảng đổi như mục 3.
4. Chọn năm: năm nay hoặc năm sau, mặc định năm sau.
5. Năm chưa nhập ngày lễ: cảnh báo nhưng vẫn cho tải.
6. Quyền dùng lại `schedule.edit`, không thêm action mới.
7. T6 vừa lễ vừa cao điểm: tính là lễ.
8. Hộp thoại đếm ngày lễ theo cùng khoảng với file (`yearPlanRange`).

## 7. Để lại cho người làm

- Ánh xạ style index cụ thể từ `styles.xml` của mẫu; chiều cao dòng.
- Tên type/hàm cụ thể, vị trí export trong `shared`.
- Bố cục hộp thoại chọn năm (theo hộp thoại sẵn có của trang Lịch).
