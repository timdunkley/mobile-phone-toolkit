import { useState, useEffect, useRef } from 'react'
import { Terminal, X, Trash2 } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { cn } from '../lib'
import type { DriverLogEntry } from '../types/driver'

interface DriverConsoleProps {
  open: boolean
  onClose: () => void
}

const logColors: Record<string, string> = {
  command: 'text-yellow-400',
  stdout: 'text-green-400',
  stderr: 'text-red-400',
  error: 'text-red-500 font-semibold',
  result: 'text-cyan-400',
}

export function DriverConsole({ open, onClose }: DriverConsoleProps) {
  const [logs, setLogs] = useState<DriverLogEntry[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    invoke<DriverLogEntry[]>('get_driver_log').then(setLogs).catch(() => {})
  }, [open])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  })

  const handleClear = async () => {
    try {
      await invoke('clear_driver_log')
      setLogs([])
    } catch {}
  }

  if (!open) return null

  return (
    <div className="border-t border-surface-300 dark:border-surface-600">
      <div className="flex items-center justify-between bg-surface-200 px-4 py-1.5 dark:bg-surface-800">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-surface-500" />
          <span className="text-xs font-medium text-surface-600 dark:text-surface-400">
            Driver Console
          </span>
          <span className="text-[11px] text-surface-400">
            {logs.length} lines
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleClear}
            className="rounded p-1 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300"
            title="Clear console"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onClose}
            className="rounded p-1 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300"
            title="Close console"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="h-48 overflow-y-auto bg-black p-3 font-mono text-[12px] leading-relaxed">
        {logs.length === 0 && (
          <p className="text-surface-500 italic">No driver operations logged yet.</p>
        )}
        {logs.map((entry, i) => (
          <div
            key={i}
            className={cn(
              'whitespace-pre-wrap break-all',
              logColors[entry.log_type] ?? 'text-gray-300',
            )}
          >
            <span className="mr-2 text-[10px] text-surface-500">
              {entry.timestamp}
            </span>
            {entry.message}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
