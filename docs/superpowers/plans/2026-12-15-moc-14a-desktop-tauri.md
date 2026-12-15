# Mốc 14a: App desktop Windows (vỏ Tauri 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vỏ Tauri 2 cho Windows mở `https://ts24-htkh.vercel.app/`, lưu file qua hộp thoại "Lưu thành…", link ngoài mở trình duyệt, có trang offline.

**Architecture:** `apps/desktop` là vỏ mỏng (ADR-0003): Rust tạo cửa sổ, chặn điều hướng lạ, kiểm mạng lúc mở. Web không đổi giao diện; chỉ `saveBlob` đi qua `@ts24-htkh/platform`, chọn `webPlatform` hay `tauriPlatform` lúc chạy.

**Tech Stack:** Tauri 2.x (`@tauri-apps/cli` ^2.13), `tauri-plugin-dialog` / `@tauri-apps/plugin-dialog` ^2.9, `tauri-plugin-fs` / `@tauri-apps/plugin-fs` ^2.8, `tauri-plugin-opener`, `tauri-plugin-window-state`, Rust 1.100, vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-12-15-moc-14a-desktop-tauri-design.md`

## Global Constraints

- URL release: `https://ts24-htkh.vercel.app/`; URL dev: `http://localhost:3000`.
- Quyền JS chỉ `dialog:allow-save`, `fs:allow-write-file`. Không cấp quyền opener, notification, tray cho JS. Thêm quyền: hỏi người dùng.
- Bản release không có capability nào cho `localhost`.
- `productName` "TS24-HTKH", `identifier` `vn.com.ts24.htkh`, cửa sổ `main` 1440×900, tối thiểu 1024×640.
- Không secret trong `apps/desktop`. Không bật feature `devtools` của crate `tauri`.
- `apps/desktop` không import `core`, `db`, `storage`, `xlsx-report`, `shared`; `platform` không import package nghiệp vụ (depcruise đã có luật).
- Không đóng gói, ký, phát hành, updater (Mốc 14b).
- Mỗi task một commit, message đúng như ghi. Conventional Commits, LF, tiếng Việt có dấu.
- Không đổi giao diện web ngoài đường tải file.

## Review Focus

1. Tên file có dấu tiếng Việt và khoảng trắng (ví dụ `Báo cáo tuần 12.xlsx`): hộp thoại lưu gợi ý đúng tên, file ghi ra mở được. Test ở Task 1.
2. Origin giả mạo `https://ts24-htkh.vercel.app.evil.com`, `http://ts24-htkh.vercel.app` (khác scheme), `https://vercel.com/sso-api`: đều coi là ngoài, mở trình duyệt. Test ở Task 3.
3. Người dùng bấm Hủy ở hộp thoại: không ghi, không báo lỗi, nút tải hết trạng thái "Đang…". Test ở Task 1 và Task 2.
4. Ghi file lỗi (thư mục chỉ đọc): lỗi hiện qua nhánh `catch` sẵn có của màn hình, không nuốt. Test ở Task 2.
5. Mở app khi mất mạng hoặc web trả lỗi 5xx: hiện `offline.html`, "Thử lại" vào được khi mạng có lại. Test ở Task 4 (hàm kiểm) và kiểm tay ở Task 6.

---

### Task 1: `@ts24-htkh/platform` lưu file cho web và Tauri

**Files:**
- Modify: `packages/platform/src/index.ts`, `packages/platform/src/index.test.ts`, `packages/platform/package.json`
- Create: `packages/platform/src/web.ts`, `packages/platform/src/tauri.ts`, `packages/platform/src/tauri.test.ts`

**Interfaces:**
- Produces (export từ `@ts24-htkh/platform`):
  - `interface Platform { saveFile(data: Blob, fileName: string): Promise<void> }`
  - `const webPlatform: Platform` — `<a download>` + `URL.createObjectURL`, thu hồi URL sau 10 s (chép từ `apps/web/src/features/reports/saveBlob.ts`).
  - `const tauriPlatform: Platform` — `save({ defaultPath: fileName })`; `null` (Hủy) → return; có đường dẫn → `writeFile(path, new Uint8Array(await data.arrayBuffer()))`. Lỗi của `writeFile` ném ra nguyên.
  - `function getPlatform(): Platform` — `typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window` ? `tauriPlatform` : `webPlatform`.
- Bỏ `PACKAGE_NAME`.

