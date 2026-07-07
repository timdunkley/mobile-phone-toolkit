pub(super) fn apt(action: &str, pkg: &str) -> Vec<String> {
    vec![
        "sudo".to_string(),
        "apt".to_string(),
        action.to_string(),
        "-y".to_string(),
        pkg.to_string(),
    ]
}

pub(super) const LIBUSB_LIB_PATHS: [&str; 2] = [
    "/usr/lib/x86_64-linux-gnu/libusb-1.0.so",
    "/usr/lib/libusb-1.0.so",
];
