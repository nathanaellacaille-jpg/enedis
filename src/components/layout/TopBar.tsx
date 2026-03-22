'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import ThemeToggle from '@/components/layout/ThemeToggle'

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/':              { title: 'Dashboard',              subtitle: 'Vue d\'ensemble de votre préparation' },
  '/quotes':        { title: 'Terminal de Cotations',  subtitle: 'Prix temps-réel simulés — Power, Gas, CO₂, Brent' },
  '/forward-curves':{ title: 'Courbes Forward',        subtitle: 'Structure terme — Contango & Backwardation' },
  '/simulator':     { title: 'Simulateur de Trades',   subtitle: 'Structuration Long/Short — Notionnel, P&L, Risk/Reward' },
  '/quiz':          { title: 'Quiz Adaptatif',         subtitle: 'Marchés énergie, dérivés, risque, réglementation' },
  '/glossary':      { title: 'Glossaire Interactif',   subtitle: '60 termes clés des marchés énergie' },
  '/progress':      { title: 'Ma Progression',         subtitle: 'Bilan complet — Export PDF disponible' },
}

// Fictional ticker items for the market tape
const TICKER_ITEMS = [
  { label: 'PWR FR Cal25', price: '58.40', change: '+1.2%', up: true },
  { label: 'TTF M+1', price: '28.65', change: '-0.8%', up: false },
  { label: 'EUA Dec24', price: '62.30', change: '+0.5%', up: true },
  { label: 'BRENT Jan25', price: '83.52', change: '-0.4%', up: false },
  { label: 'NBP M+1', price: '27.80', change: '+1.1%', up: true },
  { label: 'PWR DE Cal25', price: '55.10', change: '+0.9%', up: true },
  { label: 'EUA Mar25', price: '63.10', change: '+0.7%', up: true },
  { label: 'TTF Q1-25', price: '31.20', change: '+2.3%', up: true },
  { label: 'COAL API2', price: '88.50', change: '-1.5%', up: false },
  { label: 'PWR FR Q1-25', price: '72.80', change: '+3.1%', up: true },
]

export default function TopBar() {
  const pathname = usePathname()
  const pageInfo = PAGE_TITLES[pathname] ?? { title: 'EGM Prep', subtitle: '' }
  const [time, setTime] = useState('')

  useEffect(() => {
    const update = () => {
      const now = new Date()
      setTime(now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    }
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [])

  const tickerContent = [...TICKER_ITEMS, ...TICKER_ITEMS]

  return (
    <header className="flex-shrink-0 bg-bg-surface border-b border-border-subtle">
      {/* Main bar */}
      <div className="flex items-center justify-between px-6 h-14">
        <div>
          <h1 className="text-base font-semibold text-text-primary leading-tight">{pageInfo.title}</h1>
          <p className="text-xs text-text-muted">{pageInfo.subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Market status */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md bg-bg-card border border-border-subtle">
            <div className="w-1.5 h-1.5 rounded-full bg-accent-green animate-pulse-green" />
            <span className="text-xs font-mono text-text-secondary">EPEX OPEN</span>
          </div>

          {/* Theme toggle */}
          <ThemeToggle />

          {/* Clock */}
          <div className="font-mono text-sm text-text-primary tabular-nums bg-bg-card px-3 py-1.5 rounded-md border border-border-subtle">
            {time || '—'}
          </div>
        </div>
      </div>

      {/* Ticker tape */}
      <div className="h-7 bg-bg-base border-t border-border-subtle overflow-hidden flex items-center">
        <div className="flex ticker-tape">
          {tickerContent.map((item, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 px-4 text-[11px] font-mono border-r border-border-subtle whitespace-nowrap">
              <span className="text-text-muted">{item.label}</span>
              <span className="text-text-primary">{item.price}</span>
              <span className={item.up ? 'text-accent-green' : 'text-accent-red'}>
                {item.up ? '▲' : '▼'} {item.change}
              </span>
            </span>
          ))}
        </div>
      </div>
    </header>
  )
}
