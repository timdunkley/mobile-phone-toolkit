use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use tokio::process::Command;
use tokio::time::{sleep, Duration};

use crate::adb;
use crate::fastboot;

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum BootloaderState {
    Locked,
    Unlocked,
    Relocked,
    Unknown,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum BootloaderUnlockMethod {
    FastbootFlashingUnlock,
    FastbootOemUnlock,
    MotorolaUnlockCode,
    XiaomiMiUnlock,
    XiaomiAuthFile,
    HuaweiUnlockCode,
    SamsungKnoxPatch,
    CatFastbootUnlock,
    MtkBypass,
    QualcommEdl,
    NoMethod,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BootloaderStatus {
    pub serial: String,
    pub brand: String,
    pub current_state: BootloaderState,
    pub device_locked: Option<bool>,
    pub critical_locked: Option<bool>,
    pub oem_unlock_enabled: Option<bool>,
    pub unlock_allowed: bool,
    pub unlock_method: BootloaderUnlockMethod,
    pub message: String,
}

fn get_fastboot_path() -> String {
    if cfg!(target_os = "windows") {
        "fastboot.exe".to_string()
    } else {
        "fastboot".to_string()
    }
}

async fn fastboot_getvar(serial: &str, var: &str) -> Result<String> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "getvar", var])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context(format!("Failed to run fastboot getvar {}", var))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    for line in stdout.lines() {
        if let Some(value) = line.split(": ").nth(1) {
            return Ok(value.trim().to_string());
        }
    }
    anyhow::bail!("Could not get var '{}': {}", var, stdout)
}

async fn fastboot_raw(serial: &str, args: &[&str]) -> Result<String> {
    let mut cmd = Command::new(get_fastboot_path());
    cmd.arg("-s").arg(serial);
    for arg in args {
        cmd.arg(arg);
    }
    let output = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute fastboot command")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if !output.status.success() {
        anyhow::bail!("Fastboot command failed: {} (stderr: {})", stdout, stderr);
    }
    Ok(stdout + &stderr)
}

fn detect_method(brand: &str) -> BootloaderUnlockMethod {
    match brand.to_lowercase().as_str() {
        "google" | "pixel" | "oneplus" => BootloaderUnlockMethod::FastbootFlashingUnlock,
        "motorola" | "moto" => BootloaderUnlockMethod::MotorolaUnlockCode,
        "samsung" => BootloaderUnlockMethod::SamsungKnoxPatch,
        "xiaomi" | "redmi" | "poco" => BootloaderUnlockMethod::XiaomiMiUnlock,
        "huawei" | "honor" => BootloaderUnlockMethod::HuaweiUnlockCode,
        "cat" | "caterpillar" => BootloaderUnlockMethod::CatFastbootUnlock,
        "oppo" | "realme" | "vivo" | "nokia" | "sony" | "lg" => {
            BootloaderUnlockMethod::FastbootOemUnlock
        }
        _ => BootloaderUnlockMethod::NoMethod,
    }
}

