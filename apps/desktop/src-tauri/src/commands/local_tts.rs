#[cfg(windows)]
use base64::Engine;

/// Synthesizes local Windows SAPI speech to a temporary WAV file and returns
/// base64 bytes so the WebView can play it through Web Audio GainNode (enabling
/// true volume boost above 100%).
#[tauri::command]
pub async fn synthesize_local_tts(text: String, speed: Option<f32>) -> Result<String, String> {
    let clean = text.trim().to_string();
    if clean.is_empty() || clean.chars().count() > 600 {
        return Err("Texto inválido.".into());
    }
    let clamped = speed.unwrap_or(1.0).clamp(0.75, 1.5);
    // Map [0.75..1.5] linearly onto SAPI Rate [-2..+3].
    let sapi_rate = ((clamped - 1.0) * 6.0).round().clamp(-2.0, 3.0) as i32;

    #[cfg(windows)]
    {
        return tokio::task::spawn_blocking(move || run_windows_tts(clean, sapi_rate))
            .await
            .map_err(|_| "Error interno al sintetizar voz local.".to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = sapi_rate;
        Err("Síntesis local WAV solo disponible en Windows.".into())
    }
}

#[cfg(windows)]
fn run_windows_tts(text: String, rate: i32) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let path = std::env::temp_dir().join(format!("laifos-tts-{}-{}.wav", std::process::id(), stamp));
    let path_str = path.to_string_lossy().to_string();

    // Pass text and output path strictly via environment variables (no shell interpolation).
    let script = r#"
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $es = $synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'es*' } | Select-Object -First 1
  if ($es) { $synth.SelectVoice($es.VoiceInfo.Name) }
  $synth.Rate = [int]$env:LAIFOS_TTS_RATE
  $synth.Volume = 100
  $synth.SetOutputToWaveFile($env:LAIFOS_TTS_OUT)
  $synth.Speak($env:LAIFOS_TTS_TEXT)
} finally {
  $synth.Dispose()
}
"#;

    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
        .env("LAIFOS_TTS_TEXT", &text)
        .env("LAIFOS_TTS_OUT", &path_str)
        .env("LAIFOS_TTS_RATE", rate.to_string())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo ejecutar PowerShell TTS: {e}"));

    let read_res = std::fs::read(&path);
    let _ = std::fs::remove_file(&path);

    let out = output?;
    if !out.status.success() {
        return Err("La síntesis local de Windows falló.".into());
    }
    let bytes = read_res.map_err(|_| "No se generó el audio local.".to_string())?;
    if bytes.len() < 44 {
        return Err("El audio local está vacío.".into());
    }
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}
