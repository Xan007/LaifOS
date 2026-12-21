fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "minimize_to_tray",
            "set_minimize_on_close",
            "toggle_desktop_pet",
            "sync_desktop_pet_visual",
            "send_desktop_pet_reaction",
            "clear_desktop_pet_session",
            "start_oauth_loopback",
            "cancel_oauth_loopback",
            "schedule_local_reminder",
            "cancel_local_reminder",
            "send_local_test_notification",
            "pet_ready",
            "set_pet_ignore_cursor",
        ]),
    ))
    .expect("Tauri build failed");
}
