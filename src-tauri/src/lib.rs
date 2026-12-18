mod snapi_usb;
#[cfg(not(mobile))]
mod downloads;
#[cfg(target_os = "windows")]
mod windows_hello;
#[cfg(windows)]
mod desktop_tray;

use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use tauri::Manager;



fn workspace_templates_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let root = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
    } else {
        app.path().app_data_dir().map_err(|error| error.to_string())?
    };
    Ok(root.join("workspace-templates"))
}

#[tauri::command]
fn list_workspace_templates(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let dir = workspace_templates_dir(&app)?;
    if !dir.exists() { return Ok(Vec::new()); }
    let mut names = Vec::new();
    for entry in std::fs::read_dir(dir).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        if !entry.file_type().map_err(|error| error.to_string())?.is_file() { continue; }
        if let Some(name) = entry.file_name().to_str().and_then(|name| name.strip_suffix(".ts")) {
            if valid_template_name(name) { names.push(name.to_string()); }
        }
    }
    names.sort();
    Ok(names)
}

fn valid_template_name(name: &str) -> bool {
    !name.is_empty() && name.chars().count() <= 80 &&
        name.chars().all(|ch| ch.is_alphanumeric() || matches!(ch, ' ' | '-' | '_'))
}

#[tauri::command]
fn workspace_template(
    app: tauri::AppHandle,
    name: String,
    source: Option<String>,
) -> Result<String, String> {
    if !valid_template_name(&name) { return Err("Invalid template name".into()); }
    let dir = workspace_templates_dir(&app)?;
    let file = dir.join(format!("{name}.ts"));
    if let Ok(metadata) = std::fs::symlink_metadata(&file) {
        if !metadata.is_file() || metadata.file_type().is_symlink() {
            return Err("Invalid template file".into());
        }
    }
    if let Some(source) = source {
        std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
        std::fs::write(file, &source).map_err(|error| error.to_string())?;
        return Ok(source);
    }
    std::fs::read_to_string(file).map_err(|error| error.to_string())
}

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[allow(dead_code)]
const CREATE_NO_WINDOW: u32 = 0x08000000;
#[allow(dead_code)]
const DETACHED_PROCESS: u32 = 0x00000008;

#[cfg(windows)]
const ICON_BYTES: &[u8] = include_bytes!("../icons/icon.ico");
#[cfg(windows)]
const SERVER_BYTES: &[u8] = include_bytes!("../binaries/snapi-server-x86_64-pc-windows-msvc.exe");

#[cfg(target_os = "linux")]
fn linux_data_dir() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_DATA_HOME").map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))?;
    Some(base.join("snapi"))
}

fn get_saved_port() -> u16 {
    #[cfg(target_os = "linux")]
    if let Some(base) = linux_data_dir() {
        if let Ok(data) = std::fs::read_to_string(base.join("Snapi/port.json")) {
            if let Ok(config) = serde_json::from_str::<serde_json::Value>(&data) {
                if let Some(port) = config["port"].as_u64().and_then(|port| u16::try_from(port).ok()) {
                    return port;
                }
            }
        }
    }
    if let Ok(app_data) = std::env::var("APPDATA") {
        let port_path = Path::new(&app_data).join("Snapi").join("port.json");
        if let Ok(data) = std::fs::read_to_string(&port_path) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&data) {
                if let Some(port) = json.get("port").and_then(|p| p.as_u64()) {
                    return port as u16;
                }
            }
        }
    }
    3000
}