- [ ] **Step 1: Thêm dependency** `pnpm add @tauri-apps/plugin-dialog@^2.9.0 @tauri-apps/plugin-fs@^2.8.0 --filter @ts24-htkh/platform`. Nếu test cần DOM, thêm `jsdom` dev và `// @vitest-environment jsdom` ở đầu file test (theo cách `apps/web` đang làm).

- [ ] **Step 2: Viết test fail** — `index.test.ts`: `getPlatform` trả `webPlatform` khi không có `__TAURI_INTERNALS__`, trả `tauriPlatform` khi `window.__TAURI_INTERNALS__ = {}`. `tauri.test.ts` (mock `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-fs` bằng `vi.mock`):
  - `saveFile(new Blob([new Uint8Array([1,2,3])]), 'Báo cáo tuần 12.xlsx')` → `save` gọi với `{ defaultPath: 'Báo cáo tuần 12.xlsx' }`; `save` trả `'C:\\x\\a.xlsx'` → `writeFile` gọi với `('C:\\x\\a.xlsx', Uint8Array [1,2,3])`.
  - `save` trả `null` → `writeFile` không được gọi, promise resolve.
  - `writeFile` reject `new Error('EACCES')` → `saveFile` reject `'EACCES'`.

- [ ] **Step 3: Chạy** `pnpm --filter @ts24-htkh/platform test` → FAIL (chưa có export).

- [ ] **Step 4: Viết** `web.ts`, `tauri.ts`, `index.ts` theo Interfaces.

- [ ] **Step 5: Chạy** `pnpm --filter @ts24-htkh/platform lint typecheck test` → PASS.

- [ ] **Step 6: Commit** `feat(platform): saveFile cho web và Tauri` (kèm `pnpm-lock.yaml`).

### Task 2: Web tải file qua platform

**Files:**
- Modify: `apps/web/package.json`, `apps/web/src/features/reports/saveBlob.ts`, 6 chỗ gọi: `features/reports/ReconcilePanel.tsx:66`, `features/reports/ReportsScreen.tsx:134`, `features/schedule/ScheduleScreen.tsx:157`, `features/schedule/YearPlanDialog.tsx:46`, `features/ts24/email/Ts24EmailScreen.tsx:73`, `features/ts24/excel/Ts24TicketScreen.tsx:73`
- Test: các test hiện có spy `saveBlob` (`ScheduleScreen.test.tsx`, `ScheduleScreen.edit.test.tsx`, …), thêm `apps/web/src/features/reports/saveBlob.test.ts`

**Interfaces:**
- Consumes: `getPlatform(): Platform` từ Task 1.
- Produces: `saveBlob(blob: Blob, fileName: string): Promise<void>` — `return getPlatform().saveFile(blob, fileName)`.

- [ ] **Step 1:** `pnpm add @ts24-htkh/platform@workspace:* --filter @ts24-htkh/web`.
- [ ] **Step 2: Viết test fail** `saveBlob.test.ts`: mock `@ts24-htkh/platform` → `saveBlob(b, 'a.xlsx')` gọi `saveFile(b, 'a.xlsx')` và trả đúng promise đó. Thêm vào một test màn hình (ví dụ `YearPlanDialog` hoặc `ScheduleScreen.test.tsx`): `saveBlob` mock reject `new Error('Không ghi được file')` → thông báo lỗi hiện ra như lỗi API hiện nay, dialog không đóng.
- [ ] **Step 3: Chạy** `pnpm --filter @ts24-htkh/web test` → FAIL.
- [ ] **Step 4: Sửa** `saveBlob.ts` và 6 chỗ gọi: `await saveBlob(...)` trong `try`, hoặc `return saveBlob(...)` trong chuỗi `.then` (ReconcilePanel), để lỗi vào nhánh `catch` sẵn có. Spy cũ đổi sang `mockResolvedValue(undefined)`.
- [ ] **Step 5: Chạy** `pnpm turbo lint typecheck test --filter=@ts24-htkh/web --filter=@ts24-htkh/platform` và `pnpm depcruise` → PASS, sạch.
- [ ] **Step 6: Commit** `feat(web): tải file qua @ts24-htkh/platform`.

### Task 3: Vỏ Tauri mở web, chặn điều hướng lạ

**Files:**
- Modify: `apps/desktop/package.json` (scripts `tauri`, `dev`: `tauri dev --config src-tauri/tauri.dev.conf.json`; devDependency `@tauri-apps/cli@^2.13.1`), `.gitignore` (`apps/desktop/src-tauri/target/`, `gen/schemas` nếu Tauri sinh)
- Create: `apps/desktop/src-tauri/{Cargo.toml,build.rs,src/main.rs,src/lib.rs,src/nav.rs,tauri.conf.json,tauri.dev.conf.json,capabilities/remote.json,capabilities/remote-dev.json,icons/*}`, `apps/desktop/src/offline.html` (tạm chỉ khung để `frontendDist` hợp lệ; nội dung ở Task 4)

