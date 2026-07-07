use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FirmwareInfo {
    pub brand: String,
    pub model: String,
    pub current_version: Option<String>,
    pub latest_version: Option<String>,
    pub build_number: Option<String>,
    pub security_patch: Option<String>,
    pub firmware_type: FirmwareType,
    pub update_available: bool,
    pub download_url: Option<String>,
    pub file_size: Option<u64>,
    pub sha256: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FirmwareFlashOptions {
    pub wipe_data: bool,
    pub preserve_userdata: bool,
    pub flash_boot: bool,
    pub flash_system: bool,
    pub flash_vendor: bool,
    pub flash_modem: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FirmwareSource {
    pub name: String,
    pub url: String,
    pub method: FlashMethod,
    pub is_official: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum FirmwareType {
    Stock,
    OTA,
    Custom,
    Vendor,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
pub enum FlashMethod {
    Odin,
    Fastboot,
    Sideload,
    SPFlashTool,
    EDL,
    BROM,
}

#[derive(Debug, thiserror::Error)]
pub enum FirmwareError {
    #[error("Device not found: {0}")]
    DeviceNotFound(String),
    #[error("ADB command failed: {0}")]
    AdbError(String),
    #[error("Fastboot command failed: {0}")]
    FastbootError(String),
    #[error("Download failed: {0}")]
    DownloadFailed(String),
    #[error("Flash failed: {0}")]
    FlashFailed(String),
    #[error("Firmware not found for {0} {1}")]
    FirmwareNotFound(String, String),
    #[error("SHA256 mismatch")]
    Sha256Mismatch,
    #[error("Timeout")]
    Timeout,
    #[error("Unsupported method: {0}")]
    UnsupportedMethod(String),
}

fn get_adb_path() -> String {
    if cfg!(target_os = "windows") {
        "adb.exe".to_string()
    } else {
        "adb".to_string()
    }
}

fn get_fastboot_path() -> String {
    if cfg!(target_os = "windows") {
        "fastboot.exe".to_string()
    } else {
        "fastboot".to_string()
    }
}

pub async fn get_current_firmware(serial: &str) -> Result<FirmwareInfo> {
    let props = [
        "ro.build.version.release",
        "ro.build.display.id",
        "ro.build.version.security_patch",
        "ro.build.version.incremental",
        "ro.product.brand",
        "ro.product.model",
    ];

    let mut firmware = FirmwareInfo {
        brand: String::new(),
        model: String::new(),
        current_version: None,
        latest_version: None,
        build_number: None,
        security_patch: None,
        firmware_type: FirmwareType::Stock,
        update_available: false,
        download_url: None,
        file_size: None,
        sha256: None,
    };

    for prop in &props {
        let output = match Command::new(get_adb_path())
            .args(["-s", serial, "shell", "getprop", prop])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .await
        {
            Ok(o) => o,
            Err(_) => continue,
        };

        let value = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if value.is_empty() {
            continue;
        }

        match *prop {
            "ro.build.version.release" => firmware.current_version = Some(value),
            "ro.build.display.id" => firmware.build_number = Some(value),
            "ro.build.version.security_patch" => firmware.security_patch = Some(value),
            "ro.build.version.incremental" => {
                if firmware.build_number.is_none() {
                    firmware.build_number = Some(value);
                }
            }
            "ro.product.brand" => firmware.brand = value,
            "ro.product.model" => firmware.model = value,
            _ => {}
        }
    }

    Ok(firmware)
}

pub async fn check_for_updates(brand: &str, model: &str, current_version: &str) -> Result<FirmwareInfo> {
    let sources = get_firmware_sources(brand, model);
    if sources.is_empty() {
        anyhow::bail!(FirmwareError::FirmwareNotFound(
            brand.to_string(),
            model.to_string()
        ));
    }

    Ok(FirmwareInfo {
        brand: brand.to_string(),
        model: model.to_string(),
        current_version: Some(current_version.to_string()),
        latest_version: None,
        build_number: None,
        security_patch: None,
        firmware_type: FirmwareType::Stock,
        update_available: false,
        download_url: None,
        file_size: None,
        sha256: None,
    })
}

pub async fn download_firmware(url: &str, output_path: &str) -> Result<String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3600))
        .build()
        .context("Failed to create HTTP client")?;

    let response = client
        .get(url)
        .send()
        .await
        .context("Failed to start download")?;

    let total_size = response.content_length().unwrap_or(0);
    let bytes = response
        .bytes()
        .await
        .context("Failed to read response body")?;

    let mut file = tokio::fs::File::create(output_path)
        .await
        .context("Failed to create output file")?;

    file.write_all(&bytes)
        .await
        .context("Failed to write download data")?;

    file.flush().await.context("Failed to flush file")?;

    log::info!("Downloaded {} bytes from {} to {}", bytes.len(), url, output_path);

    if total_size > 0 {
        log::info!("Download complete: {}/{} bytes", bytes.len(), total_size);
    }

    Ok(output_path.to_string())
}

// WARN: Firmware source URLs change frequently. Must be periodically validated.
static FIRMWARE_SOURCES: once_cell::sync::Lazy<
    std::collections::HashMap<&'static str, Vec<FirmwareSource>>,
> = once_cell::sync::Lazy::new(|| {
    let mut m: std::collections::HashMap<&str, Vec<FirmwareSource>> =
        std::collections::HashMap::new();

    m.insert(
        "samsung",
        vec![
            FirmwareSource {
                name: "SamMobile".into(),
                url: "https://www.sammobile.com/firmwares/".into(),
                method: FlashMethod::Odin,
                is_official: false,
            },
            FirmwareSource {
                name: "SamFrew".into(),
                url: "https://samfrew.com/".into(),
                method: FlashMethod::Odin,
                is_official: false,
            },
            FirmwareSource {
                name: "Frija".into(),
                url: "https://frija.com/".into(),
                method: FlashMethod::Odin,
                is_official: false,
            },
        ],
    );

    m.insert(
        "google",
        vec![FirmwareSource {
            name: "Google Factory Images".into(),
            url: "https://developers.google.com/android/images".into(),
            method: FlashMethod::Fastboot,
            is_official: true,
        }],
    );

    m.insert(
        "motorola",
        vec![
            FirmwareSource {
                name: "LMSA".into(),
                url: "https://support.lenovo.com/us/en/downloads/ds101291".into(),
                method: FlashMethod::Fastboot,
                is_official: true,
            },
            FirmwareSource {
                name: "Lolinet".into(),
                url: "https://mirrors.lolinet.com/firmware/motorola/".into(),
                method: FlashMethod::Fastboot,
                is_official: false,
            },
        ],
    );

    m.insert(
        "oneplus",
        vec![
            FirmwareSource {
                name: "OxygenOS Updater".into(),
                url: "https://oxygenupdater.com/".into(),
                method: FlashMethod::Sideload,
                is_official: false,
            },
            FirmwareSource {
                name: "OnePlus Community".into(),
                url: "https://community.oneplus.com/".into(),
                method: FlashMethod::Sideload,
                is_official: true,
            },
        ],
    );

    m.insert(
        "xiaomi",
        vec![
            FirmwareSource {
                name: "Xiaomi Firmware Updater".into(),
                url: "https://xiaomifirmwareupdater.com/".into(),
                method: FlashMethod::Fastboot,
                is_official: false,
            },
            FirmwareSource {
                name: "MIUI ROM".into(),
                url: "https://miuirom.org/".into(),
                method: FlashMethod::Fastboot,
                is_official: false,
            },
        ],
    );

    m.insert(
        "cat",
        vec![FirmwareSource {
            name: "Bullitt Group Support".into(),
            url: "https://www.bullitt.com/pages/support".into(),
            method: FlashMethod::SPFlashTool,
            is_official: true,
        }],
    );

    m.insert(
        "lg",
        vec![
            FirmwareSource {
                name: "LG UP".into(),
                url: "https://www.lg.com/us/support/software-firmware".into(),
                method: FlashMethod::Fastboot,
                is_official: true,
            },
            FirmwareSource {
                name: "LG Bridge".into(),
                url: "https://www.lg.com/us/support/help-library/lg-bridge".into(),
                method: FlashMethod::Fastboot,
                is_official: true,
            },
        ],
    );

    m
});

pub fn get_firmware_sources(brand: &str, _model: &str) -> Vec<FirmwareSource> {
    let brand_lower = brand.to_lowercase();
    FIRMWARE_SOURCES
        .get(brand_lower.as_str())
        .cloned()
        .unwrap_or_default()
}

pub async fn flash_firmware(
    serial: &str,
    firmware_path: &str,
    method: FlashMethod,
    options: &FirmwareFlashOptions,
) -> Result<String> {
    match method {
        FlashMethod::Fastboot => flash_fastboot(serial, firmware_path, options).await,
        FlashMethod::Odin => flash_odin(serial, firmware_path, options).await,
        FlashMethod::Sideload => flash_sideload(serial, firmware_path).await,
        FlashMethod::SPFlashTool => flash_sp_flash_tool(serial, firmware_path).await,
        FlashMethod::EDL => flash_edl(serial, firmware_path).await,
        FlashMethod::BROM => flash_brom(serial, firmware_path).await,
    }
}

async fn flash_fastboot(
    serial: &str,
    firmware_path: &str,
    options: &FirmwareFlashOptions,
) -> Result<String> {
    let mut results = Vec::new();

    if options.wipe_data {
        let out = Command::new(get_fastboot_path())
            .args(["-s", serial, "-w"])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .await
            .context("Failed to wipe data via fastboot")?;
        results.push(String::from_utf8_lossy(&out.stdout).to_string());
    }

    let partitions = [
        ("boot", options.flash_boot),
        ("system", options.flash_system),
        ("vendor", options.flash_vendor),
        ("modem", options.flash_modem),
    ];

    for (partition, enabled) in &partitions {
        if !enabled {
            continue;
        }

        let img_path = format!("{}/{}.img", firmware_path, partition);
        if !Path::new(&img_path).exists() {
            log::warn!("{} image not found at {}", partition, img_path);
            continue;
        }

        let out = Command::new(get_fastboot_path())
            .args(["-s", serial, "flash", partition, &img_path])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .await
            .context(format!("Failed to flash {} via fastboot", partition))?;

        let stdout = String::from_utf8_lossy(&out.stdout).to_string();
        if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            anyhow::bail!("Fastboot flash {} failed: {}", partition, stderr);
        }
        results.push(stdout);
    }

    Ok(results.join("\n"))
}

