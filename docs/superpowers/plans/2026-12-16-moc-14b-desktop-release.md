# Mốc 14b: Phát hành app desktop (NSIS + tự cập nhật) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bản cài NSIS `currentUser` cho app Tauri, app tự cập nhật từ GitHub Releases lúc mở, phát hành bằng tag `desktop-vX.Y.Z`.

**Architecture:** `tauri-plugin-updater` gọi chỉ từ Rust trong `setup`: cửa sổ mở trên `updating.html` → kiểm cập nhật → kiểm mạng (14a) → điều hướng. Workflow `release-desktop.yml` dùng `tauri-apps/tauri-action` build, ký gói cập nhật bằng khóa minisign trong GitHub Secrets, đăng Release kèm `latest.json`.

**Tech Stack:** Tauri 2, Rust, `tauri-plugin-updater` 2, NSIS, GitHub Actions (`windows-latest`), vitest (test repo gốc).

**Spec:** `docs/superpowers/specs/2026-12-16-moc-14b-desktop-release-design.md`

## Global Constraints

- Miễn phí: không ký code Authenticode, không MSIX/Store, không MSI, không `tauri.store.conf.json`.
- Updater chỉ gọi từ Rust; **không** thêm quyền `updater:*`/`process:*` vào `capabilities/{remote,remote-dev,local}.json`.
- Endpoint: `https://github.com/zinxers/TS24-HTKH/releases/latest/download/latest.json`. `plugins.updater.windows.installMode: "passive"`.
- `bundle.targets: ["nsis"]`, `bundle.createUpdaterArtifacts: true`, `bundle.windows.nsis.installMode: "currentUser"`.
- Tag phát hành chỉ `desktop-vX.Y.Z` (regex `^desktop-v[0-9]+\.[0-9]+\.[0-9]+$`); tag mốc `v*` không kích hoạt workflow.
- `version` trong repo giữ `0.0.0` (`tauri.conf.json`, `Cargo.toml`); workflow ghi đè `tauri.conf.json` trong runner, không commit.
- Khóa bí mật updater chỉ ở GitHub Secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` và bản sao của người dùng; không vào repo, log, chat.
- Bản debug (`tauri dev`) không kiểm cập nhật.
- Lỗi cập nhật (mạng, hết giờ, chữ ký sai, GitHub lỗi) không chặn mở app.
- Đẩy tag/tạo Release = đăng công khai: hỏi người dùng trước mỗi lần.
- Mỗi task một commit, message đúng như ghi. Conventional Commits, LF, tiếng Việt có dấu.

## Review Focus

- Máy không có mạng lúc mở app → bước kiểm cập nhật hết giờ rồi tới `offline.html`, tổng chờ không quá ~10 s (5 s cập nhật + 5 s mạng). Test: hàm quyết định với kết quả `Err`/timeout → đi tiếp (Task 2).
- `latest.json` có phiên bản bằng hoặc thấp hơn bản đang chạy → không cài (updater tự so; Task 2 test hàm quyết định với `None`).
- Tải xong nhưng cài lỗi / chữ ký sai → app vẫn mở web, không treo ở `updating.html` (Task 2 test nhánh lỗi `download_and_install`).
- Ai đó đổi capability thêm quyền updater cho JS → test cấu hình bắt (Task 1).
- Tag dạng `v0.14.0` hoặc `desktop-v0.1.0-rc1` → workflow không chạy / dừng ở bước kiểm tag (Task 3 test đọc YAML).

---

### Task 0: Khóa ký updater (người dùng làm)

**Đã xong (2026-12-16):** người dùng đã tạo khóa và đặt cả hai Secrets. Khóa công khai cho `plugins.updater.pubkey`:

```
dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IENFRjlDN0FDQUNGMzc2NTAKUldSUWR2T3NyTWY1enFVSVlOZW1yNmlncVljcysyR3hOY2EydjdqMDRPTXY3VjV4K2w2SWhhMU8K
```

Không code. Dừng, nhờ người dùng:

- [ ] **Step 1:** Người dùng chạy `pnpm --filter @ts24-htkh/desktop tauri signer generate -w "$HOME/.tauri/ts24-htkh.key"`, tự đặt mật khẩu.
- [ ] **Step 2:** Người dùng thêm GitHub Secrets `TAURI_SIGNING_PRIVATE_KEY` (nội dung file `.key`) và `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; cất bản sao khóa ngoài repo.
- [ ] **Step 3:** Người dùng gửi **khóa công khai** (file `.key.pub`, công khai được) để Task 1 dùng. Không nhận khóa bí mật qua chat.

