import { useState, useCallback, useEffect } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { AppSettings } from '../types'
import { DEFAULT_SETTINGS } from '../types'

interface UseSettingsReturn {
  settings: AppSettings
  loading: boolean
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>
  resetSettings: () => Promise<void>
  clearLogs: () => Promise<void>
  resolvedTheme: 'light' | 'dark'
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useSettings(): UseSettingsReturn {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)

  const resolvedTheme =
    settings.theme === 'system' ? getSystemTheme() : settings.theme

  useEffect(() => {
    loadSettings()
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (resolvedTheme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
  }, [resolvedTheme])

  async function loadSettings() {
    try {
      const stored = await invoke<Record<string, string>>('get_settings')
      setSettings((prev) => ({
        ...prev,
        ...stored,
        logLevel: (stored.logLevel as AppSettings['logLevel']) ?? prev.logLevel,
        theme: (stored.theme as AppSettings['theme']) ?? prev.theme,
      }))
    } catch (e) {
      console.error('Failed to load settings:', e)
    } finally {
      setLoading(false)
    }
  }

  const updateSetting = useCallback(
    async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      const updated = { ...settings, [key]: value }
      setSettings(updated)
      try {
        await invoke('save_settings', { settings: updated as unknown as Record<string, string> })
      } catch (e) {
        console.error('Failed to save settings:', e)
        setSettings(settings)
      }
    },
    [settings],
  )

  const resetSettings = useCallback(async () => {
    setSettings(DEFAULT_SETTINGS)
    try {
      await invoke('save_settings', { settings: DEFAULT_SETTINGS as unknown as Record<string, string> })
    } catch (e) {
      console.error('Failed to reset settings:', e)
    }
  }, [])

  const clearLogs = useCallback(async () => {
    try {
      await invoke('clear_logs')
    } catch (e) {
      console.error('Failed to clear logs:', e)
    }
  }, [])

  return {
    settings,
    loading,
    updateSetting,
    resetSettings,
    clearLogs,
    resolvedTheme,
  }
}
