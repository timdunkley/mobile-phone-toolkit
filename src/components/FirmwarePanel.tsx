import { useState, useEffect } from 'react'
import {
  Smartphone,
  RefreshCw,
  Download,
  Upload,
  Info,
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  FileText,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { FirmwareInfo, FirmwareSource } from '../types/advanced'
import type { UnlockResult } from '../types'
import { cn } from '../lib'

const FLASH_METHODS = ['fastboot', 'odin', 'sideload', 'edl', 'brom'] as const

export function FirmwarePanel() {
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [firmwareInfo, setFirmwareInfo] = useState<FirmwareInfo | null>(null)
  const [sources, setSources] = useState<FirmwareSource[]>([])
  const [checking, setChecking] = useState(false)
  const [loadingSources, setLoadingSources] = useState(false)
  const [flashMethod, setFlashMethod] = useState<string>('fastboot')
  const [filePath, setFilePath] = useState('')
  const [wipeData, setWipeData] = useState(true)
  const [flashing, setFlashing] = useState(false)
  const [flashResult, setFlashResult] = useState<UnlockResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    invoke<{ adb?: { brand?: string; model?: string } }>('detect_device')
      .then((result) => {
        if (result.adb?.brand) setBrand(result.adb.brand)
        if (result.adb?.model) setModel(result.adb.model)
      })
      .catch(() => {})
  }, [])

  const handleDetect = async () => {
    try {
      const result = await invoke<{ adb?: { brand?: string; model?: string } }>('detect_device')
      if (result.adb?.brand) setBrand(result.adb.brand)
      if (result.adb?.model) setModel(result.adb.model)
    } catch {
      // silently fail
    }
  }

  const handleCheckUpdates = async () => {
    if (!brand || !model) return
    setChecking(true)
    setError(null)
    setFlashResult(null)
    try {
      const info = await invoke<FirmwareInfo>('check_firmware_updates', { brand, model })
      setFirmwareInfo(info)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to check firmware')
    } finally {
      setChecking(false)
    }
  }

  const handleLoadSources = async () => {
    if (!brand) return
    setLoadingSources(true)
    setError(null)
    try {
      const srcs = await invoke<FirmwareSource[]>('get_firmware_sources', { brand, model })
      setSources(srcs)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load firmware sources')
    } finally {
      setLoadingSources(false)
    }
  }

  const handleFlash = async () => {
    if (!filePath) return
    setFlashing(true)
    setError(null)
    setFlashResult(null)
    try {
      const result = await invoke<UnlockResult>('flash_firmware', {
        method: flashMethod,
        filePath,
        wipeData,
        brand,
        model,
      })
      setFlashResult(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Flash failed')
    } finally {
      setFlashing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-brand-500" />
          <h2 className="text-lg font-semibold">Firmware Management</h2>
        </div>

        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label mb-1 block">Brand</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. samsung"
              className="input"
            />
          </div>
          <div>
            <label className="label mb-1 block">Model</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. SM-G960F"
              className="input"
            />
          </div>
        </div>

        <div className="mb-4 flex items-center gap-2">
          <button
            onClick={handleDetect}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Detect device from USB"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Detect
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleCheckUpdates}
            disabled={!brand || !model || checking}
            className="btn-primary"
          >
            {checking ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {checking ? 'Checking...' : 'Check for Updates'}
          </button>
          <button
            onClick={handleLoadSources}
            disabled={!brand || loadingSources}
            className="btn-secondary"
          >
            {loadingSources ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {loadingSources ? 'Loading...' : 'Firmware Sources'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
        </div>
      )}

      {firmwareInfo && (
        <div className="card p-6">
          <div className="mb-3 flex items-center gap-2">
            <Info className="h-5 w-5 text-brand-500" />
            <h3 className="font-semibold">Current Firmware Info</h3>
            {firmwareInfo.update_available && (
              <span className="badge-warning ml-auto">Update Available</span>
            )}
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div><span className="text-surface-500">Brand:</span> {firmwareInfo.brand}</div>
            <div><span className="text-surface-500">Model:</span> {firmwareInfo.model}</div>
            <div><span className="text-surface-500">Current Version:</span> {firmwareInfo.current_version ?? 'Unknown'}</div>
            <div><span className="text-surface-500">Latest Version:</span> {firmwareInfo.latest_version ?? 'Unknown'}</div>
            <div><span className="text-surface-500">Build Number:</span> {firmwareInfo.build_number ?? 'Unknown'}</div>
            <div><span className="text-surface-500">Security Patch:</span> {firmwareInfo.security_patch ?? 'Unknown'}</div>
            <div><span className="text-surface-500">Firmware Type:</span> {firmwareInfo.firmware_type}</div>
            {firmwareInfo.download_url && (
              <div className="sm:col-span-2">
                <span className="text-surface-500">Download:</span>{' '}
                <a href={firmwareInfo.download_url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline dark:text-brand-400">
                  {firmwareInfo.download_url}
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {sources.length > 0 && (
        <div className="card p-6">
          <div className="mb-3 flex items-center gap-2">
            <FileText className="h-5 w-5 text-brand-500" />
            <h3 className="font-semibold">Firmware Sources</h3>
            <span className="badge-info ml-auto">{sources.length} source{sources.length !== 1 ? 's' : ''}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {sources.map((src) => (
              <div key={src.name} className="rounded-lg border p-4 dark:border-surface-700">
                <h4 className="mb-1 text-sm font-semibold">{src.name}</h4>
                <p className="mb-2 text-xs text-surface-500">{src.description}</p>
                <div className="flex items-center gap-2 text-xs text-surface-400">
                  <span>Method: {src.method}</span>
                  <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline dark:text-brand-400">
                    Visit
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Upload className="h-5 w-5 text-brand-500" />
          <h3 className="font-semibold">Flash Firmware</h3>
        </div>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label mb-1 block">Flash Method</label>
            <select
              value={flashMethod}
              onChange={(e) => setFlashMethod(e.target.value)}
              className="input"
            >
              {FLASH_METHODS.map((m) => (
                <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label mb-1 block">Firmware File Path</label>
            <input
              type="text"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              placeholder="/path/to/firmware.tar"
              className="input"
            />
          </div>
        </div>
        <div className="mb-4 flex items-center gap-2">
          <input
            type="checkbox"
            id="wipe-data"
            checked={wipeData}
            onChange={(e) => setWipeData(e.target.checked)}
            className="h-4 w-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
          />
          <label htmlFor="wipe-data" className="text-sm text-surface-600 dark:text-surface-400">
            Wipe user data (factory reset)
          </label>
        </div>
        <button
          onClick={handleFlash}
          disabled={!filePath || flashing}
          className={cn('btn', 'bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800')}
        >
          {flashing ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <HardDrive className="h-4 w-4" />
          )}
          {flashing ? 'Flashing...' : 'Flash Firmware'}
        </button>

        {flashResult && (
          <div className={cn(
            'mt-4 rounded-lg border p-4',
            flashResult.success
              ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
              : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20',
          )}>
            <div className="flex items-center gap-2">
              {flashResult.success
                ? <CheckCircle2 className="h-5 w-5 text-green-500" />
                : <AlertTriangle className="h-5 w-5 text-red-500" />
              }
              <span className="text-sm font-medium">{flashResult.message}</span>
              <button onClick={() => setFlashResult(null)} className="btn-ghost ml-auto p-0.5 text-xs">Dismiss</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
