# Security Policy

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security issue in Mobile Phone Toolkit, please report it privately.

**Do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

### How to Report

- **Email:** security@mobilephonetoolkit.dev
- **PGP Key:** Available at [mobilephonetoolkit.dev/pgp](https://mobilephonetoolkit.dev/pgp)

Please include the following details in your report:

- Type of vulnerability
- Full steps to reproduce
- Affected versions and platforms
- Any potential impact or exploit scenarios
- Your contact information for follow-up

### Response Timeline

- **Acknowledgement:** Within 48 hours of receipt
- **Initial assessment:** Within 5 business days
- **Fix timeline:** Depends on severity, typically 7-30 days for critical issues
- **Disclosure:** Coordinated disclosure after a fix is released

We will keep you informed of progress throughout the process.

## Supported Versions

| Version | Supported          |
|---------|--------------------|
| 0.x     | ✅ (Latest release)|

Only the latest stable release receives security patches. Users are encouraged to keep their installation up to date.

## Security Best Practices

### For Users

1. **Only use on devices you own** — This toolkit is designed for lawful use only
2. **Verify downloads** — Always download from the [official releases page](https://github.com/mobile-phone-toolkit/mobile-phone-toolkit/releases). Verify checksums if provided
3. **Keep updated** — Install the latest version to receive security patches
4. **Review permissions** — The toolkit requires shell access to ADB and Fastboot. Understand the implications before granting

### In the Codebase

#### Consent Enforcement

All destructive operations require explicit ownership consent:

- A consent token is generated from the device IMEI + model
- The token must be verified before any unlock operation can proceed
- All operations are logged to an audit trail

#### Audit Logging

Every unlock attempt is recorded in a local SQLite database with:
- Device identifier (serial, brand, model)
- Method used
- Timestamp
- Outcome (success/failure)

This provides a record of all operations performed with the tool.

#### Input Validation

- Shell commands are restricted to a whitelist of known tool binaries (`adb`, `fastboot`, `ideviceinfo`, etc.)
- Device identifiers are validated before processing
- File paths are sanitized to prevent path traversal

#### Content Security Policy

A strict CSP is enforced in the Tauri webview:
- Only self-hosted scripts and styles are allowed by default
- Google Fonts are explicitly permitted for UI rendering
- `unsafe-eval` is required for the frontend framework but scope is limited

#### Supply Chain Security

- Dependencies are managed through Dependabot with weekly automated updates
- Rust crate dependencies are vendored where practical
- npm packages are pinned to exact versions in `package-lock.json`
- All dependencies are reviewed before major version bumps

### For Developers

1. **Never commit secrets** — API keys, signing certificates, and tokens must never be committed to the repository
2. **Review dependencies** — Check for known CVEs in new dependencies
3. **Use `cargo audit`** — Run `cargo audit` periodically to check Rust dependencies for vulnerabilities
4. **Follow the principle of least privilege** — Shell command scope should be as narrow as possible
5. **Sanitize all inputs** — User-provided strings (serial numbers, model names) must be validated and sanitized
6. **No hardcoded credentials** — Authentication and signing secrets should come from environment variables or secure storage
