use chrono::{Local, NaiveDate, Timelike};
use serde::Deserialize;
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Daily,
    Inactivity,
    Both,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LocalReminderSchedule {
    enabled: bool,
    mode: Mode,
    preferred_hour: u8,
    inactivity_days: u8,
    custom_message: String,
}

#[derive(Default)]
struct Clock {
    task: Option<tauri::async_runtime::JoinHandle<()>>,
    last_seen: Option<Instant>,
    sent: Option<NaiveDate>,
}

#[derive(Default)]
pub struct Scheduler(Mutex<Clock>);
impl Scheduler {
    pub fn touch(&self) {
        if let Ok(mut clock) = self.0.lock() {
            clock.last_seen = Some(Instant::now())
        }
    }
}

fn notify(app: &AppHandle, message: &str) -> Result<(), String> {
    if message.trim().is_empty() || message.chars().count() > 512 {
        return Err("Revisa el mensaje del aviso.".into());
    }
    app.notification()
        .builder()
        .title("LaifOS")
        .body(message)
        .show()
        .map_err(|_| "No se pudo mostrar el aviso.".into())
}

#[tauri::command]
pub fn schedule_local_reminder(
    app: AppHandle,
    scheduler: State<'_, Scheduler>,
    schedule: LocalReminderSchedule,
) -> Result<(), String> {
    if schedule.preferred_hour > 23
        || schedule.inactivity_days == 0
        || schedule.custom_message.trim().is_empty()
        || schedule.custom_message.chars().count() > 512
    {
        return Err("Revisa el horario y el mensaje.".into());
    }
    let mut clock = scheduler
        .0
        .lock()
        .map_err(|_| "No se pudo programar el aviso.")?;
    if let Some(task) = clock.task.take() {
        task.abort()
    }
    if !schedule.enabled {
        return Ok(());
    }
    clock.last_seen.get_or_insert_with(Instant::now);
    clock.task = Some(tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let now = Local::now();
            if now.hour() != u32::from(schedule.preferred_hour) || now.minute() != 0 {
                continue;
            }
            let scheduler = app.state::<Scheduler>();
            let Ok(mut clock) = scheduler.0.lock() else {
                return;
            };
            if clock.sent == Some(now.date_naive()) {
                continue;
            }
            if matches!(schedule.mode, Mode::Inactivity)
                && clock.last_seen.is_some_and(|last| {
                    last.elapsed().as_secs() < 86400 * u64::from(schedule.inactivity_days)
                })
            {
                continue;
            }
            if notify(&app, &schedule.custom_message).is_ok() {
                clock.sent = Some(now.date_naive())
            }
        }
    }));
    Ok(())
}

#[tauri::command]
pub fn cancel_local_reminder(scheduler: State<'_, Scheduler>) -> Result<(), String> {
    let mut clock = scheduler
        .0
        .lock()
        .map_err(|_| "No se pudo cancelar el aviso.")?;
    if let Some(task) = clock.task.take() {
        task.abort()
    }
    Ok(())
}

#[tauri::command]
pub fn send_local_test_notification(app: AppHandle, message: String) -> Result<(), String> {
    notify(&app, &message)
}
