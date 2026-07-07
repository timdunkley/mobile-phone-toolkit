use super::{check_tool, DriverInfo};

pub(super) fn is_windows() -> bool {
    cfg!(target_os = "windows")
}

pub(super) fn choco(action: &str, pkg: &str) -> Vec<String> {
    vec![
        "choco".to_string(),
        action.to_string(),
        pkg.to_string(),
        "-y".to_string(),
    ]
}

pub(super) fn winget(action: &str, pkg: &str) -> Vec<String> {
    vec![
        "winget".to_string(),
        action.to_string(),
        "--id".to_string(),
        pkg.to_string(),
        "--accept-source-agreements".to_string(),
    ]
}

pub(super) async fn detect_libusb(driver: &mut DriverInfo) {
    let (installed, version) = check_tool("lsusb", &["--version"]).await;
    driver.installed = installed;
    driver.version = version;
}
