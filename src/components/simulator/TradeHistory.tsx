'use client'

import { useState, useEffect, useRef } from 'react'
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { tickPrice } from '@/lib/quotes-data'
import clsx from 'clsx'

interface SavedTrade {
  id: number
  commodity: string
  direction: string
  quantity: number
  entryPrice: number
  stopLoss: number | null
  takeProfit: number | null
  notional: number
  pnlAtTarget: number | null
  riskReward: number | null
  createdAt: string
}

interface Props {
  trades: SavedTrade[]
  sessionId: string
  onClear: () => void
}

const COMMODITY_META: Record<string, { label: string; icon: string; unit: string; volatility: number }> = {
  POWER_FR: { label: 'Power FR',  icon: '⚡', unit: '€/MWh',  volatility: 0.006 },
  TTF_GAS:  { label: 'TTF Gas',   icon: '🔥', unit: '€/MWh',  volatility: 0.007 },
  EUA_CO2:  { label: 'EUA CO₂',   icon: '🌿', unit: '€/tCO₂', volatility: 0.005 },
  BRENT:    { label: 'Brent',     icon: '🛢️', unit: '$/bbl',  volatility: 0.005 },
}

const CumulTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  const tradePnl  = payload.find((p: any) => p.dataKey === 'pnl')?.value ?? 0
  const cumul     = payload.find((p: any) => p.dataKey === 'cumul')?.value ?? 0
  return (
    <div className="bg-bg-card border border-border-DEFAULT rounded-lg px-3 py-2 shadow-card text-xs">
      <div className="text-text-muted mb-1">Trade #{label}</div>
      <div className={clsx('font-mono', tradePnl >= 0 ? 'text-accent-green' : 'text-accent-red')}>
        P&L: {tradePnl >= 0 ? '+' : ''}{Number(tradePnl).toLocaleString('fr-FR')}
      </div>
      <div className={clsx('font-mono font-semibold', cumul >= 0 ? 'text-accent-green' : 'text-accent-red')}>
        Cumulé: {cumul >= 0 ? '+' : ''}{Number(cumul).toLocaleString('fr-FR')}
      </div>
    </div>
  )
}

