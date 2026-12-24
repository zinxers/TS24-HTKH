# Runbook: phát hành app desktop

Xem ADR-0013, ADR-0020. Phát hành = đăng GitHub Release công khai: chỉ làm khi người dùng yêu cầu và đồng ý từng lần đẩy tag.

## 1. Tạo khóa ký updater (một lần, người dùng tự làm)
```
pnpm --filter @ts24-htkh/desktop tauri signer generate
```
- Khóa riêng và mật khẩu: giữ ngoài repo, có bản sao an toàn. Không gửi qua chat, email, log.
- Khóa công khai: đã nằm trong `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).

## 2. Cài đặt Environment `release-desktop` (một lần, đúng thứ tự)
Khóa ký chỉ nằm trong Environment, không để ở cấp repo.

1. **Trước khi merge** workflow có `environment: release-desktop`: GitHub → Settings → Environments → New environment `release-desktop`.
   - **Required reviewers**: chủ repo. **Không** bật "Prevent self-review" (chủ repo là người duyệt duy nhất).
   - **Deployment branches and tags** → Selected branches and tags: nhánh `main` và tag `desktop-v*`.
   - Thiếu bước này thì GitHub tự tạo Environment không có bảo vệ ở lần chạy đầu.
2. **Trước khi merge**, người dùng tự nhập lại `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` vào **Environment secrets**, lấy từ bản sao riêng. GitHub không cho xem lại giá trị đã lưu: không còn bản sao thì dừng, không xóa secret cũ ở cấp repo.
   - Kiểm mục **Environment secrets** của `release-desktop` liệt kê đủ và đúng từng chữ hai tên trên. Thiếu hoặc sai tên thì GitHub lặng lẽ dùng secret cùng tên ở cấp repo: build thử vẫn xanh, không cảnh báo, nhưng chưa hề thử khóa mới nhập.
3. **Sau khi merge**: kiểm lại hai tên ở bước 2, rồi Actions → Release desktop → Run workflow trên `main`, bấm duyệt (mục 3). Đạt khi build xanh **và** log bước `tauri-action` không có cảnh báo dưới đây.
4. **Chỉ khi bước 3 đạt**: xóa hai secret `TAURI_SIGNING_*` ở cấp repo (Settings → Secrets and variables → Actions → Repository secrets). Xóa xong chạy build thử thêm một lần để chắc chỉ Environment là đủ.
5. Áp ruleset `.github/rulesets/protect-desktop-tags.json` (Settings → Rules → Rulesets → Import a ruleset): chỉ admin của repo tạo, sửa, xóa được tag `desktop-v*`.

### Nhận biết nhập nhầm khóa
Khóa riêng không khớp `pubkey` trong `tauri.conf.json` thì **build vẫn xanh**, nhưng app đã cài từ chối bản cập nhật. Tauri CLI 2.13.1 chỉ in cảnh báo này; tìm `does not match the public key` trong log:

```
The updater secret key from `TAURI_SIGNING_PRIVATE_KEY` does not match the public key from `plugins > updater > pubkey`. If you are not rotating keys, this means your configuration is wrong and won't be accepted at runtime when performing update.
```

Thấy cảnh báo thì dừng: không đẩy tag, không xóa secret cũ, nhập lại đúng khóa vào Environment rồi chạy lại bước 3. Sai mật khẩu khóa thì build đỏ với `failed to decode secret key`. Nâng phiên bản Tauri CLI thì đối chiếu lại câu này trong `crates/tauri-cli/src/bundle.rs`.

## 3. Phát hành một bản
1. `main` đã chứa mã cần phát hành, CI xanh.
2. Gắn tag theo `X.Y.Z` (không hậu tố như `-rc1`): `git tag -a desktop-vX.Y.Z -m "Desktop X.Y.Z: <nội dung>"`.
3. Hỏi người dùng. Chỉ sau khi đồng ý: `git push origin desktop-vX.Y.Z`.
4. Actions → lần chạy vừa tạo → **Review deployments** → kiểm đúng tag và commit → chọn `release-desktop` → **Approve and deploy**. Chưa duyệt thì chưa có gì chạy.
5. Workflow `release-desktop.yml` chạy: kiểm tag, kiểm commit đã nằm trong `main`, `cargo test`, ghi đè phiên bản trong runner (không commit), `tauri build`, đăng Release.
6. Kiểm Release có đủ: `*-setup.exe`, `*-setup.exe.sig`, `latest.json` (phiên bản đúng).
7. Kiểm tay trên Windows: cài bản trước, mở app, thấy cập nhật lên bản mới rồi vào web.

`workflow_dispatch` chỉ build thử trên `main`, không đăng Release; vẫn cần bấm duyệt và hai secret khóa ký updater để tạo artifact ký. Chạy một lần trước tag `desktop-v` đầu tiên để xác nhận build chạy được mà không tạo Release.

## 4. Quy tắc
- Không xóa Release mới nhất (`releases/latest` phải luôn là Release desktop).
- Không tạo Release khác loại desktop trong repo này.
- Tag mốc `v*` không phát hành desktop.

## 5. Mất hoặc lộ khóa
App đã cài không cập nhật được nữa. Tạo khóa mới, đổi `pubkey` trong `tauri.conf.json`, đặt lại hai secret trong Environment `release-desktop`, phát hành bản mới, rồi mọi nhân viên cài lại tay.

## 6. Hướng dẫn nhân viên cài
1. Lấy `TS24-HTKH_<phiên bản>_x64-setup.exe` từ trang Release của repo hoặc ổ chung nội bộ (ổ chung thường không bị cảnh báo).
2. Chạy file. Nếu Windows hiện SmartScreen: bấm "More info" → "Run anyway". Không cần quyền admin.
3. Từ sau, app tự cập nhật lúc mở; không cần cài lại.

## Chưa kiểm tra
SmartScreen với bản updater tải, tự mở lại app sau cài passive, máy thiếu WebView2.
