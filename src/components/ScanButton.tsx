import { RefreshCw, AlertTriangle, Smartphone } from 'lucide-react'
import { cn } from '../lib'

interface ScanButtonProps {
  scanning: boolean
  disabled?: boolean
  error?: boolean
  onClick: () => void
}

const stateConfig = {
  idle: { label: 'Scan for Device', icon: RefreshCw },
  scanning: { label: 'Scanning...', icon: RefreshCw },
  error: { label: 'Retry Scan', icon: AlertTriangle },
} as const

export function ScanButton({ scanning, disabled, error, onClick }: ScanButtonProps) {
  const state = scanning ? 'scanning' : error ? 'error' : 'idle'
  const config = stateConfig[state]
  const Icon = config.icon

  return (
    <button
      onClick={onClick}
      disabled={disabled || scanning}
      className={cn(
        'btn relative overflow-hidden transition-all',
        error
          ? 'btn-destructive'
          : 'btn-primary',
      )}
    >
      <Icon className={cn(
        'h-4 w-4',
        scanning && 'animate-spin',
      )} />
      <span>{config.label}</span>
      {disabled && !scanning && (
        <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-surface-900/10 backdrop-blur-[1px] dark:bg-surface-900/30">
          <Smartphone className="h-4 w-4 animate-pulse text-surface-400" />
        </div>
      )}
    </button>
  )
}
