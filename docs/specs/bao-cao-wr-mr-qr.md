# Báo cáo WR / MR / QR / YR

Nguồn quy tắc: `HTKH-KPI/app/src/Pure.js` dòng 939-1180 (`REPORT_FORMS_`, `reportCells`, `reportPreview`) và `HTKH-KPI/app/src/Weekly.js` (hệ thống cũ, chỉ tham khảo).
Chuyển sang `@ts24-htkh/shared` (`report.ts`), `@ts24-htkh/xlsx-report`, `packages/core/src/modules/reports/`. Thiết kế: `docs/superpowers/specs/2026-11-23-moc-6a-bao-cao-wr-mr-qr-design.md`; báo cáo năm: `docs/superpowers/specs/2026-12-25-bao-cao-nam-yr-design.md`.
Đối soát KPI (6b) xem `docs/specs/doi-soat.md`. Ngoài Mốc 6a: lịch làm việc, gửi email, lưu file qua Tauri.

## Quy tắc

- **Kỳ:** `start` phải là `start` của một kỳ trong `reportPeriods(type, today)`, khác thì 400 "Kỳ báo cáo không hợp lệ". Xuất được cả kỳ đang chạy; giao diện mặc định chọn kỳ gần nhất đã kết thúc.
- **Số liệu:** lấy từ KPI đã snapshot theo team tại lúc gửi. `tổng đài` = nhóm `PI / PO`, `chat` = nhóm `Chat`, `email` = nhóm `Email`; Teamviewer, Trường hợp khó, Chăm sóc KH chỉ vào `total`. Dòng không có team không vào báo cáo.
- **Cột team:** C, D, E theo `team.sort_order` 1, 2, 3. Không có đúng 3 team là lỗi cấu hình (500), không xuất file lệch cột.
- **Ô chung:** `A6` = nhãn kỳ; `B5` = `Ngày gửi: dd/mm/yyyy` (ngày xuất, giờ Việt Nam); ô ký (WR `D60`, MR/QR `D55`, YR `D45`) = `TP.` hoặc `PP.` + ` Hỗ Trợ Khách Hàng` theo vai trò người xuất.
- **WR:** mỗi team ghi dòng 27 tổng đài, 28 chat, 29 email, 30 hoàn thành (= 27+28+29), 33 lỗi, 34 cấu hình, 35 hỗ trợ. `B10` = max(tổng tiếp nhận, tổng phân loại).
- **MR:** `B9` = `B23` = tổng; `C23` = mũi tên so với tháng trước cùng phạm vi (`null` khi kỳ đang chạy); xóa trống `C24`-`C28`.
- **QR:** `B9` = tổng; dòng 34 mỗi team = làm tròn(total / people, 1 chữ số) khi people > 0.
- **YR:** số liệu như WR, không có ô tổng (xem mục Báo cáo năm).
- **Mẫu MR:** khác bản gốc ở ô Backlog `B15`: dùng kiểu của `B13` để chữ xuống dòng (2026-12-26).
- **Chiều cao dòng:** tự giãn theo độ dài chữ, 15,75 pt mỗi dòng + 3 pt, tối đa 409 pt.
- **Xem trước và file** cùng tính từ một tập ô, nên luôn khớp.

## Báo cáo năm (YR)

- Kỳ: năm N = 16/12 năm N-1 → hết 15/12 năm N, tối đa 6 năm, bắt đầu từ năm 2026. Số liệu cộng trực tiếp từ KPI mỗi lần mở, không chốt vào bảng riêng.
- Năm 2026 chỉ có số liệu từ 16/11/2026 (`KPI_DATA_FROM`); màn hình ghi chú và người dùng bổ sung tay trong file Excel.
- "Tổng ticket" trên màn hình = max(tổng tiếp nhận, tổng phân loại) như WR; file không ghi vì mẫu không có ô tổng.
- Không có chữ Cả phòng: Trưởng phòng thấy 3 tab team. Chữ gồm dòng 26-28 theo cột team, `C33`-`C35` đánh giá và đề xuất, `C39`-`C41` kế hoạch năm tới.

| Dòng | Số liệu mỗi team |
|---|---|
| 12, 13, 14 | tổng đài, chat, email |
| 15, 16, 17 | lỗi, cấu hình, hỗ trợ |
| 18 | hoàn thành (= 12+13+14) |
| 19, 20 | đang xử lý, tồn đọng: để trống |

## Quyền

| Việc | Trưởng phòng | Quản lý | Nhân viên |
|---|---|---|---|
| Xem trước, tải file | Cả phòng (3 cột team) | Chỉ team mình (1 cột) | 403 |
| Xem, sửa chữ phạm vi Cả phòng | Có | Không | Không |
| Xem, sửa chữ phạm vi một team | Mọi team | Team mình | Không |

Hàm thuần `canReport(actor, action, scope)` trong `packages/core/src/policies/permissions.ts` (`report.view`, `report.note.edit`; `scope` là `'dept'` hoặc `teamId`). Thứ tự kiểm: Nhân viên 403, team không tồn tại 400, ngoài phạm vi 403. Quản lý không có `teamId` coi như không có phạm vi, 403.

## Nội dung chữ (`report_note`)

