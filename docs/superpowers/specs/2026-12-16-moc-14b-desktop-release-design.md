# Mốc 14b: Phát hành app desktop (NSIS + tự cập nhật)

- Ngày: 2026-12-16 · Trạng thái: chờ duyệt
- Nguồn: ADR-0003 (vỏ mỏng), ADR-0004 (ký code, sẽ bị thay thế), Mốc 14a (`2026-12-15-moc-14a-desktop-tauri-design.md`)

## Mục đích

Nhân viên cài app TS24-HTKH một lần rồi chỉ việc dùng: không cần quyền admin, không phải tự tải bản mới.
Dự án để nghiên cứu, thử nghiệm nội bộ: **mọi thứ ở mức miễn phí**.

## Quyết định của người dùng

- Đóng gói NSIS, có tự cập nhật bằng updater Tauri.
- Không mua, không dùng chứng chỉ ký code (kể cả sau này). Chấp nhận cảnh báo SmartScreen ở lần cài đầu.
- Không làm Microsoft Store / MSIX, không CA nội bộ.

## Mục tiêu

1. File cài `TS24-HTKH_<phiên bản>_x64-setup.exe`: cài cho riêng người dùng (`currentUser`), không cần admin, không hỏi gì, cài xong mở app.
2. Mỗi lần mở app: kiểm bản mới trước khi vào web. Có bản mới → trang "Đang cập nhật…" → tự tải, tự cài, mở lại app.
3. Không có mạng, GitHub lỗi, hết giờ, chữ ký sai → bỏ qua cập nhật, mở app như Mốc 14a (web hoặc `offline.html`).
4. Phát hành bằng tag `desktop-vX.Y.Z`: workflow Windows build, ký gói cập nhật, đăng GitHub Release kèm `latest.json`.
5. Tài liệu: ADR mới, runbook phát hành, hướng dẫn người dùng cài.

## Không làm

- Ký code Authenticode, MSIX/Store, `tauri.store.conf.json`, CA nội bộ, MSI.
- Hỏi người dùng "có muốn cập nhật không", ghi chú phiên bản trong app, kênh beta/stable riêng.
- Cấp quyền updater cho JS của web.
- Đổi giao diện web.

## Hỏng nếu

- Khóa bí mật updater hoặc mật khẩu của nó nằm trong repo, log, file cài.
- App cài một gói cập nhật không đúng chữ ký updater.
- Cập nhật chạy khi người dùng đang nhập dữ liệu (mất dữ liệu).
- Lỗi cập nhật làm app không mở được.
- Gắn tag mốc `v*` (vd `v0.14.0`) làm chạy workflow phát hành desktop.

## Phương án đã cân nhắc

| Phương án | Kết quả |
|---|---|
| NSIS `currentUser` + updater, file trên GitHub Releases | **Chọn.** Không admin, không UAC, miễn phí; repo public nên updater đọc Release không cần token |
| MSI + updater | Bỏ: MSI cần admin khi cài và mỗi lần cập nhật (UAC); nhân viên không có admin thì không tự cập nhật được |
| Microsoft Store (MSIX) | Bỏ: người dùng chọn NSIS; cần tài khoản nhà phát hành, mỗi bản chờ duyệt |
| Chứng chỉ OV / Azure Artifact Signing / CA nội bộ | Bỏ: tốn phí, hoặc không nhận tổ chức Việt Nam, hoặc cần IT |

Về SmartScreen (miễn phí): file cài không ký luôn bị cảnh báo khi tải qua trình duyệt, Zalo, email (Windows gắn dấu "tải từ Internet").
Giảm bằng cách: lấy file từ ổ chung nội bộ (thường không gắn dấu), hoặc bấm "More info" → "Run anyway" một lần.
Bản cập nhật do updater tải nên dự kiến không bị cảnh báo [cần kiểm tra trên máy thật].

## Thiết kế

### Người dùng thấy gì

