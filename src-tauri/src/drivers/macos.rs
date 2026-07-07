use super::{extract_version_from_output, file_exists, run_command, DriverInfo};

pub(super) fn is_macos() -> bool {
    cfg!(target_os = "macos")
}

pub(super) fn brew(action: &str, pkg: &str) -> Vec<String> {
    vec!["brew".to_string(), action.to_string(), pkg.to_string()]
}

pub(super) const LIBUSB_LIB_PATHS: [&str; 2] = [
    "/usr/local/lib/libusb-1.0.dylib",
    "/opt/homebrew/lib/libusb-1.0.dylib",
];

/// Runs `brew list --versions <pkg>`. `None` means the command itself failed
/// (brew missing / package not installed); `Some(None)` means brew succeeded
/// but no version could be parsed from its output.
pub(super) async fn brew_list_version(pkg: &str) -> Option<Option<String>> {
    match run_command("brew", &["list", "--versions", pkg]).await {
        Ok(out) => Some(extract_version_from_output(&out)),
        Err(_) => None,
    }
}

pub(super) async fn detect_checkra1n(driver: &mut DriverInfo) {
    let exists = file_exists("/Applications/checkra1n.app").await;
    driver.installed = exists;
    if exists {
        // Try to extract version from the Info.plist
        if let Ok(out) = run_command(
            "defaults",
            &[
                "read",
                "/Applications/checkra1n.app/Contents/Info",
                "CFBundleShortVersionString",
            ],
        )
        .await
        {
            driver.version = Some(out.trim().to_string());
        } else {
            driver.version = Some("installed".to_string());
        }
    }
}

pub(super) async fn detect_corelegacy(driver: &mut DriverInfo) {
    if is_macos() {
        // Check for libimobiledevice + additional brew packages
        let idevice_ok = run_command("ideviceinfo", &["--version"]).await.is_ok();
        if idevice_ok {
            driver.installed = true;
            if let Ok(out) = run_command("ideviceinfo", &["--version"]).await {
                driver.version = extract_version_from_output(&out);
            }
            return;
        }
        // Fallback: check brew
        if let Ok(out) = run_command("brew", &["list", "--versions", "libimobiledevice"]).await {
            if !out.is_empty() {
                driver.installed = true;
                driver.version = extract_version_from_output(&out);
            }
        }
    }
}

pub(super) async fn detect_android_file_transfer(driver: &mut DriverInfo) {
    let exists = file_exists("/Applications/Android File Transfer.app").await;
    driver.installed = exists;
    if exists {
        if let Ok(out) = run_command(
            "defaults",
            &[
                "read",
                "/Applications/Android File Transfer.app/Contents/Info",
                "CFBundleShortVersionString",
            ],
        )
        .await
        {
            driver.version = Some(out.trim().to_string());
        } else {
            driver.version = Some("installed".to_string());
        }
    }
}
