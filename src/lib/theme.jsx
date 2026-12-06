import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const KEY = '2h:theme'
export const THEMES = [
  { id: 'light', label: 'نهاري', a: '#f0f6fd', b: '#203c94' },
  { id: 'dim', label: 'خافت', a: '#1e2740', b: '#90d0fe' },
  { id: 'dark', label: 'ليلي', a: '#0b1124', b: '#90d0fe' },
]
const BAR = { light: '#203C94', dim: '#222C49', dark: '#0E1630' }

function initial() {
  const saved = localStorage.getItem(KEY)
  if (BAR[saved]) return saved
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const Ctx = createContext(null)

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initial)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[theme])
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* وضع التصفح الخاص */
    }
  }, [theme])
  const value = useMemo(() => ({ theme, setTheme }), [theme])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)
