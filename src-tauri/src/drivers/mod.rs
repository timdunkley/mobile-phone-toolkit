use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::sync::{Mutex, OnceLock};
use tokio::process::Command;
use std::ffi::{OsStr, OsString};

mod linux;
mod macos;
mod windows;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DriverInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: DriverCategory,
    pub platform: Vec<String>,
    pub installed: bool,
    pub version: Option<String>,
    pub update_available: bool,
    pub install_method: InstallMethod,
    pub install_cmd: Vec<String>,
    pub remove_cmd: Vec<String>,
    pub update_cmd: Vec<String>,
    pub min_version: Option<String>,
    pub website: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub enum DriverCategory {
    Adb,
    Fastboot,
    Ios,
    Usb,
    Platform,
    Other,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub enum InstallMethod {
    Brew,
    Apt,
    Choco,
    Winget,
    ManualDownload,
    Bundled,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DriverSummary {
    pub total: u32,
    pub installed: u32,
    pub outdated: u32,
    pub missing: u32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DriverLogEntry {
    pub timestamp: String,
    pub log_type: String,
    pub driver_id: String,
    pub message: String,
}

fn driver_log() -> &'static Mutex<Vec<DriverLogEntry>> {
    static LOG: OnceLock<Mutex<Vec<DriverLogEntry>>> = OnceLock::new();
    LOG.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn get_driver_log() -> Vec<DriverLogEntry> {
    driver_log().lock().unwrap().clone()
}

pub fn clear_driver_log() {
    driver_log().lock().unwrap().clear();
}

fn append_log(log_type: &str, driver_id: &str, message: &str) {
    driver_log().lock().unwrap().push(DriverLogEntry {
        timestamp: chrono::Local::now().format("%H:%M:%S").to_string(),
        log_type: log_type.to_string(),
        driver_id: driver_id.to_string(),
        message: message.to_string(),
    });
}

fn current_os() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "linux"
    }
}

fn is_version_outdated(installed: &str, minimum: &str) -> bool {
    let installed_parts: Vec<u32> = installed.split('.')
        .filter_map(|p| p.parse().ok())
        .collect();
    let min_parts: Vec<u32> = minimum.split('.')
        .filter_map(|p| p.parse().ok())
        .collect();
    for (i, m) in min_parts.iter().enumerate() {
        match installed_parts.get(i) {
            Some(v) if v < m => return true,
            Some(_) => continue,
            None => return true,
        }
    }
    false
}

fn is_supported_platform(driver: &DriverInfo) -> bool {
    driver.platform.iter().any(|p| p == current_os())
}

fn build_path() -> OsString {
    let mut paths = Vec::new();
    if let Some(existing) = std::env::var_os("PATH") {
        paths.push(existing);
    }
    // Common Homebrew locations (macOS)
    paths.push(OsString::from("/opt/homebrew/bin"));
    paths.push(OsString::from("/usr/local/bin"));
    // Common cargo/bin location (for tools installed via cargo)
    paths.push(OsString::from(std::env::var("HOME").unwrap_or_default() + "/.cargo/bin"));
    paths.join(OsStr::new(":"))
}

async fn run_command(cmd: &str, args: &[&str]) -> Result<String> {
    let output = Command::new(cmd)
        .args(args)
        .env("PATH", build_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context(format!("Failed to execute: {} {:?}", cmd, args))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if output.status.success() {
        Ok(stdout)
    } else if stderr.is_empty() {
        anyhow::bail!("Command exited with error:\n{}", stdout)
    } else {
        anyhow::bail!("{}", stderr.trim())
    }
}

async fn check_tool(cmd: &str, args: &[&str]) -> (bool, Option<String>) {
    match run_command(cmd, args).await {
        Ok(output) => {
            let version = extract_version_from_output(&output);
            (true, version)
        }
        Err(_) => (false, None),
    }
}

fn extract_version_from_output(output: &str) -> Option<String> {
    for line in output.lines() {
        let lower = line.to_lowercase();

        let patterns = [
            "version ",
            "v",
        ];

        for pattern in &patterns {
            if let Some(idx) = lower.find(pattern) {
                let rest = &line[idx + pattern.len()..];
                let candidate = rest.split_whitespace().next().unwrap_or("");
                if !candidate.is_empty()
                    && (candidate.contains('.')
                        || candidate.chars().any(|c| c.is_ascii_digit()))
                {
                    let candidate = candidate.trim_end_matches(':').trim_end_matches(',');
                    return Some(candidate.to_string());
                }
            }
        }

        // Try "X.Y.Z" standalone
        let tokens: Vec<&str> = line.split_whitespace().collect();
        for token in &tokens {
            let cleaned = token.trim_end_matches(':').trim_end_matches(',');
            let parts: Vec<&str> = cleaned.split('.').collect();
            if parts.len() >= 2 && parts.iter().all(|p| p.chars().all(|c| c.is_ascii_digit() || c == '-')) {
                return Some(cleaned.to_string());
            }
        }
    }
    None
}

fn extract_adb_version(output: &str) -> Option<String> {
    for line in output.lines() {
        if let Some(rest) = line.strip_prefix("Version ") {
            let v = rest.split_whitespace().next().unwrap_or("");
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    for line in output.lines() {
        let lower = line.to_lowercase();
        if let Some(idx) = lower.find("android debug bridge version ") {
            let rest = &line[idx + "android debug bridge version ".len()..];
            let v = rest.split_whitespace().next().unwrap_or("");
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    extract_version_from_output(output)
}

fn extract_heimdall_version(output: &str) -> Option<String> {
    for line in output.lines() {
        if let Some(rest) = line.strip_prefix("Heimdall ") {
            let v = rest.split_whitespace().next().unwrap_or("");
            if !v.is_empty() {
                return Some(v.trim_start_matches('v').to_string());
            }
        }
    }
    extract_version_from_output(output)
}

fn platform_install_commands(pkg: &str, method: &InstallMethod) -> (Vec<String>, Vec<String>, Vec<String>) {
    match method {
        InstallMethod::Brew => (
            macos::brew("install", pkg),
            macos::brew("uninstall", pkg),
            macos::brew("upgrade", pkg),
        ),
        InstallMethod::Apt => (
            linux::apt("install", pkg),
            linux::apt("remove", pkg),
            linux::apt("upgrade", pkg),
        ),
        InstallMethod::Choco => (
            windows::choco("install", pkg),
            windows::choco("uninstall", pkg),
            windows::choco("upgrade", pkg),
        ),
        InstallMethod::Winget => (
            windows::winget("install", pkg),
            windows::winget("uninstall", pkg),
            windows::winget("upgrade", pkg),
        ),
        InstallMethod::ManualDownload | InstallMethod::Bundled => (
            vec![],
            vec![],
            vec![],
        ),
    }
}

async fn file_exists(path: &str) -> bool {
    tokio::fs::metadata(path).await.is_ok()
}

fn make_driver(
    id: &str,
    name: &str,
    description: &str,
    category: DriverCategory,
    platform: Vec<&str>,
    install_method: InstallMethod,
    pkg: &str,
    min_version: Option<&str>,
    website: Option<&str>,
) -> DriverInfo {
    let platform: Vec<String> = platform.into_iter().map(|s| s.to_string()).collect();
    let (install_cmd, remove_cmd, update_cmd) = platform_install_commands(pkg, &install_method);

    DriverInfo {
        id: id.to_string(),
        name: name.to_string(),
        description: description.to_string(),
        category,
        platform,
        installed: false,
        version: None,
        update_available: false,
        install_method,
        install_cmd,
        remove_cmd,
        update_cmd,
        min_version: min_version.map(|s| s.to_string()),
        website: website.map(|s| s.to_string()),
    }
}

fn driver_definitions() -> Vec<DriverInfo> {
    let mut drivers = Vec::new();

    // 1. ADB
    drivers.push(make_driver(
        "adb",
        "Android Debug Bridge",
        "Command-line tool for communicating with Android devices via USB or TCP/IP",
        DriverCategory::Adb,
        vec!["macos", "windows", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else if windows::is_windows() { InstallMethod::Choco } else { InstallMethod::Apt },
        if macos::is_macos() { "android-platform-tools" } else if windows::is_windows() { "adb" } else { "adb" },
        Some("30.0.0"),
        Some("https://developer.android.com/studio/releases/platform-tools"),
    ));

    // 2. Fastboot
    drivers.push(make_driver(
        "fastboot",
        "Fastboot",
        "Command-line tool for flashing partitions on Android devices in bootloader mode",
        DriverCategory::Fastboot,
        vec!["macos", "windows", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else if windows::is_windows() { InstallMethod::Choco } else { InstallMethod::Apt },
        if macos::is_macos() { "android-platform-tools" } else if windows::is_windows() { "fastboot" } else { "fastboot" },
        Some("30.0.0"),
        Some("https://developer.android.com/studio/releases/platform-tools"),
    ));

    // 3. Android Platform Tools
    drivers.push(make_driver(
        "android-platform-tools",
        "Android Platform Tools",
        "Complete Android SDK platform tools bundle including ADB and Fastboot",
        DriverCategory::Platform,
        vec!["macos", "windows", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else if windows::is_windows() { InstallMethod::ManualDownload } else { InstallMethod::Apt },
        if macos::is_macos() { "android-platform-tools" } else if windows::is_windows() { "" } else { "android-tools-adb android-tools-fastboot" },
        None,
        Some("https://developer.android.com/studio/releases/platform-tools"),
    ));

    // 4. libimobiledevice
    drivers.push(make_driver(
        "libimobiledevice",
        "libimobiledevice",
        "Cross-platform library for communicating with iOS devices natively",
        DriverCategory::Ios,
        vec!["macos", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else { InstallMethod::Apt },
        if macos::is_macos() { "libimobiledevice" } else { "libimobiledevice-dev" },
        Some("1.2.1"),
        Some("https://libimobiledevice.org/"),
    ));

    // 5. usbmuxd
    drivers.push(make_driver(
        "usbmuxd",
        "usbmuxd",
        "USB multiplexing daemon for connecting to iOS devices via USB",
        DriverCategory::Ios,
        vec!["macos", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else { InstallMethod::Apt },
        if macos::is_macos() { "usbmuxd" } else { "usbmuxd" },
        None,
        Some("https://github.com/libimobiledevice/usbmuxd"),
    ));

    // 6. ideviceinstaller
    drivers.push(make_driver(
        "ideviceinstaller",
        "ideviceinstaller",
        "Tool for installing, upgrading, and uninstalling iOS apps",
        DriverCategory::Ios,
        vec!["macos", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else { InstallMethod::Apt },
        if macos::is_macos() { "ideviceinstaller" } else { "ideviceinstaller" },
        None,
        Some("https://github.com/libimobiledevice/ideviceinstaller"),
    ));

    // 7. checkra1n
    drivers.push(make_driver(
        "checkra1n",
        "checkra1n",
        "Semi-tethered jailbreak for iOS 12.0 - 16.x on compatible devices",
        DriverCategory::Ios,
        vec!["macos"],
        InstallMethod::ManualDownload,
        "",
        None,
        Some("https://checkra.in/"),
    ));

    // 8. palera1n
    drivers.push(make_driver(
        "palera1n",
        "palera1n",
        "Jailbreak for iOS 15.0 - 16.x on checkm8 devices (A8-A11)",
        DriverCategory::Ios,
        vec!["macos", "linux"],
        InstallMethod::ManualDownload,
        "",
        None,
        Some("https://palera.in/"),
    ));

    // 9. heimdall
    drivers.push(make_driver(
        "heimdall",
        "Heimdall",
        "Cross-platform utility for flashing firmware on Samsung devices",
        DriverCategory::Fastboot,
        vec!["macos", "windows", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else if windows::is_windows() { InstallMethod::ManualDownload } else { InstallMethod::Apt },
        if macos::is_macos() { "heimdall" } else if windows::is_windows() { "" } else { "heimdall-flash" },
        Some("1.4.2"),
        Some("https://glassechidna.com.au/heimdall/"),
    ));

    // 10. libusb
    drivers.push(make_driver(
        "libusb",
        "libusb",
        "Cross-platform library for USB device access, required by many mobile tools",
        DriverCategory::Usb,
        vec!["macos", "windows", "linux"],
        if macos::is_macos() { InstallMethod::Brew } else if windows::is_windows() { InstallMethod::Winget } else { InstallMethod::Apt },
        if macos::is_macos() { "libusb" } else if windows::is_windows() { "libusb" } else { "libusb-1.0-0-dev" },
        Some("1.0.26"),
        Some("https://libusb.info/"),
    ));

    // 11. CoreLegacy
    drivers.push(make_driver(
        "corelegacy",
        "CoreLegacy (iOS)",
        "iOS device communication framework for recovery and DFU mode operations",
        DriverCategory::Ios,
        vec!["macos"],
        InstallMethod::Brew,
        "libimobiledevice",
        None,
        Some("https://github.com/libimobiledevice/libimobiledevice"),
    ));

    // 12. Android File Transfer
    drivers.push(make_driver(
        "android-file-transfer",
        "Android File Transfer",
        "Utility for transferring files between macOS and Android devices",
        DriverCategory::Platform,
        vec!["macos"],
        InstallMethod::ManualDownload,
        "",
        None,
        Some("https://www.android.com/filetransfer/"),
    ));

    drivers
}

async fn detect_adb(driver: &mut DriverInfo) {
    let output = run_command("adb", &["version"]).await;
    match output {
        Ok(out) => {
            driver.installed = true;
            driver.version = extract_adb_version(&out);
        }
        Err(_) => {
            driver.installed = false;
        }
    }
}

async fn detect_fastboot(driver: &mut DriverInfo) {
    let output = run_command("fastboot", &["--version"]).await;
    match output {
        Ok(out) => {
            driver.installed = true;
            driver.version = extract_version_from_output(&out);
        }
        Err(_) => {
            driver.installed = false;
        }
    }
}

async fn detect_android_platform_tools(driver: &mut DriverInfo) {
    let adb_ok = run_command("adb", &["version"]).await.is_ok();
    let fastboot_ok = run_command("fastboot", &["--version"]).await.is_ok();
    driver.installed = adb_ok || fastboot_ok;
    if adb_ok {
        if let Ok(out) = run_command("adb", &["version"]).await {
            driver.version = extract_adb_version(&out);
        }
    } else if fastboot_ok {
        if let Ok(out) = run_command("fastboot", &["--version"]).await {
            driver.version = extract_version_from_output(&out);
        }
    }
}

async fn detect_libimobiledevice(driver: &mut DriverInfo) {
    let (installed, version) = check_tool("ideviceinfo", &["--version"]).await;
    driver.installed = installed;
    driver.version = version;
    // Fallback: brew list --versions
    if !driver.installed && macos::is_macos() {
        if let Some(version) = macos::brew_list_version("libimobiledevice").await {
            driver.installed = true;
            driver.version = version;
        }
    }
}

async fn detect_usbmuxd(driver: &mut DriverInfo) {
    let (installed, version) = check_tool("usbmuxd", &["--version"]).await;
    driver.installed = installed;
    driver.version = version;
    if !driver.installed && macos::is_macos() {
        if let Some(version) = macos::brew_list_version("usbmuxd").await {
            driver.installed = true;
            driver.version = version;
        }
    }
}

async fn detect_ideviceinstaller(driver: &mut DriverInfo) {
    let (installed, version) = check_tool("ideviceinstaller", &["--version"]).await;
    driver.installed = installed;
    driver.version = version;
    if !driver.installed && macos::is_macos() {
        if let Some(version) = macos::brew_list_version("ideviceinstaller").await {
            driver.installed = true;
            driver.version = version;
        }
    }
}

async fn detect_palera1n(driver: &mut DriverInfo) {
    let (installed, version) = check_tool("palera1n", &["--version"]).await;
    driver.installed = installed;
    driver.version = version;
}

async fn detect_heimdall(driver: &mut DriverInfo) {
    let output = run_command("heimdall", &["version"]).await;
    match output {
        Ok(out) => {
            driver.installed = true;
            driver.version = extract_heimdall_version(&out);
        }
        Err(_) => {
            driver.installed = false;
        }
    }
}

async fn detect_libusb(driver: &mut DriverInfo) {
    if windows::is_windows() {
        windows::detect_libusb(driver).await;
        return;
    }
    // Try pkg-config first (more reliable version info)
    if let Ok(out) = run_command("pkg-config", &["--modversion", "libusb-1.0"]).await {
        driver.installed = true;
        let v = out.trim().to_string();
        if !v.is_empty() {
            driver.version = Some(v);
            return;
        }
    }
    // Fallback: check if libusb dylib/so exists
    let lib_paths: &[&str] = if macos::is_macos() {
        &macos::LIBUSB_LIB_PATHS
    } else {
        &linux::LIBUSB_LIB_PATHS
    };
    for path in lib_paths {
        if file_exists(path).await {
            driver.installed = true;
            driver.version = Some("installed".to_string());
            return;
        }
    }
    // Check via brew on mac
    if macos::is_macos() {
        if let Some(version) = macos::brew_list_version("libusb").await {
            driver.installed = true;
            driver.version = version;
        }
    }
}

async fn detect_driver(driver: &mut DriverInfo) {
    if !is_supported_platform(driver) {
        driver.installed = false;
        return;
    }
    match driver.id.as_str() {
        "adb" => detect_adb(driver).await,
        "fastboot" => detect_fastboot(driver).await,
        "android-platform-tools" => detect_android_platform_tools(driver).await,
        "libimobiledevice" => detect_libimobiledevice(driver).await,
        "usbmuxd" => detect_usbmuxd(driver).await,
        "ideviceinstaller" => detect_ideviceinstaller(driver).await,
        "checkra1n" => macos::detect_checkra1n(driver).await,
        "palera1n" => detect_palera1n(driver).await,
        "heimdall" => detect_heimdall(driver).await,
        "libusb" => detect_libusb(driver).await,
        "corelegacy" => macos::detect_corelegacy(driver).await,
        "android-file-transfer" => macos::detect_android_file_transfer(driver).await,
        _ => {}
    }
    if driver.installed {
        if let (Some(ref ver), Some(ref min)) = (driver.version.clone(), driver.min_version.clone()) {
            driver.update_available = is_version_outdated(ver, min);
        }
    }
}

pub async fn get_all_drivers() -> Vec<DriverInfo> {
    let mut drivers = driver_definitions();
    for driver in &mut drivers {
        detect_driver(driver).await;
    }
    drivers
}

pub async fn check_driver(id: &str) -> DriverInfo {
    let mut drivers = driver_definitions();
    for driver in &mut drivers {
        if driver.id == id {
            detect_driver(driver).await;
            return driver.clone();
        }
    }
    // Return a not-found driver
    DriverInfo {
        id: id.to_string(),
        name: "Unknown".to_string(),
        description: "Unknown driver".to_string(),
        category: DriverCategory::Other,
        platform: vec![],
        installed: false,
        version: None,
        update_available: false,
        install_method: InstallMethod::ManualDownload,
        install_cmd: vec![],
        remove_cmd: vec![],
        update_cmd: vec![],
        min_version: None,
        website: None,
    }
}

async fn find_and_validate_driver(id: &str) -> Result<DriverInfo> {
    let driver = check_driver(id).await;
    if driver.id == "Unknown" && driver.name == "Unknown" {
        anyhow::bail!("Unknown driver: {}", id);
    }
    if !is_supported_platform(&driver) {
        anyhow::bail!("Driver '{}' is not supported on {}", id, current_os());
    }
    Ok(driver)
}

async fn execute_commands(driver: &DriverInfo, cmds: &[String]) -> Result<String> {
    if cmds.is_empty() {
        let msg = format!(
            "No install command available for '{}'. Please download manually from: {}",
            driver.id,
            driver.website.as_deref().unwrap_or("the official website")
        );
        append_log("error", &driver.id, &msg);
        anyhow::bail!("{}", msg);
    }
    let cmd = &cmds[0];
    let args: Vec<&str> = cmds[1..].iter().map(|s| s.as_str()).collect();
    let full_cmd = format!("$ {} {}", cmd, args.join(" "));
    append_log("command", &driver.id, &full_cmd);

    let output = Command::new(cmd)
        .args(&args)
        .env("PATH", build_path())
        .env("HOMEBREW_NO_AUTO_UPDATE", "1")
        .env("HOMEBREW_NO_INSTALL_CLEANUP", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .context(format!("Failed to execute: {} {:?}", cmd, args))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    for line in stdout.lines() {
        if !line.is_empty() {
            append_log("stdout", &driver.id, line);
        }
    }
    for line in stderr.lines() {
        if !line.is_empty() {
            append_log("stderr", &driver.id, line);
        }
    }

    if !output.status.success() {
        let msg = format!("Command failed (exit code: {:?})", output.status.code());
        append_log("error", &driver.id, &msg);
        anyhow::bail!("{}", msg);
    }

    Ok(stdout)
}

pub async fn install_driver(id: &str) -> Result<String> {
    let driver = find_and_validate_driver(id).await?;
    if driver.installed {
        let msg = format!("{} is already installed", driver.name);
        append_log("result", id, &msg);
        return Ok(msg);
    }
    append_log("command", id, &format!("Installing {}...", driver.name));
    execute_commands(&driver, &driver.install_cmd).await?;
    let msg = format!("Successfully installed {}", driver.name);
    append_log("result", id, &msg);
    Ok(msg)
}

pub async fn remove_driver(id: &str) -> Result<String> {
    let driver = find_and_validate_driver(id).await?;
    if !driver.installed {
        let msg = format!("{} is not installed", driver.name);
        append_log("result", id, &msg);
        return Ok(msg);
    }
    append_log("command", id, &format!("Removing {}...", driver.name));
    execute_commands(&driver, &driver.remove_cmd).await?;
    let msg = format!("Successfully removed {}", driver.name);
    append_log("result", id, &msg);
    Ok(msg)
}

pub async fn update_driver(id: &str) -> Result<String> {
    let driver = find_and_validate_driver(id).await?;
    if !driver.installed {
        let msg = format!("{} is not installed. Install it first.", driver.name);
        append_log("result", id, &msg);
        return Ok(msg);
    }
    if !driver.update_available {
        let msg = format!("{} is already up to date", driver.name);
        append_log("result", id, &msg);
        return Ok(msg);
    }
    append_log("command", id, &format!("Updating {}...", driver.name));
    execute_commands(&driver, &driver.update_cmd).await?;
    let msg = format!("Successfully updated {}", driver.name);
    append_log("result", id, &msg);
    Ok(msg)
}

pub async fn update_all_drivers() -> Vec<(String, Result<String>)> {
    let drivers = get_all_drivers().await;
    let mut results = Vec::new();
    for driver in &drivers {
        if driver.update_available {
            append_log("command", &driver.id, &format!("Updating {}...", driver.name));
            let result = update_driver(&driver.id).await;
            match &result {
                Ok(msg) => append_log("result", &driver.id, msg),
                Err(e) => append_log("error", &driver.id, &format!("Update failed: {}", e)),
            }
            results.push((driver.id.clone(), result));
        }
    }
    if results.is_empty() {
        append_log("result", "system", "All drivers are up to date");
    }
    results
}

pub async fn get_driver_summary() -> DriverSummary {
    let drivers = get_all_drivers().await;
    let total = drivers.len() as u32;
    let installed = drivers.iter().filter(|d| d.installed).count() as u32;
    let outdated = drivers.iter().filter(|d| d.update_available).count() as u32;
    let missing = total - installed;
    DriverSummary {
        total,
        installed,
        outdated,
        missing,
    }
}