fn is_server_running_on_port(port: u16) -> bool {
    let addr: SocketAddr = match format!("127.0.0.1:{}", port).parse() {
        Ok(a) => a,
        Err(_) => return false,
    };
    use std::io::{Read, Write};
    let timeout = Duration::from_millis(150);
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, timeout) else { return false };
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    if stream.write_all(b"GET /api/health HTTP/1.0\r\nHost: localhost\r\n\r\n").is_err() { return false; }
    let mut response = String::new();
    if stream.take(4096).read_to_string(&mut response).is_err() { return false; }
    response.split_once("\r\n\r\n")
        .filter(|(headers, _)| headers.split_whitespace().nth(1) == Some("200"))
        .and_then(|(_, body)| serde_json::from_str::<serde_json::Value>(body).ok())
        .is_some_and(|body| body["app"] == "snapi" && body["status"] == "ok")
}

fn find_active_server_port() -> Option<u16> {
    let saved = get_saved_port();
    if is_server_running_on_port(saved) {
        return Some(saved);
    }
    for p in 3000..=3025 {
        if is_server_running_on_port(p) {
            return Some(p);
        }
    }
    None
}

#[cfg(windows)]
fn find_server_binary() -> Option<PathBuf> {
    let current_exe = std::env::current_exe().ok()?;
    let exe_dir = current_exe.parent()?;

    let candidates = [
        exe_dir.join("snapi-server.exe"),
        exe_dir.join("snapi-server-x86_64-pc-windows-msvc.exe"),
        exe_dir.join("server.exe"),
        exe_dir.join("binaries/snapi-server-x86_64-pc-windows-msvc.exe"),
        exe_dir.join("../../../src-tauri/binaries/snapi-server-x86_64-pc-windows-msvc.exe"),
        exe_dir.join("../../src-tauri/binaries/snapi-server-x86_64-pc-windows-msvc.exe"),
    ];

    for path in &candidates {
        if path.exists() {
            println!(">>> Found backend server binary at: {:?}", path);
            return Some(path.clone());
        }
    }

    println!(">>> Backend server binary NOT found in candidates: {:?}", candidates);
    None
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn get_server_port() -> serde_json::Value {
    let port = find_active_server_port().unwrap_or_else(|| get_saved_port());
    serde_json::json!({
        "port": port,
        "wsUrl": format!("ws://127.0.0.1:{}", port),
        "httpUrl": format!("http://127.0.0.1:{}", port)
    })
}

#[tauri::command]
fn get_cli_notification() -> Option<serde_json::Value> {
    let args: Vec<String> = std::env::args().collect();
    if !args.iter().any(|arg| arg == "--notification" || arg == "--notify") {
        return None;
    }
    let title = args.iter()
        .find(|a| a.starts_with("--title="))
        .and_then(|a| a.strip_prefix("--title="))
        .unwrap_or("Snapi");
    let body = args.iter()
        .find(|a| a.starts_with("--body="))
        .and_then(|a| a.strip_prefix("--body="))
        .unwrap_or("");
    let n_type = args.iter()
        .find(|a| a.starts_with("--type="))
        .and_then(|a| a.strip_prefix("--type="))
        .unwrap_or("info");

    Some(serde_json::json!({
        "title": title,
        "body": body,
        "type": n_type,
        "isCliNotificationOnly": true
    }))
}

#[tauri::command]
fn check_port_available(port: u16) -> bool {
    std::net::TcpListener::bind(("127.0.0.1", port)).is_ok()
}

#[tauri::command]
fn get_default_install_dir() -> String {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        Path::new(&local_app_data)
            .join("Programs")
            .join("Snapi")
            .to_string_lossy()
            .to_string()
    } else {
        "C:\\Program Files\\Snapi".to_string()
    }
}