- Lưu **theo kỳ**: mỗi (loại, `period_start`, phạm vi) một dòng. Hệ thống cũ chỉ giữ một bản mới nhất.
- `team_id` null = Cả phòng. Cột `fields jsonb`: khóa trường (`REPORT_FIELDS`) → chữ. Ô rỗng bị bỏ; chữ rỗng thì giữ ô như mẫu.
- Mỗi ô tối đa `MAX_NOTE_TEXT = 2000` ký tự ("Mỗi ô tối đa 2.000 ký tự"); khóa lạ là 400 "Nội dung không hợp lệ". Chuẩn hóa NFC, `\r\n` thành `\n`, trim.
- Kỳ đã qua vẫn sửa được.
- **Nạp chữ kỳ trước:** chỉ kỳ đang chạy, kỳ vừa kết thúc (kỳ màn hình mở mặc định), và phạm vi chưa lưu lần nào; kỳ cũ hơn để trống. Màn hình điền sẵn mọi ô từ kỳ gần nhất có chữ đứng trước kỳ đang xem (cùng loại, cùng phạm vi, trong danh sách kỳ của màn hình) và ghi "Đang dùng chữ của {nhãn kỳ}. Kiểm tra rồi bấm Lưu."; chỉ nút Lưu mới ghi, file chỉ dùng chữ đã lưu. Lưu trống vẫn tạo dòng, lần sau không nạp lại. Thiết kế: `docs/superpowers/specs/2026-12-31-nap-chu-ky-truoc-design.md`.
- **Khóa lạc quan:** mỗi lần lưu `version` tăng 1. Client gửi `expectedVersion` (`null` nếu chưa có dòng); lệch thì 409 "Nội dung vừa được người khác sửa, vui lòng tải lại". Đã có dòng mà không có thay đổi thì không ghi.
- Ghi audit `report.note.save`, không chứa nội dung chữ. Bảng bật RLS, không có quyền delete.
- Trường tóm tắt lấy từ Cả phòng ở file Trưởng phòng, từ team mình ở file Quản lý. Trường team ghi vào cột team; trường `stacked` ghi `C{row + i}`.

## Thống kê Cả phòng

Nút **Thống kê** ở mục I của tab Cả phòng (chỉ Trưởng phòng; WR, MR, QR; YR không có) điền mục I từ chữ **đã lưu** của 3 team. Bấm thì hỏi xác nhận, tải lại bản mới nhất rồi điền vào bảng; chỉ nút Lưu mới ghi. Chữ nạp sẵn từ kỳ trước mà team chưa lưu coi như trống. Tính bằng hàm thuần `deptStats` trong `packages/shared/src/report-stats.ts`. Thiết kế: `docs/superpowers/specs/2026-12-26-thong-ke-ca-phong-design.md`.

| Loại | Trung bình cộng | Ghép theo team |
|---|---|---|
| WR | `sla`, `mttr` | `backlog`, `vanDe`, `ceo` |
| MR | `mrSla`, `mrMttr` | `mrBacklog`, `mrXuHuong` |
| QR | `qrSla`, `qrMttr`, `qrRepeat` | `qrXuHuong` |

- **Kết quả trung bình:** tối đa 2 chữ số lẻ, dấu `.`: `98.67%`, `0.21h`.
- **Đọc số:** nhận dấu thập phân `.` và `,`; cả ô phải đúng dạng.
  - Phần trăm: `98%`, `99`. Không đọc được khi trên 100, hoặc thiếu `%` mà lớn hơn 0 và không quá 1 (`0.98`).
  - Giờ: `0.2h`, `0,2 giờ`, `0.2` là giờ; `12 phút`, `90p` đổi ra giờ; `1h30` = 1,5 giờ. `2 ngày`, `<0.2h` không đọc được.
- **Team trống hoặc không đọc được số:** tính trên các team còn lại và báo tên ô, tên team; không coi là 0.
- **Ghép:** theo thứ tự team, tên team đứng trước, bỏ team trống. Ô dài: tên team một dòng, nội dung ở dòng sau. Backlog nối bằng `; ` vì là ô một dòng.
- **Cả 3 team trống hoặc không đọc được:** giữ nguyên ô của Cả phòng.
- **Quá 2.000 ký tự:** không tự cắt; Trưởng phòng rút gọn rồi mới lưu được.

## Tên file và API

- Tên file: `WR-TEC-yyMMdd.xlsx` (ngày xuất, giờ Việt Nam; tiền tố theo loại: `WR`, `MR`, `QR`, `YR`). Mẫu gốc nằm ở `templates/report-{WR,MR,QR,YR}.xlsx`.
- `GET /api/v1/reports/{type}?start=` xem trước và chữ; `PUT /api/v1/reports/{type}/notes` lưu chữ; `GET /api/v1/reports/{type}/file?start=` tải file. Nhân viên nhận 403.

## Vị trí ô trong code

`REPORT_LAYOUT`, `WR_ROWS`, `YR_ROWS`, `LINE_ROWS`, `MR_TREND`, `QR_PER_PERSON_ROW` trong `packages/xlsx-report/src/layout.ts`; tính ô trong `packages/core/src/modules/reports/report-cells.ts`.
