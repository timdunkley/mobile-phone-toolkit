export type DriverCategory = 'Adb' | 'Fastboot' | 'Ios' | 'Usb' | 'Platform' | 'Other'
export type InstallMethod = 'Brew' | 'Apt' | 'Choco' | 'Winget' | 'ManualDownload' | 'Bundled'
export type DriverStatus = 'installed' | 'missing' | 'outdated' | 'updating' | 'installing' | 'removing'

export interface DriverInfo {
  id: string
  name: string
  description: string
  category: DriverCategory
  platform: string[]
  installed: boolean
  version: string | null
  install_method: InstallMethod
  min_version: string | null
  website: string | null
  update_available: boolean
}

export interface DriverSummary {
  total: number
  installed: number
  outdated: number
  missing: number
}

export type DriverFilter = 'all' | 'adb' | 'fastboot' | 'adb_fastboot' | 'ios' | 'usb' | 'other'

export interface DriverLogEntry {
  timestamp: string
  log_type: string
  driver_id: string
  message: string
}
