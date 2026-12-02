import { useEffect, type ReactNode } from 'react'

export function EventTheme({ primaryColor, children }: { primaryColor?: string | null; children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement
    if (primaryColor) root.style.setProperty('--event-primary', primaryColor)
    return () => { root.style.removeProperty("--event-primary") }
  }, [primaryColor])
  return <>{children}</>
}
