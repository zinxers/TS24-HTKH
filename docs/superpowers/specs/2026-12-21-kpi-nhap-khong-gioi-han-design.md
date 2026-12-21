# Báo cáo KPI: nháp 1000 dòng, gửi theo lượt 300 dòng, xóa toàn bộ nháp

## Vì sao

Nháp ở `/kpi` có thể vượt 200 dòng (các lô TS24 Ảnh/Excel/Email/Đóng ticket cộng dòng qua `appendDraftRows` không kiểm giới hạn). Khi đó nút Gửi gửi cả nháp trong một request và server trả `Mỗi lần gửi tối đa 200 dòng`: người dùng không gửi được nếu không tự xóa bớt. Mục tiêu: người dùng nạp nháp thoải mái (tới 1000 dòng) và gửi hết bằng một lần bấm.

## Mục tiêu

- Nháp KPI tối đa **1000 dòng** khi nhập tay (Dán, Upload, `+ Thêm dòng`). Lô TS24 không bị chặn (xem dưới).
- Mỗi request `POST /api/v1/kpi-reports` tối đa **300 dòng** (body xấu nhất ≈ 300 × 1000 ký tự × 3 byte ≈ 0,9 MB, xa giới hạn 4,5 MB của Vercel). Giao diện tự chia lượt.
- File Excel Báo cáo KPI (`POST /api/v1/kpi-reports/excel`) tối đa **500 dòng** mỗi file.
- File Excel TS24 (Ticket, Email) tối đa **300 dòng** mỗi file (đổi từ 200).
- Nút **Xóa toàn bộ nháp** có cảnh báo.

## Ngoài phạm vi

- Không đổi DB, không đổi cách ghi (`insertMany` một câu `unnest … on conflict (row_id) do nothing`).
- Không đổi `TS24_LOOKUP_MAX` (200 MST mỗi lần). Chỉ lô Ảnh (`useTicketBatch`) chia nhóm 200 khi tìm khách. File Excel Ticket tra khách ở server một lần cho cả file (`Ts24TicketService.readExcel` gọi `lookup` một lần với tối đa 300 MST), xem "Rủi ro đã biết".

## Các cách đã cân nhắc

**Gửi nháp lớn**
1. **Đã chọn:** server giới hạn 300 dòng mỗi lần gửi; giao diện tự chia nháp thành lượt 300 dòng, gửi tuần tự sau một lần xác nhận. Server giữ chốt chặn đầu vào.
2. Server giữ 200, giao diện chia lượt 200: nhiều request hơn, không lợi gì.
3. Server không giới hạn, gửi một lần: mất chốt chặn, nháp lớn có thể vượt 4,5 MB của Vercel. Loại.

**Giới hạn nháp 1000 với lô TS24**
1. **Đã chọn:** chỉ chặn nhập tay (Dán, Upload, `+ Thêm dòng`). Lô TS24 luôn thêm dòng vì ticket đã tạo trên TS24, chặn sẽ mất dòng KPI; nháp có thể vượt 1000 một ít và vẫn gửi được nhờ chia lượt.
2. Chặn lô TS24 trước khi chạy nếu nháp + lô > 1000: sửa thêm 4 màn, màn Đóng ticket chỉ ước lượng được số dòng. Không chọn.

## Thiết kế

**Hằng số (`packages/shared/src/kpi.ts`)**
- `MAX_ROWS_PER_SUBMIT = 300` (đổi từ 200): `kpiSubmitSchema` dùng, câu lỗi tự đổi thành `Mỗi lần gửi tối đa 300 dòng`.
- `KPI_EXCEL_MAX_ROWS = 500` (mới): `kpiReadExcel` (`packages/core/src/modules/kpi/kpi-excel.ts`) dùng thay `MAX_ROWS_PER_SUBMIT`, câu lỗi `Tối đa 500 dòng mỗi file`.
- `KPI_DRAFT_MAX_ROWS = 1000` (mới): giới hạn nháp khi nhập tay.

**Hằng số TS24 (`packages/shared/src/ts24/sheet.ts`)**
- `TS24_SHEET_MAX_ROWS = 300` (đổi từ 200); câu lỗi `Tối đa 300 dòng mỗi file` lấy từ hằng số (hiện đang viết cứng 200 ở hai chỗ). Sửa mô tả trang `Ts24TicketScreen` và `Ts24EmailScreen` ("tối đa 300 dòng"), test và `docs/specs/ts24.md`.

