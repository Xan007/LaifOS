use base64::Engine;
use minisign_verify::{PublicKey, Signature};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::borrow::Cow;
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, RwLock};
use tauri::utils::assets::{AssetKey, AssetsIter, CspHash};
use tauri::{Assets, Runtime};
use zip::ZipArchive;

pub const MAX_WEB_OTA_BYTES: usize = 25 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveOta {
    pub version: String,
    pub native_version: String,
}

#[derive(Clone)]
pub struct OtaState {
    root: PathBuf,
    native_version: String,
    active_dir: Arc<RwLock<Option<PathBuf>>>,
    active_version: Arc<RwLock<Option<String>>>,
}

impl OtaState {
    pub fn new(root: PathBuf, native_version: String) -> Self {
        let mut initial_dir = None;
        let mut initial_version = None;
        if let Some(active) = load_active(&root) {
            let candidate = root.join(&active.version);
            if active.native_version == native_version
                && is_web_ota_version(&active.version)
                && candidate.join("index.html").is_file()
            {
                initial_dir = Some(candidate);
                initial_version = Some(active.version);
            } else {
                // Native version changed or stale bundle: fall back to fresh embedded dist.
                let _ = fs::remove_dir_all(&root);
            }
        }
        Self {
            root,
            native_version,
            active_dir: Arc::new(RwLock::new(initial_dir)),
            active_version: Arc::new(RwLock::new(initial_version)),
        }
    }

    pub fn default_root(identifier: &str) -> PathBuf {
        #[cfg(windows)]
        if let Some(base) = std::env::var_os("LOCALAPPDATA") {
            return PathBuf::from(base).join(identifier).join("web-ota");
        }
        std::env::temp_dir().join(identifier).join("web-ota")
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn native_version(&self) -> &str {
        &self.native_version
    }

    pub fn active_version(&self) -> Option<String> {
        self.active_version.read().ok().and_then(|g| g.clone())
    }

    pub fn active_dir(&self) -> Option<PathBuf> {
        self.active_dir.read().ok().and_then(|g| g.clone())
    }

    pub fn activate(&self, version: String, dir: PathBuf) {
        if let Ok(mut guard) = self.active_dir.write() {
            *guard = Some(dir);
        }
        if let Ok(mut guard) = self.active_version.write() {
            *guard = Some(version);
        }
    }
}

struct EmptyAssets;

impl<R: Runtime> Assets<R> for EmptyAssets {
    fn get(&self, _key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        None
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }
    fn csp_hashes(&self, _html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}

pub fn wrap_context_assets<R: Runtime>(context: &mut tauri::Context<R>, state: OtaState) {
    let embedded = context.set_assets(Box::new(EmptyAssets));
    context.set_assets(Box::new(OtaAssets::new(embedded, state)));
}

pub struct OtaAssets<R: Runtime> {
    embedded: Box<dyn Assets<R>>,
    state: OtaState,
}

impl<R: Runtime> OtaAssets<R> {
    pub fn new(embedded: Box<dyn Assets<R>>, state: OtaState) -> Self {
        Self { embedded, state }
    }
}

fn sanitize_asset_rel(raw: &str) -> Option<PathBuf> {
    let trimmed = raw.trim_start_matches('/');
    let rel = if trimmed.is_empty() {
        "index.html"
    } else {
        trimmed
    };
    if rel.contains(':') || rel.contains('\0') || rel.contains('\\') {
        return None;
    }
    let path = Path::new(rel);
    let mut clean = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }
    if clean.as_os_str().is_empty() {
        None
    } else {
        Some(clean)
    }
}

impl<R: Runtime> Assets<R> for OtaAssets<R> {
    fn setup(&self, app: &tauri::App<R>) {
        self.embedded.setup(app);
    }

    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        if let Some(dir) = self.state.active_dir() {
            if let Some(rel) = sanitize_asset_rel(key.as_ref()) {
                let candidate = dir.join(&rel);
                if candidate.is_file() {
                    if let Ok(bytes) = fs::read(&candidate) {
                        return Some(Cow::Owned(bytes));
                    }
                }
            }
        }
        self.embedded.get(key)
    }

    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.embedded.iter()
    }

    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        if self.state.active_dir().is_some() {
            Box::new(std::iter::empty())
        } else {
            self.embedded.csp_hashes(html_path)
        }
    }
}

