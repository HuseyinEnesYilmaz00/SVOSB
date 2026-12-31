export type ThemeMode = 'light' | 'dark' | 'system'
export const THEME_KEY = 'svobs-theme'
export const THEME_EVENT = 'svobs-theme-change'
let volatileTheme: ThemeMode | null = null
export function readTheme(): ThemeMode {
  if (volatileTheme) return volatileTheme
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === 'dark' || value === 'light' || value === 'system') return value
  } catch { /* System preference remains available when storage is blocked. */ }
  return 'system'
}
export function applyTheme(mode: ThemeMode) {
  const dark = mode === 'dark' || mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131b1a' : '#fafaf7')
}
// Runs before paint. Only fixed application code is injected into the document.
export const THEME_INIT_SCRIPT = `(()=>{let mode='system';try{mode=localStorage.getItem('${THEME_KEY}')||mode}catch{}const dark=mode==='dark'||mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',dark)})()`

export function saveTheme(mode: ThemeMode) {
  try { localStorage.setItem(THEME_KEY, mode); volatileTheme = null } catch { volatileTheme = mode }
  applyTheme(mode)
  window.dispatchEvent(new Event(THEME_EVENT))
}
