'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import GlossaryCard from '@/components/glossary/GlossaryCard'
import Flashcard from '@/components/glossary/Flashcard'
import { GLOSSARY_TERMS, GLOSSARY_CATEGORIES } from '@/lib/glossary-data'
import clsx from 'clsx'

// ─── Session ──────────────────────────────────────────────────────────────────

function useSessionId(): string {
  const [id, setId] = useState('')
  useEffect(() => {
    let sid = localStorage.getItem('egm-session-id')
    if (!sid) { sid = crypto.randomUUID(); localStorage.setItem('egm-session-id', sid) }
    setId(sid)
  }, [])
  return id
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GlossaryPage() {
  const sessionId = useSessionId()

  const [search,          setSearch]          = useState('')
  const [category,        setCategory]        = useState<string>('Tous')
  const [favoritesOnly,   setFavoritesOnly]   = useState(false)
  const [favorites,       setFavorites]       = useState<Set<string>>(new Set())
  const [flashcardMode,   setFlashcardMode]   = useState(false)
  const [savingId,        setSavingId]        = useState<string | null>(null)

  // Load favorites from DB
  const loadFavorites = useCallback(async () => {
    if (!sessionId) return
    const res = await fetch(`/api/glossary/favorites?sessionId=${sessionId}`)
    if (res.ok) {
      const ids: string[] = await res.json()
      setFavorites(new Set(ids))
    }
  }, [sessionId])

  useEffect(() => { if (sessionId) loadFavorites() }, [sessionId, loadFavorites])

  // Toggle favorite with DB persist
  const toggleFavorite = useCallback(async (id: string) => {
    const isFav = favorites.has(id)
    // Optimistic update
    setFavorites((prev) => {
      const next = new Set(prev)
      isFav ? next.delete(id) : next.add(id)
      return next
    })
    setSavingId(id)
    try {
      if (isFav) {
        await fetch(`/api/glossary/favorites?sessionId=${sessionId}&termId=${id}`, { method: 'DELETE' })
      } else {
        await fetch('/api/glossary/favorites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, termId: id }),
        })
      }
    } finally {
      setSavingId(null)
    }
  }, [favorites, sessionId])

  // Filtered terms
  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return GLOSSARY_TERMS.filter((t) => {
      const matchSearch = !q
        || t.term.toLowerCase().includes(q)
        || t.shortDef.toLowerCase().includes(q)
        || t.fullDef.toLowerCase().includes(q)
        || t.tags?.some((tag) => tag.toLowerCase().includes(q))
      const matchCat  = category === 'Tous' || t.category === category
      const matchFav  = !favoritesOnly || favorites.has(t.id)
      return matchSearch && matchCat && matchFav
    })
  }, [search, category, favoritesOnly, favorites])

  // Terms for flashcard mode (filtered, or all if no filter)
  const flashcardTerms = useMemo(() => {
    if (filtered.length > 0) return filtered
    return GLOSSARY_TERMS
  }, [filtered])

  const favCount  = favorites.size
  const total     = GLOSSARY_TERMS.length
  const favPct    = Math.round((favCount / total) * 100)

  // Category counts
  const catCounts = useMemo(() => {
    const counts: Record<string, number> = { Tous: GLOSSARY_TERMS.length }
    GLOSSARY_TERMS.forEach((t) => {
      counts[t.category] = (counts[t.category] ?? 0) + 1
    })
    return counts
  }, [])

  return (
    <>
      {/* Flashcard overlay */}
      {flashcardMode && (
        <Flashcard
          terms={flashcardTerms}
          onClose={() => setFlashcardMode(false)}
        />
      )}

      <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">

        {/* Search + filters */}
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 space-y-3">
          {/* Search bar + flashcard button */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">🔍</span>
              <input
                type="text"
                placeholder="Rechercher un terme, définition, tag…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-bg-card border border-border-subtle rounded-lg pl-9 pr-9 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent-blue"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                >✕</button>
              )}
            </div>

            <button
              onClick={() => setFlashcardMode(true)}
              className="px-4 py-2.5 rounded-lg border border-accent-blue bg-blue-500/10 text-accent-blue text-sm font-semibold hover:bg-blue-500/20 transition-colors whitespace-nowrap"
            >
              🃏 Flashcards {filtered.length < total ? `(${filtered.length})` : `(${total})`}
            </button>
          </div>

          {/* Category filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {GLOSSARY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={clsx(
                  'px-3 py-1 rounded-full border text-xs font-medium transition-all',
                  category === cat
                    ? 'border-accent-blue bg-blue-500/15 text-accent-blue'
                    : 'border-border-subtle bg-bg-card text-text-muted hover:text-text-primary hover:bg-bg-elevated'
                )}
              >
                {cat}
                <span className="ml-1 text-[10px] opacity-50">({catCounts[cat] ?? 0})</span>
              </button>
            ))}

            <button
              onClick={() => setFavoritesOnly((v) => !v)}
              className={clsx(
                'ml-auto px-3 py-1 rounded-full border text-xs font-medium transition-all',
                favoritesOnly
                  ? 'border-yellow-500 bg-yellow-500/15 text-yellow-400'
                  : 'border-border-subtle bg-bg-card text-text-muted hover:text-text-primary'
              )}
            >
              ★ Favoris {favCount > 0 && `(${favCount})`}
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="flex items-center gap-4 px-1">
          <div className="flex-1 h-1.5 bg-bg-card rounded-full overflow-hidden">
            <div
              className="h-full bg-yellow-500 rounded-full transition-all duration-500"
              style={{ width: `${favPct}%` }}
            />
          </div>
          <span className="text-xs font-mono text-text-secondary flex-shrink-0">
            {favCount}/{total} favoris ({favPct}%)
          </span>
        </div>

        {/* Results header */}
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-text-muted">
            {filtered.length} terme{filtered.length !== 1 ? 's' : ''}
            {search && ` pour "${search}"`}
            {category !== 'Tous' && ` · ${category}`}
            {favoritesOnly && ' · Favoris'}
          </span>
          {(search || category !== 'Tous' || favoritesOnly) && (
            <button
              onClick={() => { setSearch(''); setCategory('Tous'); setFavoritesOnly(false) }}
              className="text-xs text-accent-blue hover:underline"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {/* Terms grid */}
        {filtered.length > 0 ? (
          <div className="columns-1 md:columns-2 gap-4">
            {filtered.map((term) => (
              <div key={term.id} className="break-inside-avoid mb-4">
                <GlossaryCard
                  term={term}
                  isFavorite={favorites.has(term.id)}
                  onToggleFavorite={toggleFavorite}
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

        {/* Quick reference spreads */}
        <div className="rounded-xl border border-border-subtle bg-bg-surface overflow-hidden">
          <div className="px-5 py-3 border-b border-border-subtle flex items-center justify-between">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              Tableau de Référence — Spreads Croisés
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-card">
                  {['Spread', 'Formule', 'Interprétation', 'Valeur typique'].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-text-muted font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {[
                  { name: 'Spark Spread',       color: 'text-accent-blue',   formula: 'P_élec − (P_gaz × HR)',            note: 'Marge brute CCGT',              typical: '2–8 €/MWh' },
                  { name: 'Dark Spread',         color: 'text-amber-400',     formula: 'P_élec − (P_coal × HR)',           note: 'Marge brute charbon',           typical: '10–25 €/MWh' },
                  { name: 'Clean Spark Spread',  color: 'text-cyan-400',      formula: 'SS − (EF_gaz × P_EUA)',            note: 'Spark spread net CO₂',          typical: '−5–3 €/MWh' },
                  { name: 'Clean Dark Spread',   color: 'text-green-400',     formula: 'DS − (EF_coal × P_EUA)',           note: 'Dark spread net CO₂',           typical: '−15–5 €/MWh' },
                  { name: 'Fuel Switch Price',   color: 'text-purple-400',    formula: 'P_EUA tel que CSS = CDS',          note: 'EUA d\'indiff. coal/gas',        typical: '55–75 €/tCO₂' },
                  { name: 'Crack Spread',        color: 'text-orange-400',    formula: 'P_produit − P_pétrole brut',       note: 'Marge de raffinage',            typical: '15–35 $/bbl' },
                ].map((row) => (
                  <tr key={row.name} className="hover:bg-bg-card/50 font-mono">
                    <td className={clsx('px-4 py-2.5 font-semibold font-sans whitespace-nowrap', row.color)}>{row.name}</td>
                    <td className="px-4 py-2.5 text-text-secondary whitespace-nowrap">{row.formula}</td>
                    <td className="px-4 py-2.5 text-text-muted font-sans">{row.note}</td>
                    <td className="px-4 py-2.5 text-text-secondary whitespace-nowrap">{row.typical}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </>
  )
}
