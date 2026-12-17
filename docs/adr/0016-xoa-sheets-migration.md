# ADR-0016: Xóa `tools/sheets-migration` sau khi chép xong dữ liệu

- Ngày: 2026-12-17
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Thay thế: ADR-0015

## Bối cảnh
Mốc 15 đã chép toàn bộ dữ liệu Sheet `HTKH-KPI-data` sang DB (đối chiếu lệch 0, tag `v0.15.0`). Hệ thống cũ HTKH-KPI đã dừng, TS24-HTKH chạy thật. Công cụ là ETL một lần; nó xóa mọi bảng `public` trừ `team` trước khi chèn, nên chạy nhầm lên DB đang dùng sẽ mất dữ liệu.

## Quyết định
- Xóa `tools/sheets-migration`, runbook `chep-du-lieu-sheet.md`, bước `test:db` của tool trong CI, biến `MIGRATION_DATABASE_URL`.
- Xóa `readSheets` khỏi `xlsx-report` (chỉ tool này dùng); giữ `readFirstSheet`.
- `tools/*` quay về chỉ import `core`, `db`, `shared` (luật `tools-chi-import-cho-phep`).
- Spec và plan Mốc 15 giữ làm lịch sử. Cần lại thì lấy code từ tag `v0.15.0`.

## Hệ quả
- Bớt một package, một bước CI cần Postgres, một đường có thể xóa dữ liệu thật.
- Whiteboard: bỏ `tools/sheets-migration` và mũi tên `tools/* ──► xlsx-report`.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Giữ tool phòng khi chép lại | Hệ thống cũ đã dừng, không còn nguồn dữ liệu mới; giữ chỉ tốn CI và rủi ro chạy nhầm |
