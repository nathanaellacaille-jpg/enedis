'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import QuizCard from '@/components/quiz/QuizCard'
import ScoreBoard from '@/components/quiz/ScoreBoard'
import { QUIZ_QUESTIONS, QUIZ_CATEGORIES } from '@/lib/quiz-data'
import type { QuizCategory, QuizQuestion } from '@/types'
import clsx from 'clsx'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function useSessionId(): string {
  const [id, setId] = useState('')
  useEffect(() => {
    let sid = localStorage.getItem('egm-session-id')
    if (!sid) { sid = crypto.randomUUID(); localStorage.setItem('egm-session-id', sid) }
    setId(sid)
  }, [])
  return id
}

interface ScoreEntry {
  id: number; score: number; total: number
  category: string; timeTaken: number; createdAt: string
}

type Mode = 'start' | 'quiz' | 'revision' | 'score'

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function QuizPage() {
  const sessionId = useSessionId()

  const [mode, setMode]         = useState<Mode>('start')
  const [selectedCat, setCat]   = useState<string>('Tous')
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers]   = useState<Record<number, { answer: number; correct: boolean }>>({})
  const [history, setHistory]   = useState<ScoreEntry[]>([])

  // Timer
  const startTimeRef = useRef<number>(0)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (mode !== 'quiz' && mode !== 'revision') return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000)), 1000)
    return () => clearInterval(id)
  }, [mode])

  // Load history
  const loadHistory = useCallback(async () => {
    if (!sessionId) return
    const res = await fetch(`/api/quiz/scores?sessionId=${sessionId}`)
    if (res.ok) setHistory(await res.json())
  }, [sessionId])

  useEffect(() => { if (sessionId) loadHistory() }, [sessionId, loadHistory])

  // Save score
  const saveScore = useCallback(async (score: number, total: number, category: string, timeTaken: number) => {
    if (!sessionId) return
    await fetch('/api/quiz/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, score, total, category, timeTaken }),
    })
    await loadHistory()
  }, [sessionId, loadHistory])

  // Launch quiz
  const startQuiz = useCallback((pool: QuizQuestion[], cat: string) => {
    const q = shuffle(pool).slice(0, Math.min(15, pool.length))
    setQuestions(q)
    setAnswers({})
    setCurrentIndex(0)
    startTimeRef.current = Date.now()
    setElapsed(0)
    setMode(cat === '__revision' ? 'revision' : 'quiz')
  }, [])

  const handleStart = useCallback(() => {
    const pool = selectedCat === 'Tous'
      ? QUIZ_QUESTIONS
      : QUIZ_QUESTIONS.filter((q) => q.category === selectedCat)
    startQuiz(pool, selectedCat)
  }, [selectedCat, startQuiz])

  const handleAnswer = useCallback((questionId: number, answerIndex: number, correct: boolean) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { answer: answerIndex, correct } }))
  }, [])

  const handleNext = useCallback(async () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1)
    } else {
      // Quiz complete
      const finalElapsed = Math.floor((Date.now() - startTimeRef.current) / 1000)
      setElapsed(finalElapsed)
      const score = Object.values(answers).filter((a) => a.correct).length + (answers[questions[currentIndex].id]?.correct ? 0 : 0)
      // count all incl current
      const allAnswers = { ...answers }
      const correctCount = Object.values(allAnswers).filter((a) => a.correct).length
      const cat = mode === 'revision' ? 'Révision' : (selectedCat === 'Tous' ? 'all' : selectedCat)
      await saveScore(correctCount, questions.length, cat, finalElapsed)
      setMode('score')
    }
  }, [currentIndex, questions, answers, mode, selectedCat, saveScore])

  const handleRevision = useCallback(() => {
    const missedIds = Object.entries(answers)
      .filter(([, v]) => !v.correct)
      .map(([id]) => parseInt(id))
    const missedQs = QUIZ_QUESTIONS.filter((q) => missedIds.includes(q.id))
    if (missedQs.length === 0) return
    startQuiz(missedQs, '__revision')
  }, [answers, startQuiz])

  const handleRestart = useCallback(() => {
    setMode('start')
    setAnswers({})
    setCurrentIndex(0)
  }, [])

  // Derived
  const filteredCount = useMemo(() => {
    if (selectedCat === 'Tous') return QUIZ_QUESTIONS.length
    return QUIZ_QUESTIONS.filter((q) => q.category === selectedCat).length
  }, [selectedCat])

  const score = useMemo(() => Object.values(answers).filter((a) => a.correct).length, [answers])

  const categoryBreakdown = useMemo(() => {
    const bd: Record<string, { correct: number; total: number }> = {}
    questions.forEach((q) => {
      if (!bd[q.category]) bd[q.category] = { correct: 0, total: 0 }
      bd[q.category].total++
      if (answers[q.id]?.correct) bd[q.category].correct++
    })
    return bd
  }, [questions, answers])

  const missedCount = useMemo(
    () => Object.values(answers).filter((a) => !a.correct).length,
    [answers]
  )

  const currentQuestion = questions[currentIndex]
  const isCurrentAnswered = currentQuestion ? answers[currentQuestion.id] !== undefined : false

  // ── Start screen ──────────────────────────────────────────────────────────
  if (mode === 'start') {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
        <div className="bg-bg-surface border border-border-subtle rounded-2xl p-8">
          <div className="text-center mb-8">
            <div className="text-4xl mb-3">🎯</div>
            <h2 className="text-2xl font-bold text-text-primary mb-2">Quiz Adaptatif EGM</h2>
            <p className="text-sm text-text-secondary">
              50 questions sur les marchés énergie — choisissez une catégorie ou testez-vous sur l'ensemble
            </p>
          </div>

          {/* Category selector */}
          <div className="mb-6">
            <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Catégorie</div>
            <div className="flex flex-wrap gap-2">
              {QUIZ_CATEGORIES.map((cat) => {
                const count = cat === 'Tous' ? QUIZ_QUESTIONS.length
                  : QUIZ_QUESTIONS.filter((q) => q.category === cat).length
                return (
                  <button
                    key={cat}
                    onClick={() => setCat(cat)}
                    className={clsx(
                      'px-3 py-1.5 rounded-lg border text-xs font-medium transition-all',
                      selectedCat === cat
                        ? 'border-accent-blue bg-blue-500/15 text-accent-blue'
                        : 'border-border-subtle bg-bg-card text-text-muted hover:text-text-primary hover:bg-bg-elevated'
                    )}
                  >
                    {cat} <span className="text-[10px] opacity-60">({count})</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 mb-8">
            {[
              { value: Math.min(15, filteredCount), label: 'Questions' },
              { value: 5, label: 'Catégories' },
              { value: 3, label: 'Niveaux' },
            ].map((s) => (
              <div key={s.label} className="bg-bg-card rounded-lg p-3 text-center">
                <div className="text-xl font-bold font-mono text-accent-blue">{s.value}</div>
                <div className="text-[10px] text-text-muted mt-1">{s.label}</div>
              </div>
            ))}
          </div>

          <button
            onClick={handleStart}
            className="w-full py-3 rounded-xl bg-accent-blue text-white font-semibold hover:bg-blue-500 transition-colors"
          >
            Démarrer le Quiz →
          </button>
        </div>

        {/* Topic overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { cat: 'Marchés Énergie',         topics: 'TTF, EUA, Spark Spread, Merit Order, ARENH', icon: '⚡' },
            { cat: 'Dérivés & Structuration',  topics: 'Futures, Swaps, Options, Black-76, Tolling', icon: '📐' },
            { cat: 'Gestion des Risques',      topics: 'VaR, CVaR, Delta, Gamma, Stress Testing',   icon: '⚠️' },
            { cat: 'Marchés Électricité',       topics: 'Day-Ahead, EPEX, Couplage, Prix négatifs',  icon: '🔌' },
            { cat: 'Réglementation & ESG',      topics: 'EU ETS, REMIT, MiFID II, MACF, REPowerEU', icon: '🏛️' },
          ].map((item) => (
            <div key={item.cat} className="bg-bg-surface border border-border-subtle rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <span>{item.icon}</span>
                <span className="text-xs font-semibold text-text-primary">{item.cat}</span>
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed">{item.topics}</p>
            </div>
          ))}
        </div>

        {/* History preview */}
        {history.length > 0 && (
          <div className="bg-bg-surface border border-border-subtle rounded-xl p-4">
            <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
              Sessions récentes
            </div>
            <div className="space-y-1.5">
              {history.slice(0, 5).map((h) => {
                const hPct = h.total > 0 ? Math.round((h.score / h.total) * 100) : 0
                return (
                  <div key={h.id} className="flex items-center gap-3 text-xs font-mono px-2 py-1.5 rounded-lg bg-bg-card">
                    <span className={clsx(
                      'font-bold w-10',
                      hPct >= 75 ? 'text-accent-green' : hPct >= 60 ? 'text-amber-400' : 'text-accent-red'
                    )}>
                      {hPct}%
                    </span>
                    <span className="text-text-secondary">{h.score}/{h.total}</span>
                    <span className="text-text-muted">{h.category === 'all' ? 'Tous' : h.category}</span>
                    <span className="ml-auto text-text-muted">
                      {new Date(h.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                      {' · '}
                      {Math.floor(h.timeTaken / 60)}m{(h.timeTaken % 60).toString().padStart(2, '0')}s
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

  // ── Score screen ──────────────────────────────────────────────────────────
  if (mode === 'score') {
    return (
      <div className="max-w-xl mx-auto">
        <ScoreBoard
          score={score}
          total={questions.length}
          categoryBreakdown={categoryBreakdown}
          timeTaken={elapsed}
          missedCount={missedCount}
          history={history}
          onRestart={handleRestart}
          onRevision={handleRevision}
        />
      </div>
    )
  }

  // ── Quiz / Revision screen ────────────────────────────────────────────────
  return (
    <div className="max-w-3xl mx-auto space-y-4 animate-fade-in">
      {/* Header bar */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Progress dots */}
        {questions.map((q, i) => {
          const a = answers[q.id]
          return (
            <div
              key={q.id}
              className={clsx(
                'w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-mono border transition-all',
                i === currentIndex && 'ring-2 ring-accent-blue ring-offset-1 ring-offset-bg-base',
                a?.correct      ? 'bg-green-500/20 border-green-500/50 text-green-400' :
                a && !a.correct ? 'bg-red-500/20 border-red-500/50 text-red-400' :
                'bg-bg-card border-border-subtle text-text-muted'
              )}
            >
              {i + 1}
            </div>
          )
        })}

        {/* Timer + mode badge + abandon */}
        <div className="ml-auto flex items-center gap-2">
          {mode === 'revision' && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
              RÉVISION
            </span>
          )}
          <span className="text-xs font-mono text-text-muted tabular-nums">
            {Math.floor(elapsed / 60).toString().padStart(2, '0')}:{(elapsed % 60).toString().padStart(2, '0')}
          </span>
          <button
            onClick={handleRestart}
            className="text-xs text-text-muted hover:text-text-secondary border border-border-subtle rounded-lg px-3 py-1.5"
          >
            Abandonner
          </button>
        </div>
      </div>

      {/* Question card */}
      {currentQuestion && (
        <QuizCard
          question={currentQuestion}
          questionNumber={currentIndex + 1}
          total={questions.length}
          onAnswer={handleAnswer}
          isAnswered={!!answers[currentQuestion.id]}
          selectedAnswer={answers[currentQuestion.id]?.answer}
        />
      )}

      {/* Next button */}
      {isCurrentAnswered && (
        <div className="flex justify-end">
          <button
            onClick={handleNext}
            className="px-6 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors"
          >
            {currentIndex < questions.length - 1 ? 'Question suivante →' : 'Voir le score →'}
          </button>
        </div>
      )}
    </div>
  )
}
