use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Theme {
    dark: bool,
    hue: f64,
    aura: f64,
    intensity: f64,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Clip {
    state: String,
    frame_width: u16,
    frame_height: u16,
    frame_count: u8,
    fps: u8,
    r#loop: bool,
    data: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    trigger: String,
    lines: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Entity {
    id: String,
    name: String,
    size: String,
    movement_mode: String,
    autonomy_level: String,
    respect_despejar: bool,
    elasticity: Option<String>,
    sleeping: bool,
    phrases: Vec<Rule>,
    spritesheet: Vec<Clip>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Visual {
    entities: Vec<Entity>,
    theme: Theme,
    options: crate::pet_overlay::Options,
    clear: bool,
    typing: bool,
}
use crate::pet_overlay::{self, Hits, Session};
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Open,
    Quick,
    Studio,
    Hide,
    Talk,
    Sleep,
    Wake,
    Sm,
    Md,
    Lg,
    Wander,
    Stationary,
    Perch,
}
#[tauri::command]
pub fn pet_action(app: AppHandle, id: String, action: Action) -> tauri::Result<()> {
    if matches!(
        action,
        Action::Open | Action::Quick | Action::Studio | Action::Talk
    ) {
        super::focus_main_window(&app)
    }
    match action {
        Action::Quick => app.emit_to("main", "laifos://quick-entry", ()),
        Action::Open => Ok(()),
        _ => app.emit_to("main", "pet:action", (id, action)),
    }
}
#[tauri::command]
pub fn pet_hitboxes(state: tauri::State<'_, Session>, hits: Hits) {
    if let Ok(worker) = state.0.lock() {
        if let Some(worker) = worker.as_ref() {
            if let Ok(mut current) = worker.hits.lock() {
                *current = hits
            }
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
pub enum Reaction {
    #[serde(rename = "jump")]
    Jump,
    #[serde(rename = "climb")]
    Climb,
    #[serde(rename = "wave")]
    Greet,
    #[serde(rename = "sit")]
    Sit,
    #[serde(rename = "play")]
    Play,
    #[serde(rename = "fight")]
    Fight,
    #[serde(rename = "pet")]
    Pet,
    #[serde(rename = "celebrate")]
    Celebrate,
    #[serde(rename = "left")]
    Left,
    #[serde(rename = "right")]
    Right,
    #[serde(rename = "sleep")]
    Sleep,
    #[serde(rename = "wake")]
    Wake,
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
    #[serde(rename = "plan:completed")]
    Completed,
    #[serde(rename = "focus:started")]
    Focus,
    #[serde(rename = "focus:ended")]
    End,
    #[serde(rename = "journal:typing")]
    Typing,
    #[serde(rename = "journal:idle")]
    Idle,
    #[serde(rename = "app:unlocked")]
    Wave,
    #[serde(rename = "comfort")]
    Comfort,
    #[serde(rename = "happy")]
    Happy,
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
pub fn sync_desktop_pet_visual(app: AppHandle, payload: Visual) -> Result<(), String> {
    if payload.entities.iter().any(|p| {
        p.name.len() > 512
            || p.spritesheet.iter().any(|c| {
                !(1..=63).contains(&c.frame_count)
                    || c.data.len() > 24 * 1024 * 1024
                    || !c.data.starts_with("data:image/png;base64,")
            })
    }) {
        return Err("Imagen no válida".into());
    }
    if let Some(pet) = app.get_webview_window(PET) {
        let opts = payload.options.clone();
        app.emit_to(PET, "laifos://pet-visual", payload)
            .map_err(|_| "No se pudo mostrar la entidad")?;
        pet_overlay::start(pet, opts)?;
    }
    Ok(())
}
#[tauri::command]
pub fn send_desktop_pet_reaction(
    app: AppHandle,
    event: Reaction,
    id: Option<String>,
) -> tauri::Result<()> {
    if app.get_webview_window(PET).is_some() {
        app.emit_to(PET, "laifos://pet-reaction", (event, id))?
    }
    Ok(())
}

#[tauri::command]
pub fn clear_desktop_pet_session(app: AppHandle) -> tauri::Result<()> {
    if let Ok(mut worker) = app.state::<Session>().0.lock() {
        worker.take();
    }
    if let Some(pet) = app.get_webview_window(PET) {
        let _ = pet.hide();
        let _ = app.emit_to(PET, "laifos://pet-clear", ());
        pet.destroy()?;
    }
    Ok(())
}
