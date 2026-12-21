#[cfg(desktop)]
use tauri::Manager;
#[cfg(desktop)]
use tauri_plugin_global_shortcut::ShortcutState;

#[cfg(target_os = "android")]
#[tauri::command]
async fn render_pdf(
    window: tauri::WebviewWindow,
    plugin: tauri::State<'_, tauri::plugin::PluginHandle<tauri::Wry>>,
    data: String,
    page: u32,
    width: u32,
) -> Result<serde_json::Value, String> {
    let url = window.url().map_err(|e| e.to_string())?;
    if url.origin().ascii_serialization() != "https://agrat.space" || url.path() != "/" ||
        data.len() > 24 * 1024 * 1024 || page == 0 {
        return Err("Invalid PDF request".into());
    }
    plugin.run_mobile_plugin_async("render", serde_json::json!({ "data": data, "page": page, "width": width }))
        .await.map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_shortcut("CommandOrControl+Shift+Space")
            .expect("invalid shortcut")
            .with_handler(|app, _, event| {
                if event.state() == ShortcutState::Pressed {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.unminimize();
                        let _ = window.set_focus();
                        let _ = window.eval(
                            "if(location.origin==='https://agrat.space')window.dispatchEvent(new Event('agrat:capture'))"
                        );
                    }
                }
            })
            .build(),
    );
    #[cfg(target_os = "android")]
    let builder = builder.plugin(
        tauri::plugin::Builder::new("pdfium")
            .setup(|app, api| {
                use tauri::Manager;
                app.manage(api.register_android_plugin("space.agrat.app", "PdfPlugin")?);
                Ok(())
            })
            .build(),
    );
    #[cfg(target_os = "android")]
    let builder = builder.invoke_handler(tauri::generate_handler![render_pdf]);
    builder.run(tauri::generate_context!()).expect("agrat failed to start");
}
