# @ts24-htkh/desktop

Vỏ Tauri 2 mỏng cho Windows (xem `docs/architecture.md`, ADR-0003, `docs/superpowers/specs/2026-12-15-moc-14a-desktop-tauri-design.md`). App mở web, không đóng gói giao diện: bản release mở `https://ts24-htkh.vercel.app/`, bản debug mở `http://localhost:3000`. Không import package nghiệp vụ nào (`core`, `db`, `storage`, `xlsx-report`, `shared`).

Mốc 14a: vỏ chạy được. Mốc 14b: bản cài NSIS `currentUser`, tự cập nhật từ GitHub Releases, phát hành bằng tag `desktop-vX.Y.Z` (ADR-0013, `docs/runbooks/phat-hanh-desktop.md`).

## Yêu cầu

Rust (stable), MSVC build tools, WebView2 (có sẵn trên Windows 11).

## Chạy local

```
pnpm turbo dev --filter=@ts24-htkh/web          # terminal 1: web ở http://localhost:3000
pnpm --filter @ts24-htkh/desktop dev:desktop    # terminal 2: cửa sổ Tauri
```

Script `dev:desktop` chạy `tauri dev --config src-tauri/tauri.dev.conf.json` (capability `remote-dev` + `local`, không `devUrl`). `tauri dev` trần không có cấu hình này chỉ nhận capability của bản release, nên hộp thoại lưu file bị từ chối. Script cố ý không tên `dev` để `pnpm dev` / `turbo dev` ở gốc không khởi động `tauri dev` (máy không có Rust sẽ hủy luôn web dev server). `tauri build --debug` trỏ `localhost:3000` nhưng chỉ có capability của bản release, nên lưu file bị từ chối: dùng `dev:desktop` khi phát triển.

## Cấu trúc

- `src-tauri/src/lib.rs`: cửa sổ `main` (1440×900, tối thiểu 1024×640) dựng bằng `WebviewWindowBuilder`; `on_navigation` / `on_new_window` chặn điều hướng lạ; `open_external` chỉ mở `http`, `https`, `mailto` bằng trình duyệt ngoài; lệnh `retry`.
- `src-tauri/src/nav.rs`: `web_url`, `classify` (nội bộ hay ngoài).
- `src-tauri/src/reach.rs`: kiểm mạng lúc mở (`is_up`, `check`: ureq + SChannel, 5 giây, không theo redirect). Lên thì mở web, xuống thì mở `src/offline.html`. Giới hạn đã biết: đọc proxy theo biến môi trường, không đọc proxy hệ thống Windows.
- `src-tauri/src/update.rs`: kiểm và cài bản mới lúc mở (`decide`, `run_update`, hết giờ 5 giây, lỗi không chặn; bản debug bỏ qua). `src/updating.html`: trang hiện trong lúc kiểm.
- `src/offline.html`, `src/offline.js`: trang offline, nút "Thử lại" gọi `retry`.
- `src-tauri/capabilities/`: `remote.json` (release, chỉ `https://ts24-htkh.vercel.app/*`), `remote-dev.json` (chỉ `http://localhost:3000/*`), `local.json` (trang local của app, chỉ `allow-retry`). `tauri.conf.json` dùng `remote` + `local`; `tauri.dev.conf.json` dùng `remote-dev` + `local`. Bản release không có capability nào cho `localhost`.
- `src-tauri/build.rs`: `AppManifest` khai báo lệnh `retry` để bật ACL cho lệnh app.

## Plugin và quyền

| Plugin | Dùng cho | Quyền cấp cho JS của web |
|---|---|---|
| `tauri-plugin-dialog` | hộp thoại "Lưu thành…" | `dialog:allow-save` |
| `tauri-plugin-fs` | ghi file người dùng chọn | `fs:allow-write-file` |
| `tauri-plugin-opener` | mở link ngoài (chỉ Rust gọi) | không cấp |
| `tauri-plugin-window-state` | nhớ vị trí, kích thước cửa sổ | không cấp |

Không cấp quyền thông báo, khay hệ thống cho JS. Thêm quyền: hỏi người dùng trước. Không bật feature `devtools`. Không secret trong thư mục này.

Web gọi qua `@ts24-htkh/platform`: `saveBlob` (apps/web) dùng `getPlatform().saveFile`; trong Tauri là `tauriPlatform`, ngoài Tauri là `webPlatform`.

## Build bản cài local

Khóa ký updater do người dùng giữ (không nằm trong repo). Đặt trong shell của bạn, không ghi vào file:

```
$env:TAURI_SIGNING_PRIVATE_KEY = "<đường dẫn hoặc nội dung khóa riêng>"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "<mật khẩu khóa>"
pnpm --filter @ts24-htkh/desktop tauri build
```

Kết quả: `apps/desktop/src-tauri/target/release/bundle/nsis/TS24-HTKH_0.0.0_x64-setup.exe` và `.sig`. Phiên bản trong repo giữ `0.0.0`; bản phát hành do workflow ghi đè phiên bản trong runner.

Bản build local có phiên bản `0.0.0`, nên lần mở đầu app sẽ tự cập nhật lên GitHub Release mới nhất (đúng thiết kế, không phải lỗi).

## Kiểm

```
cd apps/desktop/src-tauri
cargo fmt --check; cargo clippy --all-targets -- -D warnings; cargo test; cargo build
```

CI chạy các lệnh này trên `windows-latest` khi PR đổi `apps/desktop/**` hoặc `packages/platform/**` (job `desktop`, không bắt buộc).
