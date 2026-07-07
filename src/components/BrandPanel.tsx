import { useState, useEffect } from 'react'
import {
  Smartphone,
  Cpu,
  HardDrive,
  ShieldOff,
  Unlock,
  RefreshCw,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { UnlockResult } from '../types'
import { cn } from '../lib'
import { BrandLogo } from './BrandLogo'

interface BrandDevice {
  model: string
  codename: string
  chipset: string
  android_versions: string[]
  unlock_methods: string[]
  data_loss: boolean
}

interface BrandPanelProps {
  brand: string
}

export function BrandPanel({ brand }: BrandPanelProps) {
  const [devices, setDevices] = useState<BrandDevice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<UnlockResult | null>(null)
  const [executing, setExecuting] = useState<string | null>(null)
  const [toolError, setToolError] = useState<string | null>(null)
  const [versionFilter, setVersionFilter] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    setDevices([])
    setResult(null)
    setToolError(null)
    invoke<BrandDevice[]>('get_devices_by_brand', { brand: brand.toLowerCase() })
      .then((data) => {
        setDevices(data)
        setLoading(false)
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Failed to load devices')
        setLoading(false)
      })
  }, [brand])

  const handleTool = async (tool: string) => {
    setExecuting(tool)
    setToolError(null)
    setResult(null)
    try {
      const lower = brand.toLowerCase()
      let res: UnlockResult
      if (tool === 'frp') {
        res = await invoke<UnlockResult>('frp_bypass_device', { brand: lower, methodName: 'frp_bypass' })
      } else if (tool === 'unlock') {
        res = await invoke<UnlockResult>('unlock_bootloader', { serial: '', unlockCode: null, brand: lower })
      } else {
        res = await invoke<UnlockResult>('get_current_firmware', { brand: lower })
      }
      setResult(res)
    } catch (e) {
      setToolError(e instanceof Error ? e.message : 'Operation failed')
    } finally {
      setExecuting(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
        <span>{error}</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <BrandLogo brand={brand} size={28} />
          {brand}
        </h2>
      </div>

      {toolError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          <span>{toolError}</span>
          <button onClick={() => setToolError(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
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
            <Smartphone className="h-5 w-5" />
            <span className="text-sm font-medium">{result.message}</span>
            <button onClick={() => setResult(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
          </div>
        </div>
      )}

      {versionFilter && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-surface-500">Filtered by Android:</span>
          <span className="badge-info">{versionFilter}</span>
          <button
            onClick={() => setVersionFilter(null)}
            className="btn-ghost p-0.5 text-xs text-surface-400 hover:text-surface-600"
          >
            Clear filter
          </button>
        </div>
      )}

      {devices.length === 0 ? (
        <div className="card p-12 text-center">
          <Smartphone className="mx-auto mb-4 h-12 w-12 text-surface-300" />
          <p className="text-sm text-surface-500">No devices found for {brand}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.filter((d) => !versionFilter || d.android_versions?.includes(versionFilter)).map((device) => (
            <div key={device.model} className="card p-5 transition-colors hover:border-brand-400 dark:hover:border-brand-600">
              <h3 className="mb-1 text-sm font-bold text-surface-800 dark:text-surface-200">{device.model}</h3>
              {device.codename && (
                <p className="mb-2 text-xs text-surface-500">{device.codename}</p>
              )}
              <div className="mb-2 flex items-center gap-1.5 text-xs text-surface-500">
                <Cpu className="h-3.5 w-3.5" />
                <span>{device.chipset}</span>
              </div>
              <div className="mb-3 flex flex-wrap gap-1">
                {device.android_versions?.map((v) => (
                  <button
                    key={v}
                    onClick={() => setVersionFilter(versionFilter === v ? null : v)}
                    className={cn(
                      'cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                      versionFilter === v
                        ? 'bg-brand-200 text-brand-800 ring-1 ring-brand-500 dark:bg-brand-700/40 dark:text-brand-300'
                        : 'bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-800/40',
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-surface-500">
                  {device.unlock_methods.length} method{device.unlock_methods.length !== 1 ? 's' : ''}
                </span>
                {device.data_loss && (
                  <span className="flex items-center gap-1 text-red-500">
                    <HardDrive className="h-3 w-3" />
                    Data loss
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card p-6">
        <h3 className="mb-4 font-semibold">Quick Actions</h3>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleTool('frp')}
            disabled={executing !== null}
            className="btn-destructive"
          >
            {executing === 'frp' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <ShieldOff className="h-4 w-4" />
            )}
            {executing === 'frp' ? 'Running...' : 'FRP Bypass'}
          </button>
          <button
            onClick={() => handleTool('unlock')}
            disabled={executing !== null}
            className="btn-secondary"
          >
            {executing === 'unlock' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            {executing === 'unlock' ? 'Running...' : 'Unlock Bootloader'}
          </button>
          <button
            onClick={() => handleTool('firmware')}
            disabled={executing !== null}
            className="btn-secondary"
          >
            {executing === 'firmware' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {executing === 'firmware' ? 'Checking...' : 'Check Firmware'}
          </button>
        </div>
      </div>
    </div>
  )
}
