import { useState, useEffect } from 'react'
import {
  ShieldOff,
  Fingerprint,
  AlertTriangle,
  CheckCircle2,
  Download,
  Smartphone,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { FrpMethod } from '../types/advanced'
import type { UnlockResult } from '../types'
import { cn } from '../lib'

export function FrpPanel() {
  const [brand, setBrand] = useState('')
  const [methods, setMethods] = useState<FrpMethod[]>([])
  const [result, setResult] = useState<UnlockResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [executing, setExecuting] = useState<string | null>(null)
  const [consentGiven, setConsentGiven] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    invoke<{ adb?: { brand?: string } }>('detect_device')
      .then((result) => {
        if (result.adb?.brand) {
          setBrand(result.adb.brand)
        }
      })
      .catch(() => {})
  }, [])

  const handleLoadMethods = async () => {
    if (!brand) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const m = await invoke<FrpMethod[]>('get_frp_methods', { brand: brand.toLowerCase() })
      setMethods(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load FRP methods')
    } finally {
      setLoading(false)
    }
  }

  const handleBrandTagClick = async (b: string) => {
    setBrand(b)
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const m = await invoke<FrpMethod[]>('get_frp_methods', { brand: b.toLowerCase() })
      setMethods(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load FRP methods')
    } finally {
      setLoading(false)
    }
  }

  const handleBypass = async (methodName: string) => {
    if (!consentGiven) return
    setExecuting(methodName)
    setError(null)
    setResult(null)
    try {
      const res = await invoke<UnlockResult>('frp_bypass_device', {
        brand: brand.toLowerCase(),
        methodName,
      })
      setResult(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'FRP bypass failed')
    } finally {
      setExecuting(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="card border-red-200 p-6 dark:border-red-800">
        <div className="mb-4 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-red-500" />
          <h2 className="text-lg font-semibold">FRP Bypass</h2>
        </div>
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-900/20 dark:text-red-400">
          <ShieldOff className="mb-1 inline-block h-4 w-4" />
          This will bypass Google Factory Reset Protection. Ensure you have ownership of the device.
        </div>

        <div className="mb-4">
          <label className="label mb-1 block">Device Brand</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. samsung, xiaomi, motorola"
              className="input flex-1"
            />
            <button
              onClick={async () => {
                try {
                  const result = await invoke<{ adb?: { brand?: string } }>('detect_device')
                  if (result.adb?.brand) setBrand(result.adb.brand)
                } catch {}
              }}
              className="btn-secondary px-3"
              title="Detect device brand"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          onClick={handleLoadMethods}
          disabled={!brand || loading}
          className="btn-primary"
        >
          {loading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {loading ? 'Loading...' : 'Find FRP Methods'}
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

      {methods.length > 0 && (
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-2">
            <Fingerprint className="h-5 w-5 text-brand-500" />
            <h3 className="font-semibold">Available Methods</h3>
            <span className="badge-info ml-auto">{methods.length} method{methods.length !== 1 ? 's' : ''}</span>
          </div>

          <div className="mb-4 flex items-center gap-2">
            <input
              type="checkbox"
              id="frp-consent"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="h-4 w-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
            />
            <label htmlFor="frp-consent" className="text-sm text-surface-600 dark:text-surface-400">
              I confirm I own this device and have legal right to bypass FRP
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {methods.map((method) => (
              <div key={method.name} className="rounded-lg border p-4 dark:border-surface-700">
                <h4 className="mb-1 text-sm font-semibold">{method.name}</h4>
                <p className="mb-3 text-xs text-surface-500">{method.description}</p>
                <div className="mb-2 flex flex-wrap gap-1">
                  {method.compatible_brands.map((b) => (
                    <button
                      key={b}
                      onClick={() => handleBrandTagClick(b)}
                      className="cursor-pointer rounded bg-surface-100 px-2 py-0.5 text-[11px] text-surface-600 transition-colors hover:bg-brand-100 hover:text-brand-700 dark:bg-surface-800 dark:text-surface-400 dark:hover:bg-brand-900/30 dark:hover:text-brand-400"
                    >
                      {b}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => handleBypass(method.name)}
                  disabled={!consentGiven || executing !== null}
                  className={cn(
                    'btn w-full',
                    'bg-red-600 text-white hover:bg-red-700 active:bg-red-800',
                    (!consentGiven || executing !== null) && 'opacity-50 pointer-events-none',
                  )}
                >
                  {executing === method.name ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <ShieldOff className="h-4 w-4" />
                  )}
                  {executing === method.name ? 'Executing...' : 'Execute Bypass'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
