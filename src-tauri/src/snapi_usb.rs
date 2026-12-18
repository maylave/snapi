use std::{
    io::{BufRead, BufReader, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    time::Duration,
};

const ADDRESSES: [Ipv4Addr; 2] = [
    Ipv4Addr::new(192, 168, 4, 1),
    Ipv4Addr::new(192, 168, 77, 1),
];

fn request(
    address: Ipv4Addr,
    action: &str,
    headers: &str,
    body: &[u8],
) -> std::io::Result<(u16, bool, String)> {
    let timeout = Duration::from_secs(3);
    let mut stream = TcpStream::connect_timeout(&SocketAddr::from((address, 80)), timeout)?;
    stream.set_read_timeout(Some(timeout))?;
    stream.set_write_timeout(Some(timeout))?;
    write!(
        stream,
        "{action} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\nContent-Length: {}\r\n{headers}\r\n",
        body.len()
    )?;
    stream.write_all(body)?;

    let mut response = Vec::new();
    let mut reader = BufReader::new(stream);
    // The device sends short ASCII headers. Bound memory even on an unrelated network.
    for _ in 0..4096 {
        let bytes = reader.fill_buf()?;
        let Some(&byte) = bytes.first() else { break };
        reader.consume(1);
        response.push(byte);
        if response.ends_with(b"\r\n\r\n") {
            break;
        }
    }
    let text = String::from_utf8_lossy(&response);
    let mut lines = text.lines();
    let status = lines
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .and_then(|value| value.parse().ok())
        .unwrap_or_default();
    let progress = lines.clone().find_map(|line| line.strip_prefix("X-Progress: ")).unwrap_or_default().to_owned();
    let identified = lines.any(|line| line.eq_ignore_ascii_case("X-Snapi-USB: 1"));
    Ok((status, identified, progress))
}

fn find() -> Result<Ipv4Addr, String> {
    ADDRESSES
        .into_iter()
        .find(|&address| matches!(request(address, "GET /identity", "", &[]), Ok((200, true, _))))
        .ok_or_else(|| "Snapi USB не найдена. Подключитесь к Wi-Fi платы.".into())
}

#[tauri::command]
pub async fn discover_snapi_usb() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| find().map(|address| address.to_string()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn send_to_snapi_usb(name: String, kind: String, data: Vec<u8>) -> Result<(), String> {
    if name.is_empty()
        || name.len() >= 240
        || !name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"%-_.!~*'()".contains(&byte))
        || !matches!(kind.as_str(), "note" | "file")
        || data.is_empty()
        || data.len() > 256 * 1024
    {
        return Err("Укажите сообщение или файл до 256 КиБ с коротким именем.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let address = find()?;
        let headers = format!("X-Snapi-USB: 1\r\nX-Name: {name}\r\nX-Kind: {kind}\r\n");
        match request(address, "POST /items", &headers, &data) {
            Ok((201, _, _)) => Ok(()),
            Ok(_) => Err("Плата не сохранила данные. Проверьте свободное место.".into()),
            Err(_) => Err("Соединение с платой прервалось.".into()),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn usb_file_part(address: String, id: String, name: String, size: u32, offset: u32, operation: String, data: Vec<u8>) -> Result<String, String> {
    let host: Ipv4Addr = address.parse().map_err(|_| "Некорректный адрес")?;
    if !ADDRESSES.contains(&host) || id.len()!=32 || !id.bytes().all(|b| b.is_ascii_hexdigit()) ||
        name.len()>=240 || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b"%-_.!~*'()".contains(&b)) || data.len()>32768 {
        return Err("Некорректные параметры файла".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let path = match operation.as_str() {
            "begin" => "POST /transfer",
            "poll" => "GET /transfer",
            "part" => "POST /chunk",
            _ => return Err("Неизвестная операция".into()),
        };
        let headers=format!("X-Transfer: {id}\r\nX-Name: {name}\r\nX-Size: {size}\r\nX-Offset: {offset}\r\n");
        match request(host,path,&headers,&data) {
            Ok((200,_,progress)) if !progress.is_empty() => Ok(progress),
            _ => Err("Передача прервана. Подключитесь снова и выберите тот же файл.".into()),
        }
    }).await.map_err(|e| e.to_string())?
}
