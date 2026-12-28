use tauri::Manager;

fn brand_icon(brand: &str) -> Result<tauri::image::Image<'static>, String> {
    let pixels: &[u8; 32 * 32 * 4] = match brand {
        "classic98" => include_bytes!("../icons/sf-logo-98.rgba"),
        "original" => include_bytes!("../icons/sf-logo-original.rgba"),
        "rose" => include_bytes!("../icons/sf-logo-rose.rgba"),
        "crema" => include_bytes!("../icons/sf-logo-crema.rgba"),
        "light" => include_bytes!("../icons/sf-logo-light.rgba"),
        _ => return Err("Unknown app logo".into()),
    };
    Ok(tauri::image::Image::new_owned(pixels.to_vec(), 32, 32))
}

#[cfg(windows)]
#[path = "shortcut_icons.rs"]
mod shortcut_icons;

#[tauri::command]
pub async fn sync_saved_brand(
    window: tauri::WebviewWindow,
    request: tauri::ipc::Request<'_>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        if window.label() != "main" || cfg!(debug_assertions) {
            return Ok(());
        }
        let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
            return Err("Expected icon frames".into());
        };
        let data = data.clone();
        let root = window
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("shortcut-icons");
        tauri::async_runtime::spawn_blocking(move || {
            shortcut_icons::sync(root, &data).map_err(|e| e.to_string())
        })
        .await
        .map_err(|e| e.to_string())??;
    }
    Ok(())
}

#[cfg(windows)]
const TASKBAR_WINDOW_ID: windows::core::PCWSTR = windows::core::w!("com.sfdownloader.app");

#[cfg(windows)]
pub(crate) fn initialize_taskbar_group() {
    use windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
    // Cover secondary windows even before the webview applies its theme.
    if let Err(error) = unsafe { SetCurrentProcessExplicitAppUserModelID(TASKBAR_WINDOW_ID) } {
        eprintln!("Falha ao definir o grupo do aplicativo na taskbar: {error}");
    }
}

#[cfg(windows)]
fn align_taskbar_identity(hwnd: windows::Win32::Foundation::HWND) -> windows::core::Result<()> {
    use windows::Win32::{
        Storage::EnhancedStorage::PKEY_AppUserModel_ID,
        UI::Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow},
    };
    unsafe {
        let store: IPropertyStore = SHGetPropertyStoreForWindow(hwnd)?;
        // Skip the write when already set, so logo changes do not make
        // Explorer regroup the taskbar button.
        if store.GetValue(&PKEY_AppUserModel_ID)?.to_string() == TASKBAR_WINDOW_ID.to_string()? {
            return Ok(());
        }
        write_identity(&store, TASKBAR_WINDOW_ID)?;
        store.Commit()
    }
}

#[cfg(windows)]
fn write_identity(
    store: &windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore,
    id: windows::core::PCWSTR,
) -> windows::core::Result<()> {
    use std::mem::ManuallyDrop;
    use windows::Win32::{
        Storage::EnhancedStorage::PKEY_AppUserModel_ID,
        System::{
            Com::StructuredStorage::{
                PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
            },
            Variant::VT_LPWSTR,
        },
        UI::Shell::SHStrDupW,
    };
    unsafe {
        // PROPVARIANT's Drop releases the duplicated string.
        let value = PROPVARIANT {
            Anonymous: PROPVARIANT_0 {
                Anonymous: ManuallyDrop::new(PROPVARIANT_0_0 {
                    vt: VT_LPWSTR,
                    Anonymous: PROPVARIANT_0_0_0 {
                        pwszVal: SHStrDupW(id)?,
                    },
                    ..Default::default()
                }),
            },
        };
        store.SetValue(&PKEY_AppUserModel_ID, &value)
    }
}

#[cfg(windows)]
fn sync_taskbar_icon(hwnd: windows_sys::Win32::Foundation::HWND) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SendMessageW, ICON_BIG, ICON_SMALL, WM_GETICON, WM_SETICON,
    };
    // Both calls run on the owner thread. Tao retains the icon until
    // replacement or destruction, so never destroy the borrowed handle.
    unsafe {
        let icon = SendMessageW(hwnd, WM_GETICON, ICON_SMALL as usize, 0);
        if icon != 0 {
            SendMessageW(hwnd, WM_SETICON, ICON_BIG as usize, icon);
        }
    }
}

