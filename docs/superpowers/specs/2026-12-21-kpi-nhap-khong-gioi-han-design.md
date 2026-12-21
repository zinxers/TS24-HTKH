# Báo cáo KPI: nháp không giới hạn, gửi theo lượt 300 dòng, xóa toàn bộ nháp

## Vì sao

Nháp ở `/kpi` có thể vượt 200 dòng (các lô TS24 Ảnh/Excel/Email/Đóng ticket cộng dòng qua `appendDraftRows` không kiểm giới hạn). Khi đó nút Gửi gửi cả nháp trong một request và server trả `Mỗi lần gửi tối đa 200 dòng`: người dùng không gửi được nếu không tự xóa bớt. Mục tiêu: người dùng nạp nháp thoải mái và gửi hết bằng một lần bấm.

## Mục tiêu

- Nháp KPI không giới hạn số dòng (Dán, Upload, `+ Thêm dòng`, lô TS24).
- Mỗi request `POST /api/v1/kpi-reports` tối đa **300 dòng** (body xấu nhất ≈ 300 × 1000 ký tự × 3 byte ≈ 0,9 MB, xa giới hạn 4,5 MB của Vercel).
- File Excel Báo cáo KPI (`POST /api/v1/kpi-reports/excel`) tối đa **500 dòng** mỗi file.
- Nút **Xóa toàn bộ nháp** có cảnh báo.

## Ngoài phạm vi

- File Excel TS24 (Ticket, Email) giữ 200 dòng (mỗi dòng một lệnh TS24).
- Không đổi DB, không đổi cách ghi (`insertMany` một câu `unnest … on conflict (row_id) do nothing`).

## Các cách đã cân nhắc

1. **Đã chọn:** server giới hạn 300 dòng mỗi lần gửi; giao diện tự chia nháp thành lượt 300 dòng, gửi tuần tự sau một lần xác nhận. Server giữ chốt chặn đầu vào.
2. Server giữ 200, giao diện chia lượt 200: nhiều request hơn, không lợi gì.
3. Server không giới hạn, gửi một lần: mất chốt chặn, nháp lớn có thể vượt 4,5 MB của Vercel. Loại.

## Thiết kế

**Hằng số (`packages/shared/src/kpi.ts`)**
- `MAX_ROWS_PER_SUBMIT = 300` (đổi từ 200): `kpiSubmitSchema` dùng, câu lỗi tự đổi thành `Mỗi lần gửi tối đa 300 dòng`.
- `KPI_EXCEL_MAX_ROWS = 500` (mới): `kpiReadExcel` (`packages/core/src/modules/kpi/kpi-excel.ts`) dùng thay `MAX_ROWS_PER_SUBMIT`, câu lỗi `Tối đa 500 dòng mỗi file`.

**Gửi theo lượt (`KpiEntryScreen.send`)**
- Một `ConfirmDialog` như hiện nay: `Gửi {n} dòng?`; nháp > 300 dòng thì thêm câu `Gửi thành {k} lượt, mỗi lượt tối đa 300 dòng.`
- Sau khi xác nhận: chia ảnh chụp nháp thành lượt 300 dòng, gọi `apiClient.kpi.submit` tuần tự; sau mỗi lượt gọi `draft.applyResults` và cộng vào "Vừa gửi", để lượt đã ghi rời nháp ngay.
- Một lượt lỗi (mạng, 5xx, 401…): dừng, không gửi lượt sau. Lượt trước đã ghi nhận; dòng còn lại ở nháp. Báo `Đã gửi {x}/{n} dòng. {lỗi}. Bấm Gửi để gửi tiếp.` 401 vẫn đưa về đăng nhập như hiện nay. Gửi lại an toàn vì `row_id` đã ghi bị bỏ qua.
- Đang gửi: nút hiện tiến độ (`Đang gửi lượt {i}/{k}`) qua `BusyLabel`.

**Bỏ giới hạn nháp**
- `KpiImport`: bỏ kiểm `count + rows > MAX` và `rows > MAX` cùng câu `Bản nháp tối đa 200 dòng`. Giới hạn file Excel do server kiểm (500).
- `+ Thêm dòng`: bỏ `disabled={n >= MAX_ROWS_PER_SUBMIT}`.
- Dòng gợi ý: `Nháp không giới hạn · gửi tự chia lượt 300 dòng · thêm dòng không hỏi xác nhận`.

**Xóa toàn bộ nháp**
- Nút phụ `Xóa toàn bộ nháp` ở chân bảng (`entry-foot`), cạnh `+ Thêm dòng`; tắt khi nháp trống hoặc đang gửi.
- Bấm → `ConfirmDialog` `danger`: tiêu đề `Xóa {n} dòng nháp?`, nội dung `Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.`, nút đỏ `Xóa nháp`.
- Thực hiện: `useKpiDraft` thêm `clearRows()` (đặt `[]`, effect lưu localStorage như mọi thay đổi khác).

```
┌ Ticket │ Kênh │ Phân loại │ Nội dung │ ✕ ┐
│ …                                        │
└──────────────────────────────────────────┘
[+ Thêm dòng] [Xóa toàn bộ nháp]   Nháp không giới hạn · …   [Gửi 650 dòng]
```

**Spec và tài liệu:** sửa `docs/specs/kpi.md` (dòng 41, 60, 155, 156) theo các giới hạn mới.

## Rủi ro đã biết

- Nháp vài nghìn dòng: bảng nhập (4 ô mỗi dòng) có thể chậm; localStorage (~5 MB) có thể đầy, khi đó nháp chỉ còn trong phiên (hành vi hiện có của `useKpiDraft`). Chấp nhận theo quyết định "nháp không giới hạn".

## Để người làm quyết định

Tên hàm chia lượt, cách tách file nếu `KpiEntryScreen.tsx` vượt ~200 dòng, cấu trúc test.

## Kiểm tra

- Test: schema 300/301 dòng; Excel 500/501 dòng; gửi 650 dòng → 3 lượt (300/300/50), lượt 2 lỗi → dừng, lượt 1 đã rời nháp, câu báo đúng; dán làm nháp > 300 dòng không bị chặn; `+ Thêm dòng` không tắt ở 300; Xóa toàn bộ nháp hỏi xác nhận, Hủy giữ nguyên, Xóa làm nháp trống và localStorage rỗng.
- Ảnh chụp `/kpi` desktop, 375px và app Tauri; người dùng duyệt.
