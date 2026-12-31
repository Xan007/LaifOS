mod pet;
mod pet_overlay;
#[cfg(windows)]
mod capture;
#[cfg(windows)]
mod detection;
#[cfg(windows)]
mod pet_windows;
#[cfg(windows)]
mod surface_occlusion;
#[cfg(windows)]
mod surface_scene;
#[cfg(windows)]
mod uia_surfaces;
#[cfg(windows)]
mod visual_edges;
#[cfg(windows)]
mod window_events;
use pet::*;
mod commands;
mod ota;
mod updates;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

struct TrayState {
    minimize_on_close: AtomicBool,
}

#[tauri::command]
fn minimize_to_tray(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
fn set_minimize_on_close(state: State<'_, TrayState>, enabled: bool) {
    state.minimize_on_close.store(enabled, Ordering::Relaxed);
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new("--pet-geometry")){uia_surfaces::helper();return;}
    let mut context = tauri::generate_context!();
    let ota_state = ota::OtaState::new(
        ota::OtaState::default_root(&context.config().identifier),
        env!("CARGO_PKG_VERSION").to_string(),
    );
    ota::wrap_context_assets(&mut context, ota_state.clone());

    let result = tauri::Builder::default()
        .manage(ota_state)
        .manage(commands::oauth::Pending::default())
        .manage(commands::reminders::Scheduler::default())
        .manage(pet_overlay::Session::default())
        .manage(TrayState {
            minimize_on_close: AtomicBool::new(true),
        })
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        focus_main_window(app);
                        let _ = app.emit_to("main", "laifos://quick-entry", ());
                    }
                })
                .build(),
        )
        .setup(|app| {
            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyL);
            let _ = app.global_shortcut().register(shortcut);

            let open_item = MenuItem::with_id(app, "open", "Abrir LaifOS", true, None::<&str>)?;
            let quick_item = MenuItem::with_id(app, "quick", "Entrada rápida", true, None::<&str>)?;
            let pet_item = MenuItem::with_id(
                app,
                "toggle-pet",
                "Mostrar/ocultar entidad en escritorio",
                true,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
            let bring = MenuItem::with_id(app, "bring", "Traer todas aquí", true, None::<&str>)?;
            let calm = MenuItem::with_id(app, "calm", "Modo calma (dormir)", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &open_item,
                    &quick_item,
                    &pet_item,
                    &bring,
                    &calm,
                    &quit_item,
                ],
            )?;

            TrayIconBuilder::new()
                .icon(
                    app.default_window_icon()
                        .ok_or("Missing tray icon")?
                        .clone(),
                )
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => focus_main_window(app),
                    "quick" => {
                        focus_main_window(app);
                        let _ = app.emit_to("main", "laifos://quick-entry", ());
                    }
                    "toggle-pet" => {
                        let _ = app.emit_to("main", "laifos://pet-request", ());
                    }
                    "bring" => pet_overlay::bring(app),
                    "calm" => {
                        let _ = app.emit_to("main", "pet:action", ("", "calm"));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .on_page_load(|window, payload| {
            if window.label() == "main"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
            {
                window.state::<commands::oauth::Pending>().cancel();
                let _ = clear_desktop_pet_session(window.app_handle().clone());
            }
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if matches!(event, WindowEvent::Focused(true)) {
                    window.state::<commands::reminders::Scheduler>().touch()
                }
                if matches!(event, WindowEvent::Destroyed) {
                    window.app_handle().exit(0);
                }
                if let WindowEvent::CloseRequested { api, .. } = event {
                    window.state::<commands::oauth::Pending>().cancel();
                    let state = window.state::<TrayState>();
                    if state.minimize_on_close.load(Ordering::Relaxed) && window.hide().is_ok() {
                        api.prevent_close();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            updates::check_update,
            updates::install_update,
            minimize_to_tray,
            set_minimize_on_close,
            toggle_desktop_pet,
            pet_ready,
            commands::oauth::cancel_oauth_loopback,
            pet_overlay::pet_dom,
            pet_overlay::pet_probes,
            pet_hitboxes,
            pet_action,
            sync_desktop_pet_visual,
            send_desktop_pet_reaction,
            clear_desktop_pet_session,
            commands::oauth::start_oauth_loopback,
            commands::reminders::schedule_local_reminder,
            commands::reminders::cancel_local_reminder,
            commands::reminders::send_local_test_notification,
            commands::local_tts::synthesize_local_tts,
        ])
        .run(context);
    if result.is_err() {
        eprintln!("No se pudo iniciar LaifOS.");
        std::process::exit(1)
    }
}
