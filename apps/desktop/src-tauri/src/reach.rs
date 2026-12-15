use std::time::Duration;

use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
use url::Url;

/// Web coi là lên khi trả 2xx hoặc 3xx; lỗi mạng, hết giờ, 4xx, 5xx là xuống.
pub fn is_up(status: Option<u16>) -> bool {
    matches!(status, Some(200..400))
}

/// GET `url`, không theo redirect, tối đa 5 s. Chạy ở luồng riêng vì ureq là blocking.
pub async fn check(url: &Url) -> bool {
    let url = url.to_string();
    let status = tauri::async_runtime::spawn_blocking(move || {
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(5)))
            .max_redirects(0)
            .http_status_as_error(false)
            // SChannel + kho chứng chỉ Windows: tin đúng những CA mà WebView2 tin.
            .tls_config(
                TlsConfig::builder()
                    .provider(TlsProvider::NativeTls)
                    .root_certs(RootCerts::PlatformVerifier)
                    .build(),
            )
            .build()
            .into();
        agent.get(&url).call().ok().map(|r| r.status().as_u16())
    })
    .await
    .ok()
    .flatten();
    is_up(status)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ma_2xx_3xx_la_len() {
        assert!(is_up(Some(200)));
        assert!(is_up(Some(302)));
    }

    #[test]
    fn loi_hoac_khong_ket_noi_la_xuong() {
        assert!(!is_up(Some(404)));
        assert!(!is_up(Some(503)));
        assert!(!is_up(None));
    }
}