pub async fn check_status(serial: &str, brand: &str) -> Result<BootloaderStatus> {
    let mut status = BootloaderStatus {
        serial: serial.to_string(),
        brand: brand.to_string(),
        current_state: BootloaderState::Unknown,
        device_locked: None,
        critical_locked: None,
        oem_unlock_enabled: None,
        unlock_allowed: false,
        unlock_method: detect_method(brand),
        message: String::new(),
    };

    let unlocked_var = fastboot_getvar(serial, "unlocked").await;
    let secure_var = fastboot_getvar(serial, "secure").await;

    if let Ok(ref val) = unlocked_var {
        match val.as_str() {
            "yes" => {
                status.current_state = BootloaderState::Unlocked;
                status.device_locked = Some(false);
                status.unlock_allowed = false;
            }
            "no" => {
                status.current_state = BootloaderState::Locked;
                status.device_locked = Some(true);
                status.unlock_allowed = true;
            }
            _ => {
                status.current_state = BootloaderState::Unknown;
                status.device_locked = None;
            }
        }
    }

    if let Ok(ref val) = secure_var {
        status.critical_locked = Some(val == "yes");
    }

    let oem_enabled = check_oem_unlock_enabled(serial).await.unwrap_or(false);
    status.oem_unlock_enabled = Some(oem_enabled);

    let brand_lower = brand.to_lowercase();

    if brand_lower == "motorola" || brand_lower == "moto" {
        if let Ok(output) = fastboot_raw(serial, &["oem", "device-info"]).await {
            if output.contains("unlocked") || output.contains("Unlocked") {
                status.current_state = BootloaderState::Unlocked;
                status.device_locked = Some(false);
            } else if output.contains("locked") || output.contains("Locked") {
                status.current_state = BootloaderState::Locked;
                status.device_locked = Some(true);
            }
            status.unlock_allowed = output.contains("allow")
                || output.contains("Allowed")
                || output.contains("enabled");
        }
    }

    if brand_lower == "xiaomi" || brand_lower == "redmi" || brand_lower == "poco" {
        if let Ok(output) = fastboot_raw(serial, &["oem", "device-info"]).await {
            if output.contains("Device unlocked: true") {
                status.current_state = BootloaderState::Unlocked;
            }
            if output.contains("Device unlocked: false") {
                status.current_state = BootloaderState::Locked;
            }
            if output.contains("Critical unlocked") {
                status.critical_locked = Some(false);
            }
        }
    }

    if brand_lower == "oneplus" {
        if let Ok(output) = fastboot_raw(serial, &["oem", "device-info"]).await {
            if output.contains("Unlocked") || output.contains("unlocked") {
                status.current_state = BootloaderState::Unlocked;
                status.device_locked = Some(false);
            }
            if output.contains("not allow") || output.contains("not allowed") {
                status.unlock_allowed = false;
            }
        }
    }

    if status.current_state == BootloaderState::Unknown && status.device_locked.is_none() {
        if let Ok(ref val) = unlocked_var {
            if val == "relocked" {
                status.current_state = BootloaderState::Relocked;
                status.device_locked = Some(true);
                status.unlock_allowed = false;
            }
        }
    }

    status.message = format!(
        "Bootloader is {:?}. OEM unlock: {}. Method: {:?}",
        status.current_state,
        if oem_enabled { "enabled" } else { "disabled" },
        status.unlock_method,
    );

    Ok(status)
}

pub async fn unlock_bootloader(
    serial: &str,
    brand: &str,
    _model: &str,
    unlock_code: Option<&str>,
) -> Result<String> {
    let method = detect_method(brand);

    match method {
        BootloaderUnlockMethod::FastbootFlashingUnlock => {
            fastboot::unlock_bootloader(serial).await?;
            Ok("Bootloader unlocked via fastboot flashing unlock.".to_string())
        }
        BootloaderUnlockMethod::FastbootOemUnlock => {
            let output = fastboot_raw(serial, &["oem", "unlock"]).await?;
            Ok(format!("Bootloader unlock initiated: {}", output))
        }
        BootloaderUnlockMethod::MotorolaUnlockCode => {
            if let Some(code) = unlock_code {
                if code.is_empty() {
                    anyhow::bail!("Motorola unlock code required. Get yours at https://motorola.com/unlock");
                }
                let output = fastboot_raw(serial, &["oem", "unlock", code]).await?;
                Ok(format!("Motorola bootloader unlocked: {}", output))
            } else {
                anyhow::bail!("Motorola unlock code required. Get yours at https://motorola.com/unlock")
            }
        }
        BootloaderUnlockMethod::XiaomiMiUnlock => {
            xiaomi_unlock_flow(serial).await
        }
        BootloaderUnlockMethod::XiaomiAuthFile => {
            let output = fastboot_raw(serial, &["oem", "unlock"]).await?;
            Ok(format!("Xiaomi auth unlock: {}", output))
        }
        BootloaderUnlockMethod::HuaweiUnlockCode => {
            if let Some(code) = unlock_code {
                let output = fastboot_raw(serial, &["oem", "unlock", code]).await?;
                Ok(format!("Huawei bootloader unlocked: {}", output))
            } else {
                anyhow::bail!(
                    "Huawei unlock code required. Note: Huawei discontinued official unlock codes."
                )
            }
        }
        BootloaderUnlockMethod::SamsungKnoxPatch => {
            Ok("Samsung bootloader unlock: Boot to Download Mode (Volume Down + Home + Power). Use Odin to flash modified firmware. WARNING: This trips Knox e-fuse permanently and voids warranty. Data loss will occur.".to_string())
        }
        BootloaderUnlockMethod::CatFastbootUnlock => {
            let output = fastboot_raw(serial, &["oem", "unlock"]).await?;
            Ok(format!("CAT bootloader unlocked: {}", output))
        }
        BootloaderUnlockMethod::MtkBypass => {
            mtk_brom_unlock(serial).await
        }
        BootloaderUnlockMethod::QualcommEdl => {
            Ok("Qualcomm EDL unlock: Boot device into EDL mode. Requires signed firehose programmer ELF file for this specific device model. Use QPST or EDL tooling.".to_string())
        }
        BootloaderUnlockMethod::NoMethod => {
            anyhow::bail!(
                "No known unlock method for {}. Bootloader unlock may not be supported.",
                brand
            )
        }
    }
}