async fn flash_odin(
    _serial: &str,
    firmware_path: &str,
    options: &FirmwareFlashOptions,
) -> Result<String> {
    let heimdall = if cfg!(target_os = "windows") {
        "heimdall.exe"
    } else {
        "heimdall"
    };

    let firmware_dir = Path::new(firmware_path);
    let mut files = Vec::new();
    let mut dir_reader = tokio::fs::read_dir(firmware_dir)
        .await
        .context("Failed to read firmware directory")?;

    while let Some(entry) = dir_reader.next_entry().await? {
        let path = entry.path();
        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            if ext == "tar" || ext == "md5" {
                files.push(path);
            }
        }
    }

    if files.is_empty() {
        anyhow::bail!("No firmware files (.tar/.md5) found in {}", firmware_path);
    }

    let mut results = Vec::new();
    for file in &files {
        let mut args = vec!["flash", "--no-reboot", "--stdout"];
        if options.wipe_data {
            args.push("--wipe");
        }
        args.push("--file");
        args.push(file.to_str().unwrap());

        let output = Command::new(heimdall)
            .args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .await
            .context(format!("Failed to execute heimdall flash for {:?}", file))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            anyhow::bail!("Odin flash failed for {:?}: {}", file, stderr);
        }
        results.push(stdout);
    }

    Ok(results.join("\n"))
}

