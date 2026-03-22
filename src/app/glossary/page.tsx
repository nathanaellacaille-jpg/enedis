'use client'

import { useState, useMemo } from 'react'
import GlossaryCard from '@/components/glossary/GlossaryCard'
import { GLOSSARY_TERMS, GLOSSARY_CATEGORIES } from '@/lib/glossary-data'
import clsx from 'clsx'

export default function GlossaryPage() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('Tous')
  const [learned, setLearned] = useState<Set<string>>(new Set())
  const [showLearnedOnly, setShowLearnedOnly] = useState(false)

  const toggleLearned = (id: string) => {
    setLearned((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filtered = useMemo(() => {
    return GLOSSARY_TERMS.filter((term) => {
      const matchesSearch =
        !search ||
        term.term.toLowerCase().includes(search.toLowerCase()) ||
        term.shortDef.toLowerCase().includes(search.toLowerCase()) ||
        term.fullDef.toLowerCase().includes(search.toLowerCase()) ||
        term.tags?.some((t) => t.toLowerCase().includes(search.toLowerCase()))

      const matchesCategory = category === 'Tous' || term.category === category
      const matchesLearned = !showLearnedOnly || learned.has(term.id)

      return matchesSearch && matchesCategory && matchesLearned
    })
  }, [search, category, showLearnedOnly, learned])

  const learnedCount = learned.size
  const totalCount = GLOSSARY_TERMS.length
  const learnedPct = Math.round((learnedCount / totalCount) * 100)

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
      {/* Search + filters */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 space-y-3">
        {/* Search */}
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">🔍</span>
          <input
            type="text"
            placeholder="Rechercher un terme, une définition, un tag…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-bg-card border border-border-subtle rounded-lg pl-9 pr-4 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent-blue"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              ✕
            </button>
          )}
        </div>

        {/* Category filter + learned toggle */}
        <div className="flex items-center gap-2 flex-wrap">
          {GLOSSARY_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={clsx(
                'px-3 py-1 rounded-full border text-xs font-medium transition-all',
                category === cat
                  ? 'border-accent-blue bg-blue-500/15 text-accent-blue'
                  : 'border-border-subtle bg-bg-card text-text-muted hover:text-text-primary'
              )}
            >
              {cat}
            </button>
          ))}
          <button
            onClick={() => setShowLearnedOnly((v) => !v)}
            className={clsx(
              'ml-auto px-3 py-1 rounded-full border text-xs font-medium transition-all',
              showLearnedOnly
                ? 'border-green-500 bg-green-500/15 text-green-400'
                : 'border-border-subtle bg-bg-card text-text-muted hover:text-text-primary'
            )}
          >
            ✓ Appris seulement
          </button>
        </div>
      </div>

      {/* Progress */}
      <div className="flex items-center gap-4 px-1">
        <div className="flex-1 h-2 bg-bg-card rounded-full overflow-hidden">
          <div
            className="h-full bg-accent-green rounded-full transition-all duration-500"
            style={{ width: `${learnedPct}%` }}
          />
        </div>
        <span className="text-xs font-mono text-text-secondary flex-shrink-0">
          {learnedCount}/{totalCount} appris ({learnedPct}%)
        </span>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between px-1">
        <span className="text-xs text-text-muted">
          {filtered.length} terme{filtered.length > 1 ? 's' : ''}
          {search ? ` pour "${search}"` : ''}
          {category !== 'Tous' ? ` · ${category}` : ''}
        </span>
        {filtered.length < GLOSSARY_TERMS.length && (
          <button
            onClick={() => { setSearch(''); setCategory('Tous'); setShowLearnedOnly(false) }}
            className="text-xs text-accent-blue hover:underline"
          >
            Réinitialiser les filtres
          </button>
        )}
      </div>

      {/* Terms grid */}
      {filtered.length > 0 ? (
        <div className="columns-1 md:columns-2 gap-4 space-y-0">
          {filtered.map((term) => (
            <div key={term.id} className="break-inside-avoid mb-4">
              <GlossaryCard
                term={term}
                isLearned={learned.has(term.id)}
                onToggleLearned={toggleLearned}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 text-text-muted">
          <div className="text-4xl mb-3">🔍</div>
          <p className="text-sm">Aucun terme ne correspond à votre recherche.</p>
        </div>
      )}

      {/* Quick reference table */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface overflow-hidden">
        <div className="px-5 py-3 border-b border-border-subtle">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider">
            Tableau de Référence Rapide — Spreads Croisés
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border-subtle bg-bg-card">
                <th className="text-left px-4 py-3 text-text-muted font-semibold">Spread</th>
                <th className="text-left px-4 py-3 text-text-muted font-semibold">Formule</th>
                <th className="text-left px-4 py-3 text-text-muted font-semibold">Interprétation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle font-mono">
              <tr className="hover:bg-bg-card/50">
                <td className="px-4 py-2.5 text-accent-blue font-semibold font-sans">Spark Spread</td>
                <td className="px-4 py-2.5 text-text-secondary">P_élec − (P_gaz × HR)</td>
                <td className="px-4 py-2.5 text-text-muted font-sans">Marge brute CCGT</td>
              </tr>
              <tr className="hover:bg-bg-card/50">
                <td className="px-4 py-2.5 text-amber-400 font-semibold font-sans">Dark Spread</td>
                <td className="px-4 py-2.5 text-text-secondary">P_élec − (P_coal × HR)</td>
                <td className="px-4 py-2.5 text-text-muted font-sans">Marge brute centrale charbon</td>
              </tr>
              <tr className="hover:bg-bg-card/50">
                <td className="px-4 py-2.5 text-cyan-400 font-semibold font-sans">Clean Spark Spread</td>
                <td className="px-4 py-2.5 text-text-secondary">SS − (EF_gaz × P_EUA)</td>
                <td className="px-4 py-2.5 text-text-muted font-sans">Spark spread net CO₂</td>
              </tr>
              <tr className="hover:bg-bg-card/50">
                <td className="px-4 py-2.5 text-green-400 font-semibold font-sans">Clean Dark Spread</td>
                <td className="px-4 py-2.5 text-text-secondary">DS − (EF_coal × P_EUA)</td>
                <td className="px-4 py-2.5 text-text-muted font-sans">Dark spread net CO₂</td>
              </tr>
              <tr className="hover:bg-bg-card/50">
                <td className="px-4 py-2.5 text-purple-400 font-semibold font-sans">Fuel Switch</td>
                <td className="px-4 py-2.5 text-text-secondary">CSS = CDS → P_CO₂ = ?</td>
                <td className="px-4 py-2.5 text-text-muted font-sans">Prix EUA d'indifférence coal/gas</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
