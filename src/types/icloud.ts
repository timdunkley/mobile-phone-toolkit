export type IcloudStatus = 'locked' | 'unlocked' | 'bypassed' | 'unknown'

export type IcloudBypassMethod = 'jailbreak' | 'dns_bypass' | 'server_api' | 'impactor' | 'backup_extract' | 'configurator'

export interface IcloudAccountInfo {
  icloud_status: IcloudStatus
  activation_locked: boolean
  findmy_enabled: boolean | null
  icloud_email: string | null
  device_udid: string
  device_name: string | null
  device_model: string | null
  ios_version: string | null
  jailbreak_possible: boolean
  jailbreak_tool: string | null
  bypass_methods: IcloudBypassMethod[]
}

export interface IcloudBypassResult {
  success: boolean
  method: string
  message: string
  new_status: IcloudStatus | null
  details: Record<string, unknown> | null
  warnings: string[]
}

export const BYPASS_METHOD_LABELS: Record<IcloudBypassMethod, string> = {
  jailbreak: 'Jailbreak (checkra1n/palera1n)',
  dns_bypass: 'DNS Bypass',
  server_api: 'Server API',
  impactor: 'Impactor Sideload',
  backup_extract: 'Backup Extraction',
  configurator: 'Apple Configurator',
}

export const BYPASS_METHOD_DESCRIPTIONS: Record<IcloudBypassMethod, string> = {
  jailbreak: 'Uses checkra1n or palera1n to jailbreak the device and modify iCloud daemons. Works on A8-A11 devices (iPhone 6s to iPhone X).',
  dns_bypass: 'Redirects Apple activation servers via custom DNS. Provides limited functionality during device setup. Works on iOS 10-14.',
  server_api: 'Integrates with third-party iCloud removal APIs. Requires paid service subscription with IMEI/serial submission.',
  impactor: 'Sideloads a bypass tool IPA onto the device. Requires a signed IPA and device trust of the certificate.',
  backup_extract: 'Extracts activation records from an encrypted iOS backup. Requires backup from before activation lock.',
  configurator: 'Uses Apple Configurator 2 with MDM enrollment to bypass activation lock. For organization-owned devices only.',
}

export const BYPASS_METHOD_WARNINGS: Record<IcloudBypassMethod, string[]> = {
  jailbreak: [
    'Only works on A8-A11 chip devices (iPhone 6s to iPhone X)',
    'Device must be put into DFU mode',
    'Jailbreak may fail on newer iOS versions (15+)',
    'Some features may remain restricted after bypass',
  ],
  dns_bypass: [
    'Requires Wi-Fi configuration during device setup',
    'Limited functionality - no iMessage, FaceTime, or App Store',
    'Bypass is lost on reboot',
    'Does not actually remove the iCloud lock',
  ],
  server_api: [
    'Requires payment to a third-party service',
    'Processing time varies (2 hours to 7 days)',
    'Not all devices/models are supported',
    'Service may stop working at any time',
  ],
  impactor: [
    'Requires a signed bypass IPA file',
    'Apple may revoke enterprise certificates',
    'Free Apple ID requires re-signing every 7 days',
    'Some tools detected as malware by antivirus',
  ],
  backup_extract: [
    'Requires encrypted backup from before lock',
    'Backup password must be known',
    'Only works if iCloud was removed pre-backup',
    'Technical process - not user friendly',
  ],
  configurator: [
    'Device must be in recovery mode',
    'Requires Apple Business Manager or MDM',
    'Device supervision is permanent',
    'Only works for organization-owned devices',
  ],
}