#[cfg(windows)]
#[tauri::command]
fn perform_installation(
    install_dir: String,
    create_desktop_shortcut: bool,
    create_start_menu_shortcut: bool,
    server_port: Option<u16>,
) -> Result<String, String> {
    let target_dir = Path::new(&install_dir);
    std::fs::create_dir_all(target_dir).map_err(|e| format!("Не удалось создать директорию: {}", e))?;

    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let _exe_dir = current_exe.parent().unwrap_or(Path::new("."));

    // 1. Копируем snapi-app.exe
    let dest_app = target_dir.join("snapi-app.exe");
    let _ = std::fs::copy(&current_exe, &dest_app);

    // 2. Копируем snapi-server.exe
    let dest_server = target_dir.join("snapi-server.exe");
    if let Some(server_bin) = find_server_binary() {
        let _ = std::fs::copy(&server_bin, &dest_server);
    } else {
        let _ = std::fs::write(&dest_server, SERVER_BYTES);
    }

    // 3. Копируем icon.ico
    let dest_icon = target_dir.join("icon.ico");
    let _ = std::fs::write(&dest_icon, ICON_BYTES);

    // 3.5. Сохраняем выбранный порт в конфигурацию
    if let Some(port) = server_port {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;
        let json = serde_json::json!({
            "port": port,
            "preferredPort": port,
            "wsUrl": format!("ws://127.0.0.1:{}", port),
            "httpUrl": format!("http://127.0.0.1:{}", port),
            "timestamp": now
        });
        let content = serde_json::to_string_pretty(&json).unwrap_or_default();

        if let Ok(app_data) = std::env::var("APPDATA") {
            let snapi_dir = Path::new(&app_data).join("Snapi");
            let _ = std::fs::create_dir_all(&snapi_dir);
            let _ = std::fs::write(snapi_dir.join("port.json"), &content);
        }
        let _ = std::fs::write(target_dir.join(".port.json"), &content);
    }

    // 4. Создаем ярлык на рабочем столе с icon.ico
    if create_desktop_shortcut {
        if let Ok(user_profile) = std::env::var("USERPROFILE") {
            let lnk_path = Path::new(&user_profile).join("Desktop").join("Snapi.lnk");
            let script = format!(
                "$w=New-Object -ComObject WScript.Shell;$s=$w.CreateShortcut('{}');$s.TargetPath='{}';$s.IconLocation='{},0';$s.Save();",
                lnk_path.to_string_lossy().replace("'", "''"),
                dest_app.to_string_lossy().replace("'", "''"),
                dest_icon.to_string_lossy().replace("'", "''")
            );
            let mut cmd = Command::new("powershell");
            cmd.args(["-NoProfile", "-Command", &script]);
            #[cfg(windows)]
            cmd.creation_flags(CREATE_NO_WINDOW);
            let _ = cmd.status();
        }
    }

    // 5. Создаем ярлык в меню Пуск
    if create_start_menu_shortcut {
        if let Ok(app_data) = std::env::var("APPDATA") {
            let start_menu_dir = Path::new(&app_data).join("Microsoft").join("Windows").join("Start Menu").join("Programs");
            let lnk_path = start_menu_dir.join("Snapi.lnk");
            let script = format!(
                "$w=New-Object -ComObject WScript.Shell;$s=$w.CreateShortcut('{}');$s.TargetPath='{}';$s.IconLocation='{},0';$s.Save();",
                lnk_path.to_string_lossy().replace("'", "''"),
                dest_app.to_string_lossy().replace("'", "''"),
                dest_icon.to_string_lossy().replace("'", "''")
            );
            let mut cmd = Command::new("powershell");
            cmd.args(["-NoProfile", "-Command", &script]);
            #[cfg(windows)]
            cmd.creation_flags(CREATE_NO_WINDOW);
            let _ = cmd.status();
        }
    }

    // 6. Регистрация в реестре Windows Uninstall (Программы и компоненты)
    let reg_script = format!(
        "$key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Snapi';\
         New-Item -Path $key -Force | Out-Null;\
         Set-ItemProperty -Path $key -Name 'DisplayName' -Value 'Snapi Messenger';\
         Set-ItemProperty -Path $key -Name 'DisplayVersion' -Value '0.0.5';\
         Set-ItemProperty -Path $key -Name 'Publisher' -Value 'Mi';\
         Set-ItemProperty -Path $key -Name 'DisplayIcon' -Value '{}';\
         Set-ItemProperty -Path $key -Name 'InstallLocation' -Value '{}';",
        dest_icon.to_string_lossy().replace("'", "''"),
        target_dir.to_string_lossy().replace("'", "''")
    );
    let mut reg_cmd = Command::new("powershell");
    reg_cmd.args(["-NoProfile", "-Command", &reg_script]);
    #[cfg(windows)]
    reg_cmd.creation_flags(CREATE_NO_WINDOW);
    let _ = reg_cmd.status();

    Ok(install_dir)
}

