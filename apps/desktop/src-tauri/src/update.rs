//! Kiểm và cài bản mới lúc mở app. Lỗi ở bất kỳ bước nào chỉ bỏ qua: không bao giờ chặn mở web.
use std::time::Duration;
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_updater::UpdaterExt;

const CHECK_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, PartialEq)]
pub enum Next {
    Continue,
    Install,
}

/// Có bản mới thì cài; không có bản mới, lỗi hoặc hết giờ thì đi tiếp.
pub fn decide(found: Result<Option<String>, ()>) -> Next {
    match found {
        Ok(Some(_)) => Next::Install,
        _ => Next::Continue,
    }
}

/// Chỉ chữ số và dấu chấm: an toàn để chèn vào trang, không lọt HTML/JS.
fn is_version(v: &str) -> bool {
    !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == '.')
}

fn show(window: &WebviewWindow, version: &str) {
    if is_version(version) {
        let _ = window.eval(format!(
            "document.getElementById('status').textContent='Đang cập nhật lên {version}…'"
        ));
    }
}

pub async fn run_update(app: &AppHandle, window: &WebviewWindow) {
    if cfg!(debug_assertions) {
        return;
    }
    let Ok(updater) = app.updater() else { return };
    let found = match tokio::time::timeout(CHECK_TIMEOUT, updater.check()).await {
        Ok(Ok(update)) => Ok(update),
        _ => Err(()),
    };
    let update = found.ok().flatten();
    if decide(Ok(update.as_ref().map(|u| u.version.clone()))) == Next::Continue {
        return;
    }
    let Some(update) = update else { return };
    show(window, &update.version);
    eprintln!("cập nhật lên {}", update.version);
    // Cài lỗi (mạng, chữ ký sai) cũng đi tiếp: hàm trả về, app mở web như thường.
    let _ = update.download_and_install(|_, _| {}, || {}).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn co_ban_moi_thi_cai() {
        assert_eq!(decide(Ok(Some("0.1.1".into()))), Next::Install);
    }
    #[test]
    fn khong_co_ban_moi_thi_di_tiep() {
        assert_eq!(decide(Ok(None)), Next::Continue);
    }
    #[test]
    fn loi_hoac_het_gio_thi_di_tiep() {
        assert_eq!(decide(Err(())), Next::Continue);
    }
    #[test]
    fn chi_nhan_chuoi_phien_ban() {
        assert!(is_version("0.1.1"));
        assert!(!is_version("1.0<script>"));
        assert!(!is_version(""));
    }
}
