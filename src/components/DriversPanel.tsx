import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Terminal,
  Smartphone,
  Cable,
  Package,
  Wrench,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Trash2,
  RotateCcw,
  Search,
  Monitor,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import type { DriverInfo, DriverSummary, DriverCategory, DriverFilter } from '../types/driver'
import { cn } from '../lib'
import { DriverConsole } from './DriverConsole'

const CATEGORY_ICONS: Record<DriverCategory, React.ComponentType<{ className?: string }>> = {
  Adb: Terminal,
  Fastboot: Terminal,
  Ios: Smartphone,
  Usb: Cable,
  Platform: Package,
  Other: Wrench,
}

const CATEGORY_COLORS: Record<DriverCategory, { bg: string; text: string }> = {
  Adb: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400' },
  Fastboot: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-700 dark:text-purple-400' },
  Ios: { bg: 'bg-gray-100 dark:bg-gray-900/30', text: 'text-gray-700 dark:text-gray-400' },
  Usb: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400' },
  Platform: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400' },
  Other: { bg: 'bg-slate-100 dark:bg-slate-900/30', text: 'text-slate-700 dark:text-slate-400' },
}

const STATUS_ICONS = {
  missing: { icon: XCircle, color: 'text-red-500', bg: 'bg-red-100 dark:bg-red-900/30', label: 'Missing' },
  outdated: { icon: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-100 dark:bg-amber-900/30', label: 'Update Available' },
  ok: { icon: CheckCircle2, color: 'text-green-500', bg: 'bg-green-100 dark:bg-green-900/30', label: 'OK' },
} as const

function categoryToFilter(cat: DriverCategory): DriverFilter {
  if (cat === 'Adb') return 'adb'
  if (cat === 'Fastboot') return 'fastboot'
  if (cat === 'Ios') return 'ios'
  if (cat === 'Usb') return 'usb'
  return 'other'
}

const FILTERS: { id: DriverFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'adb_fastboot', label: 'ADB & Fastboot' },
  { id: 'ios', label: 'iOS' },
  { id: 'usb', label: 'USB' },
  { id: 'other', label: 'Other' },
]

function matchFilter(driver: DriverInfo, filter: DriverFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'adb') return driver.category === 'Adb'
  if (filter === 'fastboot') return driver.category === 'Fastboot'
  if (filter === 'adb_fastboot') return driver.category === 'Adb' || driver.category === 'Fastboot'
  if (filter === 'ios') return driver.category === 'Ios'
  if (filter === 'usb') return driver.category === 'Usb'
  return driver.category === 'Platform' || driver.category === 'Other'
}

