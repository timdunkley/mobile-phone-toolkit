export interface DeviceInfo {
  serial: string
  state: string
  model: string | null
  brand: string | null
  android_version: string | null
  usb_debugging: boolean
  authorized: boolean
  recovery_mode: boolean
  bootloader_unlocked: boolean | null
  battery_level: number | null
  root_access: boolean
}

export interface FastbootDevice {
  serial: string
  product: string | null
}

export interface iOSDevice {
  udid: string
  name: string | null
  model: string | null
  ios_version: string | null
}

export interface DetectionResult {
  adb: DeviceInfo | null
  fastboot: FastbootDevice | null
  ios: iOSDevice | null
}

export type DevicePlatform = 'adb' | 'fastboot' | 'ios'

export function getActiveDevice(result: DetectionResult | null): {
  info: DeviceInfo | FastbootDevice | iOSDevice | null
  platform: DevicePlatform | null
} {
  if (result?.adb) return { info: result.adb, platform: 'adb' }
  if (result?.fastboot) return { info: result.fastboot, platform: 'fastboot' }
  if (result?.ios) return { info: result.ios, platform: 'ios' }
  return { info: null, platform: null }
}
