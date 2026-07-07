import { Smartphone, Tablet, Cpu, BatteryFull, Usb, ShieldCheck, ShieldX, HardDrive, Wifi } from 'lucide-react'
import type { DetectionResult, DevicePlatform } from '../types'
import { getActiveDevice } from '../types'
import { getPlatformLabel } from '../lib'
import { cn, batteryLevelColor } from '../lib'

interface DeviceCardProps {
  device: DetectionResult
}

function InfoRow({ label, value, icon: Icon, color }: {
  label: string
  value: string
  icon?: React.ComponentType<{ className?: string }>
  color?: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-50 px-4 py-3 dark:bg-surface-800/50">
      {Icon && <Icon className={cn('h-4 w-4 shrink-0 text-surface-400', color)} />}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-surface-500">{label}</p>
        <p className="truncate font-mono text-sm font-medium">{value}</p>
      </div>
    </div>
  )
}

function PlatformBadge({ platform }: { platform: DevicePlatform }) {
  const colors: Record<DevicePlatform, string> = {
    adb: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    fastboot: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    ios: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400',
  }
  const icons: Record<DevicePlatform, React.ComponentType<{ className?: string }>> = {
    adb: Smartphone,
    fastboot: HardDrive,
    ios: Tablet,
  }
  const Icon = icons[platform]

  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium', colors[platform])}>
      <Icon className="h-3.5 w-3.5" />
      {getPlatformLabel(platform)}
    </span>
  )
}

export function DeviceCard({ device }: DeviceCardProps) {
  const { info, platform } = getActiveDevice(device)

  if (!info || !platform) return null

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-100 dark:bg-brand-900/30">
            <Smartphone className="h-5 w-5 text-brand-600" />
          </div>
          <div>
            <h2 className="font-semibold">Device Detected</h2>
            <p className="text-xs text-surface-500">Connected via {getPlatformLabel(platform)}</p>
          </div>
        </div>
        <PlatformBadge platform={platform} />
      </div>

      <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3">
        {platform === 'adb' && 'brand' in info && (
          <>
            <InfoRow label="Serial" value={info.serial} icon={Cpu} />
            <InfoRow label="Brand" value={info.brand ?? 'Unknown'} icon={Smartphone} />
            <InfoRow label="Model" value={info.model ?? 'Unknown'} icon={Smartphone} />
            <InfoRow label="Android" value={info.android_version ?? 'Unknown'} icon={Wifi} />
            <InfoRow
              label="Authorization"
              value={info.authorized ? 'Authorized' : 'Unauthorized'}
              icon={info.authorized ? ShieldCheck : ShieldX}
              color={info.authorized ? 'text-green-500' : 'text-red-500'}
            />
            <InfoRow
              label="Battery"
              value={info.battery_level != null ? `${info.battery_level}%` : 'Unknown'}
              icon={BatteryFull}
              color={batteryLevelColor(info.battery_level)}
            />
            <InfoRow
              label="Bootloader"
              value={info.bootloader_unlocked ? 'Unlocked' : 'Locked'}
              icon={HardDrive}
              color={info.bootloader_unlocked ? 'text-amber-500' : 'text-surface-400'}
            />
            <InfoRow
              label="Root Access"
              value={info.root_access ? 'Available' : 'None'}
              icon={Usb}
              color={info.root_access ? 'text-amber-500' : 'text-surface-400'}
            />
            <InfoRow
              label="Recovery Mode"
              value={info.recovery_mode ? 'Yes' : 'No'}
              icon={info.recovery_mode ? ShieldCheck : ShieldX}
              color={info.recovery_mode ? 'text-amber-500' : 'text-surface-400'}
            />
          </>
        )}

        {platform === 'fastboot' && 'product' in info && (
          <>
            <InfoRow label="Serial" value={info.serial} icon={Cpu} />
            <InfoRow label="Product" value={info.product ?? 'Unknown'} icon={Smartphone} />
          </>
        )}

        {platform === 'ios' && 'udid' in info && (
          <>
            <InfoRow label="UDID" value={info.udid} icon={Cpu} />
            <InfoRow label="Device" value={info.name ?? info.model ?? 'Unknown'} icon={Smartphone} />
            <InfoRow label="iOS Version" value={info.ios_version ?? 'Unknown'} icon={Wifi} />
          </>
        )}
      </div>
    </div>
  )
}
