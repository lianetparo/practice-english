#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use tauri::{
    ipc::{InvokeBody, Request, Response},
    Manager,
};

#[tauri::command]
async fn operate(app: tauri::AppHandle, request: Request<'_>) -> Result<Response, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let header = |k: &str| {
        request.headers().get(k)
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned)
            .ok_or_else(|| "Missing header".to_owned())
    };
    let op = header("x-op")?;
    let key = header("x-key")?;
    let data = match request.body() {
        InvokeBody::Raw(v) => v.clone(),
        _ => return Err("Binary input required".into()),
    };
    tauri::async_runtime::spawn_blocking(move || {
        practice_english::dispatch(&dir, &op, &key, &data)
    }).await.map_err(|e| e.to_string())?.map(Response::new)
}

fn main() {
    #[cfg(target_os = "macos")]
    std::env::set_var("PATH", format!(
        "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:{}",
        std::env::var("PATH").unwrap_or_default()
    ));
    let context = tauri::generate_context!();
    if std::env::args().nth(1).as_deref() == Some("--self-test") {
        for name in ["index.html", "app.js", "style.css"] {
            let data = context.assets().get(&name.into()).expect("embedded resource");
            assert!(!data.is_empty());
            println!("embedded {name}: {} bytes", data.len());
        }
        let dir = std::env::temp_dir().join(format!("pe-check-{}",std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let check = |op, data: &[u8]| practice_english::dispatch(&dir, op, "state", data).unwrap();
        check("write", b"{}");
        assert_eq!(check("read", b"").trim_ascii(), b"{}");
        std::fs::remove_dir_all(dir).unwrap();
        println!("SQLite OK");
        if std::env::args().any(|a| a == "--check-runtime") {
            practice_english::check_bundle().expect("Bundled tool validation failed");
        }
        return;
    }
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![operate])
        .run(context)
        .expect("Practice English");
}