pub fn is_web_ota_version(version: &str) -> bool {
    let Some(digits) = version.strip_prefix("web-") else {
        return false;
    };
    digits.len() == 14 && digits.bytes().all(|b| b.is_ascii_digit())
}

pub fn parse_semver(version: &str) -> Option<(u32, u32, u32)> {
    if !version.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
        return None;
    }
    let mut parts = version.split('.');
    let major = parts.next()?.parse::<u32>().ok()?;
    let minor = parts.next()?.parse::<u32>().ok()?;
    let patch = parts.next()?.parse::<u32>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

pub fn native_satisfies_min(current: &str, min_native: &str) -> bool {
    match (parse_semver(current), parse_semver(min_native)) {
        (Some(cur), Some(min)) => cur >= min,
        _ => false,
    }
}

fn load_active(root: &Path) -> Option<ActiveOta> {
    let raw = fs::read_to_string(root.join("active.json")).ok()?;
    serde_json::from_str(&raw).ok()
}

fn verify_minisign(zip_bytes: &[u8], sig_b64: &str, pubkey_b64: &str) -> Result<(), ()> {
    // Tauri encodes the complete two-line Minisign public key file.
    let key = base64::engine::general_purpose::STANDARD
        .decode(pubkey_b64.trim())
        .map_err(|_| ())?;
    let pk = PublicKey::decode(std::str::from_utf8(&key).map_err(|_| ())?).map_err(|_| ())?;
    let decoded = base64::engine::general_purpose::STANDARD
        .decode(sig_b64.trim())
        .map_err(|_| ())?;
    let sig_str = std::str::from_utf8(&decoded).map_err(|_| ())?;
    let signature = Signature::decode(sig_str).map_err(|_| ())?;
    pk.verify(zip_bytes, &signature, false).map_err(|_| ())
}

fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut hex = String::with_capacity(digest.len() * 2);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{b:02x}");
    }
    hex
}

