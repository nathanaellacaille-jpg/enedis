'use client'

import { useState } from 'react'
import type { GlossaryTerm } from '@/types'
import clsx from 'clsx'

interface Props {
  term: GlossaryTerm
  isFavorite: boolean
  onToggleFavorite: (id: string) => void
}

const CATEGORY_COLORS: Record<string, string> = {
  Trading:        'text-blue-400 bg-blue-400/10 border-blue-400/30',
  Risk:           'text-red-400 bg-red-400/10 border-red-400/30',
  Produits:       'text-purple-400 bg-purple-400/10 border-purple-400/30',
  Réglementation: 'text-pink-400 bg-pink-400/10 border-pink-400/30',
  Fondamentaux:   'text-amber-400 bg-amber-400/10 border-amber-400/30',
}

export default function GlossaryCard({ term, isFavorite, onToggleFavorite }: Props) {
  const [expanded, setExpanded] = useState(false)
  const catColor = CATEGORY_COLORS[term.category] ?? 'text-text-muted bg-bg-card border-border-subtle'

  return (
    <div className={clsx(
      'rounded-xl border transition-all duration-200 overflow-hidden',
      isFavorite ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-border-subtle bg-bg-surface',
      expanded && 'shadow-card'
    )}>
      {/* Header */}
      <div
        className="flex items-start gap-3 px-4 py-3.5 cursor-pointer select-none"
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-sm font-semibold text-text-primary">{term.term}</span>
            <span className={clsx('text-[10px] font-semibold px-1.5 py-0.5 rounded-full border', catColor)}>
              {term.category}
            </span>
          </div>
          <p className="text-xs text-text-muted leading-relaxed">{term.shortDef}</p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 mt-0.5">
          {/* Favorite toggle */}
          <button
            onClick={(e) => { e.stopPropagation(); onToggleFavorite(term.id) }}
            className={clsx(
              'w-6 h-6 rounded-full border flex items-center justify-center text-xs transition-all',
              isFavorite
                ? 'bg-yellow-500/80 border-yellow-500 text-white'
                : 'border-border-strong text-text-muted hover:border-yellow-500/50 hover:text-yellow-500/70'
            )}
            title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            {isFavorite ? '★' : '☆'}
          </button>

          <span className={clsx(
            'text-text-muted text-xs transition-transform duration-200',
            expanded && 'rotate-180'
          )}>▼</span>
        </div>
      </div>

      {/* Expanded */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-border-subtle pt-3 space-y-3 animate-fade-in">
          <p className="text-xs text-text-secondary leading-relaxed">{term.fullDef}</p>

          {term.formula && (
            <div>
              <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Formule</div>
              <code className="block text-[11px] font-mono text-accent-cyan bg-bg-base px-3 py-2 rounded-lg border border-border-subtle whitespace-pre-wrap">
                {term.formula}
              </code>
            </div>
          )}

          {term.example && (
            <div>
              <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Exemple chiffré</div>
              <p className="text-xs text-text-secondary leading-relaxed italic bg-bg-card rounded-lg px-3 py-2 border border-border-subtle">
                {term.example}
              </p>
            </div>
          )}

          {term.egmUsage && (
            <div className="flex gap-2 bg-blue-500/5 border border-blue-500/20 rounded-lg px-3 py-2">
              <span className="text-[10px] font-bold text-blue-400 flex-shrink-0 mt-0.5">EGM</span>
              <p className="text-xs text-text-secondary leading-relaxed">{term.egmUsage}</p>
            </div>
          )}

          {term.tags && term.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {term.tags.map((tag) => (
                <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-bg-card border border-border-subtle text-text-muted">
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {term.related && term.related.length > 0 && (
            <div className="text-[11px] text-text-muted">
              <span className="font-semibold">Voir aussi : </span>
              {term.related.join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
