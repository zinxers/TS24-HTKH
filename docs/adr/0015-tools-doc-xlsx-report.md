# ADR-0015: tools được import `xlsx-report` để đọc file Sheet tải về

- Ngày: 2026-12-16
- Trạng thái: Thay thế bởi ADR-0016
- Người quyết định: Trưởng phòng HTKH
- Sửa: `docs/architecture.md` mục 2 (dòng `tools/*`)

## Bối cảnh
Mốc 15 dựng `tools/sheets-migration` để chép dữ liệu Sheet `HTKH-KPI-data` sang PostgreSQL. Công cụ đọc file `.xlsx` tải từ Sheet (Tệp → Tải xuống), không gọi Google API (spec `docs/superpowers/specs/2026-12-16-moc-15-sheets-migration-design.md`).
Theo mục 2 cũ, `tools/*` chỉ được import `core`, `db`, `shared`. Bộ đọc xlsx của repo nằm ở `packages/xlsx-report` (`read-sheet.ts`, dùng `fflate`), nên tools không import được.

## Quyết định
- `tools/*` được import `core`, `db`, `shared`, `xlsx-report`.
- `.dependency-cruiser.cjs`: luật `tools-chi-import-cho-phep` chặn mọi package nội bộ ngoài bốn package trên.
- `xlsx-report` thêm `readSheets` (đọc mọi sheet theo tên thành ma trận chuỗi), giữ `readFirstSheet`.

## Hệ quả
- Không thêm dependency ngoài: dùng lại `fflate` sẵn có trong `xlsx-report`.
- `xlsx-report` vẫn chỉ phụ thuộc `shared`; không có vòng phụ thuộc mới.
- Whiteboard cần thêm mũi tên `tools/* ──► xlsx-report`.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Chép bộ đọc xlsx vào `tools/sheets-migration` | Hai bản code đọc xlsx, sửa lỗi phải sửa hai nơi |
| Thêm thư viện `xlsx`/`exceljs` cho tools | Thêm dependency cho việc `xlsx-report` đã làm được |
| Đọc Sheet qua Google Sheets API | Cần tài khoản dịch vụ, khóa riêng; ADR-0005 chỉ cho đọc, file tải về là đủ |
