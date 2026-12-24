---
paths:
  - "apps/desktop/**"
  - "packages/platform/**"
---

# Desktop Windows (Tauri 2 vỏ mỏng)

- Cửa sổ mở URL web theo môi trường; **không đóng gói giao diện** vào app. Đổi giao diện chỉ cần deploy web.
- Quyền plugin tối thiểu cho JS của web: `dialog:allow-save`, `fs:allow-write-file`, chỉ đúng tên miền web. Capability tách theo môi trường: `remote.json` (release, chỉ `https://ts24-htkh.vercel.app/*`), `remote-dev.json` (chỉ `http://localhost:3000/*`, nạp bằng `tauri.dev.conf.json`), `local.json` (trang local của app, chỉ `allow-retry`). Mở link ngoài do Rust gọi, không cấp cho JS. Thêm quyền (thông báo, khay hệ thống…): hỏi người dùng trước.
- Lệnh Rust tự viết chỉ khi plugin không đáp ứng; kiểm tra mọi tham số đầu vào.
- Bật CSP; tắt DevTools ở bản release; điều hướng sang tên miền khác thì mở bằng trình duyệt ngoài.
- Không có secret trong file cài; không nối thẳng DB; log không ghi cookie, mật khẩu, dữ liệu khách hàng.
- Mất kết nối: hiện `src/offline.html` có nút thử lại.
- `packages/platform`: interface `Platform` + `webPlatform` + `tauriPlatform`; `getPlatform()` chọn bản mỗi lần gọi.

## Ký code và phát hành
- Bản cài NSIS `currentUser` (không admin) + updater Tauri; không ký code (Authenticode), không MSIX/Store, không MSI (ADR-0013).
- Updater chỉ gọi từ Rust; không cấp quyền `updater:*`/`process:*` cho JS trong capability. Lỗi cập nhật không chặn mở app; bản debug không kiểm cập nhật.
- Phát hành bằng tag `desktop-vX.Y.Z` (tách tag mốc `v*`), workflow `release-desktop.yml`, chờ chủ repo duyệt ở Environment `release-desktop`, chỉ nhận commit trong `main` (ADR-0020), đăng GitHub Release công khai: hỏi người dùng trước khi đẩy tag. Không xóa Release mới nhất.
- Khóa ký updater (minisign) chỉ ở Environment `release-desktop` và bản sao của người dùng; không commit, không gửi qua chat/email. Khóa công khai nằm trong `tauri.conf.json`.
- Kiểm tay trên Windows trước khi phát hành. Không phát hành khi người dùng chưa yêu cầu. Quy trình: `docs/runbooks/phat-hanh-desktop.md`.