async fn flash_sideload(serial: &str, firmware_path: &str) -> Result<String> {
    let output = Command::new(get_adb_path())
        .args(["-s", serial, "sideload", firmware_path])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute adb sideload")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("Sideload failed: {}", stderr);
    }

    Ok(stdout)
}

async fn flash_sp_flash_tool(_serial: &str, firmware_path: &str) -> Result<String> {
    let mtk = if cfg!(target_os = "windows") {
        "mtkclient.exe"
    } else {
        "mtkclient"
    };

    let output = Command::new(mtk)
        .args(["--flash", firmware_path])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute mtkclient flash")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("SP Flash Tool failed: {}", stderr);
    }

    Ok(stdout)
}

async fn flash_edl(_serial: &str, firmware_path: &str) -> Result<String> {
    let firmware_dir = Path::new(firmware_path);
    let mut dir_reader = tokio::fs::read_dir(firmware_dir)
        .await
        .context("Failed to read firmware directory")?;

    let mut programmer = None;
    while let Some(entry) = dir_reader.next_entry().await? {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.contains("prog_emmc_firehose") && name.ends_with(".elf") {
            programmer = Some(entry.path());
            break;
        }
    }

    let programmer = match programmer {
        Some(p) => p,
        None => {
            anyhow::bail!(
                "No firehose programmer (prog_emmc_firehose_*.elf) found in {}",
                firmware_path
            );
        }
    };

    let output = Command::new("edl")
        .args([
            "--loader",
            programmer.to_str().unwrap(),
            "--flash",
            firmware_path,
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute EDL flash")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("EDL flash failed: {}", stderr);
    }

    Ok(stdout)
}

async fn flash_brom(_serial: &str, firmware_path: &str) -> Result<String> {
    let mtk = if cfg!(target_os = "windows") {
        "mtkclient.exe"
    } else {
        "mtkclient"
    };

    let output = Command::new(mtk)
        .args(["--brom", "--flash", firmware_path])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context("Failed to execute BROM flash")?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("BROM flash failed: {}", stderr);
    }

    Ok(stdout)
}