#[cfg(all(not(windows), not(mobile)))]
#[tauri::command]
fn perform_installation() -> Result<String, String> {
    Err("Install Snapi using your operating system package manager.".into())
}

#[cfg(target_os = "linux")]
fn linux_backend(app: &tauri::AppHandle) -> std::io::Result<std::process::Child> {
    let dir = linux_data_dir().ok_or_else(|| std::io::Error::other("No user data directory"))?;
    std::fs::create_dir_all(&dir)?;
    let resource = app.path().resolve("backend/index.cjs", tauri::path::BaseDirectory::Resource)
        .map_err(std::io::Error::other)?;
    let node = std::env::current_exe()?.with_file_name("snapi-node");
    Command::new(node).arg(resource).env("APPDATA", &dir).current_dir(dir).spawn()
}

#[cfg(not(mobile))]
#[tauri::command]
async fn start_local_backend(app: tauri::AppHandle, incompatible_port: Option<u16>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || ensure_local_backend(app, incompatible_port))
        .await.map_err(|error| error.to_string())?
}

#[cfg(not(mobile))]
fn ensure_local_backend(app: tauri::AppHandle, incompatible_port: Option<u16>) -> Result<(), String> {
    static START_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = START_LOCK.lock().map_err(|error| error.to_string())?;
    if let Some(port) = incompatible_port.filter(|port| is_server_running_on_port(*port)) {
        #[cfg(windows)]
        {
            find_server_binary().ok_or("Новая копия сервера Snapi не найдена.")?;
            stop_incompatible_windows_backend(port)?;
        }
        #[cfg(not(windows))]
        return Err(format!("Обновите локальный сервер Snapi на порту {port}."));
    }
    if find_active_server_port().is_some() {
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        return wait_for_backend(linux_backend(&app).map_err(|error| error.to_string())?);
    }

    #[cfg(windows)]
    {
        let _ = app;
        let bin = find_server_binary().ok_or("Сервер Snapi не найден.")?;
        let default_dir = bin.parent().ok_or("Папка сервера Snapi не найдена.")?;
        let saved_dir = std::env::var_os("APPDATA")
            .and_then(|base| std::fs::read_to_string(PathBuf::from(base).join("Snapi/port.json")).ok())
            .and_then(|data| serde_json::from_str::<serde_json::Value>(&data).ok())
            .and_then(|data| data["workingDirectory"].as_str().map(PathBuf::from))
            .filter(|dir| dir.is_absolute() && dir.is_dir());
        let child = Command::new(&bin)
            .env("SNAPI_DESKTOP_STARTED", "1")
            .current_dir(saved_dir.as_deref().unwrap_or(default_dir))
            .creation_flags(CREATE_NO_WINDOW | DETACHED_PROCESS)
            .spawn()
            .map_err(|error| error.to_string())?;
        return wait_for_backend(child);
    }

    #[cfg(not(any(windows, target_os = "linux")))]
    Err("Запуск локального сервера недоступен на этой платформе.".into())
}

