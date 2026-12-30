use crate::ota::{self, OtaState, MAX_WEB_OTA_BYTES};
use serde::Deserialize;
use std::time::Duration;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

static INSTALL: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

async fn limited_body(mut response: reqwest::Response, limit: usize) -> Result<Vec<u8>, ()> {
    if response.content_length().is_some_and(|n| n > limit as u64) {
        return Err(());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| ())? {
        if chunk.len() > limit - bytes.len() {
            return Err(());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[derive(Debug, Deserialize)]
struct WebOtaManifest {
    version: String,
    min_native: String,
    max_native: Option<String>,
    sha256: String,
    signature: String,
    url: String,
}

impl WebOtaManifest {
    fn supports(&self, native: &str) -> bool {
        let ceiling = self.max_native.as_deref().unwrap_or(&self.min_native);
        ota::native_satisfies_min(native, &self.min_native)
            && ota::native_satisfies_min(ceiling, native)
    }
}

fn valid_asset(base: &str, version: &str, url: &str) -> bool {
    base.starts_with("https://github.com/")
        && version.split('.').count() == 3
        && version.split('.').all(|part| part.parse::<u32>().is_ok())
        && url == format!("{base}/download/v{version}/LaifOS-Windows-x64.exe")
}

fn valid_web_ota_manifest(base: &str, manifest: &WebOtaManifest) -> bool {
    base.starts_with("https://github.com/")
        && ota::is_web_ota_version(&manifest.version)
        && manifest.url == format!("{base}/download/web-ota/LaifOS-Web.zip")
        && manifest.sha256.len() == 64
        && manifest.sha256.bytes().all(|b| b.is_ascii_hexdigit())
}

async fn latest_native(app: &AppHandle) -> Result<Option<Update>, ()> {
    let base = option_env!("LAIFOS_RELEASES_URL").ok_or(())?;
    let endpoint = format!("{base}/latest/download/latest.json")
        .parse()
        .map_err(|_| ())?;
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|_| ())?
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|_| ())?;
    let found = tokio::time::timeout(Duration::from_secs(18), updater.check())
        .await
        .map_err(|_| ())?
        .map_err(|_| ())?;
    if let Some(update) = &found {
        if !valid_asset(base, &update.version, update.download_url.as_str()) {
            return Err(());
        }
    }
    Ok(found)
}

async fn fetch_web_ota_manifest() -> Result<Option<WebOtaManifest>, ()> {
    let base = option_env!("LAIFOS_RELEASES_URL").ok_or(())?;
    let url = format!("{base}/download/web-ota/web-latest.json");
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| ())?;
    let resp = client.get(&url).send().await.map_err(|_| ())?;
    if resp.status().as_u16() == 404 {
        return Ok(None);
    }
    if !resp.status().is_success() {
        return Err(());
    }
    let manifest: WebOtaManifest =
        serde_json::from_slice(&limited_body(resp, 65536).await?).map_err(|_| ())?;
    if !valid_web_ota_manifest(base, &manifest) {
        return Err(());
    }
    Ok(Some(manifest))
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    ota_state: State<'_, OtaState>,
) -> Result<Option<String>, ()> {
    // 1. Prefer native installer when a newer native shell is released.
    let native_check = latest_native(&app).await;
    if let Ok(Some(native)) = &native_check {
        return Ok(Some(native.version.clone()));
    }
    // 2. Otherwise check signed Web OTA bundle.
    if let Some(web) = fetch_web_ota_manifest().await? {
        if web.supports(ota_state.native_version()) {
            let current = ota_state.active_version();
            let is_newer = match current.as_deref() {
                Some(active) => web.version.as_str() > active,
                None => true,
            };
            if is_newer {
                return Ok(Some(web.version));
            }
        }
    }
    native_check.map(|_| None)
}

// The webview cannot supply an installer URL or a verification key.
#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    ota_state: State<'_, OtaState>,
    version: String,
) -> Result<(), ()> {
    let _install = INSTALL.try_lock().map_err(|_| ())?;
    if ota::is_web_ota_version(&version) {
        let manifest = fetch_web_ota_manifest()
            .await?
            .filter(|m| m.version == version)
            .ok_or(())?;
        if !manifest.supports(ota_state.native_version()) {
            return Err(());
        }
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|_| ())?;
        let resp = client.get(&manifest.url).send().await.map_err(|_| ())?;
        if !resp.status().is_success() {
            return Err(());
        }
        let bytes = limited_body(resp, MAX_WEB_OTA_BYTES).await?;
        let key = app
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|config| config["pubkey"].as_str())
            .ok_or(())?;
        let dir = ota::verify_and_extract(
            &bytes,
            &manifest.sha256,
            &manifest.signature,
            key,
            ota_state.inner(),
            &manifest.version,
        )?;
        ota_state.activate(manifest.version, dir);
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.eval("window.location.reload()");
        }
        return Ok(());
    }

    let update = latest_native(&app)
        .await?
        .filter(|item| item.version == version)
        .ok_or(())?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricts_installer_to_the_announced_release() {
        let base = "https://github.com/example/project/releases";
        let url = format!("{base}/download/v1.2.3/LaifOS-Windows-x64.exe");
        assert!(valid_asset(base, "1.2.3", &url));
        assert!(!valid_asset(base, "1.2.4", &url));
        assert!(!valid_asset(base, "1.2.3", &format!("{url}?other")));
        assert!(!valid_asset(
            base,
            "1.2.3",
            &url.replace("project", "other")
        ));
    }

    #[test]
    fn restricts_web_ota_to_the_pinned_release() {
        let base = "https://github.com/example/project/releases";
        let good = WebOtaManifest {
            version: "web-20261230193000".into(),
            min_native: "0.1.13".into(),
            max_native: None,
            sha256: "a".repeat(64),
            signature: "sig".into(),
            url: format!("{base}/download/web-ota/LaifOS-Web.zip"),
        };
        assert!(valid_web_ota_manifest(base, &good));
        assert!(good.supports("0.1.13"));
        assert!(!good.supports("0.1.14"));
        assert!(!good.supports("0.1.12"));
        let bad_url = WebOtaManifest {
            url: "https://evil.example/LaifOS-Web.zip".into(),
            ..good
        };
        assert!(!valid_web_ota_manifest(base, &bad_url));
    }
}
