# Mốc 14a: App desktop Windows (vỏ Tauri 2)

- Ngày: 2026-12-15 · Trạng thái: chờ duyệt
- Nguồn: ADR-0003 (vỏ mỏng), ADR-0004 (ký code), `.claude/rules/desktop.md`

## Mục đích

Nhân viên mở TS24-HTKH như một app Windows, không phải nhớ URL hay giữ tab trình duyệt.
Giao diện, tài khoản, quyền giữ nguyên như web. Đổi giao diện chỉ cần deploy web.

## Quyết định của người dùng

- App mở thẳng `https://ts24-htkh.vercel.app/`.
- Tắt Vercel Authentication để app (và trình duyệt) vào thẳng trang đăng nhập TS24-HTKH.
  Người dùng tự tắt trong Vercel dashboard (Project → Settings → Deployment Protection).
  Sau khi tắt, site chỉ còn mật khẩu app bảo vệ: cookie `__Host-` `httpOnly`/`Secure`, `requireUser()` mọi route,
  khóa đăng nhập 15 phút sau nhiều lần sai (`auth.service.ts`).
- Phát hành (MSIX/Store hay MSI + updater, ký code) **không** thuộc mốc này: Mốc 14b, chỉ làm khi người dùng yêu cầu.

## Mục tiêu

1. `pnpm --filter @ts24-htkh/desktop tauri dev` mở cửa sổ app trỏ URL theo môi trường.
2. Tải file (WR/MR/QR, đối soát, lịch, kế hoạch năm, mẫu Excel TS24) trong app: hiện hộp thoại "Lưu thành…", ghi đúng file.
3. Link ra tên miền khác mở bằng trình duyệt mặc định.
4. Mất mạng: hiện trang offline có nút "Thử lại".
5. Bản release: CSP bật, DevTools tắt.
6. CI kiểm phần Rust trên Windows.

## Không làm

- Đóng gói, ký, phát hành, updater, Microsoft Store (Mốc 14b).
- Thông báo, khay hệ thống, mở link qua plugin (chưa có nhu cầu; thêm quyền phải hỏi người dùng).
- Tên miền riêng, môi trường production riêng.
- Sửa giao diện web ngoài chỗ tải file.

## Hỏng nếu

- Có secret, URL DB hay key trong file cài hoặc repo desktop.
- Trang ở tên miền lạ gọi được quyền native.
- Web trên trình duyệt đổi hành vi tải file.

## Phương án đã cân nhắc

| Phương án | Đánh đổi | Chọn |
|---|---|---|
| Vỏ mỏng mở URL web (ADR-0003) | Cần mạng; một bộ giao diện | ✔ |
| Đóng gói giao diện vào app | Cần token, CORS, versioning API | ✘ (ADR-0003) |
| Lưu file: plugin `dialog` + `fs` | Quyền chuẩn của Tauri, ít Rust | ✔ |
| Lưu file: lệnh Rust tự viết (`save_file`) | Ít quyền hơn nhưng tự kiểm đầu vào | ✘ (luật: Rust chỉ khi plugin không đủ) |
| Để WebView2 tự tải `<a download>` | Không hỏi chỗ lưu, hành vi không rõ | ✘ |

## Thiết kế

### `apps/desktop`

```
apps/desktop/
├─ package.json            scripts: tauri (CLI), devDependency @tauri-apps/cli
├─ src/offline.html        trang mất mạng, nút "Thử lại" (location về URL web)
└─ src-tauri/
   ├─ Cargo.toml  build.rs  src/main.rs  src/lib.rs
   ├─ tauri.conf.json       cửa sổ chính mở URL web; productName "TS24-HTKH"; identifier vn.com.ts24.htkh
   ├─ capabilities/remote.json
   └─ icons/                sinh bằng `tauri icon` từ apps/web/src/app/icon.svg
```

- URL: bản build trỏ `https://ts24-htkh.vercel.app/`; `tauri dev` trỏ `http://localhost:3000`
  (file cấu hình riêng cho dev, ví dụ `tauri.dev.conf.json` gộp bằng `--config`). Không đọc URL từ biến người dùng sửa được lúc chạy.
