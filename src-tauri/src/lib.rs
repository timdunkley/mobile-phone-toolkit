pub mod adb;
pub mod bootloader;
pub mod devices;
pub mod drivers;
pub mod fastboot;
pub mod firmware;
pub mod frp;
pub mod icloud;
pub mod ios;
pub mod license;
pub mod unlock;

use devices::DeviceDatabase;
use std::sync::Arc;
use tauri::Manager;
use parking_lot::RwLock;

pub struct AppState {
    pub device_db: Arc<RwLock<DeviceDatabase>>,
}

#[tauri::command]
async fn detect_device(_app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let device = adb::detect_device(&_app).await.map_err(|e| e.to_string())?;
    let fastboot_device = fastboot::detect_device().await.map_err(|e| e.to_string())?;
    let ios_device = ios::detect_device().await.map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "adb": device,
        "fastboot": fastboot_device,
        "ios": ios_device,
    }))
}

#[tauri::command]
async fn get_device_info(serial: String) -> Result<serde_json::Value, String> {
    let info = adb::get_device_info(&serial).await.map_err(|e| e.to_string())?;
    serde_json::to_value(info).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_unlock_methods(
    brand: String,
    model: String,
    android_version: String,
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.device_db.read();
    let methods = db.get_available_methods(&brand, &model, &android_version);
    Ok(serde_json::to_value(methods).map_err(|e| e.to_string())?)
}

#[tauri::command]
async fn execute_unlock(
    method: String,
    serial: String,
    brand: String,
    model: String,
    consent_token: String,
) -> Result<serde_json::Value, String> {
    license::verify_consent(&consent_token).map_err(|e| e.to_string())?;
    let result = unlock::execute(&method, &serial, &brand, &model)
        .await
        .map_err(|e| e.to_string())?;
    serde_json::to_value(result).map_err(|e| e.to_string())
}

#[tauri::command]
async fn start_recovery(serial: String, mode: String) -> Result<String, String> {
    adb::reboot_mode(&serial, &mode).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn flash_recovery(
    serial: String,
    recovery_path: String,
) -> Result<String, String> {
    fastboot::flash_recovery(&serial, &recovery_path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn is_adb_installed() -> bool {
    adb::check_adb_installed().await
}

#[tauri::command]
async fn is_fastboot_installed() -> bool {
    fastboot::check_fastboot_installed().await
}

#[tauri::command]
async fn get_supported_devices(
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.device_db.read();
    let devices = db.get_all_devices();
    Ok(serde_json::to_value(devices).map_err(|e| e.to_string())?)
}

#[tauri::command]
async fn get_oem_config(
    brand: String,
    model: String,
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.device_db.read();
    let config = db.get_oem_config(&brand, &model);
    Ok(serde_json::to_value(config).map_err(|e| e.to_string())?)
}

#[tauri::command]
async fn get_devices_by_brand(
    brand: String,
    state: tauri::State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.device_db.read();
    let devices = db.get_devices_by_brand(&brand);
    serde_json::to_value(devices).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_all_brands(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let db = state.device_db.read();
    Ok(db.get_all_brands())
}

#[tauri::command]
async fn request_ownership_consent(
    imei: String,
    device_model: String,
) -> Result<String, String> {
    license::generate_consent_token(&imei, &device_model).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_recovery_images(
    brand: String,
    model: String,
) -> Result<serde_json::Value, String> {
    let images = devices::get_recovery_images(&brand, &model)
        .await
        .map_err(|e| e.to_string())?;
    serde_json::to_value(images).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_bootloader_info(serial: String) -> Result<serde_json::Value, String> {
    let info = fastboot::get_bootloader_info(&serial)
        .await
        .map_err(|e| e.to_string())?;
    serde_json::to_value(info).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_drivers() -> Vec<drivers::DriverInfo> {
    drivers::get_all_drivers().await
}

#[tauri::command]
async fn check_driver(id: String) -> Result<drivers::DriverInfo, String> {
    Ok(drivers::check_driver(&id).await)
}

#[tauri::command]
async fn install_driver(id: String) -> Result<String, String> {
    drivers::install_driver(&id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn remove_driver(id: String) -> Result<String, String> {
    drivers::remove_driver(&id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_driver(id: String) -> Result<String, String> {
    drivers::update_driver(&id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_all_drivers() -> Result<Vec<drivers::DriverLogEntry>, String> {
    drivers::update_all_drivers().await;
    let log = drivers::get_driver_log();
    Ok(log.into_iter().rev().take(50).rev().collect())
}

#[tauri::command]
async fn get_driver_log() -> Result<Vec<drivers::DriverLogEntry>, String> {
    Ok(drivers::get_driver_log())
}

#[tauri::command]
async fn clear_driver_log() -> Result<(), String> {
    drivers::clear_driver_log();
    Ok(())
}

#[tauri::command]
async fn get_driver_summary() -> Result<drivers::DriverSummary, String> {
    Ok(drivers::get_driver_summary().await)
}

#[tauri::command]
async fn get_current_firmware(serial: String) -> Result<serde_json::Value, String> {
    let info = firmware::get_current_firmware(&serial).await.map_err(|e| e.to_string())?;
    serde_json::to_value(info).map_err(|e| e.to_string())
}

#[tauri::command]
async fn check_firmware_updates(brand: String, model: String, current_version: String) -> Result<serde_json::Value, String> {
    let info = firmware::check_for_updates(&brand, &model, &current_version).await.map_err(|e| e.to_string())?;
    serde_json::to_value(info).map_err(|e| e.to_string())
}

#[tauri::command]
async fn flash_firmware(serial: String, firmware_path: String, method: String, wipe_data: bool) -> Result<String, String> {
    let flash_method = match method.as_str() {
        "fastboot" => firmware::FlashMethod::Fastboot,
        "odin" => firmware::FlashMethod::Odin,
        "sideload" => firmware::FlashMethod::Sideload,
        "edl" => firmware::FlashMethod::EDL,
        "brom" => firmware::FlashMethod::BROM,
        "spflashtool" => firmware::FlashMethod::SPFlashTool,
        _ => return Err("Unknown flash method".to_string()),
    };
    let options = firmware::FirmwareFlashOptions {
        wipe_data,
        preserve_userdata: !wipe_data,
        flash_boot: true,
        flash_system: true,
        flash_vendor: true,
        flash_modem: true,
    };
    firmware::flash_firmware(&serial, &firmware_path, flash_method, &options)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_firmware_sources(brand: String, model: String) -> Vec<firmware::FirmwareSource> {
    firmware::get_firmware_sources(&brand, &model)
}

#[tauri::command]
async fn check_bootloader(serial: String, brand: String) -> Result<serde_json::Value, String> {
    let status = bootloader::check_status(&serial, &brand).await.map_err(|e| e.to_string())?;
    serde_json::to_value(status).map_err(|e| e.to_string())
}

#[tauri::command]
async fn unlock_bootloader(serial: String, brand: String, model: String, unlock_code: Option<String>) -> Result<String, String> {
    bootloader::unlock_bootloader(&serial, &brand, &model, unlock_code.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn lock_bootloader_dev(serial: String, brand: String) -> Result<String, String> {
    bootloader::lock_bootloader(&serial, &brand).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_unlock_instructions(brand: String, model: String) -> Vec<String> {
    bootloader::get_unlock_instructions(&brand, &model).await
}

#[tauri::command]
async fn frp_bypass_device(serial: String, brand: String) -> Result<serde_json::Value, String> {
    let result = crate::frp::bypass(&serial, &brand).await.map_err(|e| e.to_string())?;
    serde_json::to_value(result).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_frp_methods(brand: String) -> Vec<crate::frp::FrpMethod> {
    crate::frp::get_available_frp_methods()
        .into_iter()
        .filter(|m| m.compatible_brands.iter().any(|b| b == &brand.to_lowercase()))
        .collect()
}

#[tauri::command]
async fn get_icloud_status(udid: String) -> Result<serde_json::Value, String> {
    let info = icloud::get_device_icloud_status(&udid).await.map_err(|e| e.to_string())?;
    serde_json::to_value(info).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_icloud_bypass_methods(
    ios_version: String,
    model: String,
    jailbreak_possible: bool,
) -> Vec<String> {
    let methods = icloud::get_available_bypass_methods(&ios_version, &model, jailbreak_possible);
    methods.iter().map(|m| format!("{:?}", m).to_lowercase()).collect()
}

#[tauri::command]
async fn execute_icloud_bypass(
    method: String,
    udid: String,
    options: Option<std::collections::HashMap<String, String>>,
) -> Result<serde_json::Value, String> {
    let result = icloud::execute_bypass(&method, &udid, options).await.map_err(|e| e.to_string())?;
    serde_json::to_value(result).map_err(|e| e.to_string())
}

#[tauri::command]
async fn run_concurrent_icloud_bypass(
    udid: String,
    methods: Vec<String>,
    max_concurrent: usize,
) -> Result<serde_json::Value, String> {
    let parsed_methods: Vec<icloud::IcloudBypassMethod> = methods
        .iter()
        .filter_map(|m| match m.as_str() {
            "jailbreak" => Some(icloud::IcloudBypassMethod::Jailbreak),
            "dns_bypass" => Some(icloud::IcloudBypassMethod::DnsBypass),
            "server_api" => Some(icloud::IcloudBypassMethod::ServerApi),
            "impactor" => Some(icloud::IcloudBypassMethod::Impactor),
            "backup_extract" => Some(icloud::IcloudBypassMethod::BackupExtract),
            "configurator" => Some(icloud::IcloudBypassMethod::Configurator),
            _ => None,
        })
        .collect();

    let results = icloud::run_concurrent_bypass(&udid, &parsed_methods, max_concurrent).await;
    serde_json::to_value(results).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let device_db = Arc::new(RwLock::new(devices::load_device_database()));
            app.manage(AppState { device_db });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_device,
            get_device_info,
            get_unlock_methods,
            execute_unlock,
            start_recovery,
            flash_recovery,
            is_adb_installed,
            is_fastboot_installed,
            get_supported_devices,
            get_oem_config,
            get_devices_by_brand,
            get_all_brands,
            request_ownership_consent,
            get_recovery_images,
            get_bootloader_info,
            get_drivers,
            check_driver,
            install_driver,
            remove_driver,
            update_driver,
            update_all_drivers,
            get_driver_log,
            clear_driver_log,
            get_driver_summary,
            get_current_firmware,
            check_firmware_updates,
            flash_firmware,
            get_firmware_sources,
            check_bootloader,
            unlock_bootloader,
            lock_bootloader_dev,
            get_unlock_instructions,
            frp_bypass_device,
            get_frp_methods,
            get_icloud_status,
            get_icloud_bypass_methods,
            execute_icloud_bypass,
            run_concurrent_icloud_bypass,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Mobile Phone Toolkit");
}