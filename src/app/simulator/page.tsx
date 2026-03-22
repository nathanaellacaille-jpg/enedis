'use client'

import { useState, useEffect, useCallback } from 'react'
import TradeForm from '@/components/simulator/TradeForm'
import TradeHistory from '@/components/simulator/TradeHistory'

function useSessionId(): string {
  const [sessionId, setSessionId] = useState('')
  useEffect(() => {
    let id = localStorage.getItem('egm-session-id')
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem('egm-session-id', id)
    }
    setSessionId(id)
  }, [])
  return sessionId
}

export default function SimulatorPage() {
  const sessionId = useSessionId()
  const [trades, setTrades] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const loadTrades = useCallback(async () => {
    if (!sessionId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/trades?sessionId=${sessionId}`)
      if (res.ok) setTrades(await res.json())
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    if (sessionId) loadTrades()
  }, [sessionId, loadTrades])

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Sub-header */}
      <div className="flex items-start justify-between">
        <p className="text-sm text-text-muted max-w-xl">
          Structurez des positions long/short sur les commodités énergie. Calculez le notionnel,
          définissez vos niveaux de stop-loss et take-profit, visualisez la courbe P&L.
        </p>
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md bg-bg-card border border-border-subtle">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-green animate-pulse" />
          <span className="text-xs font-mono text-text-secondary">Simulation · {trades.length} trade{trades.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Trade form */}
      {sessionId ? (
        <TradeForm sessionId={sessionId} onSave={loadTrades} />
      ) : (
        <div className="h-40 flex items-center justify-center text-text-muted text-sm">
          Initialisation…
        </div>
      )}

      {/* Trade history */}
      {!loading && trades.length > 0 && (
        <div className="border-t border-border-subtle pt-6">
          <TradeHistory
            trades={trades}
            sessionId={sessionId}
            onClear={() => setTrades([])}
          />
        </div>
      )}
    </div>
  )
}