function SkeletonCard() {
  return (
    <div className="card animate-pulse p-5">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-lg bg-surface-200 dark:bg-surface-700" />
        <div className="flex-1 space-y-3">
          <div className="h-5 w-1/3 rounded bg-surface-200 dark:bg-surface-700" />
          <div className="h-3 w-2/3 rounded bg-surface-200 dark:bg-surface-700" />
          <div className="h-3 w-full rounded bg-surface-200 dark:bg-surface-700" />
          <div className="flex gap-2">
            <div className="h-8 w-20 rounded bg-surface-200 dark:bg-surface-700" />
            <div className="h-8 w-20 rounded bg-surface-200 dark:bg-surface-700" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function DriversPanel() {
  const [drivers, setDrivers] = useState<DriverInfo[]>([])
  const [summary, setSummary] = useState<DriverSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<DriverFilter>('all')
  const [search, setSearch] = useState('')
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [consoleOpen, setConsoleOpen] = useState(false)
  const [updateAllBusy, setUpdateAllBusy] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [d, s] = await Promise.all([
        invoke<DriverInfo[]>('get_drivers'),
        invoke<DriverSummary>('get_driver_summary'),
      ])
      setDrivers(d)
      setSummary(s)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load drivers')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (!matchFilter(d, filter)) return false
      if (search && !d.name.toLowerCase().includes(search.toLowerCase())) return false
      return true
    })
  }, [drivers, filter, search])

  const withBusy = (id: string, fn: () => Promise<void>) => async () => {
    setBusyIds((prev) => new Set(prev).add(id))
    setMessage(null)
    try {
      await fn()
      await loadData()
      setMessage({ type: 'success', text: 'Operation completed successfully' })
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : 'Operation failed' })
    } finally {
      setBusyIds((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleInstall = (id: string) => withBusy(id, () => invoke<string>('install_driver', { id }).then(() => {}))
  const handleRemove = (id: string) => withBusy(id, () => invoke<string>('remove_driver', { id }).then(() => {}))
  const handleUpdate = (id: string) => withBusy(id, () => invoke<string>('update_driver', { id }).then(() => {}))
  const handleUpdateAll = async () => {
    setUpdateAllBusy(true)
    setMessage(null)
    setConsoleOpen(true)
    try {
      await invoke('update_all_drivers')
      await loadData()
      setMessage({ type: 'success', text: 'All updates completed' })
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : 'Update all failed' })
    } finally {
      setUpdateAllBusy(false)
    }
  }

  const summaryCards = summary
    ? [
        { label: 'Total', value: summary.total, color: 'text-surface-600 dark:text-surface-300', bg: 'bg-surface-100 dark:bg-surface-800' },
        { label: 'Installed', value: summary.installed, color: 'text-green-600', bg: 'bg-green-50 dark:bg-green-900/20' },
        { label: 'Missing', value: summary.missing, color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-900/20' },
        { label: 'Outdated', value: summary.outdated, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-900/20' },
      ]
    : []

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card animate-pulse p-4">
              <div className="mb-2 h-3 w-16 rounded bg-surface-200 dark:bg-surface-700" />
              <div className="h-8 w-12 rounded bg-surface-200 dark:bg-surface-700" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="card border-red-200 bg-red-50/50 p-6 text-center dark:border-red-800 dark:bg-red-900/10">
          <XCircle className="mx-auto mb-3 h-10 w-10 text-red-400" />
          <h3 className="mb-1 font-semibold text-red-800 dark:text-red-200">Failed to Load Drivers</h3>
          <p className="mb-4 text-sm text-red-600 dark:text-red-400">{error}</p>
          <button onClick={loadData} className="btn-primary inline-flex items-center gap-2">
            <RotateCcw className="h-4 w-4" />
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {message && (
        <div className={cn(
          'flex items-center gap-2 rounded-lg border px-4 py-3 text-sm',
          message.type === 'success'
            ? 'border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400'
            : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400',
        )}>
          {message.type === 'success'
            ? <CheckCircle2 className="h-4 w-4 shrink-0" />
            : <AlertTriangle className="h-4 w-4 shrink-0" />
          }
          <span className="flex-1">{message.text}</span>
          <button onClick={() => setMessage(null)} className="btn-ghost p-0.5 text-xs">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className={cn('card p-4', card.bg)}>
            <p className="text-xs font-medium text-surface-500">{card.label}</p>
            <p className={cn('mt-1 text-2xl font-bold', card.color)}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1">
              {FILTERS.map((f) => {
                const isActive = filter === f.id ||
                  (f.id === 'adb_fastboot' && (filter === 'adb' || filter === 'fastboot'))
                return (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-brand-600 text-white'
                        : 'bg-surface-100 text-surface-600 hover:bg-surface-200 dark:bg-surface-800 dark:text-surface-400 dark:hover:bg-surface-700',
                    )}
                  >
                    {f.label}
                  </button>
                )
              })}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setConsoleOpen(!consoleOpen)}
            className={cn(
              'btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm',
              consoleOpen && 'bg-surface-200 dark:bg-surface-700',
            )}
            title="Toggle driver console"
          >
            <Monitor className="h-4 w-4" />
            Console
          </button>
          {summary && summary.outdated > 0 && (
            <button
              onClick={handleUpdateAll}
              disabled={updateAllBusy}
              className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm"
            >
              {updateAllBusy ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {updateAllBusy ? 'Updating...' : `Update All (${summary.outdated})`}
            </button>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search drivers..."
              className="w-full rounded-lg border border-surface-200 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-200"
            />
          </div>
          <button
            onClick={loadData}
            className="btn-secondary inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm"
            title="Re-scan drivers"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {filteredDrivers.length === 0 ? (
        <div className="card p-12 text-center">
          <Package className="mx-auto mb-4 h-12 w-12 text-surface-300" />
          <h3 className="mb-1 font-semibold text-surface-600 dark:text-surface-300">No drivers found</h3>
          <p className="text-sm text-surface-500">
            {search ? 'Try a different search term' : 'No drivers match the selected filter'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDrivers.map((driver) => {
            const Icon = CATEGORY_ICONS[driver.category] ?? Wrench
            const colors = CATEGORY_COLORS[driver.category] ?? CATEGORY_COLORS.Other
            const busy = busyIds.has(driver.id)
            const statusKey = !driver.installed ? 'missing' : driver.update_available ? 'outdated' : 'ok'
            const StatusIcon = STATUS_ICONS[statusKey].icon

            return (
              <div key={driver.id} className="card p-5 transition-colors hover:border-surface-300 dark:hover:border-surface-600">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', colors.bg)}>
                      <Icon className={cn('h-5 w-5', colors.text)} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-surface-800 dark:text-surface-200">
                          {driver.name}
                        </h3>
                        <button
                          onClick={(e) => { e.stopPropagation(); setFilter(categoryToFilter(driver.category)) }}
                          className={cn('cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors hover:opacity-80', colors.bg, colors.text)}
                        >
                          {driver.category}
                        </button>
                        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', STATUS_ICONS[statusKey].bg, STATUS_ICONS[statusKey].color)}>
                          <StatusIcon className="h-3 w-3" />
                          {statusKey === 'ok' ? `v${driver.version ?? '?'}` : statusKey === 'missing' ? 'Missing' : `v${driver.version ?? '?'}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-surface-500">{driver.description}</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-surface-400">
                        <span>Platform: {driver.platform.join(', ')}</span>
                        {driver.min_version && (
                          <span>Min version: {driver.min_version}</span>
                        )}
                        {driver.installed && driver.version && (
                          <span>Installed: {driver.version}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!driver.installed && (
                      <button
                        onClick={handleInstall(driver.id)}
                        disabled={busy}
                        className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
                      >
                        {busy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        {busy ? 'Installing...' : 'Install'}
                      </button>
                    )}
                    {driver.installed && driver.update_available && (
                      <button
                        onClick={handleUpdate(driver.id)}
                        disabled={busy}
                        className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
                      >
                        {busy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        {busy ? 'Updating...' : 'Update'}
                      </button>
                    )}
                    {driver.installed && (
                      <button
                        onClick={handleRemove(driver.id)}
                        disabled={busy}
                        className="btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                      >
                        {busy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        {busy ? 'Removing...' : 'Remove'}
                      </button>
                    )}
                    {driver.install_method === 'ManualDownload' && driver.website && (
                      <a
                        href={driver.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-brand-600 hover:text-brand-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <DriverConsole open={consoleOpen} onClose={() => setConsoleOpen(false)} />
    </div>
  )
}
