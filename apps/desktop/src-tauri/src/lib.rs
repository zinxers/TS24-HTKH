mod nav;

use nav::{classify, web_url, Nav};
use tauri::webview::NewWindowResponse;
use tauri::{WebviewUrl, WebviewWindowBuilder};
use url::Url;

/// Mở link ngoài bằng trình duyệt mặc định. Chỉ http(s), mailto: không giao scheme lạ cho Windows.
fn open_external(url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let web = web_url();
            let nav_web = web.clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(web))
                .title("TS24-HTKH")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1024.0, 640.0)
                .on_navigation(move |url| match classify(url, &nav_web) {
                    Nav::Allow => true,
                    Nav::External => {
                        open_external(url);
                        false
                    }
                })
                .on_new_window(|url, _features| {
                    open_external(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("không chạy được app TS24-HTKH");
}
