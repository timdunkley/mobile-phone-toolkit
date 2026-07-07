import { useState, useCallback, useEffect } from 'react'
import { Cloud, CloudOff, Shield, ShieldOff, AlertTriangle, CheckCircle2, Loader2, Smartphone, Globe, Server, Upload, Archive, Monitor, Play, XCircle, RefreshCw, ChevronDown, ChevronUp, Terminal } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { cn } from '../lib'
import type { IcloudAccountInfo, IcloudBypassResult, IcloudBypassMethod, IcloudStatus } from '../types/icloud'
import { BYPASS_METHOD_LABELS, BYPASS_METHOD_DESCRIPTIONS, BYPASS_METHOD_WARNINGS } from '../types/icloud'

const METHOD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  jailbreak: Terminal,
  dns_bypass: Globe,
  server_api: Server,
  impactor: Upload,
  backup_extract: Archive,
  configurator: Monitor,
}

function StatusBadge({ status }: { status: IcloudStatus }) {
  const config = {
    locked: { icon: ShieldOff, text: 'Locked', class: 'badge-error' },
    unlocked: { icon: Shield, text: 'Unlocked', class: 'badge-success' },
    bypassed: { icon: CloudOff, text: 'Bypassed', class: 'badge-warning' },
    unknown: { icon: Cloud, text: 'Unknown', class: 'badge-info' },
  }[status] ?? { icon: Cloud, text: 'Unknown', class: 'badge-info' }
  const Icon = config.icon

  return (
    <span className={cn('inline-flex items-center gap-1.5', config.class)}>
      <Icon className="h-3.5 w-3.5" />
      {config.text}
    </span>
  )
}

function IcloudLockedWarning() {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500" />
        <div>
          <h3 className="font-semibold text-red-800 dark:text-red-300">Activation Locked Device</h3>
          <p className="mt-1 text-sm text-red-600 dark:text-red-400">
            This device is iCloud activation locked. Attempting to bypass activation lock may be illegal
            if you do not own the device. You must have the original proof of purchase or explicit
            written permission from the owner. Unauthorized use may violate the CFAA and local laws.
          </p>
        </div>
      </div>
    </div>
  )
}