- Điều hướng (`lib.rs`, `on_navigation`): cho phép đúng origin URL web; origin khác → mở trình duyệt ngoài
  (crate `tauri-plugin-opener` gọi từ Rust, không cấp quyền opener cho JS), chặn trong cửa sổ.
- Offline: không tải được trang chính (lỗi điều hướng) → hiện `offline.html` đóng gói trong app.
- Cửa sổ: kích thước mặc định 1440×900, tối thiểu 1024×640; nhớ vị trí/kích thước (`tauri-plugin-window-state`, chỉ phía Rust).
- Bảo mật: CSP trong `tauri.conf.json` cho phần đóng gói (`offline.html`); DevTools chỉ ở debug build
  (mặc định của Tauri 2, không bật feature `devtools`).

### `capabilities/remote.json`

```json
{
  "identifier": "remote",
  "remote": { "urls": ["https://ts24-htkh.vercel.app/*", "http://localhost:3000/*"] },
  "windows": ["main"],
  "permissions": ["dialog:allow-save", "fs:allow-write-file"]
}
```

- `http://localhost:3000/*` chỉ có trong cấu hình dev, không nằm trong bản release.
- `fs:allow-write-file` chỉ ghi được đường dẫn người dùng vừa chọn ở hộp thoại lưu (scope fs rỗng; dialog thêm đường dẫn đã chọn vào scope). Builder kiểm lại hành vi này trên Tauri bản đang dùng; nếu dialog không tự mở scope thì dừng và hỏi người dùng (phương án thay: lệnh Rust `save_file`).

### `packages/platform`

```ts
export interface Platform {
  saveFile(data: Blob, fileName: string): Promise<void>;
}
export const webPlatform: Platform;   // <a download> như saveBlob hiện nay
export const tauriPlatform: Platform; // dialog.save → fs.writeFile; người dùng bấm Hủy thì không làm gì
export function getPlatform(): Platform; // '__TAURI_INTERNALS__' in window ? tauri : web
```

- Dependencies: `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-fs`. Không import package nghiệp vụ (depcruise đã có luật).
- Bỏ `PACKAGE_NAME` khung rỗng.
- Web: `apps/web/src/features/reports/saveBlob.ts` gọi `getPlatform().saveFile(...)`; giữ tên hàm để 6 chỗ gọi không đổi.
  `apps/web/package.json` thêm `@ts24-htkh/platform: workspace:*`.
- Interface chỉ có `saveFile`. Thông báo, mở link thêm khi có nhu cầu.

### CI

Job mới `desktop` trên `windows-latest`, chạy khi đổi `apps/desktop/**` hoặc `packages/platform/**`:
`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo build` (debug, không bundle).
Không tạo file cài, không cần secret.

### Tài liệu

- `docs/architecture.md`: bỏ nhãn "(chưa dựng)" ở phần đã dựng; ghi phần 14b còn chưa dựng.
- `docs/runbooks/staging.md`: Vercel Authentication đã tắt.
- `apps/desktop/README.md`: cách chạy `tauri dev`, yêu cầu Rust + MSVC + WebView2.
- Không cần ADR mới (không đổi kiến trúc; đúng ADR-0003). Thêm crate/plugin ghi trong README.

## Kiểm thử

- `packages/platform`: test `getPlatform` chọn đúng bản; `tauriPlatform.saveFile` gọi `save` rồi `writeFile` (mock), Hủy thì không ghi.
- `saveBlob`: test hiện có vẫn đạt.
- Rust: test đơn vị cho hàm quyết định origin được phép (cùng origin / khác origin / `http` vs `https`).
- Tay: `tauri dev` trên Windows 11: đăng nhập, tải WR, link ngoài, rút mạng → offline → thử lại. Ảnh chụp cửa sổ app cho người dùng duyệt.
- Chưa kiểm: Windows 10, bản build release cài trên máy khác (thuộc 14b).

## Để builder tự quyết

Cấu trúc `lib.rs`, cách phát hiện lỗi tải trang để chuyển `offline.html`, tên file cấu hình dev, phiên bản crate.
