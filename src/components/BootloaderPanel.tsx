import { useState, useEffect, useCallback } from 'react'
import {
  Shield,
  Lock,
  Unlock,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  Smartphone,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { BootloaderStatus } from '../types/advanced'
import type { UnlockResult } from '../types'
import { cn } from '../lib'

function StatusBadge({ state }: { state: string }) {
  const colorMap: Record<string, string> = {
    unlocked: 'badge-success',
    locked: 'badge-error',
    relocked: 'badge-warning',
  }
  return (
    <span className={colorMap[state.toLowerCase()] ?? 'badge-info'}>
      {state}
    </span>
  )
}

export function BootloaderPanel() {
  const [serial, setSerial] = useState('')
  const [status, setStatus] = useState<BootloaderStatus | null>(null)
  const [instructions, setInstructions] = useState<string | null>(null)
  const [unlockCode, setUnlockCode] = useState('')
  const [checking, setChecking] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [locking, setLocking] = useState(false)
  const [loadingInstructions, setLoadingInstructions] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<UnlockResult | null>(null)

  const handleDetect = useCallback(async () => {
    try {
      const result = await invoke<{ adb?: { serial: string }; fastboot?: { serial: string } }>('detect_device')
      const detectedSerial = result.adb?.serial ?? result.fastboot?.serial
      if (detectedSerial) setSerial(detectedSerial)
    } catch {
      // device detection is best-effort
    }
  }, [])

  useEffect(() => { handleDetect() }, [handleDetect])

  const handleCheck = async () => {
    if (!serial) return
    setChecking(true)
    setError(null)
    setResult(null)
    try {
      const s = await invoke<BootloaderStatus>('check_bootloader', { serial })
      setStatus(s)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to check bootloader')
    } finally {
      setChecking(false)
    }
  }

  const handleGetInstructions = async () => {
    if (!status?.brand) return
    setLoadingInstructions(true)
    try {
      const text = await invoke<string>('get_unlock_instructions', { brand: status.brand })
      setInstructions(text)
    } catch (e) {
      setInstructions('Instructions unavailable for this device.')
    } finally {
      setLoadingInstructions(false)
    }
  }

  const handleUnlock = async () => {
    if (!serial || !status?.brand) return
    setUnlocking(true)
    setError(null)
    setResult(null)
    try {
      const res = await invoke<UnlockResult>('unlock_bootloader', {
        serial,
        unlockCode: unlockCode || null,
        brand: status.brand,
      })
      setResult(res)
      if (res.success) await handleCheck()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unlock failed')
    } finally {
      setUnlocking(false)
    }
  }

  const handleLock = async () => {
    if (!serial) return
    setLocking(true)
    setError(null)
    setResult(null)
    try {
      const res = await invoke<UnlockResult>('lock_bootloader_dev', { serial })
      setResult(res)
      if (res.success) await handleCheck()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lock failed')
    } finally {
      setLocking(false)
    }
  }

  const borderColor = status
    ? status.current_state.toLowerCase() === 'unlocked'
      ? 'border-green-400 dark:border-green-600'
      : status.current_state.toLowerCase() === 'locked'
        ? 'border-red-400 dark:border-red-600'
        : 'border-amber-400 dark:border-amber-600'
    : 'border-surface-200 dark:border-surface-700'

  return (
    <div className="space-y-6">
      <div className={cn('card border-2 p-6 transition-colors', borderColor)}>
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-5 w-5 text-brand-500" />
          <h2 className="text-lg font-semibold">Bootloader Management</h2>
        </div>

        <div className="mb-4">
          <label className="label mb-1 block">Device Serial</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="Enter device serial number"
              className="input flex-1"
            />
            <button
              onClick={handleDetect}
              className="btn-secondary"
              title="Detect device from USB"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          onClick={handleCheck}
          disabled={!serial || checking}
          className="btn-primary"
        >
          {checking ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          {checking ? 'Checking...' : 'Check Bootloader Status'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
        </div>
      )}

      {result && (
        <div className={cn(
          'rounded-lg border p-4',
          result.success
            ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
            : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20',
        )}>
          <div className="flex items-center gap-2">
            {result.success
              ? <CheckCircle2 className="h-5 w-5 text-green-500" />
              : <AlertTriangle className="h-5 w-5 text-red-500" />
            }
            <span className="text-sm font-medium">{result.message}</span>
            <button onClick={() => setResult(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
          </div>
        </div>
      )}

      {status && (
        <>
          <div className="card p-6">
            <div className="mb-3 flex items-center gap-2">
              <Info className="h-5 w-5 text-brand-500" />
              <h3 className="font-semibold">Bootloader Status</h3>
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-surface-500">State:</span>{' '}
                <StatusBadge state={status.current_state} />
              </div>
              <div><span className="text-surface-500">Serial:</span> {status.serial}</div>
              <div><span className="text-surface-500">Brand:</span> {status.brand}</div>
              <div>
                <span className="text-surface-500">Device Locked:</span>{' '}
                {status.device_locked === null ? 'Unknown' : status.device_locked ? 'Yes' : 'No'}
              </div>
              <div>
                <span className="text-surface-500">Critical Locked:</span>{' '}
                {status.critical_locked === null ? 'Unknown' : status.critical_locked ? 'Yes' : 'No'}
              </div>
              <div>
                <span className="text-surface-500">OEM Unlock:</span>{' '}
                {status.oem_unlock_enabled === null ? 'Unknown' : status.oem_unlock_enabled ? 'Enabled' : 'Disabled'}
              </div>
              <div>
                <span className="text-surface-500">Unlock Allowed:</span>{' '}
                {status.unlock_allowed ? 'Yes' : 'No'}
              </div>
              <div><span className="text-surface-500">Method:</span> {status.unlock_method}</div>
            </div>
            {status.message && (
              <p className="mt-3 text-xs text-surface-500">{status.message}</p>
            )}
            <button
              onClick={handleGetInstructions}
              disabled={loadingInstructions}
              className="btn-secondary mt-4"
            >
              {loadingInstructions ? 'Loading...' : 'Show Unlock Instructions'}
            </button>
            {instructions && (
              <pre className="mt-3 rounded-lg bg-surface-100 p-4 text-xs dark:bg-surface-800">
                {instructions}
              </pre>
            )}
          </div>

          <div className="card border-red-200 p-6 dark:border-red-800">
            <div className="mb-3 flex items-center gap-2">
              <Unlock className="h-5 w-5 text-red-500" />
              <h3 className="font-semibold">Unlock Bootloader</h3>
            </div>
            <div className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-900/20 dark:text-red-400">
              <AlertTriangle className="mb-1 inline-block h-4 w-4" />
              WARNING: Unlocking will erase all user data and may void warranty.
            </div>
            {status.unlock_method.toLowerCase().includes('code') && (
              <div className="mb-4">
                <label className="label mb-1 block">Unlock Code</label>
                <input
                  type="text"
                  value={unlockCode}
                  onChange={(e) => setUnlockCode(e.target.value)}
                  placeholder="Enter unlock code from manufacturer"
                  className="input"
                />
              </div>
            )}
            <button
              onClick={handleUnlock}
              disabled={!serial || unlocking}
              className="btn-destructive"
            >
              {unlocking ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              {unlocking ? 'Unlocking...' : 'Unlock Bootloader'}
            </button>
          </div>

          <div className="card p-6">
            <div className="mb-3 flex items-center gap-2">
              <Lock className="h-5 w-5 text-amber-500" />
              <h3 className="font-semibold">Lock Bootloader</h3>
            </div>
            <div className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
              <AlertTriangle className="mb-1 inline-block h-4 w-4" />
              Locking the bootloader may prevent custom firmware from booting.
            </div>
            <button
              onClick={handleLock}
              disabled={!serial || locking}
              className="btn-secondary"
            >
              {locking ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              {locking ? 'Locking...' : 'Lock Bootloader'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
