use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use tauri::AppHandle;
use tokio::process::Command;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AdbDevice {
    pub serial: String,
    pub state: String,
    pub model: Option<String>,
    pub brand: Option<String>,
    pub android_version: Option<String>,
    pub sdk_version: Option<String>,
    pub product_name: Option<String>,
    pub usb_debugging: bool,
    pub authorized: bool,
    pub recovery_mode: bool,
    pub bootloader_unlocked: Option<bool>,
    pub battery_level: Option<u8>,
    pub root_access: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DeviceProperty {
    pub key: String,
    pub value: String,
}

fn get_adb_path() -> String {
    if cfg!(target_os = "windows") {
        "adb.exe".to_string()
    } else {
        "adb".to_string()
    }
}

#[allow(dead_code)]
fn get_platform_tools_path() -> Option<std::path::PathBuf> {
    let paths = vec![
        std::env::current_dir().ok().map(|p| p.join("platform-tools")),
        dirs::home_dir().map(|p| p.join(".android").join("platform-tools")),
        Some(std::path::PathBuf::from("/usr/local/share/platform-tools")),
        Some(std::path::PathBuf::from("/opt/homebrew/share/platform-tools")),
    ];

    for path in paths.into_iter().flatten() {
        if path.exists() {
            return Some(path);
        }
    }
    None
}

pub async fn check_adb_installed() -> bool {
    let adb = get_adb_path();
    Command::new(&adb)
        .arg("version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .await
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub async fn detect_device(_app: &AppHandle) -> Result<Option<AdbDevice>> {
    let devices = list_devices().await?;
    if devices.is_empty() {
        return Ok(None);
    }

    let device = &devices[0];
    let info = get_device_info(&device.serial).await?;
    Ok(Some(info))
}

pub async fn list_devices() -> Result<Vec<AdbDevice>> {
    let output = Command::new(get_adb_path())
        .args(["devices", "-l"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute adb devices")?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut devices = Vec::new();

    for line in stdout.lines().skip(1) {
        if line.trim().is_empty() || line.contains("daemon") {
            continue;
        }

        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 2 {
            let serial = parts[0].to_string();
            let state = parts[1].to_string();
            let authorized = state == "device";
            let usb_debugging = authorized;

            devices.push(AdbDevice {
                serial,
                state,
                model: None,
                brand: None,
                android_version: None,
                sdk_version: None,
                product_name: None,
                usb_debugging,
                authorized,
                recovery_mode: false,
                bootloader_unlocked: None,
                battery_level: None,
                root_access: false,
            });
        }
    }

    // Enrich device info
    for device in &mut devices {
        if device.authorized {
            *device = get_device_info(&device.serial).await.unwrap_or(device.clone());
        }
    }

    Ok(devices)
}

pub async fn get_device_info(serial: &str) -> Result<AdbDevice> {
    let props = get_props(serial).await?;
    let mut device = AdbDevice {
        serial: serial.to_string(),
        state: "device".to_string(),
        model: None,
        brand: None,
        android_version: None,
        sdk_version: None,
        product_name: None,
        usb_debugging: true,
        authorized: true,
        recovery_mode: false,
        bootloader_unlocked: None,
        battery_level: None,
        root_access: false,
    };

    for prop in &props {
        match prop.key.as_str() {
            "ro.product.model" => device.model = Some(prop.value.clone()),
            "ro.product.brand" => device.brand = Some(prop.value.clone()),
            "ro.build.version.release" => device.android_version = Some(prop.value.clone()),
            "ro.build.version.sdk" => device.sdk_version = Some(prop.value.clone()),
            "ro.product.name" => device.product_name = Some(prop.value.clone()),
            _ => {}
        }
    }

    device.recovery_mode = check_recovery_mode(serial).await;
    device.root_access = check_root_access(serial).await;
    device.battery_level = get_battery_level(serial).await.ok();

    Ok(device)
}

async fn get_props(serial: &str) -> Result<Vec<DeviceProperty>> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", "getprop"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to get device properties")?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut props = Vec::new();

    for line in stdout.lines() {
        if let Some((key, value)) = line.split_once("]: [") {
            let key = key.trim_start_matches('[').to_string();
            let value = value.trim_end_matches(']').to_string();
            props.push(DeviceProperty { key, value });
        }
    }

    Ok(props)
}

async fn check_recovery_mode(serial: &str) -> bool {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", "getprop", "ro.bootmode"])
        .output()
        .await;

    match output {
        Ok(o) => {
            let mode = String::from_utf8_lossy(&o.stdout).trim().to_string();
            mode == "recovery" || mode == "recoveryonly"
        }
        Err(_) => false,
    }
}

async fn check_root_access(serial: &str) -> bool {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", "su", "-c", "id"])
        .output()
        .await;

    match output {
        Ok(o) => {
            let stdout = String::from_utf8_lossy(&o.stdout);
            stdout.contains("uid=0")
        }
        Err(_) => false,
    }
}

async fn get_battery_level(serial: &str) -> Result<u8> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", "dumpsys", "battery"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    for line in stdout.lines() {
        if let Some(level) = line.strip_prefix("  level: ") {
            return Ok(level.trim().parse()?);
        }
    }

    Ok(100)
}

pub async fn shell_command(serial: &str, command: &str) -> Result<String> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", command])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context(format!("Failed to execute shell command: {}", command))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if !output.status.success() {
        anyhow::bail!("ADB shell command failed: {} (stderr: {})", command, stderr);
    }

    Ok(stdout)
}

pub async fn reboot_mode(serial: &str, mode: &str) -> Result<String> {
    let cmd = match mode {
        "recovery" => "reboot recovery",
        "bootloader" => "reboot bootloader",
        "download" => "reboot download",
        "edl" => "reboot edl",
        "system" => "reboot",
        other => return Err(anyhow::anyhow!("Unknown reboot mode: {}", other)),
    };

    shell_command(serial, cmd).await?;
    Ok(format!("Device rebooting into {} mode", mode))
}

pub async fn push_file(serial: &str, local: &str, remote: &str) -> Result<String> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "push", local, remote])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to push file")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("ADB push failed: {}", stdout);
    }
    Ok(stdout)
}

pub async fn pull_file(serial: &str, remote: &str, local: &str) -> Result<String> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "pull", remote, local])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to pull file")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        anyhow::bail!("ADB pull failed: {}", stdout);
    }
    Ok(stdout)
}

pub async fn remove_file(serial: &str, path: &str) -> Result<String> {
    shell_command(serial, &format!("rm -rf {}", path)).await
}

pub async fn wait_for_device(serial: &str, _timeout_secs: u64) -> Result<String> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "wait-for-device"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to wait for device")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}

pub async fn get_avd_devices() -> Result<Vec<String>> {
    let output = Command::new(get_adb_path())
        .arg("emu")
        .arg("avd")
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(stdout.lines().map(|l| l.to_string()).collect())
}