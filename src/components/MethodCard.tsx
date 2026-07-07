import { Lock, Shield, AlertTriangle, Unlock } from 'lucide-react'
import type { UnlockMethod } from '../types'
import { cn } from '../lib'

interface MethodCardProps {
  method: UnlockMethod
  disabled: boolean
  onApply: (methodType: string) => void
}

function RequirementBadge({ label, variant }: {
  label: string
  variant: 'warning' | 'info'
}) {
  const classes = {
    warning: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    info: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  }
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', classes[variant])}>
      {variant === 'warning' && <AlertTriangle className="mr-1 h-3 w-3" />}
      {label}
    </span>
  )
}

export function MethodCard({ method, disabled, onApply }: MethodCardProps) {
  return (
    <div className="group relative rounded-xl border bg-white p-5 transition-all hover:border-brand-300 hover:shadow-md dark:bg-surface-900">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h3 className="font-semibold text-surface-900 dark:text-surface-100">{method.name}</h3>
          <p className="mt-1 text-sm leading-relaxed text-surface-500">{method.description}</p>
        </div>
        {method.data_loss ? (
          <span className="badge-error shrink-0" role="status">
            <AlertTriangle className="mr-1 h-3 w-3" />
            Data Loss
          </span>
        ) : (
          <span className="badge-success shrink-0" role="status">
            <Shield className="mr-1 h-3 w-3" />
            No Data Loss
          </span>
        )}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {method.requires_root && (
          <RequirementBadge label="Root Required" variant="warning" />
        )}
        {method.requires_bootloader_unlock && (
          <RequirementBadge label="Unlock Bootloader" variant="warning" />
        )}
        {method.requires_usb_debugging && (
          <RequirementBadge label="USB Debugging" variant="info" />
        )}
      </div>

      <button
        onClick={() => onApply(method.method_type)}
        disabled={disabled}
        className={cn(
          'btn relative w-full overflow-hidden',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : 'btn-primary',
        )}
      >
        {disabled ? (
          <>
            <Lock className="h-4 w-4" />
            Device Not Authorized
          </>
        ) : (
          <>
            <Unlock className="h-4 w-4" />
            Apply Method
          </>
        )}
      </button>
    </div>
  )
}
