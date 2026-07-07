import { AlertTriangle, CheckCircle2, Terminal, Command } from 'lucide-react'
import { cn } from '../lib'

interface ToolStatusProps {
  adbInstalled: boolean
  fastbootInstalled: boolean
  platformToolsPath?: string
}

function ToolIndicator({ name, installed, icon: Icon }: {
  name: string
  installed: boolean
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-surface-50 px-3 py-2 dark:bg-surface-800/50">
      <Icon className="h-4 w-4 text-surface-400" />
      <span className="text-sm font-medium text-surface-600 dark:text-surface-300">{name}</span>
      <div className={cn(
        'flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        installed
          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
          : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
      )}>
        {installed ? (
          <>
            <CheckCircle2 className="h-3 w-3" />
            Installed
          </>
        ) : (
          <>
            <AlertTriangle className="h-3 w-3" />
            Missing
          </>
        )}
      </div>
    </div>
  )
}

export function ToolStatus({ adbInstalled, fastbootInstalled, platformToolsPath }: ToolStatusProps) {
  const allInstalled = adbInstalled && fastbootInstalled

  return (
    <div className={cn(
      'rounded-xl border p-4 transition-colors',
      allInstalled
        ? 'border-green-200 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10'
        : 'border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-900/10',
    )}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className={cn(
            'flex h-8 w-8 items-center justify-center rounded-lg',
            allInstalled ? 'bg-green-100 dark:bg-green-900/30' : 'bg-amber-100 dark:bg-amber-900/30',
          )}>
            <Terminal className={cn(
              'h-4 w-4',
              allInstalled ? 'text-green-600' : 'text-amber-600',
            )} />
          </div>
          <div>
            <p className={cn(
              'text-sm font-medium',
              allInstalled ? 'text-green-800 dark:text-green-200' : 'text-amber-800 dark:text-amber-200',
            )}>
              {allInstalled ? 'All tools detected' : 'Platform tools incomplete'}
            </p>
            <p className="text-xs text-surface-500">
              {platformToolsPath
                ? `Path: ${platformToolsPath}`
                : 'Required for device communication'}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <ToolIndicator name="ADB" installed={adbInstalled} icon={Terminal} />
          <ToolIndicator name="Fastboot" installed={fastbootInstalled} icon={Command} />
        </div>
      </div>

      {!adbInstalled && (
        <div className="mt-3 rounded-lg bg-amber-100/50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
          Install via: <code className="rounded bg-amber-200/50 px-1.5 py-0.5 font-mono dark:bg-amber-800/50">brew install android-platform-tools</code>
        </div>
      )}
    </div>
  )
}
