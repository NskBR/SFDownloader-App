use tauri::Manager;
// Same 32px SF silhouette and palette as the SVG used by the interface.
fn retro_icon() -> tauri::image::Image<'static> {
    tauri::image::Image::new_owned(include_bytes!("../icons/sf-logo-98.rgba").to_vec(),32,32)
}
#[tauri::command]
pub fn set_interface_brand(window:tauri::WebviewWindow,classic:bool)->Result<(),String>{
    let app=window.app_handle();
    let icon=if classic {Some(retro_icon())} else {app.default_window_icon().cloned()};
    if let Some(image)=icon.clone(){window.set_icon(image).map_err(|error|error.to_string())?;}
    if window.label()=="main" {if let Some(tray)=app.tray_by_id("main-tray") {tray.set_icon(icon).map_err(|error|error.to_string())?;}}
    Ok(())
}
#[cfg(test)]
mod tests {use super::*;
 #[test] fn native_retro_icon_has_transparency_and_expected_palette(){let icon=retro_icon();assert_eq!(icon.width(),32);assert_eq!(icon.height(),32);assert_eq!(icon.rgba().len(),4096);assert!(icon.rgba().chunks_exact(4).any(|p|p[2]>p[0]&&p[3]==255));assert_eq!(&icon.rgba()[0..4],&[0,0,0,0]);}
}