**Interfaces:**
- Produces (`src/nav.rs`):
  - `fn web_url() -> Url` — `http://localhost:3000` khi `cfg!(debug_assertions)`, ngược lại `https://ts24-htkh.vercel.app/`.
  - `enum Nav { Allow, External }`
  - `fn classify(target: &Url, web: &Url) -> Nav` — `Allow` khi `target.origin() == web.origin()` hoặc origin là `tauri://localhost` / `http://tauri.localhost`; còn lại `External`.
- `lib.rs` `run()`: đăng ký plugin `dialog`, `fs`, `opener`, `window-state`; trong `setup` tạo cửa sổ `main` bằng `WebviewWindowBuilder` (kích thước theo Global Constraints, `.on_navigation(|u| match classify(u,&web) { Allow => true, External => { open_url(u); false } })`, `.on_new_window(...)` → mở ngoài, từ chối cửa sổ con). `open_url` dùng `tauri_plugin_opener::open_url` từ Rust.
- `tauri.conf.json`: `app.windows: []`, `app.security.capabilities: ["remote"]`, `app.security.csp` chặt cho nội dung đóng gói (`default-src 'self'; style-src 'self' 'unsafe-inline'`), `build.frontendDist: "../src"`, bundle `active: false`.
- `tauri.dev.conf.json`: `app.security.capabilities: ["remote-dev"]`, `build.devUrl: "http://localhost:3000"`, `build.beforeDevCommand` để trống (người chạy tự bật web).
- `capabilities/remote.json` đúng như spec; `remote-dev.json` giống, `identifier: "remote-dev"`, URL `http://localhost:3000/*`.

- [ ] **Step 1: Khung** — `pnpm add -D @tauri-apps/cli@^2.13.1 --filter @ts24-htkh/desktop`; tạo crate (`tauri`, `tauri-build`, `url`, các plugin trên, phiên bản crate dialog/fs khớp bản npm của Task 1). Icon: `pnpm --filter @ts24-htkh/desktop tauri icon ../web/src/app/icon.svg` (svg không nhận thì xuất PNG 1024 vào scratchpad rồi chạy lại).
- [ ] **Step 2: Viết test fail** trong `nav.rs` (`#[cfg(test)]`), với `web = https://ts24-htkh.vercel.app/`:
  - `https://ts24-htkh.vercel.app/reports?x=1` → `Allow`
  - `tauri://localhost/offline.html`, `http://tauri.localhost/offline.html` → `Allow`
  - `https://ts24-htkh.vercel.app.evil.com/` → `External`
  - `http://ts24-htkh.vercel.app/` → `External`
  - `https://vercel.com/sso-api?url=x` → `External`
  - `https://web.ts24.com.vn/odoo` → `External`
- [ ] **Step 3: Chạy** `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` → FAIL.
- [ ] **Step 4: Viết** `nav.rs`, `lib.rs`, `main.rs`, config theo Interfaces.
- [ ] **Step 5: Chạy** `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` (cùng manifest) → PASS.
- [ ] **Step 6: Kiểm capability release** — `cargo build --release --manifest-path …` rồi xác nhận `remote-dev` không có trong bản release: `grep -c "localhost:3000" apps/desktop/src-tauri/gen/schemas/capabilities.json` (hoặc file capability Tauri sinh cho build) chỉ có ở cấu hình dev; ghi lệnh và kết quả vào báo cáo task.
- [ ] **Step 7: Commit** `feat(desktop): vỏ Tauri 2 mở web, chặn điều hướng lạ`.

### Task 4: Trang offline và kiểm mạng lúc mở

**Files:**
- Modify: `apps/desktop/src/offline.html`, `apps/desktop/src-tauri/src/lib.rs`
- Create: `apps/desktop/src-tauri/src/reach.rs`

