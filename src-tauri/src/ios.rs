use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use tokio::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct IosDevice {
    pub udid: String,
    pub name: Option<String>,
    pub model: Option<String>,
    pub ios_version: Option<String>,
    pub device_class: Option<String>,
    pub jailbreak_possible: bool,
    pub jailbreak_tool: Option<String>,
    pub in_recovery: bool,
    pub in_dfu: bool,
    pub battery_level: Option<u8>,
}

#[derive(Debug, Serialize, Deserialize)]
pub enum JailbreakTool {
    Checkra1n,
    Palera1n,
    Odysseyra1n,
    Dopamine,
    Xina15,
    Fugu15,
}

fn get_idevice_path() -> String {
    if cfg!(target_os = "windows") {
        "ideviceinfo.exe".to_string()
    } else {
        "ideviceinfo".to_string()
    }
}

fn get_checkra1n_path() -> String {
    if cfg!(target_os = "macos") {
        "/Applications/checkra1n.app/Contents/MacOS/checkra1n".to_string()
    } else {
        "checkra1n".to_string()
    }
}

fn get_palera1n_path() -> String {
    if cfg!(target_os = "macos") {
        "/usr/local/bin/palera1n".to_string()
    } else if cfg!(target_os = "linux") {
        "/usr/bin/palera1n".to_string()
    } else {
        "palera1n".to_string()
    }
}

pub async fn detect_device() -> Result<Option<IosDevice>> {
    let devices = list_devices().await?;
    Ok(devices.into_iter().next())
}

pub async fn list_devices() -> Result<Vec<IosDevice>> {
    let mut devices = Vec::new();

    // Try libimobiledevice first
    if let Ok(d) = list_devices_idevice().await {
        devices = d;
    }

    // If no devices found via idevice, check for DFU/recovery
    if devices.is_empty() {
        if let Ok(d) = check_dfu_mode().await {
            if let Some(device) = d {
                devices.push(device);
            }
        }
    }

    // Enrich with jailbreak info
    for device in &mut devices {
        device.jailbreak_possible = can_jailbreak(&device).await;
        device.jailbreak_tool = get_jailbreak_tool(&device).await;
    }

    Ok(devices)
}

async fn list_devices_idevice() -> Result<Vec<IosDevice>> {
    let output = Command::new("idevice_id")
        .arg("-l")
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut devices = Vec::new();

    for udid in stdout.lines() {
        let udid = udid.trim();
        if udid.is_empty() {
            continue;
        }

        let info = get_device_info(udid).await?;
        devices.push(info);
    }

    Ok(devices)
}

pub async fn get_device_info(udid: &str) -> Result<IosDevice> {
    let mut device = IosDevice {
        udid: udid.to_string(),
        name: None,
        model: None,
        ios_version: None,
        device_class: None,
        jailbreak_possible: false,
        jailbreak_tool: None,
        in_recovery: false,
        in_dfu: false,
        battery_level: None,
    };

    let queries = vec![
        ("DeviceName", &mut device.name as &mut Option<String>),
        ("ProductType", &mut device.model),
        ("ProductVersion", &mut device.ios_version),
        ("DeviceClass", &mut device.device_class),
    ];

    for (key, field) in queries {
        if let Ok(output) = Command::new(get_idevice_path())
            .args(["-u", udid, "-k", key])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .output()
            .await
        {
            let value = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !value.is_empty() {
                *field = Some(value);
            }
        }
    }

    Ok(device)
}

