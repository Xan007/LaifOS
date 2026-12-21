use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_updater::{Update, UpdaterExt};

fn valid_asset(base: &str, version: &str, url: &str) -> bool {
    base.starts_with("https://github.com/")
        && version.split('.').count() == 3
        && version.split('.').all(|part| part.parse::<u32>().is_ok())
        && url == format!("{base}/download/v{version}/LaifOS-Windows-x64.exe")
}

async fn latest(app: &AppHandle) -> Result<Option<Update>, ()> {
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

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, ()> {
    Ok(latest(&app).await?.map(|update| update.version))
}

// The webview cannot supply an installer URL or a verification key.
#[tauri::command]
pub async fn install_update(app: AppHandle, version: String) -> Result<(), ()> {
    let update = latest(&app)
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
}