### Task 1: Cấu hình NSIS + updater

**Files:**
- Modify: `apps/desktop/src-tauri/Cargo.toml` (thêm `tauri-plugin-updater = "2"`), `Cargo.lock`
- Modify: `apps/desktop/src-tauri/tauri.conf.json`
- Modify: `apps/desktop/src-tauri/src/lib.rs` (chỉ khối `#[cfg(test)]`)

**Interfaces:**
- Produces: config `plugins.updater` đọc được bởi `tauri_plugin_updater::Builder::new().build()` (Task 2).

- [ ] **Step 1: Test cấu hình fail** trong `lib.rs` tests, cùng kiểu `cau_hinh_dev_khong_co_dev_url`:

```rust
#[test]
fn cau_hinh_ban_cai_va_updater() {
    let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert_eq!(conf["bundle"]["active"], true);
    assert_eq!(conf["bundle"]["targets"], serde_json::json!(["nsis"]));
    assert_eq!(conf["bundle"]["createUpdaterArtifacts"], true);
    assert_eq!(conf["bundle"]["windows"]["nsis"]["installMode"], "currentUser");
    let up = &conf["plugins"]["updater"];
    assert_eq!(up["endpoints"], serde_json::json!(["https://github.com/zinxers/TS24-HTKH/releases/latest/download/latest.json"]));
    assert_eq!(up["windows"]["installMode"], "passive");
    assert!(up["pubkey"].as_str().is_some_and(|k| k.len() > 40));
    assert_eq!(conf["version"], "0.0.0");
}

#[test]
fn capability_khong_cap_quyen_updater_cho_js() {
    for c in [include_str!("../capabilities/remote.json"), include_str!("../capabilities/remote-dev.json"), include_str!("../capabilities/local.json")] {
        assert!(!c.contains("updater:") && !c.contains("process:"));
    }
}
```

(`serde_json` thêm vào `[dev-dependencies]` nếu chưa có qua tauri.)

- [ ] **Step 2:** `cargo test` (trong `apps/desktop/src-tauri`) → `cau_hinh_ban_cai_va_updater` FAIL.
- [ ] **Step 3:** Sửa `tauri.conf.json` theo Global Constraints; pubkey từ Task 0; thêm `bundle.publisher: "TS24-HTKH"`, `copyright`, `shortDescription`; NSIS `languages` tiếng Việt nếu Tauri hỗ trợ (`Vietnamese`), không thì bỏ. Đăng ký `.plugin(tauri_plugin_updater::Builder::new().build())` trong `run()`.
- [ ] **Step 4:** `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` → PASS.
- [ ] **Step 5:** Build thử local: đặt `TAURI_SIGNING_PRIVATE_KEY`/`_PASSWORD` trong phiên shell của người dùng (người dùng tự đặt), `pnpm --filter @ts24-htkh/desktop tauri build` → có `target/release/bundle/nsis/TS24-HTKH_0.0.0_x64-setup.exe` và `.sig`. Không có khóa thì ghi rõ bước này chưa chạy.
- [ ] **Step 6: Commit** `feat(desktop): đóng gói NSIS currentUser, cấu hình updater`.

### Task 2: Kiểm cập nhật lúc mở app + `updating.html`

**Files:**
- Create: `apps/desktop/src-tauri/src/update.rs`, `apps/desktop/src/updating.html`, `apps/desktop/src/updating.js` (nếu cần)
- Modify: `apps/desktop/src-tauri/src/lib.rs`

