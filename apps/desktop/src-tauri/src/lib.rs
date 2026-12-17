mod nav;
mod reach;
mod update;

use nav::{classify, offline_url, web_url, Nav};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use url::Url;

/// Mở link ngoài bằng trình duyệt mặc định. Chỉ http(s), mailto: không giao scheme lạ cho Windows.
fn open_external(url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

/// Origin của devUrl chỉ được tin ở bản debug: devUrl lọt vào tauri.conf.json cũng không nới điều hướng của bản release.
fn is_dev_origin(dev: Option<&Url>, url: &Url, debug: bool) -> bool {
    debug && dev.is_some_and(|d| d.origin() == url.origin())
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
            if is_dev_origin(dev.as_ref(), url, cfg!(debug_assertions)) {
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(tauri::generate_handler![retry])
        .on_window_event({
            // Đang mở hộp thoại thì bỏ qua lệnh đóng tiếp theo: không chồng nhiều hộp.
            let asking = Arc::new(AtomicBool::new(false));
            move |window, event| {
                // Đóng cửa sổ (nút X, Alt+F4) phải được xác nhận: tránh tắt lầm khi đang nhập báo cáo hoặc chạy lô ticket.
                // destroy() không phát lại CloseRequested nên không hỏi hai lần.
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    if asking.swap(true, Ordering::SeqCst) {
                        return;
                    }
                    let w = window.clone();
                    let asking = asking.clone();
                    window
                        .dialog()
                        .message("Thoát TS24-HTKH? Dữ liệu chưa gửi (nếu có) sẽ mất.")
                        .title("Xác nhận thoát")
                        .kind(MessageDialogKind::Warning)
                        .buttons(MessageDialogButtons::OkCancelCustom(
                            "Thoát".into(),
                            "Ở lại".into(),
                        ))
                        .show(move |quit| {
                            asking.store(false, Ordering::SeqCst);
                            if quit {
                                let _ = w.destroy();
                            }
                        });
                }
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            // Mở trên updating.html, kiểm cập nhật (5 s), kiểm mạng (5 s) rồi mới chuyển trang; ngoài luồng UI.
            tauri::async_runtime::spawn(async move {
                if let Err(e) = open_main(&handle, WebviewUrl::App("updating.html".into())) {
                    eprintln!("không mở được cửa sổ: {e}");
                    handle.exit(1);
                    return;
                }
                let Some(window) = handle.get_webview_window("main") else {
                    return;
                };
                update::run_update(&handle, &window).await;
                // Không để chữ "kiểm tra bản mới" còn hiện trong 5 giây kiểm mạng.
                update::set_status(&window, "Đang kiểm tra kết nối…");
                let web = web_url();
                let target = if reach::check(&web).await {
                    web
                } else {
                    offline_url(
                        handle
                            .config()
                            .build
                            .dev_url
                            .as_ref()
                            .filter(|_| cfg!(debug_assertions)),
                    )
                };
                let _ = window.navigate(target);
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("không chạy được app TS24-HTKH");
}

#[cfg(test)]
mod tests {
    use super::is_dev_origin;
    use url::Url;

    #[test]
    fn dev_origin_chi_o_ban_debug() {
        let dev = Url::parse("http://127.0.0.1:1430/").unwrap();
        let page = Url::parse("http://127.0.0.1:1430/offline.html").unwrap();
        assert!(is_dev_origin(Some(&dev), &page, true));
        assert!(!is_dev_origin(Some(&dev), &page, false));
        assert!(!is_dev_origin(None, &page, true));
    }

    // devUrl biến localhost:3000 thành origin local: remote-dev không khớp, web dev gọi được `retry`.
    #[test]
    fn cau_hinh_dev_khong_co_dev_url() {
        let dev = include_str!("../tauri.dev.conf.json");
        assert!(!dev.contains("devUrl"));
        assert!(dev.contains(r#""capabilities": ["remote-dev", "local"]"#));
    }

    #[test]
    fn cau_hinh_ban_cai_va_updater() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["bundle"]["active"], true);
        assert_eq!(conf["bundle"]["targets"], serde_json::json!(["nsis"]));
        assert_eq!(conf["bundle"]["createUpdaterArtifacts"], true);
        assert_eq!(
            conf["bundle"]["windows"]["nsis"]["installMode"],
            "currentUser"
        );
        let up = &conf["plugins"]["updater"];
        assert_eq!(
            up["endpoints"],
            serde_json::json!([
                "https://github.com/zinxers/TS24-HTKH/releases/latest/download/latest.json"
            ])
        );
        assert_eq!(up["windows"]["installMode"], "passive");
        assert!(up["pubkey"].as_str().is_some_and(|k| k.len() > 40));
        assert_eq!(conf["version"], "0.0.0");
    }

    // Trang local chỉ nạp script/style từ file: CSP không cần 'unsafe-inline'.
    #[test]
    fn csp_khong_unsafe_inline_va_trang_local_khong_inline() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let csp = conf["app"]["security"]["csp"].as_str().unwrap();
        assert!(!csp.contains("unsafe-inline"));
        for page in [
            include_str!("../../src/offline.html"),
            include_str!("../../src/updating.html"),
        ] {
            assert!(!page.contains("<style") && !page.contains("style="));
            assert_eq!(
                page.matches("<script").count(),
                page.matches("<script src=").count()
            );
            assert!(!has_inline_js(page));
        }
    }

    /// Thuộc tính `on*=` (sau khoảng trắng, dấu nháy hay `/`) hoặc URL `javascript:`: CSP không 'unsafe-inline' sẽ chặn.
    fn has_inline_js(page: &str) -> bool {
        let p = page.to_ascii_lowercase();
        let b = p.as_bytes();
        p.contains("javascript:")
            || p.match_indices("on").any(|(i, _)| {
                if i == 0 || !(b[i - 1].is_ascii_whitespace() || b"\"'/".contains(&b[i - 1])) {
                    return false;
                }
                let rest = &p[i + 2..];
                let name = rest.len()
                    - rest
                        .trim_start_matches(|c: char| c.is_ascii_alphabetic())
                        .len();
                name > 0 && rest[name..].trim_start().starts_with('=')
            })
    }

    #[test]
    fn nhan_ra_moi_handler_on_va_url_javascript() {
        assert!(has_inline_js(r#"<button onkeydown="x()">"#));
        assert!(has_inline_js("<body\n  onload = 'x()'>"));
        assert!(has_inline_js(r#"<a href="javascript:x()">"#));
        assert!(has_inline_js(r#"<a x="b"onclick="x()">"#));
        assert!(has_inline_js("<a/onclick=x()>"));
        assert!(!has_inline_js(
            r#"<span class="online" data-x="on">Đang tải</span>"#
        ));
    }

    #[test]
    fn capability_khong_cap_quyen_updater_cho_js() {
        for c in [
            include_str!("../capabilities/remote.json"),
            include_str!("../capabilities/remote-dev.json"),
            include_str!("../capabilities/local.json"),
        ] {
            assert!(!c.contains("updater:") && !c.contains("process:"));
        }
    }
}
