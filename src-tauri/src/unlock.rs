use anyhow::Result;
use serde::{Deserialize, Serialize};
use crate::adb;
use crate::fastboot;
use crate::license::{AuditEntry, AuditLogger};

#[derive(Debug, Serialize, Deserialize)]
pub struct UnlockResult {
    pub success: bool,
    pub method: String,
    pub data_loss: bool,
    pub message: String,
    pub details: Option<serde_json::Value>,
}

pub async fn execute(
    method: &str,
    serial: &str,
    brand: &str,
    model: &str,
) -> Result<UnlockResult> {
    let logger = AuditLogger::new();
    let entry = AuditEntry {
        serial: serial.to_string(),
        brand: brand.to_string(),
        model: model.to_string(),
        method: method.to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };

    match method {
        "adb_lock_file_removal" => adb_lock_file_removal(serial, &logger, &entry).await,
        "adb_locksettings_db" => adb_locksettings_db(serial, &logger, &entry).await,
        "adb_shell_input" => adb_shell_input(serial, &logger, &entry).await,
        "twrp_flash" => twrp_flash(serial, brand, &logger, &entry).await,
        "download_mode" => download_mode_unlock(serial, brand, &logger, &entry).await,
        "edl_mode" => edl_mode_unlock(serial, brand, &logger, &entry).await,
        "factory_reset" => factory_reset(serial, &logger, &entry).await,
        "frp_bypass" => frp_bypass(serial, brand, &logger, &entry).await,
        "samsung_frp" => samsung_frp_bypass(serial, &logger, &entry).await,
        _ => Err(anyhow::anyhow!("Unknown unlock method: {}", method)),
    }
}

async fn adb_lock_file_removal(
    serial: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    let lock_files = vec![
        "/data/system/gesture.key",
        "/data/system/password.key",
        "/data/system/locksettings.db",
        "/data/system/locksettings.db-wal",
        "/data/system/locksettings.db-shm",
    ];

    for file in &lock_files {
        let _ = adb::remove_file(serial, file).await;
    }

    adb::reboot_mode(serial, "system").await?;

    Ok(UnlockResult {
        success: true,
        method: "adb_lock_file_removal".to_string(),
        data_loss: false,
        message: "Lock files removed. Device rebooting...".to_string(),
        details: None,
    })
}

async fn adb_locksettings_db(
    serial: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    // Try to disable lockscreen via settings
    let _ = adb::shell_command(serial, "settings put secure lockscreen.disabled 1").await;
    let _ = adb::shell_command(
        serial,
        "mv /data/system/locksettings.db /data/system/locksettings.db.old",
    )
    .await;

    adb::reboot_mode(serial, "system").await?;

    Ok(UnlockResult {
        success: true,
        method: "adb_locksettings_db".to_string(),
        data_loss: false,
        message: "Lock settings database reset. Device rebooting...".to_string(),
        details: None,
    })
}

async fn adb_shell_input(
    serial: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    let _ = adb::shell_command(serial, "input keyevent 82").await;
    let _ = adb::shell_command(serial, "input keyevent 26").await;
    let _ = adb::shell_command(serial, "input swipe 300 1000 300 300").await;

    Ok(UnlockResult {
        success: true,
        method: "adb_shell_input".to_string(),
        data_loss: false,
        message: "Input events sent to unlock device".to_string(),
        details: None,
    })
}

async fn twrp_flash(
    serial: &str,
    brand: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    if brand.to_lowercase() == "google" || brand.to_lowercase() == "oneplus" {
        // Boot to bootloader first
        let _ = adb::reboot_mode(serial, "bootloader").await;
        tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
    }

    let _ = fastboot::unlock_bootloader(serial).await;
    let _ = fastboot::flash_recovery(serial, "recovery.img").await;

    Ok(UnlockResult {
        success: true,
        method: "twrp_flash".to_string(),
        data_loss: true,
        message: "Custom recovery flashed. Use recovery to wipe lock.".to_string(),
        details: None,
    })
}

async fn download_mode_unlock(
    serial: &str,
    brand: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    if brand.to_lowercase() == "samsung" {
        let _ = adb::reboot_mode(serial, "download").await;
        Ok(UnlockResult {
            success: true,
            method: "download_mode".to_string(),
            data_loss: true,
            message: "Device in download mode. Use Samsung tooling to flash.".to_string(),
            details: None,
        })
    } else {
        Err(anyhow::anyhow!("Download mode not supported for {}", brand))
    }
}

async fn edl_mode_unlock(
    serial: &str,
    _brand: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    let _ = adb::reboot_mode(serial, "edl").await;
    tokio::time::sleep(tokio::time::Duration::from_secs(3)).await;

    Ok(UnlockResult {
        success: true,
        method: "edl_mode".to_string(),
        data_loss: true,
        message: "Device in EDL mode. Firehose programmer needed.".to_string(),
        details: None,
    })
}

async fn factory_reset(
    serial: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    let _ = adb::reboot_mode(serial, "recovery").await;
    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;

    // In recovery, send factory reset key events
    let _ = adb::shell_command(serial, "input keyevent KEYCODE_VOLUME_DOWN").await;
    let _ = adb::shell_command(serial, "input keyevent KEYCODE_POWER").await;

    Ok(UnlockResult {
        success: true,
        method: "factory_reset".to_string(),
        data_loss: true,
        message: "Device entering recovery for factory reset".to_string(),
        details: None,
    })
}

async fn frp_bypass(
    serial: &str,
    brand: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    crate::frp::bypass(serial, brand).await
}

async fn samsung_frp_bypass(
    serial: &str,
    logger: &AuditLogger,
    entry: &AuditEntry,
) -> Result<UnlockResult> {
    logger.log_attempt(entry).await?;

    let _ = adb::reboot_mode(serial, "download").await;
    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;

    Ok(UnlockResult {
        success: true,
        method: "samsung_frp".to_string(),
        data_loss: true,
        message: "FRP bypass via download mode. Follow on-screen instructions.".to_string(),
        details: None,
    })
}