**Interfaces:**
- Consumes: plugin updater (Task 1), `reach::check`, `web_url`, `open_main` (14a).
- Produces:
  - `pub enum Next { Continue, Install }` và `pub fn decide(found: Result<Option<String>, ()>) -> Next` (thuần: `Ok(Some(_))` → `Install`, còn lại → `Continue`).
  - `pub async fn run_update(app: &AppHandle, window: &WebviewWindow) -> ()`: debug thì return ngay; `updater().check()` bọc `tokio::time::timeout`/`async_runtime` 5 s (tính cả redirect); `Install` → báo trang "Đang cập nhật lên X.Y.Z…" → `download_and_install`; mọi lỗi → return để đi tiếp. Không log gì ngoài phiên bản.

- [ ] **Step 1: Test fail** trong `update.rs`:

```rust
#[test] fn co_ban_moi_thi_cai() { assert!(matches!(decide(Ok(Some("0.1.1".into()))), Next::Install)); }
#[test] fn khong_co_ban_moi_thi_di_tiep() { assert!(matches!(decide(Ok(None)), Next::Continue)); }
#[test] fn loi_hoac_het_gio_thi_di_tiep() { assert!(matches!(decide(Err(())), Next::Continue)); }
```

- [ ] **Step 2:** `cargo test update` → FAIL (chưa có module).
- [ ] **Step 3:** Viết `decide`, `run_update`. Đổi `setup`: tạo cửa sổ `main` bằng `open_main(&handle, WebviewUrl::App("updating.html".into()))` → `update::run_update` → `reach::check` → `window.navigate(web)` hoặc sang `offline.html`. Giữ nguyên `on_navigation`, `on_new_window`, `is_dev_origin`, `window_state`. Cài lỗi sau khi tải → vẫn đi tiếp.
- [ ] **Step 4:** `updating.html`: copy cấu trúc/CSS của `offline.html`, chữ "Đang kiểm tra bản mới…"; Rust đổi chữ bằng `window.eval` gán `textContent` của một phần tử cố định (chỉ chuỗi phiên bản đã kiểm semver, không HTML). Không gọi `invoke`, không cần quyền mới.
- [ ] **Step 5:** `cargo test`, clippy, fmt → PASS. `pnpm --filter @ts24-htkh/desktop dev:desktop` (web local chạy trước) → app mở web như 14a, không hiện lỗi updater (debug bỏ qua).
- [ ] **Step 6: Commit** `feat(desktop): tự kiểm và cài bản mới lúc mở app`.

### Task 3: Workflow `release-desktop.yml`

**Files:**
- Create: `.github/workflows/release-desktop.yml`, `tests/release-desktop-workflow.test.ts`

**Interfaces:**
- Consumes: secrets Task 0, config Task 1.

- [ ] **Step 1: Test fail** (vitest, đọc YAML bằng `yaml` nếu đã có trong repo, không thì regex trên text):

```ts
describe('release-desktop.yml', () => {
  it('chỉ chạy với tag desktop-v*, không với v*', () => {
    expect(wf.on.push.tags).toEqual(['desktop-v*']);
    expect(wf.on.push.branches).toBeUndefined();
  });
  it('kiểm tag đúng X.Y.Z trước khi build', () => {
    expect(text).toContain('^desktop-v[0-9]+\\.[0-9]+\\.[0-9]+$');
  });
  it('dùng tauri-action, secret ký, chỉ job có contents: write', () => {
    expect(text).toContain('tauri-apps/tauri-action');
    expect(text).toContain('secrets.TAURI_SIGNING_PRIVATE_KEY');
    expect(wf.permissions?.contents).not.toBe('write');
  });
});
```

