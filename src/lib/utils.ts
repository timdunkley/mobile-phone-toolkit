import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatVersion(version: string | null): string {
  if (!version) return 'Unknown'
  const match = version.match(/(\d+\.\d+(\.\d+)?)/)
  return match ? match[1] : version
}

export function truncateSerial(serial: string, maxLength = 16): string {
  if (serial.length <= maxLength) return serial
  return `${serial.slice(0, 8)}...${serial.slice(-4)}`
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}

export function getPlatformLabel(platform: string): string {
  const labels: Record<string, string> = {
    adb: 'Android (ADB)',
    fastboot: 'Fastboot',
    ios: 'iOS',
  }
  return labels[platform] ?? platform
}

export function batteryLevelColor(level: number | null): string {
  if (level === null) return 'text-surface-400'
  if (level <= 15) return 'text-red-500'
  if (level <= 30) return 'text-yellow-500'
  return 'text-green-500'
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
