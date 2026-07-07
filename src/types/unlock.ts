export interface UnlockMethod {
  name: string
  method_type: string
  requires_root: boolean
  requires_bootloader_unlock: boolean
  requires_usb_debugging: boolean
  data_loss: boolean
  description: string
}

export interface UnlockResult {
  success: boolean
  message: string
  data?: Record<string, unknown>
}

export type MethodType =
  | 'frp_bypass'
  | 'screen_lock_removal'
  | 'bootloader_unlock'
  | 'root_access'
  | 'factory_reset'
  | 'samsung_bypass'
  | 'xiaomi_bypass'
  | 'huawei_bypass'

export const METHOD_LABELS: Record<MethodType, string> = {
  frp_bypass: 'FRP Bypass',
  screen_lock_removal: 'Screen Lock Removal',
  bootloader_unlock: 'Bootloader Unlock',
  root_access: 'Root Access',
  factory_reset: 'Factory Reset',
  samsung_bypass: 'Samsung Bypass',
  xiaomi_bypass: 'Xiaomi Bypass',
  huawei_bypass: 'Huawei Bypass',
}

export const METHOD_ICONS: Record<MethodType, string> = {
  frp_bypass: 'shield',
  screen_lock_removal: 'lock',
  bootloader_unlock: 'unlock',
  root_access: 'terminal',
  factory_reset: 'refresh-cw',
  samsung_bypass: 'smartphone',
  xiaomi_bypass: 'smartphone',
  huawei_bypass: 'smartphone',
}
