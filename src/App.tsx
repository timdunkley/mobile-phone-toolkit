import { useState, useEffect, lazy, Suspense, Component, type ReactNode } from 'react'
import {
  Smartphone,
  Settings2,
  LayoutDashboard,
  Sun,
  Moon,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Terminal,
  Shield,
  ShieldOff,
  Grid,
  Cloud,
} from 'lucide-react'
import {
  DeviceCard,
  MethodCard,
  ConsentDialog,
  ToolStatus,
  ScanButton,
} from './components'
import { useUnlockWorkflow, useSettings } from './hooks'
import { cn } from './lib'

const APP_NAME = 'Mobile Phone Toolkit'
const APP_VERSION = '0.1.0'
const APP_DESCRIPTION = 'Open source device unlock & recovery'

const SettingsPanel = lazy(() => import('./components/SettingsPanel').then(m => ({ default: m.SettingsPanel })))
const DriversPanel = lazy(() => import('./components/DriversPanel').then(m => ({ default: m.DriversPanel })))
const FirmwarePanel = lazy(() => import('./components/FirmwarePanel').then(m => ({ default: m.FirmwarePanel })))
const BootloaderPanel = lazy(() => import('./components/BootloaderPanel').then(m => ({ default: m.BootloaderPanel })))
const FrpPanel = lazy(() => import('./components/FrpPanel').then(m => ({ default: m.FrpPanel })))
const BrandsPage = lazy(() => import('./components/BrandsPage').then(m => ({ default: m.BrandsPage })))
const IcloudPanel = lazy(() => import('./components/IcloudPanel').then(m => ({ default: m.IcloudPanel })))

type Tab = 'dashboard' | 'settings' | 'drivers' | 'firmware' | 'bootloader' | 'frp' | 'icloud' | 'brands'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (this.state.error) {
      return (
        <div className="card mx-auto max-w-md p-8 text-center">
          <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-red-400" />
          <h2 className="mb-2 text-lg font-semibold">Something went wrong</h2>
          <p className="mb-4 text-sm text-surface-500">{this.state.error.message ?? 'An unexpected error occurred'}</p>
          <button onClick={() => this.setState({ error: null })} className="btn-primary">Try Again</button>
        </div>
      )
    }
    return this.props.children
  }
}