#[cfg(windows)]
fn stop_incompatible_windows_backend(port: u16) -> Result<(), String> {
    // Match the exact loopback listener and the Snapi sidecar process image.
    let script = r#"
$ErrorActionPreference = 'Stop'
$listeners = @(Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort ([int]$env:SNAPI_RECOVERY_PORT) -State Listen)
if ($listeners.Count -ne 1) { exit 1 }
$owner = $listeners[0].OwningProcess
$server = Get-CimInstance Win32_Process -Filter "ProcessId=$owner"
$parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($server.ParentProcessId)"
$sidecar = '^snapi-server(?:-x86_64-pc-windows-msvc)?\.exe$'
$isSidecar = $server.ExecutablePath -and $server.Name -match $sidecar
$isPackagedNode = $server.Name -eq 'node.exe' -and
    $server.ExecutablePath -match '[\\/]caxa[\\/](?:applications[\\/])?snapi-[^\\/]+[\\/].*node\.exe$' -and
    $server.CommandLine -match '[\\/]index\.cjs(?:"|\s|$)'
$isWrappedNode = $server.Name -eq 'node.exe' -and
    $parent.ExecutablePath -and $parent.Name -match $sidecar -and
    $server.CommandLine -match '[\\/]index\.cjs(?:"|\s|$)'
if (!$isSidecar -and !$isPackagedNode -and !$isWrappedNode) { exit 2 }
Stop-Process -Id $owner -ErrorAction Stop
"#;
    let status = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("SNAPI_RECOVERY_PORT", port.to_string())
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|error| error.to_string())?;
    if !status.success() {
        return Err("Не удалось подтвердить, что порт занят старым сервером Snapi.".into());
    }
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    while is_server_running_on_port(port) {
        if std::time::Instant::now() >= deadline {
            return Err("Старый сервер Snapi не остановился.".into());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Ok(())
}

#[cfg(any(windows, target_os = "linux"))]
fn wait_for_backend(mut child: std::process::Child) -> Result<(), String> {
    let deadline = std::time::Instant::now() + Duration::from_secs(20);
    while std::time::Instant::now() < deadline {
        if is_server_running_on_port(get_saved_port()) { return Ok(()); }
        if let Some(status) = child.try_wait().map_err(|error| error.to_string())? {
            return Err(format!("Сервер Snapi завершился при запуске ({status})."));
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Err("Сервер Snapi не ответил за 20 секунд.".into())
}

#[tauri::command]
fn launch_installed_app(install_dir: String) -> Result<(), String> {
    let app_exe = Path::new(&install_dir).join("snapi-app.exe");
    if app_exe.exists() {
        let mut cmd = Command::new(&app_exe);
        #[cfg(windows)]
        cmd.creation_flags(DETACHED_PROCESS);
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(not(mobile))]
pub fn run() {
    println!(">>> Tauri run() started!");

    let args: Vec<String> = std::env::args().collect();
    let current_exe = std::env::current_exe().unwrap_or_default();
    let exe_name = current_exe.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
    let is_installer = args.iter().any(|arg| arg == "--installer" || arg == "--setup")
        || exe_name.contains("setup")
        || exe_name.contains("installer");

    // Для установщика используем изолированный временный профиль WebView2,
    // чтобы исключить ошибку HRESULT 0x800700AA (Требуемый ресурс занят)
    if is_installer {
        if let Ok(temp) = std::env::var("TEMP") {
            let pid = std::process::id();
            let installer_data = Path::new(&temp).join(format!("snapi_installer_wv2_{}", pid));
            unsafe {
                std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", installer_data);
            }
        }
    }

    let builder = tauri::Builder::default();
    #[cfg(any(windows, target_os = "linux"))]
    let builder = if is_installer || args.iter().any(|arg| matches!(arg.as_str(), "--notification" | "--notify")) {
        builder
    } else {
        builder
            .plugin(tauri_plugin_single_instance::init(|app, args, _| {
                if !args.iter().any(|arg| arg == "--background") {
                    if let Some(main) = app.get_webview_window("main") {
                        let _ = main.show();
                        let _ = main.unminimize();
                        let _ = main.set_focus();
                    }
                }
            }))
            .plugin(tauri_plugin_global_shortcut::Builder::new().build())
    };

    #[cfg(windows)]
    let builder = builder.on_window_event(desktop_tray::hide_on_close);

    let app = builder
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            list_workspace_templates,
            workspace_template,
            greet,
            get_cli_notification,
            get_server_port,
            check_port_available,
            get_default_install_dir,
            perform_installation,
            launch_installed_app,
            downloads::save_desktop_download,
            downloads::desktop_download_exists,
            snapi_usb::discover_snapi_usb,
            snapi_usb::send_to_snapi_usb,
            snapi_usb::usb_file_part,
            start_local_backend,
            #[cfg(target_os = "windows")]
            windows_hello::windows_hello_available,
            #[cfg(target_os = "windows")]
            windows_hello::verify_windows_hello,
            #[cfg(windows)]
            desktop_tray::sync_tray_notifications,
            #[cfg(windows)]
            desktop_tray::finish_tray_exit
        ])
        .setup(|app| {
            println!(">>> Setup hook started!");

            let args: Vec<String> = std::env::args().collect();
            let current_exe = std::env::current_exe().unwrap_or_default();
            let exe_name = current_exe.file_name().unwrap_or_default().to_string_lossy().to_lowercase();

            let is_notification_only = args.iter().any(|arg| arg == "--notification" || arg == "--notify");
            let is_installer = args.iter().any(|arg| arg == "--installer" || arg == "--setup")
                || exe_name.contains("setup")
                || exe_name.contains("installer");

            if is_installer {
                println!(">>> Mode: Custom Installer.");
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.hide();
                }
                if let Some(notif_win) = app.get_webview_window("notification") {
                    let _ = notif_win.hide();
                }
                if let Some(inst_win) = app.get_webview_window("installer") {
                    let _ = inst_win.center();
                    let _ = inst_win.show();
                    let _ = inst_win.unminimize();
                    let _ = inst_win.set_focus();
                }
                return Ok(());
            }

            #[cfg(any(windows, target_os = "linux"))]
            if !is_notification_only {
                use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
                if let Err(error) = app.global_shortcut().on_shortcut("Ctrl+Shift+Space", |app, _, event| {
                    if event.state == ShortcutState::Pressed {
                        if let Some(main) = app.get_webview_window("main") {
                            let _ = main.eval("window.dispatchEvent(new Event('snapi-quick-chat'))");
                        }
                    }
                }) {
                    eprintln!("Snapi quick notes: {error}");
                }
            }

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(error) = start_local_backend(handle, None).await {
                    eprintln!("Snapi backend: {error}");
                }
            });

            // 2. Обработка обычного запуска или режима уведомления
            if is_notification_only {
                println!(">>> Mode: Notification ONLY. Keeping main window hidden.");
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.hide();
                }
                if let Some(notif_win) = app.get_webview_window("notification") {
                    let _ = notif_win.set_skip_taskbar(true);
                    let _ = notif_win.set_always_on_top(true);
                    let _ = notif_win.show();
                }
            } else {
                #[cfg(windows)]
                if let Err(error) = desktop_tray::install(app) {
                    eprintln!("Snapi tray failed to start: {error}");
                }
                if args.iter().any(|arg| arg == "--background") { return Ok(()); }
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.show();
                    let _ = main_win.set_focus();
                    let _ = main_win.unminimize();
                }
                if let Some(notif_win) = app.get_webview_window("notification") {
                    let _ = notif_win.set_skip_taskbar(true);
                    let _ = notif_win.hide();
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|_app_handle, _event| {
        // Бэкенд продолжает работать в фоне автономно даже при закрытии окна
    });
}

#[cfg(mobile)]
#[tauri::mobile_entry_point]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_biometry::init());

    builder
        .invoke_handler(tauri::generate_handler![
            snapi_usb::discover_snapi_usb,
            snapi_usb::send_to_snapi_usb,
            snapi_usb::usb_file_part,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Snapi Mobile");
}