export default function TradeHistory({ trades, sessionId, onClear }: Props) {
  // MTM prices per trade id
  const [mtmPrices, setMtmPrices] = useState<Record<number, number>>(() =>
    Object.fromEntries(trades.map((t) => [t.id, t.entryPrice]))
  )
  const tradesRef = useRef(trades)
  tradesRef.current = trades

  // Seed new trades that don't have an MTM price yet
  useEffect(() => {
    setMtmPrices((prev) => {
      const next = { ...prev }
      for (const t of trades) {
        if (!(t.id in next)) next[t.id] = t.entryPrice
      }
      return next
    })
  }, [trades])

  // Tick MTM prices every 3s
  useEffect(() => {
    const interval = setInterval(() => {
      setMtmPrices((prev) => {
        const next = { ...prev }
        for (const t of tradesRef.current) {
          const meta = COMMODITY_META[t.commodity]
          next[t.id] = tickPrice(prev[t.id] ?? t.entryPrice, meta?.volatility ?? 0.005)
        }
        return next
      })
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  const [clearing, setClearing] = useState(false)

  const handleClear = async () => {
    setClearing(true)
    try {
      await fetch(`/api/trades?sessionId=${sessionId}`, { method: 'DELETE' })
      onClear()
    } finally {
      setClearing(false)
    }
  }

  if (trades.length === 0) return null

  // Build per-trade MTM P&L
  const tradeRows = trades.map((t) => {
    const mtm = mtmPrices[t.id] ?? t.entryPrice
    const sign = t.direction === 'LONG' ? 1 : -1
    const pnl = sign * (mtm - t.entryPrice) * t.quantity
    return { ...t, mtm, pnl }
  })

  // Cumulative P&L chart data
  let cumul = 0
  const chartData = tradeRows.map((r, i) => {
    cumul += r.pnl
    return { idx: i + 1, pnl: Math.round(r.pnl), cumul: Math.round(cumul) }
  })

  const totalPnl = tradeRows.reduce((s, r) => s + r.pnl, 0)

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
            Historique — {trades.length} trade{trades.length > 1 ? 's' : ''}
          </span>
          <span className={clsx(
            'text-sm font-mono font-bold',
            totalPnl >= 0 ? 'text-accent-green' : 'text-accent-red'
          )}>
            P&L total: {totalPnl >= 0 ? '+' : ''}{Math.round(totalPnl).toLocaleString('fr-FR')}
          </span>
        </div>
        <button
          onClick={handleClear}
          disabled={clearing}
          className="text-xs text-text-muted hover:text-accent-red transition-colors disabled:opacity-50 border border-border-subtle rounded-md px-3 py-1.5 hover:border-red-500/40"
        >
          {clearing ? 'Effacement...' : 'Effacer l\'historique'}
        </button>
      </div>

      {/* Trade table */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-bg-card border-b border-border-subtle">
                {['#', 'Produit', 'Direction', 'Qté', 'Entrée', 'Prix MTM', 'P&L MTM', 'R/R', 'SL', 'TP'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left font-semibold text-text-muted whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {tradeRows.map((t, i) => {
                const meta = COMMODITY_META[t.commodity] ?? { label: t.commodity, icon: '', unit: '' }
                const pnlColor = t.pnl >= 0 ? 'text-accent-green' : 'text-accent-red'
                const mtmMove  = t.mtm - t.entryPrice
                return (
                  <tr key={t.id} className="hover:bg-bg-elevated/40 font-mono transition-colors">
                    <td className="px-3 py-2 text-text-muted">{i + 1}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="mr-1">{meta.icon}</span>
                      <span className="text-text-secondary">{meta.label}</span>
                      <span className="ml-1 text-text-muted text-[10px]">{meta.unit}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={clsx(
                        'font-bold',
                        t.direction === 'LONG' ? 'text-accent-green' : 'text-accent-red'
                      )}>
                        {t.direction === 'LONG' ? '▲' : '▼'} {t.direction}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-text-secondary">{t.quantity.toLocaleString('fr-FR')}</td>
                    <td className="px-3 py-2 text-text-primary">{t.entryPrice.toFixed(2)}</td>
                    <td className="px-3 py-2">
                      <span className={clsx(mtmMove >= 0 ? 'text-accent-green' : 'text-accent-red')}>
                        {t.mtm.toFixed(2)}
                      </span>
                      <span className={clsx('ml-1 text-[10px]', mtmMove >= 0 ? 'text-accent-green' : 'text-accent-red')}>
                        {mtmMove >= 0 ? '+' : ''}{mtmMove.toFixed(2)}
                      </span>
                    </td>
                    <td className={clsx('px-3 py-2 font-bold', pnlColor)}>
                      {t.pnl >= 0 ? '+' : ''}{Math.round(t.pnl).toLocaleString('fr-FR')}
                    </td>
                    <td className="px-3 py-2 text-text-secondary">
                      {t.riskReward != null ? `1:${t.riskReward.toFixed(1)}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-accent-red">
                      {t.stopLoss != null ? t.stopLoss.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2 text-accent-green">
                      {t.takeProfit != null ? t.takeProfit.toFixed(2) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cumulative P&L chart */}
      {trades.length >= 2 && (
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-5">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">
            Évolution du P&L Cumulé (MTM)
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={chartData} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="idx"
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: '#1e293b' }}
                tickFormatter={(v) => `#${v}`}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => v.toLocaleString('fr-FR')}
                width={58}
              />
              <Tooltip content={<CumulTooltip />} />
              <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />

              {/* Per-trade P&L bars */}
              <Bar dataKey="pnl" name="P&L trade" maxBarSize={32} radius={[3, 3, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.pnl >= 0 ? '#22c55e40' : '#ef444440'} stroke={entry.pnl >= 0 ? '#22c55e' : '#ef4444'} strokeWidth={1} />
                ))}
              </Bar>

              {/* Cumulative P&L line */}
              <Line
                type="monotone"
                dataKey="cumul"
                name="Cumulé"
                stroke={totalPnl >= 0 ? '#22c55e' : '#ef4444'}
                strokeWidth={2}
                dot={{ r: 3, fill: totalPnl >= 0 ? '#22c55e' : '#ef4444', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="flex items-center gap-5 mt-2 text-[10px] text-text-muted px-1">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-green-500/30 border border-green-500" />
              <span>P&L par trade (gain)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-red-500/30 border border-red-500" />
              <span>P&L par trade (perte)</span>
            </div>
            <div className="flex items-center gap-1.5 ml-2">
              <div className="w-5 h-px bg-green-400" />
              <span>P&L cumulé</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
