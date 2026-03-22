'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import clsx from 'clsx'

// ─── Session + streak ─────────────────────────────────────────────────────────

function useSessionId(): string {
  const [id, setId] = useState('')
  useEffect(() => {
    let sid = localStorage.getItem('egm-session-id')
    if (!sid) { sid = crypto.randomUUID(); localStorage.setItem('egm-session-id', sid) }
    setId(sid)
  }, [])
  return id
}

function useStreak(): number {
  const [streak, setStreak] = useState(0)
  useEffect(() => {
    const today = new Date().toDateString()
    const last  = localStorage.getItem('egm-last-visit')
    const cur   = parseInt(localStorage.getItem('egm-streak') ?? '0')
    if (last === today) {
      setStreak(cur)
    } else {
      const yesterday = new Date(Date.now() - 86400000).toDateString()
      const next = last === yesterday ? cur + 1 : 1
      localStorage.setItem('egm-streak', String(next))
      localStorage.setItem('egm-last-visit', today)
      setStreak(next)
    }
  }, [])
  return streak
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface QuizScore { id: number; score: number; total: number; category: string; timeTaken: number; createdAt: string }
interface Trade     { id: number; commodity: string; direction: string; quantity: number; entryPrice: number; notional: number; riskReward: number | null; createdAt: string }

// ─── Data ─────────────────────────────────────────────────────────────────────

const MODULES = [
  { href: '/quotes',         icon: '📊', title: 'Terminal de Cotations',  badge: '16 produits',  color: 'from-blue-600/20 to-cyan-600/10',   border: 'border-blue-500/30',   badgeCls: 'bg-blue-500/20 text-blue-300' },
  { href: '/forward-curves', icon: '📈', title: 'Courbes Forward',        badge: '4 curves',     color: 'from-amber-600/20 to-orange-600/10',border: 'border-amber-500/30',  badgeCls: 'bg-amber-500/20 text-amber-300' },
  { href: '/simulator',      icon: '⚡', title: 'Simulateur de Trades',   badge: 'Long/Short',   color: 'from-purple-600/20 to-pink-600/10', border: 'border-purple-500/30', badgeCls: 'bg-purple-500/20 text-purple-300' },
  { href: '/quiz',           icon: '🎯', title: 'Quiz Adaptatif',         badge: '50 QCM',       color: 'from-green-600/20 to-emerald-600/10',border: 'border-green-500/30', badgeCls: 'bg-green-500/20 text-green-300' },
  { href: '/glossary',       icon: '📚', title: 'Glossaire',              badge: '60 termes',    color: 'from-rose-600/20 to-pink-600/10',   border: 'border-rose-500/30',   badgeCls: 'bg-rose-500/20 text-rose-300' },
]

const KEY_CONCEPTS = [
  { term: 'Spark Spread',      desc: 'Marge brute centrale gaz',           formula: 'P_élec − P_gaz × HR' },
  { term: 'Clean Spark Spread',desc: 'Spark spread net carbone',           formula: 'SS − EF × P_EUA' },
  { term: 'VaR 95%',           desc: 'Perte max probable J+1',             formula: 'σ × 1.645 × Valeur' },
  { term: 'Delta Neutre',      desc: 'Port. insensible au spot',           formula: 'Σ Δᵢ × posᵢ = 0' },
  { term: 'Contango',          desc: 'Futures > Spot',                     formula: 'F = S × e^(r+s−y)T' },
  { term: 'Merit Order',       desc: 'Dispatch coût marginal croissant',   formula: 'P = MC(dernière unité)' },
]

const COMMODITY_ICONS: Record<string, string> = { POWER_FR: '⚡', TTF_GAS: '🔥', EUA_CO2: '🌿', BRENT: '🛢️' }

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HomePage() {
  const sessionId  = useSessionId()
  const streak     = useStreak()
  const [scores,   setScores]   = useState<QuizScore[]>([])
  const [trades,   setTrades]   = useState<Trade[]>([])
  const [favCount, setFavCount] = useState(0)

  useEffect(() => {
    if (!sessionId) return
    Promise.all([
      fetch(`/api/quiz/scores?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
      fetch(`/api/trades?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
      fetch(`/api/glossary/favorites?sessionId=${sessionId}`).then((r) => r.ok ? r.json() : []),
    ]).then(([s, t, f]) => {
      setScores(s)
      setTrades(t)
      setFavCount(Array.isArray(f) ? f.length : 0)
    })
  }, [sessionId])

  // Today's best score
  const todayStr = new Date().toDateString()
  const todayScores = scores.filter((s) => new Date(s.createdAt).toDateString() === todayStr)
  const bestToday   = todayScores.length
    ? Math.max(...todayScores.map((s) => Math.round((s.score / s.total) * 100)))
    : null

  const lastTrades = [...trades].reverse().slice(0, 3)

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-bg-surface p-7">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 via-transparent to-cyan-600/5 pointer-events-none" />
        <div className="relative flex items-start justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 font-mono mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              Entretien Engie Global Markets
            </div>
            <h2 className="text-3xl font-bold text-text-primary mb-2">
              Préparez votre entretien<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400">
                Trading Énergie
              </span>
            </h2>
            <p className="text-sm text-text-secondary max-w-xl leading-relaxed">
              5 modules interactifs — cotations live, courbes forward, simulation de trades, quiz adaptatif, glossaire complet.
            </p>
            <div className="flex gap-3 mt-5">
              <Link href="/quiz"   className="px-5 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-medium hover:bg-blue-500 transition-colors">Commencer le Quiz →</Link>
              <Link href="/progress" className="px-5 py-2.5 rounded-lg border border-border-DEFAULT text-text-secondary text-sm font-medium hover:text-text-primary transition-colors">Voir ma progression</Link>
            </div>
          </div>
          <div className="hidden lg:block text-5xl flex-shrink-0">🏭</div>
        </div>
      </div>

      {/* ── KPI strip ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Streak',
            value: streak > 0 ? `${streak} jour${streak > 1 ? 's' : ''}` : 'Nouveau',
            icon: streak >= 7 ? '🔥' : streak >= 3 ? '⚡' : '🌱',
            color: streak >= 7 ? 'text-amber-400' : streak >= 3 ? 'text-blue-400' : 'text-green-400',
            sub: streak >= 7 ? 'Série impressionnante !' : streak >= 3 ? 'Bonne régularité' : 'Continuez !',
          },
          {
            label: 'Quiz du jour',
            value: bestToday != null ? `${bestToday}%` : '—',
            icon: bestToday == null ? '🎯' : bestToday >= 80 ? '🏆' : bestToday >= 60 ? '👍' : '📖',
            color: bestToday == null ? 'text-text-muted' : bestToday >= 80 ? 'text-accent-green' : bestToday >= 60 ? 'text-accent-blue' : 'text-amber-400',
            sub: bestToday != null ? `${todayScores.length} session${todayScores.length > 1 ? 's' : ''} aujourd\'hui` : 'Pas encore joué',
          },
          {
            label: 'Trades simulés',
            value: trades.length > 0 ? String(trades.length) : '—',
            icon: '📊',
            color: 'text-purple-400',
            sub: trades.length > 0 ? 'positions enregistrées' : 'Aucun trade',
          },
          {
            label: 'Favoris glossaire',
            value: favCount > 0 ? String(favCount) : '—',
            icon: '★',
            color: 'text-yellow-400',
            sub: favCount > 0 ? `${favCount}/60 termes` : 'Aucun favori',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-bg-surface border border-border-subtle rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">{kpi.label}</span>
              <span className="text-lg">{kpi.icon}</span>
            </div>
            <div className={clsx('text-2xl font-bold font-mono mb-1', kpi.color)}>{kpi.value}</div>
            <div className="text-[11px] text-text-muted">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Activity: recent quiz + last trades ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Recent quiz scores */}
        <div className="bg-bg-surface border border-border-subtle rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">Sessions Quiz récentes</span>
            <Link href="/quiz" className="text-[10px] text-accent-blue hover:underline">Lancer →</Link>
          </div>
          {scores.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-text-muted">Aucune session enregistrée</div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {scores.slice(0, 5).map((s) => {
                const pct = Math.round((s.score / s.total) * 100)
                return (
                  <div key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-xs font-mono">
                    <span className={clsx('font-bold w-10', pct >= 75 ? 'text-accent-green' : pct >= 60 ? 'text-amber-400' : 'text-accent-red')}>
                      {pct}%
                    </span>
                    <span className="text-text-secondary">{s.score}/{s.total}</span>
                    <span className="text-text-muted truncate">{s.category === 'all' ? 'Tous' : s.category}</span>
                    <span className="ml-auto text-text-muted text-[10px] whitespace-nowrap">
                      {new Date(s.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Last trades */}
        <div className="bg-bg-surface border border-border-subtle rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">Derniers Trades</span>
            <Link href="/simulator" className="text-[10px] text-accent-blue hover:underline">Simulateur →</Link>
          </div>
          {lastTrades.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-text-muted">Aucun trade enregistré</div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {lastTrades.map((t) => (
                <div key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                  <span className="text-base">{COMMODITY_ICONS[t.commodity] ?? '📈'}</span>
                  <span className={clsx('font-mono font-bold', t.direction === 'LONG' ? 'text-accent-green' : 'text-accent-red')}>
                    {t.direction === 'LONG' ? '▲' : '▼'} {t.direction}
                  </span>
                  <span className="text-text-secondary font-mono">{t.entryPrice.toFixed(2)}</span>
                  <span className="text-text-muted">{t.commodity}</span>
                  {t.riskReward != null && (
                    <span className={clsx('ml-auto font-mono', t.riskReward >= 2 ? 'text-accent-green' : t.riskReward >= 1 ? 'text-amber-400' : 'text-accent-red')}>
                      R/R {t.riskReward.toFixed(1)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Modules grid ── */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">Modules</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {MODULES.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className={clsx('card-hover relative block rounded-xl border p-4 bg-gradient-to-br transition-all', mod.border, mod.color)}
            >
              <div className="flex items-start justify-between mb-2.5">
                <span className="text-xl">{mod.icon}</span>
                <span className={clsx('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full', mod.badgeCls)}>{mod.badge}</span>
              </div>
              <div className="text-xs font-semibold text-text-primary mb-1">{mod.title}</div>
              <div className="text-[10px] text-text-muted flex items-center gap-1">Accéder →</div>
            </Link>
          ))}
        </div>
      </div>

      {/* ── Key formulas ── */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-3">Formules Clés</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {KEY_CONCEPTS.map((c) => (
            <div key={c.term} className="bg-bg-surface border border-border-subtle rounded-lg px-4 py-3">
              <div className="text-xs font-semibold text-text-primary mb-1">{c.term}</div>
              <div className="text-[11px] text-text-muted mb-2">{c.desc}</div>
              <code className="text-[11px] font-mono text-accent-cyan bg-bg-base px-2 py-1 rounded">{c.formula}</code>
            </div>
          ))}
        </div>
      </div>

      {/* ── Interview tips ── */}
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
        <div className="flex items-start gap-3">
          <span className="text-xl mt-0.5">💡</span>
          <div>
            <h4 className="text-sm font-semibold text-amber-300 mb-2">Conseils pour l'entretien EGM</h4>
            <ul className="text-xs text-text-secondary space-y-1.5 leading-relaxed">
              <li>• Maîtrisez les <strong className="text-text-primary">spreads croisés</strong> (spark, dark, clean) — base du trading électricité/gaz</li>
              <li>• Expliquez la <strong className="text-text-primary">structure forward</strong> et pourquoi TTF est en contango saisonnier</li>
              <li>• Préparez la <strong className="text-text-primary">crise énergétique 2022</strong> (TTF à 350 €/MWh, rôle du LNG américain)</li>
              <li>• Connaissez les <strong className="text-text-primary">Grecs des options</strong> et le delta hedging — EGM trade des options énergie</li>
              <li>• Suivez l'actualité <strong className="text-text-primary">EU ETS, REMIT II, réforme marché électricité</strong> (EMR 2024)</li>
            </ul>
          </div>
        </div>
      </div>

    </div>
  )
}
