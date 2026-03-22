'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import clsx from 'clsx'

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Dashboard',
    icon: '⬡',
    description: 'Vue d\'ensemble',
  },
  {
    href: '/quotes',
    label: 'Terminal',
    icon: '📊',
    description: 'Cotations live',
  },
  {
    href: '/forward-curves',
    label: 'Courbes Forward',
    icon: '📈',
    description: 'Contango / Backwardation',
  },
  {
    href: '/simulator',
    label: 'Simulateur',
    icon: '⚡',
    description: 'Trades & P&L',
  },
  {
    href: '/quiz',
    label: 'Quiz',
    icon: '🎯',
    description: 'Questions & Score',
  },
  {
    href: '/glossary',
    label: 'Glossaire',
    icon: '📚',
    description: '60 termes clés',
  },
  {
    href: '/progress',
    label: 'Progression',
    icon: '📋',
    description: 'Bilan & Export PDF',
  },
]

export default function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="flex flex-col w-64 flex-shrink-0 bg-bg-surface border-r border-border-subtle">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-border-subtle">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center text-white font-bold text-sm shadow-glow-blue">
          EGM
        </div>
        <div>
          <div className="text-sm font-semibold text-text-primary leading-tight">EGM Prep</div>
          <div className="text-xs text-text-muted">Engie Global Markets</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-2 mb-3">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
            Modules
          </span>
        </div>
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 group',
                isActive
                  ? 'bg-bg-elevated text-text-primary shadow-card'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
              )}
            >
              <span className="text-lg w-6 text-center flex-shrink-0">{item.icon}</span>
              <div className="min-w-0">
                <div className={clsx(
                  'text-sm font-medium leading-tight',
                  isActive ? 'text-text-primary' : ''
                )}>
                  {item.label}
                </div>
                <div className="text-[11px] text-text-muted truncate mt-0.5">
                  {item.description}
                </div>
              </div>
              {isActive && (
                <div className="ml-auto w-1 h-5 rounded-full bg-accent-blue flex-shrink-0" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-border-subtle">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-2 h-2 rounded-full bg-accent-green animate-pulse-green" />
          <span className="text-xs text-text-secondary">Marchés simulés actifs</span>
        </div>
        <div className="text-[11px] text-text-muted leading-relaxed">
          Données fictives à des fins pédagogiques uniquement.
        </div>
      </div>
    </aside>
  )
}