pub async fn boot_into_flash_mode(serial: &str, method: FlashMethod) -> Result<String> {
    let reboot_cmd = match method {
        FlashMethod::Odin => "reboot download",
        FlashMethod::Fastboot => "reboot bootloader",
        FlashMethod::Sideload => "reboot recovery",
        FlashMethod::EDL => "reboot edl",
        FlashMethod::SPFlashTool | FlashMethod::BROM => {
            return Ok(
                "Manual mode: Boot device with Volume Up/Down while connecting USB".to_string(),
            );
        }
    };

    let output = Command::new(get_adb_path())
        .args(["-s", serial, "shell", reboot_cmd])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context(format!("Failed to reboot into {:?} mode", method))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("Failed to boot into flash mode: {}", stderr);
    }

    Ok(format!("Device booting into {:?} mode", method))
}

pub async fn verify_firmware(file_path: &str, expected_sha256: &str) -> bool {
    let mut file = match tokio::fs::File::open(file_path).await {
        Ok(f) => f,
        Err(_) => return false,
    };

    let mut hasher = Sha256::new();
    let mut buf = [0u8; 8192];

    loop {
        match file.read(&mut buf).await {
            Ok(0) => break,
            Ok(n) => hasher.update(&buf[..n]),
            Err(_) => return false,
        }
    }

    let result = hasher.finalize();
    let actual = result
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect::<String>();

    actual == expected_sha256.to_lowercase()
}
