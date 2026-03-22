'use client'

import { useState, useEffect, useCallback } from 'react'
import clsx from 'clsx'
import { GLOSSARY_TERMS } from '@/lib/glossary-data'
import { QUIZ_QUESTIONS } from '@/lib/quiz-data'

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

interface QuizScore { id: number; score: number; total: number; category: string; timeTaken: number; createdAt: string }
interface Trade     { id: number; commodity: string; direction: string; quantity: number; entryPrice: number; notional: number; riskReward: number | null; createdAt: string }

function formatTime(s: number) {
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${(s % 60).toString().padStart(2, '0')}s`
}

const COMMODITY_LABELS: Record<string, string> = {
  POWER_FR: '⚡ Power FR', TTF_GAS: '🔥 TTF Gas', EUA_CO2: '🌿 EUA CO₂', BRENT: '🛢️ Brent',
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProgressPage() {
  const sessionId  = useSessionId()
  const [scores,   setScores]   = useState<QuizScore[]>([])
  const [trades,   setTrades]   = useState<Trade[]>([])
  const [favIds,   setFavIds]   = useState<string[]>([])
  const [loading,  setLoading]  = useState(true)

  const load = useCallback(async () => {
    if (!sessionId) return
    setLoading(true)
    const [s, t, f] = await Promise.all([
      fetch(`/api/quiz/scores?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
      fetch(`/api/trades?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
      fetch(`/api/glossary/favorites?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
    ])
    setScores(s)
    setTrades(t)
    setFavIds(f)
    setLoading(false)
  }, [sessionId])

  useEffect(() => { if (sessionId) load() }, [sessionId, load])

  // ── Computed ──────────────────────────────────────────────────────────────

  const avgScore = scores.length
    ? Math.round(scores.reduce((a, s) => a + (s.score / s.total) * 100, 0) / scores.length)
    : null

  const bestScore = scores.length
    ? Math.max(...scores.map((s) => Math.round((s.score / s.total) * 100)))
    : null

  const quizByCategory = QUIZ_QUESTIONS.reduce<Record<string, { correct: number; total: number }>>((acc, q) => {
    const cat = q.category
    if (!acc[cat]) acc[cat] = { correct: 0, total: 0 }
    // Count from scores that match this category (approximate: use total sessions)
    return acc
  }, {})

  // Category breakdown from scores data
  const catBreakdown: Record<string, { sessions: number; avgPct: number }> = {}
  scores.forEach((s) => {
    const cat = s.category === 'all' ? 'Tous' : s.category
    if (!catBreakdown[cat]) catBreakdown[cat] = { sessions: 0, avgPct: 0 }
    catBreakdown[cat].sessions++
    catBreakdown[cat].avgPct += (s.score / s.total) * 100
  })
  Object.values(catBreakdown).forEach((v) => { v.avgPct = Math.round(v.avgPct / v.sessions) })

  const favTerms = GLOSSARY_TERMS.filter((t) => favIds.includes(t.id))

  const favByCategory: Record<string, string[]> = {}
  favTerms.forEach((t) => {
    if (!favByCategory[t.category]) favByCategory[t.category] = []
    favByCategory[t.category].push(t.term)
  })

  const totalNotional = trades.reduce((s, t) => s + t.notional, 0)

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">

      {/* Header + print button */}
      <div className="flex items-center justify-between no-print">
        <div>
          <h2 className="text-lg font-bold text-text-primary">Bilan de Progression</h2>
          <p className="text-xs text-text-muted mt-0.5">Résumé de votre session d'étude — exportable en PDF</p>
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
        >
          🖨️ Exporter en PDF
        </button>
      </div>

      {loading ? (
        <div className="text-center py-16 text-text-muted text-sm">Chargement…</div>
      ) : (
        <>
          {/* ── Section 1: KPI summary ── */}
          <div className="print-break-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">Résumé</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Sessions quiz',     value: scores.length > 0 ? String(scores.length) : '—',      color: 'text-accent-blue' },
                { label: 'Score moyen',       value: avgScore != null ? `${avgScore}%` : '—',               color: avgScore != null ? (avgScore >= 75 ? 'text-accent-green' : avgScore >= 60 ? 'text-amber-400' : 'text-accent-red') : 'text-text-muted' },
                { label: 'Meilleur score',    value: bestScore != null ? `${bestScore}%` : '—',             color: 'text-accent-green' },
                { label: 'Trades simulés',    value: trades.length > 0 ? String(trades.length) : '—',       color: 'text-purple-400' },
                { label: 'Notionnel total',   value: totalNotional > 0 ? `${Math.round(totalNotional / 1000)}k` : '—', color: 'text-text-primary' },
                { label: 'Favoris glossaire', value: favIds.length > 0 ? `${favIds.length}/60` : '—',       color: 'text-yellow-400' },
                { label: 'Catég. quizzées',   value: Object.keys(catBreakdown).length > 0 ? String(Object.keys(catBreakdown).length) : '—', color: 'text-text-primary' },
                { label: 'Temps total quiz',  value: scores.length > 0 ? formatTime(scores.reduce((s, r) => s + r.timeTaken, 0)) : '—', color: 'text-text-secondary' },
              ].map((k) => (
                <div key={k.label} className="bg-bg-surface border border-border-subtle rounded-xl p-3.5">
                  <div className="text-[10px] text-text-muted mb-1">{k.label}</div>
                  <div className={clsx('text-xl font-bold font-mono', k.color)}>{k.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Section 2: Quiz history ── */}
          {scores.length > 0 && (
            <div className="print-break-avoid">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">Historique Quiz</h3>
              <div className="bg-bg-surface border border-border-subtle rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-card">
                      {['#', 'Date', 'Catégorie', 'Score', '%', 'Temps'].map((h) => (
                        <th key={h} className="text-left px-4 py-2.5 font-semibold text-text-muted">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle font-mono">
                    {scores.map((s, i) => {
                      const pct = Math.round((s.score / s.total) * 100)
                      return (
                        <tr key={s.id} className="hover:bg-bg-elevated/30">
                          <td className="px-4 py-2 text-text-muted">{i + 1}</td>
                          <td className="px-4 py-2 text-text-secondary whitespace-nowrap">
                            {new Date(s.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                            {' '}
                            {new Date(s.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="px-4 py-2 text-text-secondary">{s.category === 'all' ? 'Tous' : s.category}</td>
                          <td className="px-4 py-2 text-text-primary">{s.score}/{s.total}</td>
                          <td className={clsx('px-4 py-2 font-bold', pct >= 75 ? 'text-accent-green' : pct >= 60 ? 'text-amber-400' : 'text-accent-red')}>
                            {pct}%
                          </td>
                          <td className="px-4 py-2 text-text-muted">{formatTime(s.timeTaken)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Section 3: Trades ── */}
          {trades.length > 0 && (
            <div className="print-break-before print-break-avoid">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">Trades Simulés</h3>
              <div className="bg-bg-surface border border-border-subtle rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-card">
                      {['#', 'Produit', 'Direction', 'Qté', 'Entrée', 'Notionnel', 'R/R', 'Date'].map((h) => (
                        <th key={h} className="text-left px-3 py-2.5 font-semibold text-text-muted whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle font-mono">
                    {[...trades].reverse().map((t, i) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 text-text-muted">{i + 1}</td>
                        <td className="px-3 py-2 text-text-secondary whitespace-nowrap">{COMMODITY_LABELS[t.commodity] ?? t.commodity}</td>
                        <td className={clsx('px-3 py-2 font-bold', t.direction === 'LONG' ? 'text-accent-green' : 'text-accent-red')}>
                          {t.direction === 'LONG' ? '▲' : '▼'} {t.direction}
                        </td>
                        <td className="px-3 py-2 text-text-secondary">{t.quantity.toLocaleString('fr-FR')}</td>
                        <td className="px-3 py-2 text-text-primary">{t.entryPrice.toFixed(2)}</td>
                        <td className="px-3 py-2 text-text-secondary">{Math.round(t.notional).toLocaleString('fr-FR')}</td>
                        <td className={clsx('px-3 py-2', t.riskReward != null ? (t.riskReward >= 2 ? 'text-accent-green' : t.riskReward >= 1 ? 'text-amber-400' : 'text-accent-red') : 'text-text-muted')}>
                          {t.riskReward != null ? `1:${t.riskReward.toFixed(1)}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-text-muted whitespace-nowrap">
                          {new Date(t.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Section 4: Glossary favorites ── */}
          {favTerms.length > 0 && (
            <div className="print-break-before print-break-avoid">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">
                Termes en Favoris ({favTerms.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {Object.entries(favByCategory).map(([cat, terms]) => (
                  <div key={cat} className="bg-bg-surface border border-border-subtle rounded-xl p-4">
                    <div className="text-xs font-semibold text-text-primary mb-3">{cat}</div>
                    <div className="space-y-1.5">
                      {terms.map((term) => {
                        const gt = GLOSSARY_TERMS.find((t) => t.term === term)!
                        return (
                          <div key={term} className="text-xs">
                            <span className="font-semibold text-text-primary">{term}</span>
                            {gt?.shortDef && (
                              <span className="text-text-muted ml-2">— {gt.shortDef}</span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Empty state ── */}
          {scores.length === 0 && trades.length === 0 && favIds.length === 0 && (
            <div className="text-center py-16 space-y-3">
              <div className="text-5xl">📋</div>
              <p className="text-text-secondary text-sm">Aucune donnée enregistrée pour cette session.</p>
              <p className="text-text-muted text-xs">Faites un quiz, simulez un trade ou ajoutez des favoris au glossaire pour voir votre progression ici.</p>
              <div className="flex gap-3 justify-center mt-4">
                <a href="/quiz"      className="px-4 py-2 rounded-lg bg-accent-blue text-white text-sm font-medium hover:bg-blue-500 transition-colors">Commencer un quiz</a>
                <a href="/simulator" className="px-4 py-2 rounded-lg border border-border-DEFAULT text-text-secondary text-sm hover:text-text-primary transition-colors">Simuler un trade</a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