**Gửi theo lượt (`KpiEntryScreen.send`)**
- Một `ConfirmDialog` như hiện nay: `Gửi {n} dòng?`; nháp > 300 dòng thì thêm câu `Gửi thành {k} lượt, mỗi lượt tối đa 300 dòng.`
- Sau khi xác nhận: chia ảnh chụp nháp thành lượt 300 dòng, gọi `apiClient.kpi.submit` tuần tự; sau mỗi lượt gọi `draft.applyResults` và cộng vào "Vừa gửi", để lượt đã ghi rời nháp ngay.
- Một lượt lỗi (mạng, 5xx, 401…): dừng, không gửi lượt sau. Lượt trước đã ghi nhận; dòng còn lại ở nháp. Báo `Đã gửi {x}/{n} dòng. {lỗi}. Bấm Gửi để gửi tiếp.` 401 vẫn đưa về đăng nhập như hiện nay. Gửi lại an toàn vì `row_id` đã ghi bị bỏ qua.
- Đang gửi: nút hiện tiến độ (`Đang gửi lượt {i}/{k}`) qua `BusyLabel`.

**Giới hạn nháp 1000 (chỉ nhập tay)**
- `KpiImport`: đổi kiểm sang `KPI_DRAFT_MAX_ROWS`: Cộng dồn mà `count + rows > 1000`, hoặc một lần nạp `rows > 1000` → `Bản nháp tối đa 1000 dòng`, không thêm gì. Thay mới chỉ kiểm `rows > 1000`.
- `+ Thêm dòng`: `disabled={n >= KPI_DRAFT_MAX_ROWS}`.
- `appendDraftRows` / `addRows` (lô TS24) không kiểm giới hạn, giữ như hiện nay.
- Dòng gợi ý: `Nháp tối đa 1000 dòng · gửi tự chia lượt 300 dòng · thêm dòng không hỏi xác nhận`.

**Xóa toàn bộ nháp**
- Nút phụ `Xóa toàn bộ nháp` ở chân bảng (`entry-foot`), cạnh `+ Thêm dòng`; tắt khi nháp trống hoặc đang gửi.
- Bấm → `ConfirmDialog` `danger`: tiêu đề `Xóa {n} dòng nháp?`, nội dung `Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.`, nút đỏ `Xóa nháp`.
- Thực hiện: `useKpiDraft` thêm `clearRows()` (đặt `[]`, effect lưu localStorage như mọi thay đổi khác).

```
┌ Ticket │ Kênh │ Phân loại │ Nội dung │ ✕ ┐
│ …                                        │
└──────────────────────────────────────────┘
[+ Thêm dòng] [Xóa toàn bộ nháp]   Nháp tối đa 1000 dòng · …   [Gửi 650 dòng]
```

**Spec và tài liệu:** sửa `docs/specs/kpi.md` (dòng 41, 60, 155, 156) và `docs/specs/ts24.md` (dòng 132) theo các giới hạn mới.

## Rủi ro đã biết

- Nháp 1000 dòng: bảng nhập (4 ô mỗi dòng) có thể hơi chậm; nháp 1000 × 1000 ký tự ≈ 2 MB trong localStorage (~5 MB), vừa. localStorage đầy thì nháp chỉ còn trong phiên (hành vi hiện có của `useKpiDraft`).
- File Email TS24 300 dòng: `readEmailExcel` tìm khách cho cả file trong một request, chạy lâu hơn trước 1,5 lần.
- File Excel Ticket 300 dòng: tra khách ở server một lần; MST không khớp `vat` phải tìm theo tên (`ts24FindPartners`, từng nhóm `TS24_PARALLEL` = 4 lệnh), xấu nhất khoảng 75 lượt Odoo nối tiếp, có thể chạy lâu và gần giới hạn `maxDuration` 60 giây của route. Cần chạy thử thật file khoảng 300 MST trên TS24 trước khi phát hành.

## Để người làm quyết định

Tên hàm chia lượt, cách tách file nếu `KpiEntryScreen.tsx` vượt ~200 dòng, cấu trúc test.

## Kiểm tra

- Test: schema 300/301 dòng; Excel KPI 500/501 dòng; Excel TS24 Ticket và Email 300/301 dòng; gửi 650 dòng → 3 lượt (300/300/50), lượt 2 lỗi → dừng, lượt 1 đã rời nháp, câu báo đúng; Cộng dồn 999 + 2 → `Bản nháp tối đa 1000 dòng`, không thêm; `+ Thêm dòng` tắt ở 1000; `appendDraftRows` vẫn thêm khi nháp đã 1000; Xóa toàn bộ nháp hỏi xác nhận, Hủy giữ nguyên, Xóa làm nháp trống và localStorage rỗng.
- Ảnh chụp `/kpi` desktop, 375px và app Tauri; người dùng duyệt.
