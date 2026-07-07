# Mobile Phone Toolkit

<div align="center">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/actions/workflows/ci.yml)
[![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20macOS%20%7C%20Windows-blue)](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/releases)

**An open-source, cross-platform desktop toolkit for Android and iOS device management, screen lock removal, FRP bypass, and bootloader operations.**

</div>

## Overview

Mobile Phone Toolkit provides a unified graphical interface for common mobile device recovery and management operations. It combines ADB, Fastboot, and iOS tools into a single cross-platform application built with Tauri (Rust + React/TypeScript).

## Key Features

- **Screen Lock Removal** — Remove PIN, pattern, and password locks on Android devices via ADB (lock file removal, locksettings DB reset)
- **FRP Bypass** — Bypass Factory Reset Protection on supported Android devices (including Samsung download mode method)
- **Device Detection** — Automatically detect connected devices via ADB, Fastboot, and iOS USB connections
- **Bootloader Unlocking** — Unlock bootloaders and flash custom recoveries (TWRP) on compatible devices
- **EDL Mode** — Emergency Download (EDL) mode support for Qualcomm devices
- **iOS Support** — Basic iOS device detection and management via libimobiledevice
- **Device Database** — Community-maintained database of supported devices, unlock methods, and OEM configurations

## Screenshots

> _Screenshots coming soon._

## Prerequisites

### Android
- **ADB (Android Debug Bridge)** — Platform tools from the [Android SDK](https://developer.android.com/studio/releases/platform-tools)
- **Fastboot** — Included with platform tools
- USB debugging must be enabled on the target device

### iOS
- **libimobiledevice** — Required for iOS device detection and communication
  - macOS: `brew install libimobiledevice`
  - Linux: `apt install libimobiledevice6 libimobiledevice-utils`
  - Windows: Download from [libimobiledevice.org](https://libimobiledevice.org)

### Linux
- WebKit2GTK and associated libraries (installed automatically by package manager)

## Installation

### Linux (AppImage)

```bash
# Download the latest AppImage from releases
chmod +x MobilePhoneToolkit-*.AppImage
./MobilePhoneToolkit-*.AppImage
```

Debian/Ubuntu package also available in releases:

```bash
sudo dpkg -i mobile-phone-toolkit_*.deb
sudo apt-get install -f
```

### macOS (DMG)

Download the latest `.dmg` from [Releases](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/releases), mount it, and drag the app to Applications.

### Windows (MSI)

Download the latest `.msi` from [Releases](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/releases) and run the installer.

### Build from Source

```bash
# Prerequisites: Rust, Node.js 20+, system deps (see above)
git clone https://github.com/mobile-phone-toolkit/mobile-phone-toolkit.git
cd mobile-phone-toolkit
npm install
npm run tauri build
```

## Quick Start

1. **Connect your device** via USB with USB debugging enabled (Android) or USB connection (iOS)
2. **Launch Mobile Phone Toolkit**
3. Click **Scan for Devices** — the toolkit will detect connected devices
4. Select your device from the list
5. Review available unlock methods based on your device model
6. Read and accept the **Legal Consent** dialog (you must confirm device ownership)
7. Execute the desired operation

> **IMPORTANT:** Always back up your data before performing unlock or reset operations. Some methods may result in data loss.

## Supported Devices

The device database is community-maintained. Below is a summary of supported brands and available methods.

| Brand           | ADB Lock Removal | FRP Bypass | Bootloader Unlock | TWRP Flash | EDL Mode | Download Mode |
|-----------------|:----------------:|:----------:|:-----------------:|:----------:|:--------:|:-------------:|
| Samsung         | ✅               | ✅         | ❌                | ❌         | ❌       | ✅            |
| Google Pixel    | ✅               | ✅         | ✅                | ✅         | ❌       | ❌            |
| OnePlus         | ✅               | ✅         | ✅                | ✅         | ❌       | ❌            |
| Xiaomi          | ✅               | ✅         | ✅                | ✅         | ✅       | ❌            |
| Motorola        | ✅               | ✅         | ✅                | ✅         | ❌       | ❌            |
| LG              | ✅               | ✅         | ✅                | ✅         | ❌       | ❌            |
| Huawei          | ✅               | ❌         | ❌                | ❌         | ❌       | ❌            |
| Oppo            | ✅               | ❌         | ❌                | ❌         | ❌       | ❌            |
| Vivo            | ✅               | ❌         | ❌                | ❌         | ❌       | ❌            |
| Sony            | ✅               | ❌         | ✅                | ✅         | ❌       | ❌            |
| Nokia           | ✅               | ❌         | ❌                | ❌         | ❌       | ❌            |
| ASUS            | ✅               | ❌         | ✅                | ✅         | ❌       | ❌            |

> Device support varies by model and Android version. Check the `device-db/` directory for the complete database.

## Device Database Contribution

We welcome contributions to the device database! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on adding new devices. The database is stored as structured JSON/YAML files in `device-db/`, making it easy to contribute without Rust or TypeScript knowledge.

## Legal Disclaimer

**USE THIS SOFTWARE AT YOUR OWN RISK.**

- This tool is intended for **lawful purposes only** — you must own the device you are using it on or have explicit written permission from the owner.
- Screen lock removal, FRP bypass, and bootloader unlocking may void warranties and violate terms of service.
- Some operations may result in **permanent data loss**. Always back up your data.
- The authors and contributors are not responsible for any damage, data loss, or legal issues arising from the use of this software.
- By using this software, you agree to indemnify the developers against any claims arising from its use.

**You must confirm device ownership before any unlock operation can proceed.**

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
