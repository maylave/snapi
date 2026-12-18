use serde::Deserialize;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use tauri::{ipc::{InvokeBody, Request}, AppHandle, Manager};

#[derive(Deserialize)]
struct DownloadMetadata {
    name: String,
    directory: String,
}

fn safe_name(name: &str) -> String {
    let basename = name.rsplit(['/', '\\']).next().unwrap_or_default();
    let cleaned: String = basename.chars()
        .map(|ch| if ch.is_control() || "<>:\"|?*".contains(ch) { '_' } else { ch })
        .collect();
    let name = cleaned.trim_matches([' ', '.']);
    if name.is_empty() { return "Snapi-file".into(); }
    let stem = name.split('.').next().unwrap_or_default().trim_end().to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| stem.strip_prefix(prefix)
            .is_some_and(|suffix| (suffix.len() == 1 && suffix.as_bytes()[0].is_ascii_digit()) || matches!(suffix, "¹" | "²" | "³")));
    if reserved { format!("_{name}") } else { name.into() }
}

fn save_unique(directory: &Path, name: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    let file = Path::new(name);
    let stem = file.file_stem().and_then(|part| part.to_str()).unwrap_or("Snapi-file");
    let extension = file.extension().and_then(|part| part.to_str())
        .map(|part| format!(".{part}")).unwrap_or_default();
    for index in 0..1000 {
        let path = if index == 0 { directory.join(name) }
            else { directory.join(format!("{stem} ({index}){extension}")) };
        let mut output = match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(output) => output,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        };
        if let Err(error) = output.write_all(bytes).and_then(|()| output.sync_all()) {
            drop(output);
            let _ = fs::remove_file(&path);
            return Err(error);
        }
        return Ok(path);
    }
    Err(io::Error::other("Слишком много файлов с таким именем."))
}

#[tauri::command]
pub async fn save_desktop_download(app: AppHandle, request: Request<'_>) -> Result<PathBuf, String> {
    let InvokeBody::Raw(body) = request.body() else { return Err("Не получены данные файла.".into()) };
    let end = body.iter().take(8192).position(|byte| *byte == b'\n')
        .ok_or("Не получены параметры скачивания.")?;
    let metadata: DownloadMetadata = serde_json::from_slice(&body[..end]).map_err(|error| error.to_string())?;
    let directory = if metadata.directory.is_empty() {
        app.path().download_dir().map_err(|error| error.to_string())?
    } else {
        PathBuf::from(metadata.directory)
    };
    if !directory.is_absolute() || !directory.is_dir() {
        return Err("Папка скачивания недоступна.".into());
    }
    save_unique(&directory, &safe_name(&metadata.name), &body[end + 1..])
        .map_err(|error| format!("Не удалось сохранить файл: {error}"))
}

#[tauri::command]
pub async fn desktop_download_exists(path: PathBuf) -> bool {
    path.is_absolute() && path.is_file()
}
