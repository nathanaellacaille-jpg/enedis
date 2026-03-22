'use client'

import type { QuizCategory } from '@/types'
import clsx from 'clsx'

interface ScoreBoardProps {
  score: number
  total: number
  categoryBreakdown: Record<string, { correct: number; total: number }>
  onRestart: () => void
  onCategory?: (cat: string) => void
}

export default function ScoreBoard({ score, total, categoryBreakdown, onRestart }: ScoreBoardProps) {
  const pct = total > 0 ? Math.round((score / total) * 100) : 0
  const grade =
    pct >= 90 ? { label: 'Excellent', color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/30' } :
    pct >= 75 ? { label: 'Bien', color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/30' } :
    pct >= 60 ? { label: 'Passable', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' } :
    { label: 'À retravailler', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' }

  return (
    <div className="bg-bg-surface border border-border-subtle rounded-2xl overflow-hidden animate-slide-up">
      <div className="px-6 pt-8 pb-6 text-center border-b border-border-subtle">
        {/* Score circle */}
        <div className="inline-flex items-center justify-center w-28 h-28 rounded-full border-4 border-accent-blue mb-4 relative">
          <div className="text-center">
            <div className="text-3xl font-bold font-mono text-text-primary">{pct}%</div>
            <div className="text-xs text-text-muted">{score}/{total}</div>
          </div>
        </div>

        <div className={clsx('inline-block px-4 py-1.5 rounded-full border text-sm font-semibold mb-2', grade.bg, grade.color)}>
          {grade.label}
        </div>
        <p className="text-sm text-text-secondary">
          {score} bonne{score > 1 ? 's' : ''} réponse{score > 1 ? 's' : ''} sur {total} questions
        </p>
      </div>

      {/* Category breakdown */}
      <div className="px-6 py-5">
        <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">
          Résultats par Catégorie
        </div>
        <div className="space-y-3">
          {Object.entries(categoryBreakdown).map(([cat, { correct, total: catTotal }]) => {
            const catPct = catTotal > 0 ? Math.round((correct / catTotal) * 100) : 0
            return (
              <div key={cat}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs text-text-secondary">{cat}</span>
                  <span className="text-xs font-mono text-text-primary">
                    {correct}/{catTotal} ({catPct}%)
                  </span>
                </div>
                <div className="h-1.5 bg-bg-card rounded-full overflow-hidden">
                  <div
                    className={clsx(
                      'h-full rounded-full transition-all duration-500',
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

      <div className="px-6 pb-6">
        <button
          onClick={onRestart}
          className="w-full py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
        >
          Recommencer le Quiz
        </button>
      </div>
    </div>
  )
}
