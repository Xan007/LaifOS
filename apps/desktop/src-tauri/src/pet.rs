use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Visual {
    name: String,
    movement_mode: String,
    sprite_data_url: String,
    frames: u8,
    fps: f64,
}

#[derive(Clone, Serialize, Deserialize)]
pub enum Reaction {
    #[serde(rename = "habit:positive")]
    Positive,
    #[serde(rename = "habit:negative")]
    Negative,
    #[serde(rename = "emotion:checkin")]
    Emotion,
    #[serde(rename = "journal:saved")]
    Journal,
    #[serde(rename = "plan:step")]
    Step,
}

const PET: &str = "desktop-pet";

#[tauri::command]
pub fn pet_ready(app: AppHandle) -> tauri::Result<()> {
    app.emit_to("main", "laifos://pet-ready", ())
}

#[tauri::command]
pub async fn toggle_desktop_pet(app: AppHandle, visible: bool) -> Result<(), String> {
    if !visible {
        return clear_desktop_pet_session(app).map_err(|_| "No se pudo cerrar la entidad".into());
    }
    if app.get_webview_window(PET).is_some() {
        return Ok(());
    }
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == PET)
        .ok_or("Falta la ventana")?;
    WebviewWindowBuilder::from_config(&app, config)
        .and_then(|b| b.build())
        .map_err(|_| "No se pudo abrir la entidad")?;
    Ok(())
}

#[tauri::command]
pub fn set_pet_ignore_cursor(app: AppHandle, ignore: bool) -> tauri::Result<()> {
    if let Some(pet) = app.get_webview_window(PET) {
        pet.set_ignore_cursor_events(ignore)?
    }
    Ok(())
}

#[tauri::command]
pub fn sync_desktop_pet_visual(app: AppHandle, payload: Visual) -> Result<(), String> {
    if payload.name.len() > 512
        || !matches!(
            payload.movement_mode.as_str(),
            "wander" | "perch" | "stationary"
        )
        || !(1..=63).contains(&payload.frames)
        || !(0.1..=60.).contains(&payload.fps)
        || payload.sprite_data_url.len() > 8 * 1024 * 1024
        || !payload
            .sprite_data_url
            .starts_with("data:image/webp;base64,")
    {
        return Err("Imagen no válida".into());
    }
    if let Some(pet) = app.get_webview_window(PET) {
        app.emit_to(PET, "laifos://pet-visual", payload)
            .and_then(|_| pet.show())
            .map_err(|_| "No se pudo mostrar la entidad")?;
    }
    Ok(())
}

#[tauri::command]
pub fn send_desktop_pet_reaction(app: AppHandle, event: Reaction) -> tauri::Result<()> {
    if app.get_webview_window(PET).is_some() {
        app.emit_to(PET, "laifos://pet-reaction", event)?
    }
    Ok(())
}

#[tauri::command]
pub fn clear_desktop_pet_session(app: AppHandle) -> tauri::Result<()> {
    if let Some(pet) = app.get_webview_window(PET) {
        let _ = pet.hide();
        let _ = app.emit_to(PET, "laifos://pet-clear", ());
        pet.destroy()?;
    }
    Ok(())
}