pub fn verify_and_extract(
    zip_bytes: &[u8],
    expected_sha256: &str,
    sig_b64: &str,
    pubkey_b64: &str,
    state: &OtaState,
    version: &str,
) -> Result<PathBuf, ()> {
    if !is_web_ota_version(version) || zip_bytes.len() > MAX_WEB_OTA_BYTES {
        return Err(());
    }
    if sha256_hex(zip_bytes) != expected_sha256.trim().to_ascii_lowercase() {
        return Err(());
    }
    verify_minisign(zip_bytes, sig_b64, pubkey_b64)?;

    if state
        .active_version()
        .is_some_and(|v| version <= v.as_str())
    {
        return Err(());
    }
    let root = state.root();
    fs::create_dir_all(root).map_err(|_| ())?;
    let tmp_dir = root.join(format!("{version}.tmp"));
    let final_dir = root.join(version);
    let _ = fs::remove_dir_all(&tmp_dir);
    let _ = fs::remove_dir_all(&final_dir);
    fs::create_dir_all(&tmp_dir).map_err(|_| ())?;

    let mut archive = ZipArchive::new(Cursor::new(zip_bytes)).map_err(|_| ())?;
    let mut total_unpacked: usize = 0;
    for i in 0..archive.len() {
        let entry = archive.by_index(i).map_err(|_| ())?;
        let name = entry.name().map_err(|_| ())?.replace('\\', "/");
        if name.ends_with('/') {
            continue;
        }
        let rel = sanitize_asset_rel(&name).ok_or(())?;
        let out_path = tmp_dir.join(&rel);
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|_| ())?;
        }
        let mut buf = Vec::new();
        entry
            .take((MAX_WEB_OTA_BYTES * 2 - total_unpacked + 1) as u64)
            .read_to_end(&mut buf)
            .map_err(|_| ())?;
        total_unpacked = total_unpacked.saturating_add(buf.len());
        if total_unpacked > MAX_WEB_OTA_BYTES * 2 {
            let _ = fs::remove_dir_all(&tmp_dir);
            return Err(());
        }
        fs::write(&out_path, &buf).map_err(|_| ())?;
    }

    if !tmp_dir.join("index.html").is_file() {
        let _ = fs::remove_dir_all(&tmp_dir);
        return Err(());
    }

    fs::rename(&tmp_dir, &final_dir).map_err(|_| ())?;
    let active = ActiveOta {
        version: version.to_string(),
        native_version: state.native_version().to_string(),
    };
    let json = serde_json::to_string(&active).map_err(|_| ())?;
    let pending = root.join("active.json.tmp");
    fs::write(&pending, json).map_err(|_| ())?;
    fs::rename(pending, root.join("active.json")).map_err(|_| ())?;
    let previous = state.active_dir();

    // Clean up older OTA directories so disk usage stays bounded.
    if let Ok(entries) = fs::read_dir(root) {
        for item in entries.flatten() {
            let path = item.path();
            if path.is_dir() && path != final_dir && previous.as_ref() != Some(&path) {
                let _ = fs::remove_dir_all(&path);
            }
        }
    }

    Ok(final_dir)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires a locally staged signed web release"]
    fn verifies_staged_release() {
        let path = Path::new("../../../.private/web-ota");
        let mut bytes = fs::read(path.join("LaifOS-Web.zip")).unwrap();
        let sig = fs::read_to_string(path.join("LaifOS-Web.zip.sig")).unwrap();
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let key = config["plugins"]["updater"]["pubkey"].as_str().unwrap();
        let manifest: serde_json::Value =
            serde_json::from_slice(&fs::read(path.join("web-latest.json")).unwrap()).unwrap();
        let version = manifest["version"].as_str().unwrap();
        let sha = manifest["sha256"].as_str().unwrap();
        let root = std::env::temp_dir().join(format!(
            "laifos-ota-test-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_micros()
        ));
        fs::create_dir(&root).unwrap();
        let state = OtaState::new(root.clone(), "1.0.0".into());
        let dir = verify_and_extract(&bytes, sha, &sig, key, &state, version).unwrap();
        assert!(dir.join("index.html").is_file());
        let restarted = OtaState::new(root.clone(), "1.0.0".into());
        assert_eq!(restarted.active_version().as_deref(), Some(version));
        assert!(verify_and_extract(&bytes, sha, &sig, key, &restarted, version).is_err());
        assert!(dir.join("index.html").is_file());
        let upgraded = OtaState::new(root.clone(), "1.0.1".into());
        assert!(upgraded.active_version().is_none());
        assert!(!root.exists());
        bytes[0] ^= 1;
        assert!(verify_minisign(&bytes, &sig, key).is_err());
    }

    #[test]
    fn validates_web_ota_versions_and_semver_floor() {
        assert!(is_web_ota_version("web-20261230193000"));
        assert!(!is_web_ota_version("0.1.13"));
        assert!(!is_web_ota_version("web-123"));
        assert!(!is_web_ota_version("../web-20261230193000"));

        assert!(native_satisfies_min("0.1.13", "0.1.13"));
        assert!(native_satisfies_min("0.2.0", "0.1.13"));
        assert!(!native_satisfies_min("0.1.12", "0.1.13"));
        assert!(!native_satisfies_min("0.1.13", "0.+1.12"));
    }

    #[test]
    fn rejects_path_traversal_in_asset_keys() {
        assert_eq!(sanitize_asset_rel("/"), Some(PathBuf::from("index.html")));
        assert_eq!(
            sanitize_asset_rel("/assets/app.js"),
            Some(PathBuf::from("assets/app.js"))
        );
        assert_eq!(sanitize_asset_rel("../secret"), None);
        assert_eq!(sanitize_asset_rel("assets/app.js:stream"), None);
        assert_eq!(sanitize_asset_rel("a\\b"), None);
    }
}
