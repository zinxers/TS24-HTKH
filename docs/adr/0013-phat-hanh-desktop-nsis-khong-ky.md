# ADR-0013: Phát hành desktop bằng NSIS không ký, tự cập nhật từ GitHub Releases

- Ngày: 2026-12-16
- Trạng thái: Đã chấp nhận (thay thế ADR-0004)
- Người quyết định: Trưởng phòng HTKH
- Bổ sung bởi ADR-0020

## Bối cảnh
Nhân viên không có quyền admin, không thể tự cập nhật bản cài cần UAC. Mọi thứ phải miễn phí. ADR-0004 chọn Microsoft Store (MSIX) và dự phòng CA nội bộ; người dùng đã quyết định không đi hướng đó: không mua chứng chỉ ký code, chấp nhận cảnh báo SmartScreen, không Store, không CA nội bộ. Repo công khai nên updater đọc GitHub Release không cần token.

## Quyết định
1. Bản cài NSIS `currentUser` (không admin, không UAC), ngôn ngữ Vietnamese, `TS24-HTKH_<phiên bản>_x64-setup.exe`.
2. Không ký code (Authenticode). Gói cập nhật ký bằng khóa minisign của Tauri; khóa công khai nằm trong `tauri.conf.json`, khóa riêng chỉ ở GitHub Secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` và bản sao của người dùng.
3. Tự cập nhật lúc mở app bằng `tauri-plugin-updater`, chỉ gọi từ Rust (`update.rs`), `installMode: passive`, endpoint `https://github.com/zinxers/TS24-HTKH/releases/latest/download/latest.json`. JS của web không có quyền `updater`/`process`. Lỗi, hết giờ (5 giây), chữ ký sai: bỏ qua, app vẫn mở. Bản debug không kiểm.
4. Phát hành bằng tag `desktop-vX.Y.Z` (không hậu tố), workflow `release-desktop.yml` build trên `windows-latest` và đăng GitHub Release kèm `latest.json`. Tag mốc `v*` không kích hoạt. Repo chỉ có Release của desktop để `releases/latest` luôn trỏ đúng.

## Hệ quả
- Không tốn phí; nhân viên cài và cập nhật không cần admin.
- SmartScreen cảnh báo lần cài đầu khi tải qua trình duyệt/Zalo/email: lấy file từ ổ chung hoặc bấm "More info" → "Run anyway". Bản cập nhật do updater tải dự kiến không bị cảnh báo [cần kiểm tra trên máy thật]. Tự mở lại app sau cài passive cũng [cần kiểm tra trên máy thật].
- Mất khóa riêng: app đã cài không cập nhật được nữa, phải cài lại tay bản dùng khóa mới. Lộ khóa: tạo khóa mới, đổi pubkey, phát hành bản mới, mọi máy cài lại tay.
- Không xóa Release mới nhất; không tạo Release không phải desktop.
- Đã cập nhật `docs/architecture.md`, `.claude/rules/desktop.md`, `.claude/rules/ci-cd.md`, `CLAUDE.md`. Không đổi `.dependency-cruiser.cjs`. Nhắc người dùng cập nhật Whiteboard.
- Hết hiệu lực các điểm ADR-0004 về Store, MSIX, CA nội bộ và việc tag `v*` chạy workflow desktop.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| NSIS `currentUser` + updater, file trên GitHub Releases | **Chọn.** Không admin, miễn phí, repo public không cần token |
| MSI + updater | MSI cần admin khi cài và mỗi lần cập nhật (UAC) |
| Microsoft Store (MSIX) | Mỗi bản chờ duyệt, cần tài khoản nhà phát hành; người dùng chọn NSIS |
| Chứng chỉ OV / Azure Artifact Signing / CA nội bộ | Tốn phí, hoặc không nhận tổ chức Việt Nam, hoặc cần IT |