**Interfaces:**
- Produces (`reach.rs`): `fn is_up(status: Option<u16>) -> bool` — `Some(s)` với `200..400` → `true`; `None` (lỗi mạng/timeout) hoặc ≥400 → `false`. `async fn check(url: &Url) -> bool` — GET không theo redirect, timeout 5 s, trả `is_up(status)`.
- `lib.rs`: `setup` gọi `check(&web_url())`; `true` → cửa sổ mở `WebviewUrl::External(web_url())`; `false` → `WebviewUrl::App("offline.html")`. Lệnh Rust `retry()` (không tham số) chạy lại `check`; lên → `window.navigate(web_url())`, trả `bool`. Quyền gọi `retry` chỉ cho nội dung đóng gói (capability local riêng `capabilities/local.json`, `windows: ["main"]`, không có `remote`; thêm vào cả hai danh sách `app.security.capabilities`).
- `offline.html`: tiếng Việt "Không kết nối được TS24-HTKH. Kiểm tra mạng rồi bấm Thử lại.", nút "Thử lại" gọi `window.__TAURI_INTERNALS__.invoke('retry')`, đang chạy thì nút hiện "Đang thử…"; script inline cần CSP cho phép → đặt script ở file `offline.js` cùng thư mục.

- [ ] **Step 1: Viết test fail** `reach.rs`: `is_up(Some(200))`, `Some(302)` → true; `Some(404)`, `Some(503)`, `None` → false.
- [ ] **Step 2: Chạy** `cargo test` → FAIL.
- [ ] **Step 3: Viết** `reach.rs` (HTTP client: `reqwest` với `rustls`, hoặc `tauri-plugin-http` chỉ phía Rust — chọn bản nhẹ hơn), `retry`, `offline.html`/`offline.js`, `local.json`.
- [ ] **Step 4: Chạy** `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` → PASS.
- [ ] **Step 5: Commit** `feat(desktop): trang offline và kiểm mạng lúc mở`.

### Task 5: CI Windows và tài liệu

**Files:**
- Modify: `.github/workflows/ci.yml`, `docs/architecture.md`, `docs/runbooks/staging.md`, `apps/desktop/README.md`, `.claude/rules/desktop.md` (chỉ nếu chi tiết lệch: capability tách dev/release)

- [ ] **Step 1:** Job `desktop` (`runs-on: windows-latest`), chạy khi PR đổi `apps/desktop/**` hoặc `packages/platform/**` (dùng `dorny/paths-filter` hoặc job riêng có `paths` — chọn cách không bắt `check` chờ); bước: checkout, `dtolnay/rust-toolchain@stable` (components `clippy, rustfmt`), `Swatinem/rust-cache` (workspaces `apps/desktop/src-tauri`), `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cargo build`. Không secret, không bundle.
- [ ] **Step 2:** `architecture.md`: bỏ "(chưa dựng)" ở `apps/desktop`, `packages/platform`, môi trường Local Desktop; thêm đoạn Mốc 14a (file, capability, `saveBlob` → platform); ghi 14b (đóng gói, `packaging/msix/`, `tauri.store.conf.json`, `release-desktop.yml`) vẫn chưa dựng. `staging.md` dòng "Bảo vệ": Vercel Authentication đã tắt 2026-12-15 (người dùng tắt), site chỉ còn mật khẩu app bảo vệ. `README.md` desktop: yêu cầu (Rust, MSVC, WebView2), chạy `pnpm turbo dev --filter=@ts24-htkh/web` rồi `pnpm --filter @ts24-htkh/desktop dev`, danh sách plugin và quyền.
- [ ] **Step 3: Chạy** `pnpm turbo lint typecheck test`, `pnpm depcruise` → PASS, sạch.
- [ ] **Step 4: Commit** `ci(desktop): job Windows kiểm Rust; docs Mốc 14a`.

### Task 6: Kiểm tay trên Windows 11 và review nhánh

- [ ] **Step 1:** Bật web local, chạy `pnpm --filter @ts24-htkh/desktop dev`. Kiểm và chụp cửa sổ app (lưu `docs/superpowers/specs/moc-14-shots/14a/`): đăng nhập; tải WR ở `/reports` (hộp thoại hiện tên có dấu, file mở được); bấm Hủy; link ngoài (ví dụ link TS24) mở trình duyệt; tắt web local rồi mở lại app → `offline.html`; bật lại web → "Thử lại" vào trang đăng nhập.
- [ ] **Step 2:** Build release không bundle (`pnpm --filter @ts24-htkh/desktop tauri build --no-bundle`), chạy exe: mở `https://ts24-htkh.vercel.app/` (cần Vercel Auth đã tắt; nếu chưa, app sẽ mở trình duyệt ngoài tới `vercel.com` — báo người dùng), DevTools không mở được (F12, chuột phải).
- [ ] **Step 3:** `graphify update .`; review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: viết test fail trước rồi sửa.
- [ ] **Step 4:** Báo người dùng: đã làm, ảnh chụp, chưa kiểm (Windows 10, bản cài, Store — 14b). Không push khi chưa được đồng ý.
