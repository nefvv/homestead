import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark' | 'system'
const key = 'homestead:theme'
const themes: Theme[] = ['system', 'light', 'dark']

function readStoredTheme(): Theme {
  try {
    const value = localStorage.getItem(key)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)
  useEffect(() => applyTheme(theme), [theme])
  const setTheme = (next: Theme) => {
    setThemeState(next)
    try {
      if (next === 'system') localStorage.removeItem(key)
      else localStorage.setItem(key, next)
    } catch {
      // Storage unavailable; theme still applies for this session.
    }
  }
  const cycle = () => setTheme(themes[(themes.indexOf(theme) + 1) % themes.length])
  return { theme, setTheme, cycle }
}
