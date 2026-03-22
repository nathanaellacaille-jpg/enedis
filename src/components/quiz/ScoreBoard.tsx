'use client'

import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import clsx from 'clsx'

interface ScoreEntry {
  id: number
  score: number
  total: number
  category: string
  timeTaken: number
  createdAt: string
}

interface Props {
  score: number
  total: number
  categoryBreakdown: Record<string, { correct: number; total: number }>
  timeTaken: number              // seconds
  missedCount: number
  history: ScoreEntry[]
  onRestart: () => void
  onRevision: () => void
}

const SHORT_CAT: Record<string, string> = {
  'Marchés Énergie':         'Énergie',
  'Dérivés & Structuration': 'Dérivés',
  'Gestion des Risques':     'Risques',
  'Marchés Électricité':     'Électricité',
  'Réglementation & ESG':    'ESG',
}

function formatTime(s: number): string {
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

const RadarTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null
  const { subject, score } = payload[0]?.payload ?? {}
  return (
    <div className="bg-bg-card border border-border-DEFAULT rounded-lg px-3 py-1.5 text-xs shadow">
      <span className="text-text-secondary">{subject}: </span>
      <span className="font-mono font-bold text-accent-blue">{score}%</span>
    </div>
  )
}

export default function ScoreBoard({
  score, total, categoryBreakdown, timeTaken, missedCount, history, onRestart, onRevision,
}: Props) {
  const pct = total > 0 ? Math.round((score / total) * 100) : 0
  const grade =
    pct >= 90 ? { label: 'Excellent',      color: 'text-green-400',  bg: 'bg-green-500/10 border-green-500/30' } :
    pct >= 75 ? { label: 'Bien',           color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30' } :
    pct >= 60 ? { label: 'Passable',       color: 'text-amber-400',  bg: 'bg-amber-500/10 border-amber-500/30' } :
                { label: 'À retravailler', color: 'text-red-400',    bg: 'bg-red-500/10 border-red-500/30' }

  const radarData = Object.entries(categoryBreakdown).map(([cat, { correct, total: t }]) => ({
    subject: SHORT_CAT[cat] ?? cat,
    score: t > 0 ? Math.round((correct / t) * 100) : 0,
    fullMark: 100,
  }))

  return (
    <div className="space-y-4 animate-slide-up">

      {/* Main score card */}
      <div className="bg-bg-surface border border-border-subtle rounded-2xl overflow-hidden">
        {/* Score header */}
        <div className="px-6 pt-8 pb-6 text-center border-b border-border-subtle">
          <div className="inline-flex items-center justify-center w-28 h-28 rounded-full border-4 border-accent-blue mb-4">
            <div className="text-center">
              <div className="text-3xl font-bold font-mono text-text-primary">{pct}%</div>
              <div className="text-xs text-text-muted">{score}/{total}</div>
            </div>
          </div>

          <div className={clsx('inline-block px-4 py-1.5 rounded-full border text-sm font-semibold mb-3', grade.bg, grade.color)}>
            {grade.label}
          </div>

          <div className="flex items-center justify-center gap-4 text-xs text-text-muted">
            <span>Temps: <span className="font-mono text-text-secondary">{formatTime(timeTaken)}</span></span>
            <span>Moy/Q: <span className="font-mono text-text-secondary">{total > 0 ? formatTime(Math.round(timeTaken / total)) : '—'}</span></span>
            {missedCount > 0 && (
              <span className="text-accent-red">{missedCount} erreur{missedCount > 1 ? 's' : ''}</span>
            )}
          </div>
        </div>

        {/* Radar chart */}
        {radarData.length >= 3 && (
          <div className="px-6 pt-5 pb-2 border-b border-border-subtle">
            <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
              Profil de Maîtrise par Thème
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <RadarChart data={radarData} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
                <PolarGrid stroke="#1e293b" />
                <PolarAngleAxis
                  dataKey="subject"
                  tick={{ fontSize: 10, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tick={{ fontSize: 9, fill: '#475569' }}
                  tickCount={4}
                  tickFormatter={(v) => `${v}%`}
                  stroke="#1e293b"
                />
                <Radar
                  name="Score"
                  dataKey="score"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.18}
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#3b82f6', strokeWidth: 0 }}
                />
                <Tooltip content={<RadarTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Category bars */}
        <div className="px-6 py-5 border-b border-border-subtle">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">
            Détail par Catégorie
          </div>
          <div className="space-y-3">
            {Object.entries(categoryBreakdown).map(([cat, { correct, total: catTotal }]) => {
              const catPct = catTotal > 0 ? Math.round((correct / catTotal) * 100) : 0
              return (
                <div key={cat}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-text-secondary">{cat}</span>
                    <span className="text-xs font-mono text-text-primary">
                      {correct}/{catTotal} — {catPct}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-bg-card rounded-full overflow-hidden">
                    <div
                      className={clsx(
                        'h-full rounded-full transition-all duration-700',
                        catPct >= 80 ? 'bg-accent-green' :
                        catPct >= 60 ? 'bg-accent-blue' :
                        catPct >= 40 ? 'bg-amber-400' : 'bg-accent-red'
                      )}
                      style={{ width: `${catPct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-5 flex gap-3">
          {missedCount > 0 && (
            <button
              onClick={onRevision}
              className="flex-1 py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-400 text-sm font-semibold hover:bg-amber-500/20 transition-colors"
            >
              Revoir les erreurs ({missedCount})
            </button>
          )}
          <button
            onClick={onRestart}
            className="flex-1 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
          >
            Nouveau Quiz
          </button>
        </div>
      </div>

      {/* Score history */}
      {history.length > 0 && (
        <div className="bg-bg-surface border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border-subtle">
            <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              Historique de Session
            </span>
          </div>
          <div className="divide-y divide-border-subtle">
            {history.map((h, i) => {
              const hPct = h.total > 0 ? Math.round((h.score / h.total) * 100) : 0
              return (
                <div key={h.id} className="flex items-center gap-4 px-4 py-2.5 text-xs font-mono">
                  <span className="text-text-muted w-4">{i + 1}</span>
                  <span className={clsx(
                    'font-bold w-10',
                    hPct >= 75 ? 'text-accent-green' : hPct >= 60 ? 'text-amber-400' : 'text-accent-red'
                  )}>
                    {hPct}%
                  </span>
                  <span className="text-text-secondary">{h.score}/{h.total}</span>
                  <span className="text-text-muted">{h.category === 'all' ? 'Tous' : h.category}</span>
                  <span className="text-text-muted ml-auto">{formatTime(h.timeTaken)}</span>
                  <span className="text-text-muted text-[10px]">
                    {new Date(h.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
