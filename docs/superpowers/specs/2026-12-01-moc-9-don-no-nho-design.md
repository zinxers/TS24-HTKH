# Mốc 9: dọn nợ nhỏ (6b, 8d)

Trạng thái: người dùng đã duyệt ngày 2026-12-01 (gồm việc 4 giữ nguyên).

Mockup: `2026-12-01-moc-9-don-no-nho-mockup.html`.

## 1. Phạm vi

Một nhánh `fix/moc-9-don-no-nho`, một PR. Không migration, không đổi API, phân quyền hay dependency.

Không làm: cộng dồn đối soát bằng SQL; hai mục nhỏ 7b; Tauri.

## 2. Các việc

| # | Hiện tại | Sau khi sửa |
|---|---|---|
| 1 | `api-client.ts` ném `URIError` khi `filename*` hỏng | Lùi về `filename="..."`, rồi `doi-soat.xlsx`; vẫn tải được file |
| 2 | `ReconcilePanel.download` xong sau khi rời tab vẫn lưu file, đổi trạng thái; lỗi 401 vẫn gọi `onUnauthorized` | Sau unmount: không lưu file, không đổi trạng thái. Riêng 401 vẫn gọi `onUnauthorized` |
| 3 | Test lỏng | Xem mục 3 |
| 4 | 375px: tên dài xuống 2 dòng ở cột tên 150px | **Giữ nguyên**: mẫu 6b đã duyệt cố ý cho xuống dòng (`white-space: normal`); cắt bằng dấu ba chấm làm mất tên, nới cột chiếm thêm màn hình |
| 5 | 375px: `min-width: 1066px` nhưng tổng cột là 150 + 64 + 11×72 + 120 = 1126px | `min-width: 1126px`. Bảng không đổi hình; mẫu 6b ghi sai số |
| 6 | 375px `/kpi`: thẻ lỗi mất nền thẻ, chỉ còn lớp hồng 5% trong suốt | Nền `--card`, viền `--danger`; ô sai vẫn viền và nền như cũ. Desktop giữ nguyên |
| 7 | `/team` (Quản lý): thẻ team hiện sau khi tải, đẩy nội dung xuống | Giữ chỗ bằng khung xương cùng kích thước thẻ; có dữ liệu thì thay bằng thẻ; tải lỗi thì bỏ khung. Nhân viên không có khung (API trả 403) |
| 8 | "Nhân viên có dòng" đếm cả người 0 ticket | Đếm nhân viên có ít nhất một ticket ở bất kỳ kênh nào, gồm Nhận thông tin. Nhãn: "Nhân viên có ticket". Không dùng `total` vì `total` không gồm Nhận thông tin |

Cập nhật `docs/specs/doi-soat.md` nếu có mô tả ô ở việc 8.

## 3. Test

- Việc 1, 2, 7, 8: test fail trước, rồi sửa. Việc 1 thêm luôn unit test cho `reconcileFile` (tên tiếng Việt, chỉ `filename`, thiếu header, lỗi 403).
- Chip "Đối soát KPI": tách hai test, mỗi test render một lần.
- `reconcile.repository.db.test`: khẳng định có ít nhất một `head` trước khi kiểm `inactive`.
- `reconcile.route.test`: test 403 dùng tài khoản `manager`, kiểm route truyền đúng người dùng cho `assertCanView`.
- `reconcile-sheet.test`: thêm ô R, O của dòng không đầu khối.
- `reconcileFileName`: thêm khoảng một ngày. Ghi lại hành vi hiện có, không đổi.
- Việc 5, 6 là CSS: kiểm bằng ảnh chụp 375px sáng và tối.

## 4. Hoàn thành

`pnpm turbo lint typecheck test`, `pnpm depcruise`, `test:db` đạt; một subagent review cả nhánh; người dùng duyệt ảnh chụp desktop và 375px. Không kiểm được: Tauri.
