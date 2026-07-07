export interface AppSettings {
  adbPath: string
  platformToolsPath: string
  logLevel: 'debug' | 'info' | 'warn' | 'error'
  theme: 'light' | 'dark' | 'system'
  autoScan: boolean
  scanInterval: number
}

export const DEFAULT_SETTINGS: AppSettings = {
  adbPath: '',
  platformToolsPath: '',
  logLevel: 'info',
  theme: 'system',
  autoScan: false,
  scanInterval: 5000,
}
