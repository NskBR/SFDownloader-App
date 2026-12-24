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
}
