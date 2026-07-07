# Architecture

## Project Structure

```
mobile-phone-toolkit/
├── .github/workflows/       # CI/CD configuration
├── device-db/              # Community device database (JSON)
├── docs/                   # Documentation
├── public/                 # Static assets
├── src/                    # Frontend (React + TypeScript)
│   ├── components/         # UI components
│   ├── hooks/              # React hooks
│   ├── lib/                # Utility functions
│   └── types/              # TypeScript type definitions
├── src-tauri/              # Backend (Rust)
│   └── src/
│       ├── adb.rs          # ADB communication
│       ├── fastboot.rs     # Fastboot communication
│       ├── ios.rs          # iOS device detection
│       ├── frp.rs          # FRP bypass logic
│       ├── devices.rs      # Device database loading
│       ├── unlock.rs       # Unlock engine
│       ├── license.rs      # Consent/audit system
│       ├── logger.rs       # Audit logging
│       ├── lib.rs          # App state, Tauri commands
│       └── main.rs         # Entry point
├── package.json
├── tsconfig.json
├── vite.config.ts
└── tailwind.config.js
```

## Technology Stack

| Layer     | Technology                                    |
|-----------|-----------------------------------------------|
| Desktop   | [Tauri v2](https://v2.tauri.app)             |
| Frontend  | React 18, TypeScript 5, Tailwind CSS 3       |
| Backend   | Rust 2021 edition, Tokio async runtime       |
| Database  | rusqlite (local audit logs), JSON (device DB)|
| Build     | Vite 5, Cargo, GitHub Actions                |

## Unlock Engine

The unlock engine (`src-tauri/src/unlock.rs`) orchestrates all unlock operations. It follows a modular pipeline:

### Method Resolution

```
User selects device
       │
       ▼
Device database queried (get_available_methods)
       │
       ▼
UI shows supported methods
       │
       ▼
User selects method + provides consent
       │
       ▼
execute_unlock() dispatches to method handler
```

### Method Pipeline

Each unlock method follows this pattern:

1. **Consent verification** — `license::verify_consent()` checks the consent token
2. **Audit logging** — `AuditLogger::log_attempt()` records the operation
3. **Execution** — Device-specific commands sent via ADB/Fastboot
4. **Result** — Returns `UnlockResult` (success, data_loss warning, message)

### Available Methods

| Method ID              | Approach                              | Data Loss |
|------------------------|---------------------------------------|:---------:|
| `adb_lock_file_removal`| Remove lock screen files via ADB shell| No        |
| `adb_locksettings_db`  | Reset locksettings database           | No        |
| `adb_shell_input`      | Simulate touch/key input events       | No        |
| `twrp_flash`           | Flash custom recovery via Fastboot    | Yes       |
| `download_mode`        | Samsung download mode                 | Yes       |
| `edl_mode`             | Qualcomm EDL mode (firehose)          | Yes       |
| `factory_reset`        | Boot to stock recovery for wipe       | Yes       |
| `frp_bypass`           | ADB-based FRP bypass                  | No        |
| `samsung_frp`          | Samsung download mode FRP bypass      | Yes       |

### Method Resolution Chain

For a given method, the engine routes through ADB commands:

1. **ADB access** — If device responds to `adb devices`, methods like `adb_lock_file_removal` or `adb_locksettings_db` are attempted
2. **Recovery (TWRP)** — If ADB is available and the device supports bootloader unlock, TWRP can be flashed
3. **EDL/Download** — For Qualcomm/Samsung devices, special boot modes provide deeper access
4. **iOS** — Detected separately via libimobiledevice

## Device Database Design

The device database is stored as JSON files in `device-db/`, organized by brand:

```
device-db/
├── samsung/
│   ├── galaxy-s24.json
│   └── galaxy-s24-ultra.json
├── google/
│   ├── pixel-8.json
│   └── pixel-8-pro.json
└── ...
```

### Database Loading

At startup, `devices::load_device_database()` scans `device-db/`, loads all JSON files, and builds an in-memory index using a `DeviceDatabase` struct. This is wrapped in `Arc<RwLock<>>` and stored in Tauri's managed state for thread-safe access from commands.

The database is queried via `get_available_methods(brand, model, android_version)` which:
1. Normalizes brand and model strings
2. Matches against the loaded device entries
3. Filters methods by compatible Android version
4. Returns a sorted list of applicable methods

### Adding a New Method

To add a new unlock method:

1. **Rust backend:** Add a new async function in `unlock.rs` (e.g., `async fn my_new_method()` returning `Result<UnlockResult>`)
2. **Register:** Add a match arm in the `execute()` function mapping the method ID string to the new function
3. **Device DB:** Add the method ID to relevant device entries
4. **Frontend option (if needed):** Add method metadata to the UI for display

## Security Considerations

### Consent System

Every destructive operation requires explicit ownership consent. The `license.rs` module:
- Generates consent tokens from device IMEI + model
- Verifies consent before any unlock operation
- Maintains an audit log of all operations in SQLite

### Audit Logging

All unlock attempts are logged to a local SQLite database (`audit.db` in the app data directory):

```
┌─────────────────────────────────────────────┐
│ audit_entries                               │
├─────────────────────────────────────────────┤
│ id         │ TEXT (UUID v4)                  │
│ serial     │ TEXT                            │
│ brand      │ TEXT                            │
│ model      │ TEXT                            │
│ method     │ TEXT                            │
│ timestamp  │ TEXT (RFC 3339)                 │
│ outcome    │ TEXT (success/failure)          │
└─────────────────────────────────────────────┘
```

### CSP Policy

The application enforces a strict Content Security Policy:

```
default-src 'self'
script-src 'self' 'unsafe-eval'
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com
font-src 'self' https://fonts.gstatic.com
connect-src 'self'
```

### Shell Command Scope

Only known tool binaries are permitted for shell execution:
- `adb`, `fastboot` — Android tools
- `checkra1n`, `ideviceinfo`, `libimobiledevice` — iOS tools

All scoped commands have unrestricted argument access (`"args": true`) to support the full range of operations.

### Data Flow

```
Frontend (React)                    Backend (Rust)
     │                                    │
     │  invoke('detect_device')           │
     ├───────────────────────────────────►│
     │                                    ├── adb::detect_device()
     │                                    ├── fastboot::detect_device()
     │                                    ├── ios::detect_device()
     │  ◄────────────────────────────────┤
     │  { adb, fastboot, ios }           │
     │                                    │
     │  invoke('execute_unlock',          │
     │    { method, serial,               │
     │      brand, model, consent_token })│
     ├───────────────────────────────────►│
     │                                    ├── license::verify_consent()
     │                                    ├── unlock::execute()
     │                                    │   └── method handler
     │  ◄────────────────────────────────┤
     │  { success, data_loss, message }   │
```

## Cross-Platform Build

| Platform | Bundle Type | Notes                               |
|----------|-------------|--------------------------------------|
| Linux    | AppImage    | Bundles WebKit2GTK, no runtime deps |
| Linux    | .deb        | Requires android-platform-tools     |
| macOS    | .dmg        | Intel + Apple Silicon               |
| Windows  | .msi / NSIS | Per-user install by default         |
