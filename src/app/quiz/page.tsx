'use client'

import { useState, useCallback, useMemo } from 'react'
import QuizCard from '@/components/quiz/QuizCard'
import ScoreBoard from '@/components/quiz/ScoreBoard'
import { QUIZ_QUESTIONS, QUIZ_CATEGORIES } from '@/lib/quiz-data'
import type { QuizCategory } from '@/types'
import clsx from 'clsx'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function QuizPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous')
  const [questions, setQuestions] = useState(() =>
    shuffle(QUIZ_QUESTIONS).slice(0, 15)
  )
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<number, { answer: number; correct: boolean }>>({})
  const [started, setStarted] = useState(false)
  const [completed, setCompleted] = useState(false)

  const filteredQuestions = useMemo(() => {
    if (selectedCategory === 'Tous') return QUIZ_QUESTIONS
    return QUIZ_QUESTIONS.filter((q) => q.category === selectedCategory)
  }, [selectedCategory])

  const startQuiz = useCallback(() => {
    const pool = selectedCategory === 'Tous'
      ? QUIZ_QUESTIONS
      : QUIZ_QUESTIONS.filter((q) => q.category === selectedCategory)
    setQuestions(shuffle(pool).slice(0, Math.min(15, pool.length)))
    setAnswers({})
    setCurrentIndex(0)
    setCompleted(false)
    setStarted(true)
  }, [selectedCategory])

  const handleAnswer = useCallback((questionId: number, answerIndex: number, correct: boolean) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { answer: answerIndex, correct } }))
  }, [])

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1)
    } else {
      setCompleted(true)
    }
  }, [currentIndex, questions.length])

  const handleRestart = useCallback(() => {
    setStarted(false)
    setCompleted(false)
    setAnswers({})
    setCurrentIndex(0)
  }, [])

  // Score computation
  const score = Object.values(answers).filter((a) => a.correct).length
  const categoryBreakdown = useMemo(() => {
    const breakdown: Record<string, { correct: number; total: number }> = {}
    questions.forEach((q) => {
      if (!breakdown[q.category]) breakdown[q.category] = { correct: 0, total: 0 }
      breakdown[q.category].total++
      if (answers[q.id]?.correct) breakdown[q.category].correct++
    })
    return breakdown
  }, [questions, answers])

  const currentQuestion = questions[currentIndex]
  const isCurrentAnswered = currentQuestion ? answers[currentQuestion.id] !== undefined : false

  // — Start screen
  if (!started) {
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
            <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
              Catégorie
            </div>
            <div className="flex flex-wrap gap-2">
              {QUIZ_CATEGORIES.map((cat) => {
                const count = cat === 'Tous'
                  ? QUIZ_QUESTIONS.length
                  : QUIZ_QUESTIONS.filter((q) => q.category === cat).length
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={clsx(
                      'px-3 py-1.5 rounded-lg border text-xs font-medium transition-all',
                      selectedCategory === cat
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
            <div className="bg-bg-card rounded-lg p-3 text-center">
              <div className="text-xl font-bold font-mono text-accent-blue">
                {Math.min(15, filteredQuestions.length)}
              </div>
              <div className="text-[10px] text-text-muted mt-1">Questions</div>
            </div>
            <div className="bg-bg-card rounded-lg p-3 text-center">
              <div className="text-xl font-bold font-mono text-text-primary">5</div>
              <div className="text-[10px] text-text-muted mt-1">Catégories</div>
            </div>
            <div className="bg-bg-card rounded-lg p-3 text-center">
              <div className="text-xl font-bold font-mono text-text-primary">3</div>
              <div className="text-[10px] text-text-muted mt-1">Niveaux</div>
            </div>
          </div>

          <button
            onClick={startQuiz}
            className="w-full py-3 rounded-xl bg-accent-blue text-white font-semibold hover:bg-blue-500 transition-colors"
          >
            Démarrer le Quiz →
          </button>
        </div>

        {/* Topic preview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { cat: 'Marchés Énergie', topics: 'TTF, EUA, Spark Spread, Merit Order, ARENH', icon: '⚡' },
            { cat: 'Dérivés & Structuration', topics: 'Futures, Swaps, Options, Black-76, Tolling', icon: '📐' },
            { cat: 'Gestion des Risques', topics: 'VaR, CVaR, Delta, Gamma, Stress Testing', icon: '⚠️' },
            { cat: 'Marchés Électricité', topics: 'Day-Ahead, EPEX, Couplage, Prix négatifs', icon: '🔌' },
            { cat: 'Réglementation & ESG', topics: 'EU ETS, REMIT, MiFID, MACF, REPowerEU', icon: '🏛️' },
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
      </div>
    )
  }

  // — Score screen
  if (completed) {
    return (
      <div className="max-w-xl mx-auto">
        <ScoreBoard
          score={score}
          total={questions.length}
          categoryBreakdown={categoryBreakdown}
          onRestart={handleRestart}
        />
      </div>
    )
  }

  // — Quiz screen
  return (
    <div className="max-w-3xl mx-auto space-y-4 animate-fade-in">
      {/* Progress overview */}
      <div className="flex items-center gap-3 flex-wrap">
        {questions.map((q, i) => {
          const a = answers[q.id]
          return (
            <div
              key={q.id}
              className={clsx(
                'w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-mono border transition-all',
                i === currentIndex && 'ring-2 ring-accent-blue ring-offset-1 ring-offset-bg-base',
                a?.correct ? 'bg-green-500/20 border-green-500/50 text-green-400' :
                a && !a.correct ? 'bg-red-500/20 border-red-500/50 text-red-400' :
                'bg-bg-card border-border-subtle text-text-muted'
              )}
            >
              {i + 1}
            </div>
          )
        })}
        <button
          onClick={handleRestart}
          className="ml-auto text-xs text-text-muted hover:text-text-secondary border border-border-subtle rounded-lg px-3 py-1.5"
        >
          Abandonner
        </button>
      </div>

      {/* Question */}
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

      {/* Navigation */}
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