async fn check_dfu_mode() -> Result<Option<IosDevice>> {
    let output = Command::new("ideviceinfo")
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .await;

    match output {
        Ok(o) => {
            let stderr = String::from_utf8_lossy(&o.stderr);
            if stderr.contains("No device found") {
                // Check for DFU mode device
                if let Ok(lsusb) = Command::new("system_profiler")
                    .args(["SPUSBDataType"])
                    .stdout(Stdio::piped())
                    .stderr(Stdio::null())
                    .output()
                    .await
                {
                    let usb_info = String::from_utf8_lossy(&lsusb.stdout);
                    if usb_info.contains("Apple Mobile Device (DFU Mode)") {
                        return Ok(Some(IosDevice {
                            udid: "DFU_MODE".to_string(),
                            name: None,
                            model: None,
                            ios_version: None,
                            device_class: None,
                            jailbreak_possible: true,
                            jailbreak_tool: Some("checkra1n".to_string()),
                            in_recovery: false,
                            in_dfu: true,
                            battery_level: None,
                        }));
                    }

                    if usb_info.contains("Apple Mobile Device (Recovery Mode)") {
                        return Ok(Some(IosDevice {
                            udid: "RECOVERY_MODE".to_string(),
                            name: None,
                            model: None,
                            ios_version: None,
                            device_class: None,
                            jailbreak_possible: true,
                            jailbreak_tool: Some("checkra1n".to_string()),
                            in_recovery: true,
                            in_dfu: false,
                            battery_level: None,
                        }));
                    }
                }
            }
            Ok(None)
        }
        Err(_) => Ok(None),
    }
}

pub async fn can_jailbreak(device: &IosDevice) -> bool {
    if let Some(version) = &device.ios_version {
        if let Some(model) = &device.model {
            if let Ok(ver) = parse_ios_version(version) {
                if device.in_dfu || device.in_recovery {
                    return true;
                }
                return is_jailbreakable(ver, model);
            }
        }
    }
    false
}

fn parse_ios_version(version: &str) -> Result<i32> {
    let parts: Vec<&str> = version.split('.').collect();
    let major: i32 = parts.first().unwrap_or(&"0").parse()?;
    Ok(major)
}

fn is_jailbreakable(version: i32, model: &str) -> bool {
    // A8-A11 chips are jailbreakable via checkra1n/palera1n
    let a8_to_a11_models = vec![
        "iPhone8", "iPhone9", "iPhone10",   // iPhone 6s/7/8/X
        "iPad6", "iPad7",                    // iPad Pro (various)
        "iPad5",                             // iPad mini 4
    ];

    for prefix in a8_to_a11_models {
        if model.starts_with(prefix) {
            return true;
        }
    }

    // A12+ with specific version ranges
    if version >= 14 && version <= 16 && model.starts_with("iPhone11") {
        return true; // XS/XR with some exploits
    }

    false
}

pub async fn get_jailbreak_tool(device: &IosDevice) -> Option<String> {
    if let Some(model) = &device.model {
        for prefix in &["iPhone8", "iPhone9", "iPhone10"] {
            if model.starts_with(prefix) {
                return Some("checkra1n".to_string());
            }
        }

        // A11 or older also run palera1n
        for prefix in &["iPhone8", "iPhone9", "iPhone10", "iPad6", "iPad7"] {
            if model.starts_with(prefix) {
                return Some("palera1n".to_string());
            }
        }

        // Newer devices only factory reset
        return Some("factory_reset".to_string());
    }
    None
}

pub async fn run_checkra1n(
    _device_udid: &str,
    options: &[&str],
) -> Result<String> {
    let checkra1n = get_checkra1n_path();
    let output = Command::new(&checkra1n)
        .args(options)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}

pub async fn run_palera1n(_device_udid: &str, jailbreak_type: &str) -> Result<String> {
    let palera1n = get_palera1n_path();
    let args = match jailbreak_type {
        "rootful" => vec!["-f"],
        "rootless" => vec!["-l"],
        "semi-tethered" => vec!["-f", "--semi-tethered"],
        _ => vec!["-f"],
    };

    let output = Command::new(&palera1n)
        .args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}

pub async fn enter_recovery(device_udid: &str) -> Result<String> {
    let output = Command::new("ideviceenterrecovery")
        .arg(device_udid)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}

pub async fn exit_recovery(device_udid: &str) -> Result<String> {
    let output = Command::new("ideviceexitrecovery")
        .arg(device_udid)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}