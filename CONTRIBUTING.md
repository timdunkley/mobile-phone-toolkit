# Contributing to Mobile Phone Toolkit

We welcome contributions! This document outlines the guidelines for contributing to the project.

## Table of Contents

- [Adding Devices to the Database](#adding-devices-to-the-database)
- [Code Style Guide](#code-style-guide)
- [Pull Request Process](#pull-request-process)
- [Testing Requirements](#testing-requirements)
- [Development Setup](#development-setup)

## Adding Devices to the Database

The device database lives in `device-db/` and uses JSON files organized by brand. This is the easiest way to contribute — no Rust or TypeScript knowledge required.

### Device Entry Format

Create a file named `device-db/<brand>/<model>.json`:

```json
{
  "brand": "Google",
  "model": "Pixel 7",
  "codename": "panther",
  "android_versions": ["13", "14"],
  "methods": ["adb_lock_file_removal", "adb_locksettings_db", "frp_bypass", "twrp_flash"],
  "oem": {
    "bootloader_unlock": true,
    "unlock_command": "fastboot flashing unlock",
    "edl_supported": false,
    "download_mode": false
  },
  "notes": "OEM unlocking must be enabled in Developer Options",
  "recovery_url": "https://dl.twrp.me/panther/",
  "added_by": "your-github-username"
}
```

### Fields

| Field            | Required | Description                                          |
|------------------|----------|------------------------------------------------------|
| `brand`          | Yes      | Device manufacturer name                             |
| `model`          | Yes      | Device model name                                    |
| `codename`       | Yes      | Device codename (build.prop ro.product.board)        |
| `android_versions` | Yes    | Array of supported Android version strings           |
| `methods`        | Yes      | Array of supported unlock method identifiers         |
| `oem`            | Yes      | OEM configuration object                             |
| `notes`          | No       | Additional notes for users                           |
| `recovery_url`   | No       | URL to download TWRP or custom recovery              |
| `added_by`       | No       | GitHub username for attribution                      |

### Available Method Identifiers

- `adb_lock_file_removal` — Remove lock screen files via ADB
- `adb_locksettings_db` — Reset locksettings database
- `adb_shell_input` — Send input events to bypass lock screen
- `twrp_flash` — Flash TWRP custom recovery
- `download_mode` — Samsung download mode
- `edl_mode` — Qualcomm EDL mode
- `factory_reset` — Boot to recovery for factory reset
- `frp_bypass` — FRP bypass via ADB
- `samsung_frp` — Samsung-specific FRP bypass via download mode

### Testing Your Device Entry

1. Create or update the JSON file in `device-db/`
2. Build and run the application
3. Verify the device appears and methods are listed correctly

## Code Style Guide

### Rust

- **Formatting:** All Rust code must pass `cargo fmt`
- **Linting:** All Rust code must pass `cargo clippy` with no warnings
- Follow Rust 2021 edition idioms
- Use `anyhow::Result` for fallible functions
- Use `thiserror` for defining error types
- Document public APIs with doc comments (`///`)
- Prefer `tokio` async patterns throughout

### TypeScript / React

- **Formatting:** Run `npm run format` (Prettier with Tailwind plugin)
- **Linting:** All code must pass `npm run lint` (ESLint)
- Use TypeScript strict mode — avoid `any` where possible
- Use functional components with hooks
- Import paths use the `@/` alias (maps to `src/`)
- Follow existing component patterns in `src/components/`
- CSS: Use Tailwind utility classes — avoid custom CSS unless necessary
- File naming: PascalCase for components, camelCase for utilities

### Commit Messages

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <description>

[optional body]
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

Examples:
- `feat(device-db): add Google Pixel 8 support`
- `fix(adb): handle permission denied error on lock file removal`
- `docs(readme): update supported devices table`

## Pull Request Process

1. **Fork and branch** — Fork the repo and create a feature branch from `main`
2. **Make changes** — Follow code style guidelines
3. **Test** — Ensure the application builds and tests pass
4. **Lint** — Run `cargo clippy`, `cargo fmt`, `npm run lint`, and `npx prettier --check`
5. **Create PR** — Open a pull request against `main` with a clear title and description
6. **Review** — Maintainers will review your changes. Address any feedback
7. **Merge** — Once approved, a maintainer will merge your PR

### PR Checklist

- [ ] Code follows project style guidelines
- [ ] `cargo check` and `cargo clippy` pass
- [ ] `npx tsc --noEmit` passes
- [ ] `npm run lint` passes
- [ ] New device entries validated against the schema
- [ ] Documentation updated if needed
- [ ] Legal disclaimer acknowledged

## Testing Requirements

- **Rust:** Run `cargo test` in `src-tauri/` before submitting
- **TypeScript:** Run `npx tsc --noEmit` to type-check
- **Manual testing:** Test device detection and unlock flows with a physical device if possible
- **Device DB changes:** Verify device appears in the UI after adding/updating entries

## Development Setup

```bash
git clone https://github.com/mobile-phone-toolkit/mobile-phone-toolkit.git
cd mobile-phone-toolkit
npm install
npm run tauri dev
```

See [README.md](README.md#installation) for full prerequisites.

## Questions?

Open a [GitHub Discussion](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/discussions) for questions or ideas.
