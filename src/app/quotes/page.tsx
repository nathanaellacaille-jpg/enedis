'use client'

import { useMemo, useState } from 'react'
import QuoteCard from '@/components/quotes/QuoteCard'
import { getInitialQuotes, CATEGORIES, CATEGORY_META } from '@/lib/quotes-data'
import type { QuoteCategory } from '@/types'
import clsx from 'clsx'

type FilterCategory = QuoteCategory | 'All'

const FILTER_TABS: FilterCategory[] = ['All', 'Power', 'Gas', 'Carbon', 'Oil']

export default function QuotesPage() {
  const [filter, setFilter] = useState<FilterCategory>('All')
  const quotes = useMemo(() => getInitialQuotes(), [])

  const visible = filter === 'All' ? quotes : quotes.filter((q) => q.category === filter)

  // Group by category for "All" view
  const grouped = useMemo(() => {
    if (filter !== 'All') return null
    return CATEGORIES.map((cat) => ({
      cat,
      items: quotes.filter((q) => q.category === cat),
    }))
  }, [filter, quotes])

  return (
    <div className="max-w-[1400px] mx-auto space-y-5 animate-fade-in">

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        {/* Category tabs */}
        <div className="flex items-center gap-1.5 bg-bg-surface border border-border-subtle rounded-xl p-1">
          {FILTER_TABS.map((tab) => {
            const count = tab === 'All' ? quotes.length : quotes.filter((q) => q.category === tab).length
            const meta = tab !== 'All' ? CATEGORY_META[tab] : null
            return (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={clsx(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                  filter === tab
                    ? 'bg-bg-elevated text-text-primary shadow-sm'
                    : 'text-text-muted hover:text-text-secondary'
                )}
              >
                {meta && <span>{meta.icon}</span>}
                <span>{tab}</span>
                <span className={clsx(
                  'font-mono text-[10px] px-1 rounded',
                  filter === tab ? 'text-text-secondary' : 'text-text-muted'
                )}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Live status */}
        <div className="flex items-center gap-4 text-[11px] text-text-muted">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-accent-green animate-pulse-green" />
            <span className="font-mono">LIVE — tick 3s — ±0.5%</span>
          </div>
          <span className="hidden sm:block font-mono">{visible.length} produits</span>
        </div>
      </div>

      {/* Filtered view: flat grid */}
      {filter !== 'All' && (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {visible.map((q) => (
            <QuoteCard key={q.id} quote={q} />
          ))}
        </div>
      )}

      {/* All view: grouped by category */}
      {filter === 'All' && grouped && grouped.map(({ cat, items }) => {
        const meta = CATEGORY_META[cat]
        return (
          <section key={cat}>
            {/* Category header */}
            <div className="flex items-center gap-2 mb-3">
              <span className="text-base">{meta.icon}</span>
              <h3 className="text-xs font-semibold text-text-primary">{cat}</h3>
              <div className="flex-1 h-px bg-border-subtle ml-1" />
              <span className="text-[10px] font-mono text-text-muted">{items.length} produits</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {items.map((q) => (
                <QuoteCard key={q.id} quote={q} />
              ))}
            </div>
          </section>
        )
      })}

      {/* Legend */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-3">
          Légende — Comment lire une cotation
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-text-secondary">
          <div className="flex items-start gap-2">
            <div className="w-2 h-2 rounded-full bg-accent-green mt-1 flex-shrink-0" />
            <div>
              <div className="font-medium text-text-primary mb-0.5">BID</div>
              Prix auquel le market maker achète. On vend au BID.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-2 h-2 rounded-full bg-accent-red mt-1 flex-shrink-0" />
            <div>
              <div className="font-medium text-text-primary mb-0.5">ASK</div>
              Prix auquel le market maker vend. On achète à l'ASK.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-2 h-2 rounded-full bg-accent-blue mt-1 flex-shrink-0" />
            <div>
              <div className="font-medium text-text-primary mb-0.5">Spread</div>
              ASK − BID. Coût implicite d'aller-retour. Plus étroit = plus liquide.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-2 h-2 rounded-full bg-accent-cyan mt-1 flex-shrink-0" />
            <div>
              <div className="font-medium text-text-primary mb-0.5">Sparkline</div>
              20 derniers ticks (±0.5% par tick, 3s entre chaque).
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
