'use client'

import { useEffect, useRef, useState } from 'react'
import Sparkline from './Sparkline'
import { tickPrice } from '@/lib/quotes-data'
import type { QuoteData } from '@/types'
import clsx from 'clsx'

interface QuoteCardProps {
  quote: QuoteData
}

export default function QuoteCard({ quote: initialQuote }: QuoteCardProps) {
  const [quote, setQuote] = useState<QuoteData>(initialQuote)
  const [flash, setFlash] = useState<'up' | 'down' | null>(null)
  const prevPriceRef = useRef(initialQuote.price)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const interval = setInterval(() => {
      setQuote((prev) => {
        const newPrice = tickPrice(prev.price, prev.volatility)
        const change = newPrice - prev.open
        const changePct = (change / prev.open) * 100
        // Keep exactly 20 points
        const newHistory = [...prev.history.slice(-19), newPrice]

        const dir: 'up' | 'down' = newPrice >= prevPriceRef.current ? 'up' : 'down'
        setFlash(dir)
        prevPriceRef.current = newPrice
        if (flashTimer.current) clearTimeout(flashTimer.current)
        flashTimer.current = setTimeout(() => setFlash(null), 700)

        return {
          ...prev,
          price: newPrice,
          bid: newPrice - prev.halfSpread,
          ask: newPrice + prev.halfSpread,
          change,
          changePct,
          history: newHistory,
        }
      })
    }, 3000)

    return () => {
      clearInterval(interval)
      if (flashTimer.current) clearTimeout(flashTimer.current)
    }
  }, [])

  const isUp = quote.changePct >= 0
  const spreadAbs = (quote.halfSpread * 2).toFixed(
    quote.halfSpread < 0.1 ? 3 : quote.halfSpread < 1 ? 2 : 1
  )
  const spreadPct = ((quote.halfSpread * 2) / quote.price * 100).toFixed(3)
  const decimals = quote.price < 10 ? 3 : quote.price < 100 ? 2 : quote.price < 1000 ? 2 : 1

  return (
    <div
      className={clsx(
        'relative rounded-xl border bg-bg-card overflow-hidden transition-all duration-200 card-hover',
        flash === 'up' && 'flash-up border-green-500/50',
        flash === 'down' && 'flash-down border-red-500/50',
        !flash && 'border-border-subtle'
      )}
    >
      {/* Color accent bar */}
      <div className="h-0.5 w-full" style={{ backgroundColor: quote.color }} />

      <div className="p-3.5">
        {/* Header row */}
        <div className="flex items-start justify-between mb-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-base leading-none">{quote.icon}</span>
              <span className="text-xs font-medium text-text-primary truncate">{quote.label}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-text-muted">{quote.sublabel}</span>
              <span className="text-[10px] text-text-muted">·</span>
              <span className="text-[10px] text-text-muted">{quote.unit}</span>
            </div>
          </div>
          {/* Change badge */}
          <div className={clsx(
            'flex-shrink-0 flex items-center gap-0.5 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full ml-2',
            isUp ? 'text-accent-green bg-green-500/10' : 'text-accent-red bg-red-500/10'
          )}>
            {isUp ? '▲' : '▼'} {Math.abs(quote.changePct).toFixed(2)}%
          </div>
        </div>

        {/* Price */}
        <div className="mb-2.5">
          <span className={clsx(
            'text-2xl font-bold font-mono tabular-nums leading-none transition-colors duration-200',
            flash === 'up' ? 'text-accent-green' : flash === 'down' ? 'text-accent-red' : 'text-text-primary'
          )}>
            {quote.price.toFixed(decimals)}
          </span>
          <span className={clsx(
            'ml-2 text-[11px] font-mono',
            isUp ? 'text-accent-green' : 'text-accent-red'
          )}>
            {isUp ? '+' : ''}{quote.change.toFixed(decimals)}
          </span>
        </div>

        {/* Sparkline — 20 pts */}
        <div className="mb-3">
          <Sparkline data={quote.history} color={quote.color} width={160} height={32} />
          <div className="flex justify-between mt-0.5">
            <span className="text-[9px] font-mono text-text-muted">
              {Math.min(...quote.history).toFixed(decimals)}
            </span>
            <span className="text-[9px] font-mono text-text-muted">20 pts</span>
            <span className="text-[9px] font-mono text-text-muted">
              {Math.max(...quote.history).toFixed(decimals)}
            </span>
          </div>
        </div>

        {/* Spread indicator */}
        <div className="rounded-lg overflow-hidden border border-border-subtle bg-bg-base">
          {/* Bid / Ask row */}
          <div className="flex">
            <div className="flex-1 px-2.5 py-1.5 bg-green-500/8 border-r border-border-subtle">
              <div className="text-[9px] text-green-500/60 font-semibold tracking-wider mb-0.5">BID</div>
              <div className="text-xs font-mono text-accent-green tabular-nums">
                {quote.bid.toFixed(decimals)}
              </div>
            </div>
            <div className="flex-1 px-2.5 py-1.5 bg-red-500/8 text-right">
              <div className="text-[9px] text-red-500/60 font-semibold tracking-wider mb-0.5">ASK</div>
              <div className="text-xs font-mono text-accent-red tabular-nums">
                {quote.ask.toFixed(decimals)}
              </div>
            </div>
          </div>

          {/* Spread bar */}
          <div className="px-2.5 py-1.5 border-t border-border-subtle flex items-center gap-2">
            <div className="flex-1 h-1 rounded-full bg-bg-surface relative overflow-hidden">
              {/* Left green side */}
              <div className="absolute left-0 top-0 h-full w-[48%] bg-gradient-to-r from-green-500/50 to-green-500/20 rounded-full" />
              {/* Right red side */}
              <div className="absolute right-0 top-0 h-full w-[48%] bg-gradient-to-l from-red-500/50 to-red-500/20 rounded-full" />
            </div>
            <div className="flex-shrink-0 flex items-center gap-1 text-[9px] font-mono text-text-muted">
              <span>{spreadAbs}</span>
              <span className="text-text-muted/60">({spreadPct}%)</span>
            </div>
          </div>
        </div>

        {/* Volume */}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[9px] text-text-muted">Vol.</span>
          <span className="text-[9px] font-mono text-text-muted">{quote.volume}</span>
        </div>
      </div>
    </div>
  )
}