1. Tải file cài ở trang Release của repo (hoặc ổ chung). SmartScreen cảnh báo thì "More info" → "Run anyway".
2. Bản cài chạy thẳng (NSIS `currentUser`, không trang chọn thư mục), xong mở app; có lối tắt Start Menu.
3. Mở app: cửa sổ hiện trang local `updating.html` ("Đang kiểm tra bản mới…").
   - Không có bản mới / lỗi / quá giờ: đi tiếp như 14a (kiểm mạng → web hoặc `offline.html`).
   - Có bản mới: trang đổi thành "Đang cập nhật lên X.Y.Z…", tải, cài (`installMode: passive`: cửa sổ tiến trình nhỏ, không hỏi), app tự mở lại.

### Phía Rust (`apps/desktop/src-tauri`)

- Thêm `tauri-plugin-updater` (và `tauri-plugin-process` nếu cần restart), gọi **chỉ từ Rust**. Không thêm quyền updater/process vào `remote.json`, `remote-dev.json`, `local.json`.
- Luồng khởi động trong `setup`: kiểm cập nhật (giới hạn thời gian, gợi ý 5 s cho bước kiểm; bước tải cũng có giới hạn thời gian dài (300 s) và lỗi hoặc quá giờ thì bỏ qua, để tải treo không bao giờ chặn mở app) → rồi mới `reach::check` như 14a.
  Tách phần quyết định ("có cập nhật không, đi tiếp hay cài") thành hàm thuần để test, giống `reach::is_up`, `nav::classify`.
- Trang `src/updating.html` (+ JS nhỏ nếu cần hiện phiên bản): local, cùng CSP và kiểu với `offline.html`. Rust đẩy trạng thái bằng `window.eval`/event hoặc mở URL kèm query; builder chọn cách không cần cấp quyền mới cho JS.
- Thứ tự khởi động mới (quyết định của Claude): tạo cửa sổ `main` ngay trên `updating.html` → kiểm cập nhật → kiểm mạng → `navigate` sang web hoặc `offline.html`. Builder được tái cấu trúc `open_main`, giữ nguyên `on_navigation`, `on_new_window`, `is_dev_origin` và plugin `window_state`.
- Giới hạn thời gian bước kiểm tính cả redirect của GitHub sang CDN.
- Updater Windows tự thoát app khi chạy bản cài (`passive`); app có tự mở lại sau cài hay không phải kiểm tay trong lần thử hai phiên bản. Không tự mở lại thì builder thêm cách mở lại (vd cấu hình NSIS), ghi lý do.
- Bản debug (`tauri dev`): **tắt** kiểm cập nhật.
- Không ghi log nội dung `latest.json` ngoài số phiên bản; không log đường dẫn chứa tên người dùng.

### Cấu hình (`tauri.conf.json`)

- `bundle.active: true`, `bundle.targets: ["nsis"]`, `bundle.createUpdaterArtifacts: true`.
- `bundle.windows.nsis.installMode: "currentUser"`; ngôn ngữ cài: tiếng Việt nếu NSIS của Tauri hỗ trợ, không thì English.
- `bundle.windows.webviewInstallMode`: `downloadBootstrapper` (mặc định; Windows 10/11 thường đã có WebView2).
- `plugins.updater.pubkey`: khóa công khai minisign (commit được). `plugins.updater.endpoints`: `["https://github.com/zinxers/TS24-HTKH/releases/latest/download/latest.json"]`. `plugins.updater.windows.installMode: "passive"`.
- `version`: giữ `0.0.0` trong repo; workflow ghi đè từ tag lúc build. Thêm mô tả, publisher (`TS24-HTKH`), copyright.

### Khóa ký updater

- Tạo một lần bằng `pnpm --filter @ts24-htkh/desktop tauri signer generate` trên máy người dùng (người dùng tự chạy, tự đặt mật khẩu).
- GitHub Secrets: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Khóa công khai commit vào `tauri.conf.json`.
- Người dùng giữ bản sao khóa bí mật ở nơi an toàn ngoài repo. Mất khóa = bản đã cài không cập nhật được nữa, phải cài lại tay → runbook ghi rõ.

### Workflow `release-desktop.yml`