function BypassMethodCard({
  method,
  onExecute,
  disabled,
}: {
  method: IcloudBypassMethod
  onExecute: (method: IcloudBypassMethod) => void
  disabled: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const Icon = METHOD_ICONS[method] ?? Play

  return (
    <div className="card overflow-hidden border">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between p-4 text-left"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-100 dark:bg-brand-900/30">
            <Icon className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          </div>
          <div>
            <h3 className="font-medium">{BYPASS_METHOD_LABELS[method]}</h3>
            <p className="text-xs text-surface-500">{BYPASS_METHOD_DESCRIPTIONS[method].slice(0, 80)}...</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="h-4 w-4 text-surface-400" /> : <ChevronDown className="h-4 w-4 text-surface-400" />}
      </button>

      {expanded && (
        <div className="border-t px-4 pb-4">
          <p className="mb-3 mt-3 text-sm text-surface-600 dark:text-surface-400">
            {BYPASS_METHOD_DESCRIPTIONS[method]}
          </p>

          <div className="mb-4 space-y-1">
            <p className="text-xs font-medium text-surface-500">Warnings:</p>
            {BYPASS_METHOD_WARNINGS[method].map((w, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>

          <button
            onClick={() => onExecute(method)}
            disabled={disabled}
            className="btn-primary flex items-center gap-2"
          >
            <Play className="h-4 w-4" />
            Execute {BYPASS_METHOD_LABELS[method]}
          </button>
        </div>
      )}
    </div>
  )
}

function ResultDisplay({ result }: { result: IcloudBypassResult }) {
  return (
    <div className={cn(
      'card overflow-hidden border p-4',
      result.success ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800',
    )}>
      <div className="mb-3 flex items-center gap-2">
        <div className={cn(
          'flex h-8 w-8 items-center justify-center rounded-full',
          result.success ? 'bg-green-100 dark:bg-green-900/30' : 'bg-red-100 dark:bg-red-900/30',
        )}>
          {result.success
            ? <CheckCircle2 className="h-4 w-4 text-green-600" />
            : <XCircle className="h-4 w-4 text-red-600" />
          }
        </div>
        <div>
          <h3 className="font-semibold">{result.success ? 'Bypass Successful' : 'Bypass Failed'}</h3>
          <p className="text-xs text-surface-500">{result.message}</p>
        </div>
      </div>

      {result.warnings.length > 0 && (
        <div className="mb-3 space-y-1">
          <p className="text-xs font-medium text-surface-500">Process Log:</p>
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-surface-600 dark:text-surface-400">
              <span className="mt-0.5 h-1 w-1 flex-shrink-0 rounded-full bg-surface-400" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {result.details && (
        <pre className="scrollbar-thin overflow-auto rounded-lg bg-surface-100 p-3 font-mono text-xs dark:bg-surface-800">
          {JSON.stringify(result.details, null, 2)}
        </pre>
      )}

      {result.new_status && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="text-surface-500">Status:</span>
          <StatusBadge status={result.new_status} />
        </div>
      )}
    </div>
  )
}

export function IcloudPanel() {
  const [deviceUdid, setDeviceUdid] = useState('')
  const [icloudInfo, setIcloudInfo] = useState<IcloudAccountInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [executing, setExecuting] = useState<string | null>(null)
  const [result, setResult] = useState<IcloudBypassResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [concurrentMode, setConcurrentMode] = useState(false)
  const [selectedMethods, setSelectedMethods] = useState<Set<IcloudBypassMethod>>(new Set())
  const [concurrentResults, setConcurrentResults] = useState<IcloudBypassResult[]>([])

  useEffect(() => {
    invoke<{ ios?: { udid: string } }>('detect_device')
      .then(result => {
        if (result.ios?.udid) {
          setDeviceUdid(result.ios.udid)
        }
      })
      .catch(() => {})
  }, [])

  const handleDetectDevice = useCallback(async () => {
    try {
      const result = await invoke<{ ios?: { udid: string } }>('detect_device')
      if (result.ios?.udid) {
        setDeviceUdid(result.ios.udid)
      }
    } catch {
      // silently ignore
    }
  }, [])

  const handleCheckStatus = useCallback(async () => {
    if (!deviceUdid.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)
    setConcurrentResults([])
    try {
      const info = await invoke<IcloudAccountInfo>('get_icloud_status', { udid: deviceUdid.trim() })
      setIcloudInfo(info)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [deviceUdid])

  const handleExecuteBypass = useCallback(async (method: IcloudBypassMethod) => {
    setExecuting(method)
    setError(null)
    setResult(null)
    try {
      const res = await invoke<IcloudBypassResult>('execute_icloud_bypass', {
        method,
        udid: deviceUdid.trim(),
        options: null as Record<string, string> | null,
      })
      setResult(res)
      if (res.success && icloudInfo) {
        setIcloudInfo({ ...icloudInfo, icloud_status: res.new_status ?? icloudInfo.icloud_status })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setExecuting(null)
    }
  }, [deviceUdid, icloudInfo])

  const handleRunConcurrent = useCallback(async () => {
    if (selectedMethods.size === 0) return
    setExecuting('__concurrent__')
    setError(null)
    setConcurrentResults([])
    try {
      const methodList = Array.from(selectedMethods)
      const results = await invoke<IcloudBypassResult[]>('run_concurrent_icloud_bypass', {
        udid: deviceUdid.trim(),
        methods: methodList,
        maxConcurrent: selectedMethods.size,
      })
      setConcurrentResults(results)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setExecuting(null)
    }
  }, [deviceUdid, selectedMethods])

  const toggleMethod = (method: IcloudBypassMethod) => {
    setSelectedMethods(prev => {
      const next = new Set(prev)
      if (next.has(method)) next.delete(method)
      else next.add(method)
      return next
    })
  }

  const allMethods: IcloudBypassMethod[] = ['jailbreak', 'dns_bypass', 'server_api', 'impactor', 'backup_extract', 'configurator']

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Cloud className="h-5 w-5 text-brand-500" />
          <h2 className="text-lg font-semibold">iCloud Bypass Agent</h2>
        </div>
        <p className="mb-4 text-sm text-surface-500">
          Manage activation-locked iOS devices. Check iCloud status, execute bypass methods,
          or run multiple strategies concurrently with the agent system.
        </p>

        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="label mb-1">Device UDID</label>
            <input
              className="input"
              placeholder="e.g. 00008020-xxxxxxxxxxxxxxxx"
              value={deviceUdid}
              onChange={(e) => setDeviceUdid(e.target.value)}
              disabled={loading || executing !== null}
            />
          </div>
          <button
            onClick={handleDetectDevice}
            disabled={loading || executing !== null}
            className="btn-ghost flex items-center gap-2"
            title="Detect device from USB"
          >
            <Smartphone className="h-4 w-4" />
            Detect
          </button>
          <button
            onClick={handleCheckStatus}
            disabled={!deviceUdid.trim() || loading || executing !== null}
            className="btn-primary flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Check Status
          </button>
        </div>
      </div>

      {error && (
        <div className="card border border-red-200 p-4 dark:border-red-800">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" />
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          </div>
        </div>
      )}

      {icloudInfo && (
        <>
          <div className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">Device Information</h3>
              <StatusBadge status={icloudInfo.icloud_status} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <InfoItem label="UDID" value={icloudInfo.device_udid} />
              <InfoItem label="Device Name" value={icloudInfo.device_name ?? 'Unknown'} />
              <InfoItem label="Model" value={icloudInfo.device_model ?? 'Unknown'} />
              <InfoItem label="iOS Version" value={icloudInfo.ios_version ?? 'Unknown'} />
              {icloudInfo.jailbreak_possible && (
                <InfoItem label="Jailbreak Tool" value={icloudInfo.jailbreak_tool ?? 'Unknown'} />
              )}
            </div>

            {icloudInfo.activation_locked && <IcloudLockedWarning />}
          </div>

          <div className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">Bypass Methods</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConcurrentMode(!concurrentMode)}
                  className={cn(
                    'btn-ghost flex items-center gap-1.5 text-xs',
                    concurrentMode && 'text-brand-600 dark:text-brand-400',
                  )}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Concurrent Mode
                </button>
              </div>
            </div>

            {concurrentMode && (
              <div className="mb-4 rounded-lg border border-brand-200 bg-brand-50 p-3 dark:border-brand-800 dark:bg-brand-900/20">
                <p className="mb-2 text-sm font-medium text-brand-800 dark:text-brand-300">
                  Concurrent Bypass Mode
                </p>
                <p className="mb-3 text-xs text-brand-600 dark:text-brand-400">
                  Select multiple methods to run simultaneously. The agent will execute all selected
                  strategies in parallel and return combined results.
                </p>
                <div className="flex flex-wrap gap-2">
                  {allMethods
                    .filter(m => icloudInfo.bypass_methods.includes(m))
                    .map(method => (
                      <button
                        key={method}
                        onClick={() => toggleMethod(method)}
                        className={cn(
                          'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                          selectedMethods.has(method)
                            ? 'border-brand-500 bg-brand-100 text-brand-700 dark:border-brand-400 dark:bg-brand-900/30 dark:text-brand-300'
                            : 'border-surface-200 text-surface-600 hover:border-surface-300 dark:border-surface-700 dark:text-surface-400',
                        )}
                      >
                        {BYPASS_METHOD_LABELS[method]}
                      </button>
                    ))}
                </div>
                {selectedMethods.size > 0 && (
                  <button
                    onClick={handleRunConcurrent}
                    disabled={executing !== null}
                    className="btn-primary mt-3 flex items-center gap-2 text-sm"
                  >
                    {executing === '__concurrent__' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    Run {selectedMethods.size} Methods Concurrently
                  </button>
                )}
              </div>
            )}

            <div className="grid gap-4">
              {allMethods
                .filter(m => concurrentMode || icloudInfo.bypass_methods.includes(m))
                .map(method => (
                  <BypassMethodCard
                    key={method}
                    method={method}
                    onExecute={handleExecuteBypass}
                    disabled={executing !== null}
                  />
                ))}
            </div>
          </div>
        </>
      )}

      {executing && executing !== '__concurrent__' && (
        <div className="card flex items-center gap-3 p-4">
          <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
          <span className="text-sm text-surface-600 dark:text-surface-400">
            Executing {BYPASS_METHOD_LABELS[executing as IcloudBypassMethod] ?? executing}...
          </span>
        </div>
      )}

      {concurrentResults.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold">Concurrent Results</h3>
          {concurrentResults.map((r, i) => (
            <ResultDisplay key={i} result={r} />
          ))}
        </div>
      )}

      {result && !concurrentResults.length && <ResultDisplay result={result} />}

      {!icloudInfo && !loading && !error && (
        <div className="card p-12 text-center">
          <Cloud className="mx-auto mb-4 h-12 w-12 text-surface-300" />
          <h2 className="mb-2 text-lg font-semibold">No Device Checked</h2>
          <p className="text-sm text-surface-500">
            Enter a device UDID above and click "Check Status" to begin.
            Connect the device via USB and use <code className="rounded bg-surface-100 px-1 dark:bg-surface-800">idevice_id -l</code> to find the UDID.
          </p>
        </div>
      )}
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-50 p-3 dark:bg-surface-800/50">
      <p className="mb-0.5 text-xs font-medium text-surface-500">{label}</p>
      <p className="font-mono text-sm">{value}</p>
    </div>
  )
}
