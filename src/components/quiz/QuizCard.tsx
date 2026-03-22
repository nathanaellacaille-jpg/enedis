'use client'

import { useState } from 'react'
import type { QuizQuestion } from '@/types'
import clsx from 'clsx'

interface QuizCardProps {
  question: QuizQuestion
  questionNumber: number
  total: number
  onAnswer: (questionId: number, answerIndex: number, correct: boolean) => void
  isAnswered?: boolean
  selectedAnswer?: number
}

export default function QuizCard({
  question,
  questionNumber,
  total,
  onAnswer,
  isAnswered = false,
  selectedAnswer,
}: QuizCardProps) {
  const [revealed, setRevealed] = useState(isAnswered)
  const [localAnswer, setLocalAnswer] = useState<number | undefined>(selectedAnswer)

  const handleSelect = (idx: number) => {
    if (revealed) return
    setLocalAnswer(idx)
    setRevealed(true)
    onAnswer(question.id, idx, idx === question.answer)
  }

  const DIFFICULTY_COLOR = {
    easy: 'text-green-400 bg-green-400/10 border-green-400/30',
    medium: 'text-amber-400 bg-amber-400/10 border-amber-400/30',
    hard: 'text-red-400 bg-red-400/10 border-red-400/30',
  }

  const DIFFICULTY_LABEL = {
    easy: 'Facile',
    medium: 'Moyen',
    hard: 'Difficile',
  }

  return (
    <div className="bg-bg-surface border border-border-subtle rounded-2xl overflow-hidden animate-slide-up">
      {/* Card header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border-subtle bg-bg-card">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-text-muted">
            Question {questionNumber}/{total}
          </span>
          <span className={clsx(
            'text-[10px] font-semibold px-2 py-0.5 rounded-full border',
            DIFFICULTY_COLOR[question.difficulty]
          )}>
            {DIFFICULTY_LABEL[question.difficulty]}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-bg-elevated border border-border-subtle text-text-muted">
            {question.category}
          </span>
        </div>
        {/* Progress bar */}
        <div className="hidden sm:flex items-center gap-2">
          <div className="w-32 h-1.5 bg-bg-base rounded-full overflow-hidden">
            <div
              className="h-full bg-accent-blue rounded-full transition-all duration-300"
              style={{ width: `${(questionNumber / total) * 100}%` }}
            />
          </div>
          <span className="text-[11px] text-text-muted font-mono">
            {Math.round((questionNumber / total) * 100)}%
          </span>
        </div>
      </div>

      {/* Question */}
      <div className="px-6 py-5">
        <p className="text-base font-medium text-text-primary leading-relaxed mb-6">
          {question.question}
        </p>

        {/* Options */}
        <div className="space-y-3">
          {question.options.map((option, idx) => {
            const isSelected = localAnswer === idx
            const isCorrect = idx === question.answer

            let variant = 'default'
            if (revealed) {
              if (isCorrect) variant = 'correct'
              else if (isSelected && !isCorrect) variant = 'wrong'
              else variant = 'dimmed'
            } else if (isSelected) {
              variant = 'selected'
            }

            return (
              <button
                key={idx}
                onClick={() => handleSelect(idx)}
                disabled={revealed}
                className={clsx(
                  'w-full text-left px-4 py-3 rounded-xl border transition-all duration-200 text-sm leading-relaxed',
                  variant === 'default' && 'border-border-subtle bg-bg-card text-text-secondary hover:border-border-strong hover:text-text-primary hover:bg-bg-elevated',
                  variant === 'selected' && 'border-accent-blue bg-blue-500/15 text-text-primary',
                  variant === 'correct' && 'border-green-500 bg-green-500/15 text-green-300',
                  variant === 'wrong' && 'border-red-500 bg-red-500/15 text-red-300',
                  variant === 'dimmed' && 'border-border-subtle bg-bg-card text-text-muted opacity-50',
                  revealed && 'cursor-default',
                )}
              >
                <div className="flex items-start gap-3">
                  <span className={clsx(
                    'flex-shrink-0 w-5 h-5 rounded-full border text-[10px] font-bold flex items-center justify-center mt-0.5',
                    variant === 'correct' && 'border-green-500 bg-green-500 text-white',
                    variant === 'wrong' && 'border-red-500 bg-red-500 text-white',
                    (variant === 'default' || variant === 'dimmed') && 'border-border-strong text-text-muted',
                    variant === 'selected' && 'border-accent-blue text-accent-blue',
                  )}>
                    {revealed && isCorrect ? '✓' :
                     revealed && isSelected && !isCorrect ? '✗' :
                     String.fromCharCode(65 + idx)}
                  </span>
                  <span>{option}</span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Explanation */}
        {revealed && (
          <div className={clsx(
            'mt-5 rounded-xl border p-4 transition-all duration-300',
            localAnswer === question.answer
              ? 'border-green-500/30 bg-green-500/5'
              : 'border-red-500/30 bg-red-500/5'
          )}>
            <div className={clsx(
              'flex items-center gap-2 mb-2 text-sm font-semibold',
              localAnswer === question.answer ? 'text-green-400' : 'text-red-400'
            )}>
              {localAnswer === question.answer ? '✓ Correct !' : '✗ Incorrect'}
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              {question.explanation}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
