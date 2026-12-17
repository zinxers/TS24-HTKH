//! Kiểm và cài bản mới lúc mở app. Lỗi ở bất kỳ bước nào chỉ bỏ qua: không bao giờ chặn mở web.
use std::time::Duration;
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_updater::UpdaterExt;

const CHECK_TIMEOUT: Duration = Duration::from_secs(5);

/// Tải treo không được giữ cửa sổ ở trang "đang cập nhật" mãi.
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);

/// Chạy `fut` tối đa `limit`; quá giờ trả `None`.
async fn within<F: std::future::Future>(limit: Duration, fut: F) -> Option<F::Output> {
    tokio::time::timeout(limit, fut).await.ok()
}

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

/// Chữ được thoát thành chuỗi JSON nên không lọt JS.
fn status_script(text: &str) -> String {
    format!(
        "document.getElementById('status').textContent={}",
        serde_json::Value::from(text)
    )
}

/// Đổi dòng trạng thái của updating.html; trang khác không có `#status` thì bỏ qua.
pub fn set_status(window: &WebviewWindow, text: &str) {
    let _ = window.eval(status_script(text));
}

fn show(window: &WebviewWindow, version: &str) {
    if is_version(version) {
        set_status(window, &format!("Đang cập nhật lên {version}…"));
    }
}

pub async fn run_update(app: &AppHandle, window: &WebviewWindow) {
    if cfg!(debug_assertions) {
        return;
    }
    let Ok(updater) = app.updater() else { return };
    let checked = match within(CHECK_TIMEOUT, updater.check()).await {
        Some(Ok(update)) => Ok(update),
        _ => Err(()),
    };
    if decide(
        checked
            .as_ref()
            .map(|u| u.as_ref().map(|u| u.version.clone()))
            .map_err(|_| ()),
    ) == Next::Continue
    {
        return;
    }
    let Ok(Some(update)) = checked else { return };
    show(window, &update.version);
    eprintln!("cập nhật lên {}", update.version);
    // Cài lỗi (mạng, chữ ký sai) hoặc treo quá giờ cũng đi tiếp: app mở web như thường.
    let _ = within(
        DOWNLOAD_TIMEOUT,
        update.download_and_install(|_, _| {}, || {}),
    )
    .await;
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
    #[tokio::test(start_paused = true)]
    async fn tai_treo_thi_bi_cat_va_di_tiep() {
        assert!(DOWNLOAD_TIMEOUT <= Duration::from_secs(600));
        let r = within(DOWNLOAD_TIMEOUT, std::future::pending::<()>()).await;
        assert!(r.is_none());
    }
    #[tokio::test(start_paused = true)]
    async fn tai_xong_kip_gio_thi_lay_ket_qua() {
        assert_eq!(within(DOWNLOAD_TIMEOUT, async { 7 }).await, Some(7));
    }
    #[test]
    fn chu_trang_thai_duoc_thoat_thanh_chuoi_js() {
        assert_eq!(
            status_script("Đang kiểm tra kết nối…"),
            r#"document.getElementById('status').textContent="Đang kiểm tra kết nối…""#
        );
        assert!(status_script(r#"a"</x>"#).ends_with(r#"="a\"</x>""#));
    }
    #[test]
    fn chi_nhan_chuoi_phien_ban() {
        assert!(is_version("0.1.1"));
        assert!(!is_version("1.0<script>"));
        assert!(!is_version(""));
    }
}
