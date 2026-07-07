import { useState } from 'react'
import {
  Smartphone,
  Unlock,
  ShieldOff,
  Download,
  Info,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { UnlockResult } from '../types'
import { cn } from '../lib'

interface CatDevice {
  model: string
  chipset: string
  androidVersion: string
  unlockMethods: string[]
}

const CAT_DEVICES: CatDevice[] = [
  { model: 'CAT S75', chipset: 'MediaTek Dimensity 930', androidVersion: '13', unlockMethods: ['FRP Bypass', 'Bootloader Unlock'] },
  { model: 'CAT S62 Pro', chipset: 'Qualcomm Snapdragon 660', androidVersion: '10', unlockMethods: ['FRP Bypass', 'Bootloader Unlock'] },
  { model: 'CAT S52', chipset: 'MediaTek Helio P35', androidVersion: '9', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S42', chipset: 'MediaTek Helio A20', androidVersion: '10', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S42 H+', chipset: 'MediaTek Helio A20', androidVersion: '10', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S31', chipset: 'Qualcomm Snapdragon 210', androidVersion: '7.0', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S41', chipset: 'MediaTek Helio P20', androidVersion: '7.0', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S61', chipset: 'Qualcomm Snapdragon 660', androidVersion: '8.0', unlockMethods: ['FRP Bypass', 'Bootloader Unlock'] },
  { model: 'CAT B35', chipset: 'MediaTek MT6739', androidVersion: '8.1', unlockMethods: ['FRP Bypass'] },
  { model: 'CAT S22 Flip', chipset: 'Qualcomm Snapdragon 215', androidVersion: '11', unlockMethods: ['FRP Bypass'] },
]

export function CatDevices() {
  const [result, setResult] = useState<UnlockResult | null>(null)
  const [executing, setExecuting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [methodFilter, setMethodFilter] = useState<string | null>(null)

  const handleTool = async (tool: string, brand: string) => {
    setExecuting(tool)
    setError(null)
    setResult(null)
    try {
      let res: UnlockResult
      if (tool === 'frp') {
        res = await invoke<UnlockResult>('frp_bypass_device', { brand, methodName: 'frp_bypass' })
      } else if (tool === 'unlock') {
        res = await invoke<UnlockResult>('unlock_bootloader', { serial: '', unlockCode: null, brand })
      } else {
        res = await invoke<UnlockResult>('check_firmware_updates', { brand: 'caterpillar', model: '' })
      }
      setResult(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operation failed')
    } finally {
      setExecuting(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-yellow-500">
            <Smartphone className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">CATERPILLAR Rugged Devices</h2>
            <p className="text-sm text-surface-500">Enterprise-grade rugged smartphones &amp; feature phones</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          <Info className="h-4 w-4 shrink-0" />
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
            <Smartphone className="h-5 w-5" />
            <span className="text-sm font-medium">{result.message}</span>
            <button onClick={() => setResult(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
          </div>
        </div>
      )}

      {methodFilter && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-surface-500">Filtered by:</span>
          <span className="rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-medium text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
            {methodFilter}
          </span>
          <button
            onClick={() => setMethodFilter(null)}
            className="btn-ghost p-0.5 text-xs text-surface-400 hover:text-surface-600"
          >
            Clear filter
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CAT_DEVICES.filter((d) => !methodFilter || d.unlockMethods.includes(methodFilter)).map((device) => (
          <div key={device.model} className="card p-5 transition-colors hover:border-yellow-400 dark:hover:border-yellow-600">
            <h3 className="mb-3 text-sm font-bold text-surface-800 dark:text-surface-200">{device.model}</h3>
            <div className="mb-1 text-xs text-surface-500">Chipset: {device.chipset}</div>
            <div className="mb-3 text-xs text-surface-500">Android: {device.androidVersion}</div>
            <div className="flex flex-wrap gap-1">
              {device.unlockMethods.map((m) => (
                <button
                  key={m}
                  onClick={() => setMethodFilter(methodFilter === m ? null : m)}
                  className={cn(
                    'cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                    methodFilter === m
                      ? 'bg-yellow-200 text-yellow-800 dark:bg-yellow-700/40 dark:text-yellow-300 ring-1 ring-yellow-500'
                      : 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:hover:bg-yellow-800/40',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Download className="h-5 w-5 text-brand-500" />
          <h3 className="font-semibold">CAT-Specific Tools</h3>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleTool('frp', 'caterpillar')}
            disabled={executing !== null}
            className="btn-destructive"
          >
            {executing === 'frp' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <ShieldOff className="h-4 w-4" />
            )}
            {executing === 'frp' ? 'Running...' : 'FRP Bypass (CAT)'}
          </button>
          <button
            onClick={() => handleTool('unlock', 'caterpillar')}
            disabled={executing !== null}
            className="btn-secondary"
          >
            {executing === 'unlock' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            {executing === 'unlock' ? 'Running...' : 'Unlock Bootloader (CAT)'}
          </button>
          <button
            onClick={() => handleTool('firmware', 'caterpillar')}
            disabled={executing !== null}
            className="btn-secondary"
          >
            {executing === 'firmware' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {executing === 'firmware' ? 'Checking...' : 'Check Firmware'}
          </button>
        </div>
      </div>
    </div>
  )
}
