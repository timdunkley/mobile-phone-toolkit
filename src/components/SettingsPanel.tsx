import { useState } from 'react'
import {
  Settings2,
  FolderOpen,
  Download,
  Trash2,
  Sun,
  Moon,
  Monitor,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react'
import type { AppSettings } from '../types'
import { cn } from '../lib'

interface SettingsPanelProps {
  settings: AppSettings
  onUpdateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>
  onResetSettings: () => Promise<void>
  onClearLogs: () => Promise<void>
}

const LOG_LEVELS: Array<{ value: AppSettings['logLevel']; label: string }> = [
  { value: 'debug', label: 'Debug' },
  { value: 'info', label: 'Info' },
  { value: 'warn', label: 'Warning' },
  { value: 'error', label: 'Error' },
]

const THEME_OPTIONS: Array<{ value: AppSettings['theme']; icon: typeof Sun; label: string }> = [
  { value: 'light', icon: Sun, label: 'Light' },
  { value: 'dark', icon: Moon, label: 'Dark' },
  { value: 'system', icon: Monitor, label: 'System' },
]

function SettingSection({ title, description, children }: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border bg-white p-5 dark:bg-surface-900">
      <div className="mb-4">
        <h3 className="font-semibold text-surface-900 dark:text-surface-100">{title}</h3>
        {description && (
          <p className="mt-0.5 text-sm text-surface-500">{description}</p>
        )}
      </div>
      {children}
    </div>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard not available
    }
  }

  return (
    <button
      onClick={handleCopy}
      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-surface-100 px-2 py-1 text-xs font-medium text-surface-600 transition-colors hover:bg-surface-200 dark:bg-surface-700 dark:text-surface-300 dark:hover:bg-surface-600"
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

export function SettingsPanel({ settings, onUpdateSetting, onResetSettings, onClearLogs }: SettingsPanelProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 border-b pb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-100 dark:bg-surface-800">
          <Settings2 className="h-5 w-5 text-surface-600 dark:text-surface-300" />
        </div>
        <div>
          <h2 className="text-lg font-semibold">Settings</h2>
          <p className="text-sm text-surface-500">Configure application preferences</p>
        </div>
      </div>

      {/* Path Configuration */}
      <SettingSection
        title="ADB Configuration"
        description="Custom path to Android Debug Bridge binary"
      >
        <div className="space-y-3">
          <div>
            <label className="label mb-1.5 block">ADB Binary Path</label>
            <div className="relative">
              <input
                type="text"
                value={settings.adbPath}
                onChange={(e) => onUpdateSetting('adbPath', e.target.value)}
                placeholder="/usr/local/bin/adb"
                className="input pr-16"
              />
              <CopyButton text={settings.adbPath || '/usr/local/bin/adb'} />
            </div>
          </div>
          <div>
            <label className="label mb-1.5 block">Platform Tools Directory</label>
            <div className="relative">
              <input
                type="text"
                value={settings.platformToolsPath}
                onChange={(e) => onUpdateSetting('platformToolsPath', e.target.value)}
                placeholder="/opt/android-platform-tools"
                className="input pr-16"
              />
              <CopyButton text={settings.platformToolsPath || '/opt/android-platform-tools'} />
            </div>
          </div>
          <div className="flex gap-2">
            <button className="btn-secondary text-sm">
              <FolderOpen className="h-4 w-4" />
              Browse
            </button>
            <button className="btn-secondary text-sm">
              <Download className="h-4 w-4" />
              Download Platform Tools
            </button>
          </div>
        </div>
      </SettingSection>

      {/* Theme */}
      <SettingSection title="Appearance" description="Toggle between light, dark, or system theme">
        <div className="flex gap-2">
          {THEME_OPTIONS.map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              onClick={() => onUpdateSetting('theme', value)}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-all',
                settings.theme === value
                  ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-900/20 dark:text-brand-300'
                  : 'border-surface-200 bg-white text-surface-600 hover:border-surface-300 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-400',
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </SettingSection>

      {/* Logging */}
      <SettingSection title="Logging" description="Control log verbosity and storage">
        <div className="space-y-4">
          <div>
            <label className="label mb-1.5 block">Log Level</label>
            <div className="flex gap-2">
              {LOG_LEVELS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => onUpdateSetting('logLevel', value)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                    settings.logLevel === value
                      ? 'bg-brand-600 text-white'
                      : 'bg-surface-100 text-surface-600 hover:bg-surface-200 dark:bg-surface-800 dark:text-surface-400 dark:hover:bg-surface-700',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={onClearLogs}
            className="btn-secondary text-sm"
          >
            <Trash2 className="h-4 w-4" />
            Clear Logs
          </button>
        </div>
      </SettingSection>

      {/* Auto Scan */}
      <SettingSection title="Device Detection" description="Configure automatic device scanning">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              'flex h-8 w-8 items-center justify-center rounded-lg',
              settings.autoScan ? 'bg-green-100 dark:bg-green-900/30' : 'bg-surface-100 dark:bg-surface-800',
            )}>
              {settings.autoScan
                ? <CheckCircle2 className="h-4 w-4 text-green-600" />
                : <AlertTriangle className="h-4 w-4 text-surface-400" />
              }
            </div>
            <div>
              <p className="text-sm font-medium text-surface-700 dark:text-surface-300">Auto-scan on connect</p>
              <p className="text-xs text-surface-500">Automatically detect devices when connected</p>
            </div>
          </div>
          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={settings.autoScan}
              onChange={(e) => onUpdateSetting('autoScan', e.target.checked)}
              className="peer sr-only"
            />
            <div className="h-6 w-11 rounded-full bg-surface-300 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-brand-600 peer-checked:after:translate-x-full peer-focus:ring-2 peer-focus:ring-brand-300 dark:bg-surface-600" />
          </label>
        </div>
      </SettingSection>

      {/* Danger Zone */}
      <SettingSection title="Danger Zone" description="Irreversible actions">
        <div className="space-y-3">
          <div className="rounded-lg border border-red-200 bg-red-50/50 p-4 dark:border-red-800 dark:bg-red-900/10">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-red-800 dark:text-red-300">Reset All Settings</p>
                <p className="text-xs text-red-600 dark:text-red-400">
                  Restore all settings to their default values
                </p>
              </div>
              <button
                onClick={onResetSettings}
                className="btn-destructive text-sm"
              >
                <Trash2 className="h-4 w-4" />
                Reset
              </button>
            </div>
          </div>
        </div>
      </SettingSection>
    </div>
  )
}
