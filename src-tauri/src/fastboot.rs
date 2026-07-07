use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use tokio::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct FastbootDevice {
    pub serial: String,
    pub product: Option<String>,
    pub variant: Option<String>,
    pub secure: Option<bool>,
    pub unlocked: Option<bool>,
    pub battery_voltage: Option<String>,
    pub version: Option<String>,
}

fn get_fastboot_path() -> String {
    if cfg!(target_os = "windows") {
        "fastboot.exe".to_string()
    } else {
        "fastboot".to_string()
    }
}

pub async fn check_fastboot_installed() -> bool {
    let fastboot = get_fastboot_path();
    Command::new(&fastboot)
        .arg("--version")
        .output()
        .await
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub async fn detect_device() -> Result<Option<FastbootDevice>> {
    let devices = list_devices().await?;
    Ok(devices.into_iter().next())
}

pub async fn list_devices() -> Result<Vec<FastbootDevice>> {
    let output = Command::new(get_fastboot_path())
        .args(["devices", "-l"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute fastboot devices")?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut devices = Vec::new();

    for line in stdout.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 1 && !parts[0].contains("fastboot") {
            devices.push(FastbootDevice {
                serial: parts[0].to_string(),
                product: parts.get(2).map(|s| s.to_string()),
                variant: None,
                secure: None,
                unlocked: None,
                battery_voltage: None,
                version: None,
            });
        }
    }

    // Enrich with info
    for device in &mut devices {
        if let Ok(info) = get_bootloader_info(&device.serial).await {
            device.secure = info.secure;
            device.unlocked = info.unlocked;
            device.version = info.version;
        }
    }

    Ok(devices)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BootloaderInfo {
    pub serial: String,
    pub variant: Option<String>,
    pub secure: Option<bool>,
    pub unlocked: Option<bool>,
    pub version: Option<String>,
}

pub async fn get_bootloader_info(serial: &str) -> Result<BootloaderInfo> {
    let mut info = BootloaderInfo {
        serial: serial.to_string(),
        variant: None,
        secure: None,
        unlocked: None,
        version: None,
    };

    let cmds = vec![
        ("version", "version"),
        ("variant", "getvar variant"),
        ("secure", "getvar secure"),
        ("unlocked", "getvar unlocked"),
        ("battery", "getvar battery-voltage"),
    ];

    for (field, cmd) in cmds {
        if let Ok(value) = get_var(serial, cmd).await {
            match field {
                "variant" => info.variant = Some(value),
                "secure" => info.secure = Some(value == "yes"),
                "unlocked" => info.unlocked = Some(value == "yes"),
                "version" => info.version = Some(value),
                _ => {}
            }
        }
    }

    Ok(info)
}

async fn get_var(serial: &str, var: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, var])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    for line in stdout.lines() {
        if let Some(value) = line.split(": ").nth(1) {
            return Ok(value.trim().to_string());
        }
    }

    anyhow::bail!("Could not get var: {}", var)
}

pub async fn unlock_bootloader(serial: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "flashing", "unlock"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        // Try alternative method
        let output = Command::new(get_fastboot_path())
            .args(["-s", serial, "oem", "unlock"])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .await?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if !output.status.success() {
            anyhow::bail!("Bootloader unlock failed: {}", stdout);
        }
        return Ok(stdout);
    }
    Ok(stdout)
}

pub async fn lock_bootloader(serial: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "flashing", "lock"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("Bootloader lock failed: {}", stdout);
    }
    Ok(stdout)
}

pub async fn flash_recovery(serial: &str, recovery_path: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "flash", "recovery", recovery_path])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("Recovery flash failed: {}", stdout);
    }

    // Boot into recovery after flash
    Command::new(get_fastboot_path())
        .args(["-s", serial, "reboot", "recovery"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .await?;

    Ok("Recovery flashed and booting into recovery mode".to_string())
}

pub async fn flash_boot(serial: &str, boot_path: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "flash", "boot", boot_path])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("Boot flash failed: {}", stdout);
    }
    Ok(stdout)
}

pub async fn format_partition(serial: &str, partition: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "format", partition])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("Format partition failed: {}", stdout);
    }
    Ok(stdout)
}

pub async fn reboot(serial: &str) -> Result<String> {
    Command::new(get_fastboot_path())
        .args(["-s", serial, "reboot"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .await?;

    Ok("Device rebooting".to_string())
}