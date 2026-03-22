'use client'

import { useState, useCallback } from 'react'
import type { GlossaryTerm } from '@/types'
import clsx from 'clsx'

interface Props {
  terms: GlossaryTerm[]
  onClose: () => void
}

const CATEGORY_COLORS: Record<string, string> = {
  Trading:        '#3b82f6',
  Risk:           '#ef4444',
  Produits:       '#a855f7',
  Réglementation: '#ec4899',
  Fondamentaux:   '#f59e0b',
}

export default function Flashcard({ terms, onClose }: Props) {
  const [index, setIndex]     = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown]     = useState<Set<number>>(new Set())
  const [unknown, setUnknown] = useState<Set<number>>(new Set())
  const [done, setDone]       = useState(false)

  const current = terms[index]
  const progress = index / terms.length

  const markAndNext = useCallback((isKnown: boolean) => {
    if (isKnown) setKnown((s) => new Set(s).add(index))
    else         setUnknown((s) => new Set(s).add(index))

    setFlipped(false)
    if (index + 1 >= terms.length) {
      setDone(true)
    } else {
      setIndex((i) => i + 1)
    }
  }, [index, terms.length])

  const restart = useCallback((onlyUnknown = false) => {
    if (onlyUnknown) {
      // Already handled by parent — just reset state
    }
    setIndex(0)
    setFlipped(false)
    setKnown(new Set())
    setUnknown(new Set())
    setDone(false)
  }, [])

  // ── Results screen ────────────────────────────────────────────────────────
  if (done) {
    const knownPct = Math.round((known.size / terms.length) * 100)
    return (
      <div className="fixed inset-0 z-50 bg-bg-base/95 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-bg-surface border border-border-subtle rounded-2xl p-8 text-center animate-slide-up">
          <div className="text-5xl mb-4">🎯</div>
          <h2 className="text-xl font-bold text-text-primary mb-1">Session terminée</h2>
          <p className="text-sm text-text-secondary mb-6">
            {terms.length} cartes passées en revue
          </p>

          <div className="flex gap-4 justify-center mb-6">
            <div className="bg-green-500/10 border border-green-500/30 rounded-xl px-6 py-4">
              <div className="text-2xl font-bold font-mono text-accent-green">{known.size}</div>
              <div className="text-xs text-text-muted mt-1">Maîtrisés</div>
            </div>
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-6 py-4">
              <div className="text-2xl font-bold font-mono text-accent-red">{unknown.size}</div>
              <div className="text-xs text-text-muted mt-1">À revoir</div>
            </div>
          </div>

          <div className="h-2 bg-bg-card rounded-full overflow-hidden mb-6">
            <div
              className="h-full bg-accent-green rounded-full transition-all duration-700"
              style={{ width: `${knownPct}%` }}
            />
          </div>
          <p className="text-xs text-text-muted mb-8">{knownPct}% maîtrisé</p>

          <div className="flex gap-3">
            {unknown.size > 0 && (
              <button
                onClick={() => restart(true)}
                className="flex-1 py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-400 text-sm font-semibold hover:bg-amber-500/20 transition-colors"
              >
                Revoir les erreurs ({unknown.size})
              </button>
            )}
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
            >
              Terminer
            </button>
          </div>
        </div>
      </div>
    )
  }

  const color = CATEGORY_COLORS[current.category] ?? '#64748b'

  // ── Card screen ───────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 bg-bg-base/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-5">
      {/* Top bar */}
      <div className="w-full max-w-lg flex items-center gap-3">
        <button onClick={onClose} className="text-xs text-text-muted hover:text-text-secondary border border-border-subtle rounded-lg px-3 py-1.5">
          ✕ Fermer
        </button>
        <div className="flex-1 h-1.5 bg-bg-card rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${(index / terms.length) * 100}%`, backgroundColor: color }}
          />
        </div>
        <span className="text-xs font-mono text-text-muted tabular-nums">{index + 1}/{terms.length}</span>
      </div>

      {/* Card */}
      <div
        className="w-full max-w-lg cursor-pointer select-none"
        onClick={() => setFlipped((f) => !f)}
      >
        <div className={clsx(
          'rounded-2xl border p-6 min-h-[280px] flex flex-col transition-all duration-300',
          flipped
            ? 'bg-bg-elevated border-border-strong'
            : 'bg-bg-surface border-border-subtle'
        )}>
          {/* Category badge */}
          <div className="flex items-center justify-between mb-4">
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
              style={{ color, borderColor: `${color}40`, backgroundColor: `${color}15` }}
            >
              {current.category}
            </span>
            <span className="text-[10px] text-text-muted">
              {flipped ? 'Réponse' : 'Appuyer pour révéler'}
            </span>
          </div>

          {!flipped ? (
            /* Front */
            <div className="flex-1 flex items-center justify-center text-center">
              <h2 className="text-2xl font-bold text-text-primary">{current.term}</h2>
            </div>
          ) : (
            /* Back */
            <div className="flex-1 space-y-3 animate-fade-in">
              <p className="text-sm text-text-secondary leading-relaxed">{current.fullDef}</p>

              {current.formula && (
                <code className="block text-[11px] font-mono text-accent-cyan bg-bg-base px-3 py-2 rounded-lg border border-border-subtle">
                  {current.formula}
                </code>
              )}

              {current.example && (
                <p className="text-xs text-text-muted italic bg-bg-card rounded-lg px-3 py-2 border border-border-subtle leading-relaxed">
                  {current.example}
                </p>
              )}

              {current.egmUsage && (
                <div className="flex gap-2 bg-blue-500/5 border border-blue-500/20 rounded-lg px-3 py-2">
                  <span className="text-[10px] font-bold text-blue-400 flex-shrink-0 mt-0.5">EGM</span>
                  <p className="text-xs text-text-secondary">{current.egmUsage}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action buttons — shown after flip */}
      {flipped ? (
        <div className="flex gap-3 w-full max-w-lg">
          <button
            onClick={() => markAndNext(false)}
            className="flex-1 py-3 rounded-xl border border-red-500/40 bg-red-500/10 text-accent-red text-sm font-semibold hover:bg-red-500/20 transition-colors"
          >
            ✗ À revoir
          </button>
          <button
            onClick={() => markAndNext(true)}
            className="flex-1 py-3 rounded-xl border border-green-500/40 bg-green-500/10 text-accent-green text-sm font-semibold hover:bg-green-500/20 transition-colors"
          >
            ✓ Maîtrisé
          </button>
        </div>
      ) : (
        <div className="flex gap-3 w-full max-w-lg">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="px-4 py-3 rounded-xl border border-border-subtle text-text-muted text-sm hover:bg-bg-card transition-colors disabled:opacity-30"
          >
            ← Préc.
          </button>
          <button
            onClick={() => setFlipped(true)}
            className="flex-1 py-3 rounded-xl bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
          >
            Révéler la définition
          </button>
        </div>
      )}
    </div>
  )
}
