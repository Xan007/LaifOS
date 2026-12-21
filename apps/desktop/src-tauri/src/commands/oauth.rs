use serde::Serialize;
use std::{io::ErrorKind, sync::Mutex, time::Duration};
use tauri::{AppHandle, State, Url};
use tauri_plugin_opener::OpenerExt;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::oneshot,
    time::timeout,
};

const DEFAULT_PORT: u16 = 48291;

#[derive(Default)]
pub struct Pending(Mutex<Option<oneshot::Sender<()>>>);

impl Pending {
    pub fn cancel(&self) {
        if let Ok(mut slot) = self.0.lock() {
            if let Some(tx) = slot.take() {
                let _ = tx.send(());
            }
        }
    }
}

#[tauri::command]
pub fn cancel_oauth_loopback(pending: State<'_, Pending>) {
    pending.cancel()
}

#[derive(Debug, Serialize)]
pub struct OAuthCallbackResult {
    pub code: String,
    pub state: String,
    pub redirect_uri: String,
}

#[derive(Debug, Serialize, PartialEq)]
pub enum Failure {
    Busy,
    PortOccupied,
    InvalidRequest,
    Browser,
    Cancelled,
    Timeout,
    Network,
}

fn unique(url: &Url, key: &str) -> Option<String> {
    let mut values = url.query_pairs().filter(|(k, _)| k == key);
    let (_, value) = values.next()?;
    (!value.is_empty() && values.next().is_none()).then(|| value.into_owned())
}

fn validate(url: &Url, redirect: &str) -> Result<String, Failure> {
    if !matches!(
        (url.origin().ascii_serialization().as_str(), url.path()),
        ("https://www.dropbox.com", "/oauth2/authorize")
            | ("https://accounts.google.com", "/o/oauth2/v2/auth")
    ) || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || unique(url, "redirect_uri").as_deref() != Some(redirect)
        || unique(url, "code_challenge_method").as_deref() != Some("S256")
        || unique(url, "code_challenge").is_none()
        || unique(url, "response_type").as_deref() != Some("code")
    {
        return Err(Failure::InvalidRequest);
    }
    unique(url, "state").ok_or(Failure::InvalidRequest)
}

fn parse(request: &str, redirect: &str, state: &str) -> Option<Result<String, Failure>> {
    let mut lines = request.lines();
    let mut parts = lines.next()?.split_ascii_whitespace();
    if parts.next()? != "GET" {
        return None;
    }
    let query = parts.next()?.strip_prefix("/oauth/callback?")?;
    let url = Url::parse(&format!("{redirect}?{query}")).ok()?;
    let host = lines
        .filter_map(|line| line.split_once(':'))
        .filter(|(key, _)| key.eq_ignore_ascii_case("host"))
        .map(|(_, v)| v.trim())
        .collect::<Vec<_>>();
    if host != [format!("127.0.0.1:{}", url.port()?)] || unique(&url, "state")? != state {
        return None;
    }
    if unique(&url, "error").is_some() {
        return Some(Err(Failure::Cancelled));
    }
    Some(Ok(unique(&url, "code")?))
}

async fn respond(
    mut socket: TcpStream,
    redirect: &str,
    state: &str,
) -> Option<Result<String, Failure>> {
    let mut buf = [0; 16384];
    let mut n = 0;
    while !buf[..n].windows(4).any(|s| s == b"\r\n\r\n") {
        let size = socket.read(&mut buf[n..]).await.ok()?;
        if size == 0 {
            return None;
        }
        n += size;
    }
    let result = parse(std::str::from_utf8(&buf[..n]).ok()?, redirect, state);
    let (status, message) = match &result {
        Some(Ok(_)) => (
            "200 OK",
            "Autorización completada. Ya puedes volver a LaifOS.",
        ),
        Some(Err(_)) => ("200 OK", "Autorización cancelada. Puedes volver a LaifOS."),
        None => ("400 Bad Request", "Solicitud no válida."),
    };
    let html = format!(
        r#"<!doctype html><html lang="es"><meta charset="utf-8"><title>LaifOS</title><body style="margin:0;background:oklch(19% .01 260);color:oklch(94% .01 265);display:grid;place-items:center;min-height:100vh;font:18px system-ui"><p>{message}</p></body></html>"#
    );
    let response=format!("HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",html.len());
    let _ = socket.write_all(response.as_bytes()).await;
    result
}

async fn receive(listener: TcpListener, redirect: &str, state: &str) -> Result<String, Failure> {
    loop {
        let (socket, _) = listener.accept().await.map_err(|_| Failure::Network)?;
        if let Ok(Some(result)) =
            timeout(Duration::from_secs(3), respond(socket, redirect, state)).await
        {
            return result;
        }
    }
}

#[tauri::command]
pub async fn start_oauth_loopback(
    app: AppHandle,
    pending: State<'_, Pending>,
    auth_url: String,
    port: Option<u16>,
) -> Result<OAuthCallbackResult, Failure> {
    let port = port.unwrap_or(DEFAULT_PORT);
    if port == 0 {
        return Err(Failure::InvalidRequest);
    }
    let redirect_uri = format!("http://127.0.0.1:{port}/oauth/callback");
    let url = Url::parse(&auth_url).map_err(|_| Failure::InvalidRequest)?;
    let state = validate(&url, &redirect_uri)?;
    let (tx, rx) = oneshot::channel();
    {
        let mut slot = pending.0.lock().map_err(|_| Failure::Busy)?;
        if slot.as_ref().is_some_and(|sender| !sender.is_closed()) {
            return Err(Failure::Busy);
        }
        *slot = Some(tx);
    }
    let listener = TcpListener::bind(("127.0.0.1", port)).await.map_err(|e| {
        if e.kind() == ErrorKind::AddrInUse {
            Failure::PortOccupied
        } else {
            Failure::Network
        }
    })?;
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| Failure::Browser)?;
    let code = tokio::select! {
    biased;
    _=rx=>return Err(Failure::Cancelled),
    result=timeout(Duration::from_secs(300),receive(listener,&redirect_uri,&state))=>result.map_err(|_|Failure::Timeout)??,
    };
    Ok(OAuthCallbackResult {
        code,
        state,
        redirect_uri,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn strict_callback() {
        let redirect = "http://127.0.0.1:48291/oauth/callback";
        let check = |query: &str| {
            parse(
                &format!("GET /oauth/callback?{query} HTTP/1.1\r\nHost: 127.0.0.1:48291\r\n\r\n"),
                redirect,
                "abc",
            )
        };
        assert_eq!(check("code=a%2Bb&state=abc"), Some(Ok("a+b".into())));
        assert_eq!(
            check("error=denied&state=abc"),
            Some(Err(Failure::Cancelled))
        );
        assert_eq!(check("code=x&state=no"), None);
        assert_eq!(check("code=x&state=abc&state=abc"), None);
    }

    #[tokio::test(flavor = "current_thread")]
    async fn port_released_on_cancel_and_deadline() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.expect("bind");
        let address = listener.local_addr().expect("address");
        assert!(TcpListener::bind(address).await.is_err());
        let (tx, rx) = oneshot::channel();
        let pending = Pending(Mutex::new(Some(tx)));
        let waiting = tokio::spawn(async move {
            tokio::select! {_=rx=>(),_=receive(listener,"","")=>panic!("unexpected result")}
        });
        pending.cancel();
        waiting.await.expect("cancel");
        let listener = TcpListener::bind(address).await.expect("rebind");
        assert!(
            timeout(Duration::from_millis(10), receive(listener, "", ""))
                .await
                .is_err()
        );
        assert!(TcpListener::bind(address).await.is_ok());
    }
}