pub async fn lock_bootloader(serial: &str, brand: &str) -> Result<String> {
    match brand.to_lowercase().as_str() {
        "samsung" => {
            anyhow::bail!("Samsung bootloader cannot be relocked via software. Once Knox is tripped, it is permanent.")
        }
        "huawei" | "honor" => {
            anyhow::bail!("Huawei bootloader relocking requires the original unlock code via fastboot oem lock <code>.")
        }
        _ => {
            let _ = adb::reboot_mode(serial, "bootloader").await;
            sleep(Duration::from_secs(3)).await;
            fastboot::lock_bootloader(serial).await
        }
    }
}

pub async fn get_unlock_instructions(brand: &str, model: &str) -> Vec<String> {
    let method = detect_method(brand);

    match method {
        BootloaderUnlockMethod::FastbootFlashingUnlock => vec![
            "1. Enable Developer Options: Settings > About Phone > Tap Build Number 7 times".into(),
            "2. Enable OEM Unlock in Developer Options".into(),
            "3. Enable USB Debugging in Developer Options".into(),
            "4. Reboot to bootloader: adb reboot bootloader".into(),
            "5. Unlock: fastboot flashing unlock".into(),
            "6. Confirm on device screen using volume keys + power".into(),
            "7. Reboot: fastboot reboot".into(),
            format!("8. Device: {} {}", brand, model),
        ],
        BootloaderUnlockMethod::FastbootOemUnlock => vec![
            "1. Enable Developer Options: Settings > About Phone > Tap Build Number 7 times".into(),
            "2. Enable OEM Unlock in Developer Options".into(),
            "3. Enable USB Debugging".into(),
            "4. Reboot to bootloader: adb reboot bootloader".into(),
            "5. Unlock: fastboot oem unlock".into(),
            "6. Confirm on device screen".into(),
            "7. Reboot: fastboot reboot".into(),
        ],
        BootloaderUnlockMethod::MotorolaUnlockCode => vec![
            "1. Go to https://motorola.com/unlock and create an account".into(),
            "2. Enable Developer Options and OEM Unlock".into(),
            "3. Reboot to bootloader: adb reboot bootloader".into(),
            "4. Get your device ID: fastboot oem get_identifier_token".into(),
            "5. Paste the token on Motorola's unlock website".into(),
            "6. Receive unlock code by email".into(),
            "7. Unlock: fastboot oem unlock UNLOCK_CODE".into(),
            "8. Reboot: fastboot reboot".into(),
        ],
        BootloaderUnlockMethod::XiaomiMiUnlock => vec![
            "1. Enable Developer Options, OEM Unlock, and USB Debugging".into(),
            "2. Add Mi Account in Developer Options > Mi Unlock Status".into(),
            "3. Bind account to device (SIM card required)".into(),
            "4. Wait period: typically 7 days (some devices 30 days)".into(),
            "5. Download Mi Unlock tool from https://en.miui.com/unlock".into(),
            "6. Boot to fastboot: adb reboot bootloader".into(),
            "7. Run Mi Unlock tool and follow instructions".into(),
            "8. WARNING: Unlocking wipes all data!".into(),
        ],
        BootloaderUnlockMethod::XiaomiAuthFile => vec![
            "1. Obtain auth file for your specific Xiaomi device".into(),
            "2. Enable Developer Options and USB Debugging".into(),
            "3. Reboot to bootloader: adb reboot bootloader".into(),
            "4. Apply auth: fastboot oem unlock <auth_file>".into(),
            "5. May bypass the 7-day wait period".into(),
        ],
        BootloaderUnlockMethod::HuaweiUnlockCode => vec![
            "1. NOTE: Huawei discontinued official bootloader unlock codes in 2018".into(),
            "2. Older devices: get code from Huawei website (now defunct)".into(),
            "3. Reboot to bootloader: adb reboot bootloader".into(),
            "4. Unlock: fastboot oem unlock UNLOCK_CODE".into(),
            "5. For newer devices, bootloader unlock is generally not available".into(),
        ],
        BootloaderUnlockMethod::SamsungKnoxPatch => vec![
            "1. WARNING: This trips Knox e-fuse permanently!".into(),
            "2. WARNING: Samsung Pay, Secure Folder, and other Knox features will be lost".into(),
            "3. Enable Developer Options and OEM Unlock".into(),
            "4. Power off device".into(),
            "5. Boot to Download Mode: Volume Down + Home + Power (or Bixby + Volume Down + Power)".into(),
            "6. Press Volume Up to confirm".into(),
            "7. Use Odin (Windows) or Heimdall (cross-platform) to flash".into(),
            "8. Custom firmware/Knox patcher required for full unlock".into(),
        ],
        BootloaderUnlockMethod::CatFastbootUnlock => vec![
            "1. Enable Developer Options and OEM Unlock".into(),
            "2. Enable USB Debugging".into(),
            "3. Reboot to bootloader: adb reboot bootloader".into(),
            "4. Unlock: fastboot oem unlock".into(),
            "5. Confirm on device".into(),
            "6. Reboot: fastboot reboot".into(),
        ],
        BootloaderUnlockMethod::MtkBypass => vec![
            "1. Install MediaTek USB drivers (mtk_driver_setup)".into(),
            "2. Install Python and mtkclient: pip install mtkclient".into(),
            "3. Power off device completely".into(),
            "4. Remove battery (if removable)".into(),
            "5. Connect USB while holding Volume Up/Down for BROM mode".into(),
            "6. Run: mtk unlock".into(),
            "7. Follow mtkclient on-screen instructions".into(),
        ],
        BootloaderUnlockMethod::QualcommEdl => vec![
            "1. Boot device to EDL mode (button combo or: adb reboot edl)".into(),
            "2. Requires signed firehose programmer (ELF) for this specific model".into(),
            "3. Use QFIL/QPST or edl-tool (Python)".into(),
            "4. Load programmer and issue unlock commands".into(),
            "5. WARNING: Incorrect programmer can brick device".into(),
        ],
        BootloaderUnlockMethod::NoMethod => vec![
            format!("No known unlock method for {} {}.", brand, model),
            "Bootloader unlock may not be supported on this device.".into(),
            "Check manufacturer support pages for official unlock documentation.".into(),
        ],
    }
}

