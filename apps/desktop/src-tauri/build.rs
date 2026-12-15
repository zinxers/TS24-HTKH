fn main() {
    // Khai báo lệnh app để Tauri sinh quyền `allow-retry` và bật ACL cho lệnh app
    // (chỉ capability nào liệt kê quyền này mới gọi được `retry`).
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["retry"])),
    )
    .expect("tauri-build lỗi");
}
