use anyhow::Result;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::Mutex;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OwnershipConsent {
    pub consent_token: String,
    pub imei_hash: String,
    pub device_model: String,
    pub timestamp: String,
    pub signed: bool,
    pub signature: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub serial: String,
    pub brand: String,
    pub model: String,
    pub method: String,
    pub timestamp: String,
}

pub struct AuditLogger {
    entries: Mutex<Vec<AuditEntry>>,
}

impl AuditLogger {
    pub fn new() -> Self {
        AuditLogger {
            entries: Mutex::new(Vec::new()),
        }
    }

    pub async fn log_attempt(&self, entry: &AuditEntry) -> Result<()> {
        let mut entries = self.entries.lock().unwrap();
        entries.push(entry.clone());

        log::info!(
            "Unlock attempt: {} {} {} via {} at {}",
            entry.brand,
            entry.model,
            entry.serial,
            entry.method,
            entry.timestamp
        );

        Ok(())
    }
}

/// Generate a consent token that the user must acknowledge
/// This serves as a binding acknowledgment of ownership and risk
pub fn generate_consent_token(imei: &str, device_model: &str) -> Result<String> {
    let mut hasher = Sha256::new();
    hasher.update(imei.as_bytes());
    hasher.update(device_model.as_bytes());
    let imei_hash = format!("{:x}", hasher.finalize());

    let token = Uuid::new_v4().to_string();

    let consent = OwnershipConsent {
        consent_token: token.clone(),
        imei_hash,
        device_model: device_model.to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        signed: false,
        signature: None,
    };

    // In production, this would be persisted to a DB
    let consent_json = serde_json::to_string_pretty(&consent)?;
    log::info!("Consent generated: {}", consent_json);

    Ok(token)
}

/// Verify that the user provided a valid consent token
pub fn verify_consent(consent_token: &str) -> Result<()> {
    if consent_token.is_empty() {
        anyhow::bail!(
            "Ownership consent required. You must confirm you own this device."
        );
    }

    // In production, this verifies against stored consents
    log::info!("Consent verified: {}", consent_token);
    Ok(())
}

pub fn get_legal_disclaimers() -> Vec<String> {
    vec![
        "USE AT YOUR OWN RISK. This tool may cause data loss, device damage, or void warranty."
            .to_string(),
        "You must own the device or have explicit written permission from the owner.".to_string(),
        "Unauthorized use may violate local and international laws including the CFAA.".to_string(),
        "Some unlock methods require bootloader unlocking which voids warranty.".to_string(),
        "Data loss is expected for most modern Android devices (Android 10+).".to_string(),
        "iOS jailbreak methods only work on A8-A11 chip devices (iPhone 6s to iPhone X).".to_string(),
        "We do not guarantee success for any device or method.".to_string(),
        "This tool is provided for legitimate device recovery purposes only.".to_string(),
        "By using this tool, you accept all risks and legal responsibility.".to_string(),
    ]
}