pub async fn check_oem_unlock_enabled(serial: &str) -> Result<bool> {
    let output = Command::new(get_fastboot_path())
        .args(["-s", serial, "getvar", "unlocked"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to check OEM unlock status via fastboot")?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    for line in stdout.lines().chain(stderr.lines()) {
        if line.contains("unlocked") || line.contains("unlock") {
            if line.contains("not") || line.contains("no") || line.contains("failed") {
                return Ok(false);
            }
        }
    }

    let adb_check = adb::shell_command(
        serial,
        "settings get global development_settings_enabled 2>/dev/null",
    )
    .await;
    if let Ok(val) = adb_check {
        if val.trim() == "1" {
            let oem_check = adb::shell_command(
                serial,
                "settings get global oem_unlock_enabled 2>/dev/null",
            )
            .await;
            if let Ok(oem) = oem_check {
                return Ok(oem.trim() == "1");
            }
        }
    }

    Ok(false)
}

pub async fn enable_oem_unlock(serial: &str) -> Result<String> {
    let root_check = adb::shell_command(serial, "su -c 'id -u'").await;
    match root_check {
        Ok(ref output) if output.trim() == "0" => {
            adb::shell_command(serial, "su -c 'settings put global oem_unlock_enabled 1'").await?;
            adb::shell_command(serial, "su -c 'setprop sys.oem_unlock_allowed 1'").await?;
            Ok("OEM unlock enabled via root access.".to_string())
        }
        _ => {
            let output = adb::shell_command(serial, "settings put global oem_unlock_enabled 1")
                .await?;
            Ok(format!("OEM unlock toggle attempted (may require root): {}", output))
        }
    }
}

pub async fn motorola_unlock_flow(serial: &str) -> Result<String> {
    let _ = adb::reboot_mode(serial, "bootloader").await;
    sleep(Duration::from_secs(5)).await;

    let output = fastboot_getvar(serial, "all").await?;
    let token_output = fastboot_raw(serial, &["oem", "get_identifier_token"]).await?;

    Ok(format!(
        "Motorola unlock flow:\n\
         Device is in fastboot mode.\n\
         Device info: {}\n\n\
         Identifier token:\n{}\n\n\
         Next steps:\n\
         1. Copy the identifier token above\n\
         2. Go to https://motorola.com/unlock\n\
         3. Create account and submit token\n\
         4. You will receive unlock code via email\n\
         5. Run: fastboot oem unlock YOUR_CODE",
        output, token_output
    ))
}

pub async fn xiaomi_unlock_flow(serial: &str) -> Result<String> {
    let bind_status = adb::shell_command(
        serial,
        "fastboot getvar device-state 2>/dev/null || echo 'unknown'",
    )
    .await
    .unwrap_or_default();

    let _ = adb::reboot_mode(serial, "bootloader").await;
    sleep(Duration::from_secs(5)).await;

    let mut info = String::new();
    if let Ok(unlocked) = fastboot_getvar(serial, "unlocked").await {
        info.push_str(&format!("Unlock status: {}\n", unlocked));
    }
    if let Ok(device_state) = fastboot_getvar(serial, "device-state").await {
        info.push_str(&format!("Device state: {}\n", device_state));
    }

    Ok(format!(
        "Xiaomi Mi Unlock flow:\n\
         Bind status: {}\n\
         Fastboot info:\n{}\n\n\
         Requirements:\n\
         - Mi Account signed in on device\n\
         - SIM card inserted in device\n\
         - USB Debugging enabled\n\
         - Mi Unlock Status bound in Developer Options\n\
         - Waiting period completed (typically 7-30 days)\n\n\
         Steps:\n\
         1. Download Mi Unlock tool from https://en.miui.com/unlock\n\
         2. Log in with the same Mi Account\n\
         3. Connect device in fastboot mode\n\
         4. Follow Mi Unlock tool instructions\n\
         5. WARNING: All data will be wiped!",
        bind_status, info
    ))
}

pub async fn mtk_brom_unlock(serial: &str) -> Result<String> {
    let _ = adb::shell_command(serial, "reboot bootloader").await;
    sleep(Duration::from_secs(3)).await;

    let _ = adb::shell_command(serial, "reboot brom").await;
    sleep(Duration::from_secs(3)).await;

    Ok(format!(
        "MediaTek BROM bypass initiated for device {}.\n\n\
         Requirements:\n\
         - MediaTek USB drivers installed\n\
         - mtkclient installed (pip install mtkclient)\n\
         - Device powered off with BROM mode active\n\n\
         After BROM mode is confirmed:\n\
         1. Run: mtk printgpt (to verify connection)\n\
         2. Run: mtk unlock (to unlock bootloader)\n\
         3. Run: mtk da seccfg unlock (disable security config)\n\n\
         Note: Some MediaTek devices require shorting test point
         to enter BROM mode if preloader is locked.",
        serial
    ))
}
