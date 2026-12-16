# Runbook: phát hành app desktop

Xem ADR-0013. Phát hành = đăng GitHub Release công khai: chỉ làm khi người dùng yêu cầu và đồng ý từng lần đẩy tag.

## 1. Tạo khóa ký updater (một lần, người dùng tự làm)
```
pnpm --filter @ts24-htkh/desktop tauri signer generate
```
- Khóa riêng và mật khẩu: giữ ngoài repo, có bản sao an toàn. Không gửi qua chat, email, log.
- Khóa công khai: đã nằm trong `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).

## 2. Đặt GitHub Secrets (một lần)
Repo → Settings → Secrets and variables → Actions: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

## 3. Phát hành một bản
1. `main` đã chứa mã cần phát hành, CI xanh.
2. Gắn tag theo `X.Y.Z` (không hậu tố như `-rc1`): `git tag -a desktop-vX.Y.Z -m "Desktop X.Y.Z: <nội dung>"`.
3. Hỏi người dùng. Chỉ sau khi đồng ý: `git push origin desktop-vX.Y.Z`.
4. Workflow `release-desktop.yml` chạy: kiểm tag, `cargo test`, ghi đè phiên bản trong runner (không commit), `tauri build`, đăng Release.
5. Kiểm Release có đủ: `*-setup.exe`, `*-setup.exe.sig`, `latest.json` (phiên bản đúng).
6. Kiểm tay trên Windows: cài bản trước, mở app, thấy cập nhật lên bản mới rồi vào web.

`workflow_dispatch` chỉ build thử, không đăng Release; vẫn cần hai Secrets khóa ký updater để tạo artifact ký. Chạy một lần trước tag `desktop-v` đầu tiên để xác nhận build chạy được mà không tạo Release.

## 4. Quy tắc
- Không xóa Release mới nhất (`releases/latest` phải luôn là Release desktop).
- Không tạo Release khác loại desktop trong repo này.
- Tag mốc `v*` không phát hành desktop.

## 5. Mất hoặc lộ khóa
App đã cài không cập nhật được nữa. Tạo khóa mới, đổi `pubkey` trong `tauri.conf.json`, đặt lại Secrets, phát hành bản mới, rồi mọi nhân viên cài lại tay.

## 6. Hướng dẫn nhân viên cài
1. Lấy `TS24-HTKH_<phiên bản>_x64-setup.exe` từ trang Release của repo hoặc ổ chung nội bộ (ổ chung thường không bị cảnh báo).
2. Chạy file. Nếu Windows hiện SmartScreen: bấm "More info" → "Run anyway". Không cần quyền admin.
3. Từ sau, app tự cập nhật lúc mở; không cần cài lại.

## Chưa kiểm tra
SmartScreen với bản updater tải, tự mở lại app sau cài passive, Windows 10, máy thiếu WebView2.
