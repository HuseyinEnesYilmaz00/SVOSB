'use client'
import { Toaster } from 'sonner'
import { useEffect, useSyncExternalStore } from 'react'
import { applyTheme, readTheme, saveTheme, THEME_EVENT, type ThemeMode } from '@/lib/theme'

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener)
  window.addEventListener(THEME_EVENT, listener)
  return () => { window.removeEventListener('storage', listener); window.removeEventListener(THEME_EVENT, listener) }
}
const serverTheme = (): ThemeMode => 'system'

export function ThemeManager() {
  useEffect(() => {
    const sync = () => applyTheme(readTheme())
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    sync()
    const unsubscribe = subscribe(sync)
    media.addEventListener('change', sync)
    return () => { unsubscribe(); media.removeEventListener('change', sync) }
  }, [])
  return null
}

export function ThemeControl() {
  const mode = useSyncExternalStore(subscribe, readTheme, serverTheme)
  return <select aria-label="Görünüm" title="Görünüm" value={mode} onChange={e => {
    saveTheme(e.target.value as ThemeMode)
  }} className="min-h-11 max-w-24 rounded-xl border border-border bg-card px-2 text-xs text-foreground">
    <option value="system">Sistem</option><option value="light">Açık</option><option value="dark">Koyu</option>
  </select>
}

function subscribeAppearance(listener: () => void) {
  const unsubscribe = subscribe(listener)
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', listener)
  return () => { unsubscribe(); media.removeEventListener('change', listener) }
}
function resolvedDark() {
  const mode = readTheme()
  return mode === 'dark' || mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches
}
export function ThemeToaster() {
  const dark = useSyncExternalStore(subscribeAppearance, resolvedDark, () => false)
  return <Toaster position="top-center" richColors theme={dark ? 'dark' : 'light'} />
}
