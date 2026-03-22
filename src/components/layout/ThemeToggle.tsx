'use client'

import { useState, useEffect } from 'react'

export default function ThemeToggle() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  useEffect(() => {
    const saved = document.documentElement.getAttribute('data-theme') as 'dark' | 'light'
    setTheme(saved ?? 'dark')
  }, [])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', next)
    localStorage.setItem('egm-theme', next)
    setTheme(next)
  }

  return (
    <button
      onClick={toggle}
      title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
      className="w-8 h-8 flex items-center justify-center rounded-lg border border-border-subtle bg-bg-card text-text-secondary hover:text-text-primary hover:border-border-DEFAULT transition-all text-sm"
    >
      {theme === 'dark' ? '☀️' : '🌙'}
    </button>
  )
}
