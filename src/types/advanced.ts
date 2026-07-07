export interface FirmwareInfo {
  brand: string; model: string; current_version: string | null;
  latest_version: string | null; build_number: string | null;
  security_patch: string | null; update_available: boolean;
  download_url: string | null; firmware_type: string;
}

export interface FirmwareSource {
  name: string; url: string; method: string; description: string;
}

export interface BootloaderStatus {
  serial: string; brand: string; current_state: string;
  device_locked: boolean | null; critical_locked: boolean | null;
  oem_unlock_enabled: boolean | null; unlock_allowed: boolean;
  unlock_method: string; message: string;
}

export interface FrpMethod {
  name: string; compatible_brands: string[]; description: string;
}
