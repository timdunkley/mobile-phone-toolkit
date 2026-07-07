import { useState, useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { DetectionResult, UnlockMethod, UnlockResult } from '../types'

export function useUnlockWorkflow() {
  const [device, setDevice] = useState<DetectionResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adbInstalled, setAdbInstalled] = useState(false)
  const [fastbootInstalled, setFastbootInstalled] = useState(false)

  const [methods, setMethods] = useState<UnlockMethod[]>([])
  const [result, setResult] = useState<UnlockResult | null>(null)
  const [executing, setExecuting] = useState(false)

  const [consentGiven, setConsentGiven] = useState(false)
  const [consentToken, setConsentToken] = useState<string | null>(null)
  const [showConsent, setShowConsent] = useState(false)
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null)

  const checkTools = useCallback(async () => {
    try {
      const [adb, fastboot] = await Promise.all([
        invoke<boolean>('is_adb_installed'),
        invoke<boolean>('is_fastboot_installed'),
      ])
      setAdbInstalled(adb)
      setFastbootInstalled(fastboot)
    } catch (e) {
      console.error('Tool check failed:', e)
    }
  }, [])

  const scanDevices = useCallback(async () => {
    setScanning(true)
    setError(null)
    try {
      const detected = await invoke<DetectionResult>('detect_device')
      setDevice(detected)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setError(message)
      console.error('Scan failed:', e)
    } finally {
      setScanning(false)
    }
  }, [])

  const resetDevice = useCallback(() => {
    setDevice(null)
    setError(null)
  }, [])

  const loadMethods = useCallback(async (adbDevice: NonNullable<DetectionResult['adb']>) => {
    if (!adbDevice.brand || !adbDevice.model || !adbDevice.android_version) return
    try {
      const found = await invoke<UnlockMethod[]>('get_unlock_methods', {
        brand: adbDevice.brand,
        model: adbDevice.model,
        androidVersion: adbDevice.android_version,
      })
      setMethods(found)
      setError(null)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setError(message)
      console.error('Failed to load methods:', e)
    }
  }, [])

  const loadFastbootMethods = useCallback(async (fastbootDevice: NonNullable<DetectionResult['fastboot']>) => {
    try {
      const info = await invoke<Record<string, unknown>>('get_bootloader_info', { serial: fastbootDevice.serial })
      console.log('Fastboot info:', info)
    } catch (e) {
      console.error('Failed to get fastboot info:', e)
    }
  }, [])

  const runUnlock = useCallback(async (
    method: string,
    serial: string,
    brand: string,
    model: string,
    token: string,
  ) => {
    setExecuting(true)
    setError(null)
    try {
      const unlockResult = await invoke<UnlockResult>('execute_unlock', { method, serial, brand, model, consentToken: token })
      setResult(unlockResult)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setError(message)
      setResult({ success: false, message })
    } finally {
      setExecuting(false)
    }
  }, [])

  const clearResult = useCallback(() => {
    setResult(null)
    setError(null)
  }, [])

  const requestConsent = useCallback((method: string) => {
    setSelectedMethod(method)
    setShowConsent(true)
  }, [])

  const confirmConsent = useCallback(async (imei: string, deviceModel: string) => {
    try {
      const token = await invoke<string>('request_ownership_consent', { imei, deviceModel })
      setConsentToken(token)
      setConsentGiven(true)
      setShowConsent(false)
    } catch (e) {
      console.error('Consent failed:', e)
    }
  }, [])

  const cancelConsent = useCallback(() => {
    setShowConsent(false)
    setSelectedMethod(null)
  }, [])

  const resetConsent = useCallback(() => {
    setConsentGiven(false)
    setConsentToken(null)
    setShowConsent(false)
    setSelectedMethod(null)
  }, [])

  const handleScan = useCallback(async () => {
    await scanDevices()
    if (device?.adb) {
      loadMethods(device.adb)
    } else if (device?.fastboot) {
      loadFastbootMethods(device.fastboot)
    }
  }, [scanDevices, device, loadMethods, loadFastbootMethods])

  const handleApplyMethod = useCallback(async (methodType: string) => {
    if (!consentGiven) {
      requestConsent(methodType)
      return
    }
    if (!device?.adb) return
    await runUnlock(
      methodType,
      device.adb.serial,
      device.adb.brand ?? '',
      device.adb.model ?? '',
      consentToken ?? '',
    )
  }, [consentGiven, device, consentToken, requestConsent, runUnlock])

  const handleConfirmConsent = useCallback(async () => {
    if (!device?.adb) return
    await confirmConsent(device.adb.serial, device.adb.model ?? 'unknown')
    if (selectedMethod && device?.adb) {
      await runUnlock(
        selectedMethod,
        device.adb.serial,
        device.adb.brand ?? '',
        device.adb.model ?? '',
        consentToken ?? '',
      )
    }
  }, [device, selectedMethod, confirmConsent, runUnlock, consentToken])

  return {
    device,
    scanning,
    error,
    adbInstalled,
    fastbootInstalled,
    methods,
    result,
    executing,
    consentGiven,
    consentToken,
    showConsent,
    selectedMethod,
    scanDevices,
    checkTools,
    resetDevice,
    loadMethods,
    loadFastbootMethods,
    runUnlock,
    clearResult,
    requestConsent,
    confirmConsent,
    cancelConsent,
    resetConsent,
    handleScan,
    handleApplyMethod,
    handleConfirmConsent,
  }
}
