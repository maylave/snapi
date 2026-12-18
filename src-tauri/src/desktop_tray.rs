use tauri::{
    App, AppHandle, Emitter, Manager, WindowEvent, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

struct TrayNotifications(CheckMenuItem<Wry>);

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn install(app: &mut App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "tray_open", "Открыть Snapi", true, None::<&str>)?;
    let notifications =
        CheckMenuItem::with_id(app, "tray_notifications", "Уведомления", false, false, None::<&str>)?;
    let quit = MenuItem::with_id(app, "tray_quit", "Выйти из Snapi", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&open, &notifications, &separator, &quit])?;
    let mut builder = TrayIconBuilder::with_id("snapi-desktop")
        .tooltip("Snapi")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_open" => show_main(app),
            "tray_notifications" => {
                if let Some(state) = app.try_state::<TrayNotifications>() {
                    if let Ok(checked) = state.0.is_checked() {
                        let _ = app.emit_to("main", "tray-notifications", checked);
                    }
                }
            }
            "tray_quit" => {
                if let Err(error) = app.emit_to("main", "tray-quit", ()) {
                    eprintln!("Snapi tray exit handler unavailable: {error}");
                    app.exit(0);
                } else {
                    let app = app.clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_secs(3));
                        app.exit(0);
                    });
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    app.manage(TrayNotifications(notifications));
    Ok(())
}

pub fn hide_on_close(window: &tauri::Window, event: &WindowEvent) {
    if window.label() == "mini-chat" || (window.label() == "main" && window.try_state::<TrayNotifications>().is_some()) {
        if let WindowEvent::CloseRequested { api, .. } = event {
            if window.hide().is_ok() {
                api.prevent_close();
            }
        }
    }
}

#[tauri::command]
pub fn sync_tray_notifications(window: tauri::WebviewWindow, checked: bool, connected: bool) {
    if window.label() != "main" {
        return;
    }
    if let Some(state) = window.try_state::<TrayNotifications>() {
        let _ = state.0.set_checked(checked);
        let _ = state.0.set_enabled(connected);
    }
}

#[tauri::command]
pub fn finish_tray_exit(window: tauri::WebviewWindow) {
    if window.label() == "main" {
        window.app_handle().exit(0);
    }
}