function DashboardTab({
  device,
  scanning,
  adbInstalled,
  fastbootInstalled,
  methods,
  result,
  consentGiven,
  showConsent,
  onScan,
  onApplyMethod,
  onConfirmConsent,
  onCancelConsent,
  onDismissResult,
  executing,
  consentLoading,
}: {
  device: ReturnType<typeof useUnlockWorkflow>['device']
  scanning: boolean
  adbInstalled: boolean
  fastbootInstalled: boolean
  methods: ReturnType<typeof useUnlockWorkflow>['methods']
  result: ReturnType<typeof useUnlockWorkflow>['result']
  consentGiven: boolean
  showConsent: boolean
  onScan: () => void
  onApplyMethod: (methodType: string) => void
  onConfirmConsent: () => void
  onCancelConsent: () => void
  onDismissResult: () => void
  executing: boolean
  consentLoading: boolean
}) {
  const activeDevice = device?.adb ?? device?.fastboot ?? device?.ios

  return (
    <div className="space-y-6">
      <ToolStatus adbInstalled={adbInstalled} fastbootInstalled={fastbootInstalled} />

      <div className="card p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Device Detection</h2>
            <p className="text-sm text-surface-500">Connect your device via USB and scan</p>
          </div>
          <ScanButton
            scanning={scanning}
            onClick={onScan}
            disabled={!adbInstalled && !fastbootInstalled}
          />
        </div>
      </div>

      {device && <DeviceCard device={device} />}

      {methods.length > 0 && (
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            <h2 className="text-lg font-semibold">Available Unlock Methods</h2>
            <span className="badge-info ml-auto">{methods.length} method{methods.length !== 1 ? 's' : ''}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {methods.map((method) => (
              <MethodCard
                key={method.method_type}
                method={method}
                disabled={consentGiven ? false : !device?.adb?.authorized && !device?.ios}
                onApply={onApplyMethod}
              />
            ))}
          </div>
        </div>
      )}

      {result && (
        <div className={cn(
          'card overflow-hidden border p-6',
          result.success ? 'border-green-200 dark:border-green-800' : 'border-red-200 dark:border-red-800',
        )}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full',
                result.success ? 'bg-green-100 dark:bg-green-900/30' : 'bg-red-100 dark:bg-red-900/30',
              )}>
                {result.success
                  ? <CheckCircle2 className="h-4 w-4 text-green-600" />
                  : <AlertTriangle className="h-4 w-4 text-red-600" />
                }
              </div>
              <div>
                <h3 className="font-semibold">{result.success ? 'Operation Successful' : 'Operation Failed'}</h3>
                <p className="text-xs text-surface-500">{result.message}</p>
              </div>
            </div>
            <button onClick={onDismissResult} className="btn-ghost text-xs">Dismiss</button>
          </div>
          {result.data && (
            <pre className="scrollbar-thin overflow-auto rounded-lg bg-surface-100 p-4 font-mono text-xs dark:bg-surface-800">
              {JSON.stringify(result.data, null, 2)}
            </pre>
          )}
          {executing && (
            <div className="mt-3 flex items-center gap-2 text-sm text-surface-500">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
              Executing...
            </div>
          )}
        </div>
      )}

      {!activeDevice && !scanning && (
        <div className="card p-12 text-center">
          <Smartphone className="mx-auto mb-4 h-12 w-12 text-surface-300" />
          <h2 className="mb-2 text-lg font-semibold">No Device Connected</h2>
          <p className="mb-6 text-sm text-surface-500">
            Connect your Android or iOS device via USB and ensure USB debugging is enabled.
          </p>
          <div className="mx-auto grid max-w-md gap-4 text-left text-sm text-surface-600">
            <div className="rounded-lg bg-surface-100 p-3 dark:bg-surface-800">
              <p className="mb-1 font-medium">For Android:</p>
              <ol className="ml-4 list-decimal space-y-1">
                <li>Enable Developer Options (Settings &gt; About Phone &gt; Build Number x7)</li>
                <li>Enable USB Debugging in Developer Options</li>
                <li>Connect USB cable and authorize the computer</li>
              </ol>
            </div>
            <div className="rounded-lg bg-surface-100 p-3 dark:bg-surface-800">
              <p className="mb-1 font-medium">For iOS:</p>
              <ol className="ml-4 list-decimal space-y-1">
                <li>Trust this computer when prompted</li>
                <li>Install libimobiledevice: <code className="rounded bg-surface-200 px-1 dark:bg-surface-700">brew install libimobiledevice</code></li>
              </ol>
            </div>
          </div>
        </div>
      )}

      <ConsentDialog
        open={showConsent}
        onConfirm={onConfirmConsent}
        onCancel={onCancelConsent}
        loading={consentLoading}
      />
    </div>
  )
}

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const {
    device,
    scanning,
    adbInstalled,
    fastbootInstalled,
    methods,
    result,
    executing,
    consentGiven,
    showConsent,
    handleScan,
    handleApplyMethod,
    handleConfirmConsent,
    clearResult,
    cancelConsent,
    checkTools,
  } = useUnlockWorkflow()
  const {
    settings,
    updateSetting,
    resetSettings,
    clearLogs,
    resolvedTheme,
  } = useSettings()
  const [missingDrivers, setMissingDrivers] = useState(0)

  useEffect(() => {
    checkTools()
  }, [checkTools])

  useEffect(() => {
    import('@tauri-apps/api/core').then(({ invoke }) => {
      invoke<{total: number; installed: number; outdated: number; missing: number}>('get_driver_summary')
        .then((s) => setMissingDrivers(s.outdated + s.missing))
        .catch(() => {})
    })
  }, [])

  const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'drivers', label: 'Drivers', icon: Cpu, badge: missingDrivers > 0 ? missingDrivers : undefined },
    { id: 'firmware', label: 'Firmware', icon: Terminal },
    { id: 'bootloader', label: 'Bootloader', icon: Shield },
    { id: 'frp', label: 'FRP', icon: ShieldOff },
    { id: 'icloud', label: 'iCloud', icon: Cloud },
    { id: 'brands', label: 'Brands', icon: Grid },
    { id: 'settings', label: 'Settings', icon: Settings2 },
  ]

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950">
      <header className="sticky top-0 z-40 border-b bg-white/80 backdrop-blur-lg dark:bg-surface-900/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600">
              <Smartphone className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-semibold">{APP_NAME}</h1>
              <p className="text-[11px] text-surface-500">{APP_DESCRIPTION}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => updateSetting('theme', resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="btn-ghost rounded-lg p-2"
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark'
                ? <Sun className="h-4 w-4" />
                : <Moon className="h-4 w-4" />
              }
            </button>
          </div>
        </div>

        <nav className="border-t">
          <div className="mx-auto flex max-w-7xl gap-1 px-6">
            {tabs.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={cn(
                  'flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                  activeTab === id
                    ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                    : 'border-transparent text-surface-500 hover:border-surface-300 hover:text-surface-700 dark:hover:border-surface-600 dark:hover:text-surface-300',
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
                {badge !== undefined && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-20">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
              </div>
            }
          >
            {activeTab === 'dashboard' && (
              <DashboardTab
                device={device}
                scanning={scanning}
                adbInstalled={adbInstalled}
                fastbootInstalled={fastbootInstalled}
                methods={methods}
                result={result}
                consentGiven={consentGiven}
                showConsent={showConsent}
                onScan={handleScan}
                onApplyMethod={handleApplyMethod}
                onConfirmConsent={handleConfirmConsent}
                onCancelConsent={cancelConsent}
                onDismissResult={clearResult}
                executing={executing}
                consentLoading={false}
              />
            )}
            {activeTab === 'drivers' && <DriversPanel />}
            {activeTab === 'firmware' && <FirmwarePanel />}
            {activeTab === 'bootloader' && <BootloaderPanel />}
            {activeTab === 'frp' && <FrpPanel />}
            {activeTab === 'icloud' && <IcloudPanel />}
            {activeTab === 'brands' && <BrandsPage />}
            {activeTab === 'settings' && (
              <SettingsPanel
                settings={settings}
                onUpdateSetting={updateSetting}
                onResetSettings={resetSettings}
                onClearLogs={clearLogs}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="border-t bg-white py-4 dark:bg-surface-900">
        <p className="text-center text-xs text-surface-400">
          {APP_NAME} v{APP_VERSION} &mdash; Open Source &mdash; USE AT YOUR OWN RISK
        </p>
      </footer>
    </div>
  )
}

export default App
