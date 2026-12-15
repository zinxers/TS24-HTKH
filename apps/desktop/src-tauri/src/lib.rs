mod nav;
mod reach;

use nav::{classify, web_url, Nav};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use url::Url;

/// Mở link ngoài bằng trình duyệt mặc định. Chỉ http(s), mailto: không giao scheme lạ cho Windows.
fn open_external(url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

fn open_main(app: &AppHandle, start: WebviewUrl) -> tauri::Result<()> {
    let nav_web = web_url();
    // `tauri dev` phục vụ frontendDist ở server riêng (127.0.0.1:1430): đó là origin local của app.
    // Bản build không có devUrl nên giá trị này là None.
    let dev = app.config().build.dev_url.clone();
    WebviewWindowBuilder::new(app, "main", start)
        .title("TS24-HTKH")
        .inner_size(1440.0, 900.0)
        .min_inner_size(1024.0, 640.0)
        .on_navigation(move |url| {
            if dev.as_ref().is_some_and(|d| d.origin() == url.origin()) {
                return true;
            }
            match classify(url, &nav_web) {
                Nav::Allow => true,
                Nav::External => {
                    open_external(url);
                    false
                }
            }
        })
        .on_new_window(|url, _features| {
            open_external(&url);
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

/// Nút "Thử lại" của offline.html: web lên thì chuyển cửa sổ sang web.
#[tauri::command]
async fn retry(window: WebviewWindow) -> bool {
    let web = web_url();
    reach::check(&web).await && window.navigate(web).is_ok()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(tauri::generate_handler![retry])
        .setup(|app| {
            let handle = app.handle().clone();
            // Kiểm mạng (tối đa 5 s) ngoài luồng UI rồi mới dựng cửa sổ.
            tauri::async_runtime::spawn(async move {
                let web = web_url();
                let start = if reach::check(&web).await {
                    WebviewUrl::External(web)
                } else {
                    WebviewUrl::App("offline.html".into())
                };
                if let Err(e) = open_main(&handle, start) {
                    eprintln!("không mở được cửa sổ: {e}");
                    handle.exit(1);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("không chạy được app TS24-HTKH");
}

#[cfg(test)]
mod tests {
    // devUrl biến localhost:3000 thành origin local: remote-dev không khớp, web dev gọi được `retry`.
    #[test]
    fn cau_hinh_dev_khong_co_dev_url() {
        let dev = include_str!("../tauri.dev.conf.json");
        assert!(!dev.contains("devUrl"));
        assert!(dev.contains(r#""capabilities": ["remote-dev", "local"]"#));
    }
}