- [ ] **Step 2:** `pnpm vitest run tests/release-desktop-workflow.test.ts` → FAIL.
- [ ] **Step 3:** Viết workflow: `on: push: tags: ['desktop-v*']` + `workflow_dispatch` (build không đăng: `tauri-action` không có `tagName` khi `github.event_name == 'workflow_dispatch'`, hoặc job đăng có `if` theo tag). `permissions: {}` ở gốc, `contents: write` ở job. Bước: checkout → pnpm/Node (như `ci.yml`) → Rust + `Swatinem/rust-cache` → `pnpm install --frozen-lockfile` → kiểm tag regex → `cargo test` (working-directory `apps/desktop/src-tauri`) → ghi `version` vào `tauri.conf.json` bằng PowerShell `ConvertFrom-Json`/`ConvertTo-Json` hoặc `jq` → `tauri-action` với `projectPath: apps/desktop`, `tagName: ${{ github.ref_name }}`, `releaseName: 'TS24-HTKH ${{ github.ref_name }}'`, `releaseDraft: false`, `prerelease: false`, `includeUpdaterJson: true`, env `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, `GITHUB_TOKEN`. `timeout-minutes: 40`.
- [ ] **Step 4:** Test PASS; `pnpm turbo lint typecheck test`, `pnpm depcruise` → sạch.
- [ ] **Step 5: Commit** `ci(desktop): workflow phát hành bản cài theo tag desktop-v*`.

### Task 4: Tài liệu

**Files:**
- Create: `docs/adr/0013-phat-hanh-desktop-nsis-khong-ky.md`, `docs/runbooks/phat-hanh-desktop.md`
- Modify: `docs/adr/0004-ky-code-mien-phi.md` (Trạng thái: "Bị thay thế bởi ADR-0013"), `docs/architecture.md`, `.claude/rules/desktop.md` (mục "Ký code và phát hành"), `.claude/rules/ci-cd.md` (dòng `release-desktop.yml`), `CLAUDE.md` (mục Git: tag mốc `v*` tách tag `desktop-v*`), `apps/desktop/README.md`

- [ ] **Step 1:** ADR-0013 theo mẫu `0000-mau-adr.md`: bối cảnh (miễn phí, nghiên cứu nội bộ), quyết định (NSIS currentUser, updater minisign, GitHub Releases, không ký code), hệ quả (SmartScreen lần cài đầu, mất khóa = cài lại tay), bảng phương án như spec.
- [ ] **Step 2:** Runbook: tạo khóa (Task 0), đặt Secrets, phát hành (`git tag -a desktop-vX.Y.Z -m ...`, push tag sau khi người dùng đồng ý), kiểm Release có `*-setup.exe`, `.sig`, `latest.json`; không xóa Release mới nhất; mất khóa; đoạn hướng dẫn người dùng cài (tải, "More info" → "Run anyway", hoặc lấy từ ổ chung).
- [ ] **Step 3:** `architecture.md`: bỏ `tauri.store.conf.json`, `packaging/msix/`; thêm `update.rs`, `updating.html`, `release-desktop.yml` vào cây và đoạn Mốc 14; bỏ nhãn "(chưa dựng)" của `release-desktop.yml`.
- [ ] **Step 4:** `pnpm turbo lint typecheck test` → PASS (có test chặn token cũ, không ảnh hưởng). `graphify update .`
- [ ] **Step 5: Commit** `docs(desktop): ADR-0013 phát hành NSIS không ký; runbook phát hành`.

### Task 5: Kiểm thử thật và review

- [ ] **Step 1:** Cài bản build local (Task 1 Step 5) trên máy người dùng **không chạy quyền admin**: cài xong mở app, có lối tắt Start Menu, vào web. Rút mạng, mở app → `offline.html` trong ~10 s.
- [ ] **Step 2:** Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: test fail trước rồi sửa.
- [ ] **Step 3:** Hỏi người dùng trước khi push nhánh / mở PR. Sau merge: hỏi trước khi đẩy tag `desktop-v0.1.0` (đăng Release công khai); kiểm Release; cài từ Release.
- [ ] **Step 4:** Hỏi trước khi đẩy `desktop-v0.1.1`; mở app đã cài → tự lên 0.1.1; ghi lại: app có tự mở lại sau cài không, SmartScreen có hiện với bản cập nhật không. Không tự mở lại → task sửa mới (test trước).
- [ ] **Step 5:** Báo người dùng: đã làm, ảnh chụp (`docs/superpowers/specs/moc-14-shots/14b/`), chưa kiểm (Windows 10, máy không có WebView2, SmartScreen trên máy khác).
