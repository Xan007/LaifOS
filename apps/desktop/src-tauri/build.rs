fn main() {
    println!("cargo:rerun-if-changed=.release-origin");
    if let Ok(base) = std::fs::read_to_string(".release-origin") {
        println!("cargo:rustc-env=LAIFOS_RELEASES_URL={}", base.trim());
    }
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "check_update",
            "install_update",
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
            "pet_dom",
            "pet_probes",
            "pet_ready",
            "pet_hitboxes",
            "pet_action",
        ]),
    ))
    .expect("Tauri build failed");
}
