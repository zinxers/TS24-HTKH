use url::Url;

/// URL web của môi trường đang chạy: `tauri dev` trỏ local, bản build trỏ production.
pub fn web_url() -> Url {
    let raw = if cfg!(debug_assertions) {
        "http://localhost:3000"
    } else {
        "https://ts24-htkh.vercel.app/"
    };
    Url::parse(raw).expect("URL web hằng số luôn hợp lệ")
}

/// Trang offline local. Dựng cố định, không lấy từ `window.url()`: khi mất mạng hai bước kiểm lỗi ngay,
/// lúc đó cửa sổ có thể chưa nạp xong `updating.html` (URL còn `about:blank`).
/// `dev`: origin `tauri dev` phục vụ frontendDist; bản build dùng origin Windows `http://tauri.localhost`.
pub fn offline_url(dev: Option<&Url>) -> Url {
    let base = dev
        .cloned()
        .unwrap_or_else(|| Url::parse("http://tauri.localhost/").expect("URL hằng số luôn hợp lệ"));
    base.join("offline.html")
        .expect("đường dẫn tương đối hằng số luôn hợp lệ")
}

#[derive(Debug, PartialEq, Eq)]
pub enum Nav {
    Allow,
    External,
}

/// Chỉ cho điều hướng trong cửa sổ khi cùng origin web hoặc origin nội bộ của app.
pub fn classify(target: &Url, web: &Url) -> Nav {
    // `tauri://` là scheme không đặc biệt nên origin() mờ (opaque): so scheme, host, port.
    let internal = target.port().is_none()
        && matches!(
            (target.scheme(), target.host_str()),
            ("tauri", Some("localhost")) | ("http", Some("tauri.localhost"))
        );
    if internal || target.origin() == web.origin() {
        Nav::Allow
    } else {
        Nav::External
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn web() -> Url {
        Url::parse("https://ts24-htkh.vercel.app/").unwrap()
    }

    fn check(target: &str) -> Nav {
        classify(&Url::parse(target).unwrap(), &web())
    }

    #[test]
    fn cho_phep_cung_origin_web() {
        assert_eq!(
            check("https://ts24-htkh.vercel.app/reports?x=1"),
            Nav::Allow
        );
    }

    #[test]
    fn cho_phep_origin_noi_bo_cua_app() {
        assert_eq!(check("tauri://localhost/offline.html"), Nav::Allow);
        assert_eq!(check("http://tauri.localhost/offline.html"), Nav::Allow);
    }

    #[test]
    fn origin_gia_mao_hoac_khac_la_ngoai() {
        assert_eq!(
            check("https://ts24-htkh.vercel.app.evil.com/"),
            Nav::External
        );
        assert_eq!(check("http://ts24-htkh.vercel.app/"), Nav::External);
        assert_eq!(check("https://vercel.com/sso-api?url=x"), Nav::External);
        assert_eq!(check("https://web.ts24.com.vn/odoo"), Nav::External);
    }

    #[test]
    fn trang_offline_khong_phu_thuoc_trang_dang_nap() {
        let release = offline_url(None);
        assert_eq!(release.as_str(), "http://tauri.localhost/offline.html");
        assert_eq!(classify(&release, &web()), Nav::Allow);
        let dev = Url::parse("http://127.0.0.1:1430/").unwrap();
        assert_eq!(
            offline_url(Some(&dev)).as_str(),
            "http://127.0.0.1:1430/offline.html"
        );
    }
}