#[tauri::command]
pub fn set_interface_brand(
    window: tauri::WebviewWindow,
    brand: String,
    pixels: Option<Vec<u8>>,
) -> Result<(), String> {
    let icon = match pixels {
        Some(data) if data.len() == 32 * 32 * 4 => tauri::image::Image::new_owned(data, 32, 32),
        Some(_) => return Err("Invalid icon dimensions".into()),
        None => brand_icon(&brand)?,
    };
    window.set_icon(icon.clone()).map_err(|e| e.to_string())?;
    // Tauri's set_icon updates only ICON_SMALL in Tao on Windows. Use the
    // same window-owned handle for ICON_BIG, after the queued icon update.
    #[cfg(windows)]
    {
        let target = window.clone();
        window
            .run_on_main_thread(move || {
                if let Ok(hwnd) = target.hwnd() {
                    if let Err(error) = align_taskbar_identity(hwnd) {
                        eprintln!("Falha ao agrupar a janela {}: {error}", target.label());
                    }
                    sync_taskbar_icon(hwnd.0);
                }
            })
            .map_err(|e| e.to_string())?;
    }
    if window.label() == "main" {
        use base64::Engine;
        let bridge = window.state::<crate::browser_bridge::BrowserBridge>();
        if let Ok(mut logo) = bridge.theme_logo.lock() {
            *logo = Some(base64::engine::general_purpose::STANDARD.encode(icon.rgba()));
        }
        if let Some(tray) = window.app_handle().tray_by_id("main-tray") {
            tray.set_icon(Some(icon)).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_retro_icon_has_transparency_and_expected_palette() {
        let icon = brand_icon("classic98").unwrap();
        assert_eq!(icon.width(), 32);
        assert_eq!(icon.height(), 32);
        assert_eq!(icon.rgba().len(), 4096);
        assert!(icon
            .rgba()
            .chunks_exact(4)
            .any(|p| p[2] > p[0] && p[3] == 255));
        assert_eq!(&icon.rgba()[0..4], &[0, 0, 0, 0]);
    }

    #[cfg(windows)]
    #[test]
    fn taskbar_tracks_repeated_window_icon_changes() {
        use std::ptr::{null, null_mut};
        use windows_sys::Win32::UI::WindowsAndMessaging::*;
        // Use an invisible native window and shared system icons.
        unsafe {
            let hwnd = CreateWindowExW(
                0,
                windows_sys::core::w!("STATIC"),
                null(),
                WS_POPUP,
                0,
                0,
                1,
                1,
                null_mut(),
                null_mut(),
                null_mut(),
                null(),
            );
            assert!(!hwnd.is_null());
            let native = windows::Win32::Foundation::HWND(hwnd);
            for _ in 0..2 {
                super::align_taskbar_identity(native).unwrap();
            }
            {
                use windows::Win32::{
                    Storage::EnhancedStorage::PKEY_AppUserModel_ID,
                    UI::Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow},
                };
                let store: IPropertyStore = SHGetPropertyStoreForWindow(native).unwrap();
                let id = store.GetValue(&PKEY_AppUserModel_ID).unwrap().to_string();
                assert_eq!(id, "com.sfdownloader.app");
                // The installer and running window must share one identity.
                let config: serde_json::Value =
                    serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
                assert_eq!(config["identifier"], id);
            }
            for resource in [IDI_INFORMATION, IDI_WARNING] {
                let icon = LoadIconW(null_mut(), resource);
                assert!(!icon.is_null());
                SendMessageW(hwnd, WM_SETICON, ICON_SMALL as usize, icon as isize);
                super::sync_taskbar_icon(hwnd);
                assert_eq!(
                    SendMessageW(hwnd, WM_GETICON, ICON_BIG as usize, 0),
                    icon as isize
                );
            }
            DestroyWindow(hwnd);
        }
    }
}