- Trigger: `push` tag `desktop-v*` (không phải `v*`). Thêm `workflow_dispatch` chỉ để build thử, không đăng Release.
- `runs-on: windows-latest`. Bước: checkout → pnpm + Node → Rust (cache) → `pnpm install --frozen-lockfile` → `cargo test` → kiểm tag khớp `X.Y.Z` → ghi version vào `tauri.conf.json` (và `Cargo.toml` nếu cần) trong runner, không commit → `tauri build` với secret ký → tạo GitHub Release `desktop-vX.Y.Z` kèm `*-setup.exe`, `*-setup.exe.sig`, `latest.json`.
- `latest.json` chỉ trỏ tới file của chính Release đó. Release đánh dấu "latest"; không tạo Release nào khác trong repo để `releases/latest` luôn là bản desktop mới nhất.
- `permissions: contents: write` chỉ ở job này. Không in secret.
- Dùng `tauri-apps/tauri-action` (quyết định của Claude, sau builder check): nó tự sinh `latest.json` đúng định dạng v2 (`platforms."windows-x86_64".url` + `signature` là nội dung file `.sig`) và tạo Release; tránh viết tay sai khóa.
- Định dạng updater v2 (`createUpdaterArtifacts: true`): updater tải thẳng `*-setup.exe`, chữ ký `*-setup.exe.sig`; không dùng `.nsis.zip` (định dạng v1).
- Tag chỉ nhận `desktop-vX.Y.Z` (regex, không hậu tố pre-release vì `releases/latest` bỏ qua pre-release). Phiên bản ghi đè trong `tauri.conf.json` (updater và tên file NSIS lấy từ đây); `Cargo.toml` giữ `0.0.0`.
- `cargo test` chạy trong job phát hành trước khi build (quyết định của Claude): tag không cần chờ `ci.yml`.

### Tài liệu

- ADR mới `docs/adr/0013-phat-hanh-desktop-nsis-khong-ky.md`; ADR-0004 đổi trạng thái "Bị thay thế bởi ADR-0013".
- `docs/architecture.md`: bỏ dòng MSIX/`tauri.store.conf.json`, ghi updater, `updating.html`, `release-desktop.yml`.
- `.claude/rules/desktop.md` mục "Ký code và phát hành", `.claude/rules/ci-cd.md` dòng `release-desktop.yml`: theo thiết kế này.
- CLAUDE.md mục Git: tag mốc `v*` và tag `desktop-v*` tách biệt.
- Runbook `docs/runbooks/phat-hanh-desktop.md`: tạo khóa, đặt Secrets, gắn tag, kiểm Release, xử lý mất khóa; đoạn hướng dẫn người dùng cài (kèm cách qua SmartScreen).
- `apps/desktop/README.md`: cách build bản cài local.

## Kiểm tra

- Test Rust cho hàm quyết định cập nhật; test cấu hình (`include_str!` như 14a): có pubkey, endpoint đúng, `currentUser`, không quyền updater trong capability.
- CI job `desktop` hiện có vẫn xanh.
- Tay trên Windows 11 (máy người dùng):
  - Build bản cài local, cài không admin, app mở được.
  - Phát hành thật `desktop-v0.1.0`, cài; rồi `desktop-v0.1.1`; mở app → tự lên 0.1.1. Hai Release này giữ lại làm bản thật, không xóa (xóa Release mới nhất làm hỏng `releases/latest` của máy đã cài). Đẩy tag là đăng nội dung công khai: hỏi người dùng trước mỗi lần.
  - Rút mạng khi mở app → vẫn tới `offline.html`, không treo.
  - Gắn tag `v*` thử nghiệm ở nhánh không làm chạy workflow (hoặc kiểm bằng đọc trigger).
- Chưa kiểm: Windows 10, máy không có WebView2, SmartScreen với bản cập nhật trên máy khác.

## Để builder tự quyết

- Cách Rust báo trạng thái cho `updating.html`, giới hạn thời gian cụ thể, tên hàm.
- Có cần `tauri-plugin-process` không (updater Windows tự thoát app khi cài, nên có thể không cần).
- Nội dung, kiểu chữ trang `updating.html` (giống `offline.html`).
