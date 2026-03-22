'use client'

import { useState, useCallback } from 'react'
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  ResponsiveContainer,
} from 'recharts'
import type { CommodityId, TradeDirection, TradeParams, TradeResult } from '@/types'
import clsx from 'clsx'

interface Props {
  sessionId: string
  onSave: () => void
}

const COMMODITIES: { id: CommodityId; label: string; unit: string; defaultPrice: number; icon: string }[] = [
  { id: 'POWER_FR', label: 'Power FR Baseload', unit: '€/MWh', defaultPrice: 58.40, icon: '⚡' },
  { id: 'TTF_GAS', label: 'TTF Natural Gas',   unit: '€/MWh', defaultPrice: 28.65, icon: '🔥' },
  { id: 'EUA_CO2', label: 'EUA CO₂',           unit: '€/tCO₂', defaultPrice: 62.30, icon: '🌿' },
  { id: 'BRENT',   label: 'Brent Crude',        unit: '$/bbl', defaultPrice: 83.52, icon: '🛢️' },
]

function computeResult(params: TradeParams): TradeResult {
  const { direction, quantity, entryPrice, stopLoss, takeProfit } = params
  const sign = direction === 'LONG' ? 1 : -1
  const notional = quantity * entryPrice

  const stopLossDistance = stopLoss != null ? Math.abs(entryPrice - stopLoss) : null
  const takeProfitDistance = takeProfit != null ? Math.abs(entryPrice - takeProfit) : null
  const maxLoss = stopLossDistance != null ? stopLossDistance * quantity : null
  const maxGain = takeProfitDistance != null ? takeProfitDistance * quantity : null
  const riskReward = maxLoss != null && maxGain != null ? maxGain / maxLoss : null

  const range = entryPrice * 0.30
  const steps = 60
  const pnlCurve = Array.from({ length: steps + 1 }, (_, i) => {
    const price = entryPrice - range + (2 * range * i) / steps
    const pnl = sign * (price - entryPrice) * quantity
    return { price: +price.toFixed(2), pnl: +pnl.toFixed(0) }
  })

  return { notional, stopLossDistance, takeProfitDistance, maxLoss, maxGain, riskReward, pnlCurve, breakEven: entryPrice }
}

const PnlTooltip = ({ active, payload, unit }: any) => {
  if (!active || !payload?.length) return null
  const { price, pnl } = payload[0]?.payload ?? {}
  return (
    <div className="bg-bg-card border border-border-DEFAULT rounded-lg px-3 py-2 shadow-card text-xs">
      <div className="text-text-muted mb-1">Prix: {price} {unit}</div>
      <div className={clsx('font-mono font-semibold', pnl >= 0 ? 'text-accent-green' : 'text-accent-red')}>
        P&L: {pnl >= 0 ? '+' : ''}{Number(pnl).toLocaleString('fr-FR')} {unit}
      </div>
    </div>
  )
}

export default function TradeForm({ sessionId, onSave }: Props) {
  const [commodity, setCommodity] = useState<CommodityId>('POWER_FR')
  const [direction, setDirection] = useState<TradeDirection>('LONG')
  const [quantity, setQuantity] = useState(100)
  const [entryPrice, setEntryPrice] = useState(58.40)
  const [stopLoss, setStopLoss] = useState('')
  const [takeProfit, setTakeProfit] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedCommodity = COMMODITIES.find((c) => c.id === commodity)!

  const handleCommodityChange = useCallback((id: CommodityId) => {
    setCommodity(id)
    const c = COMMODITIES.find((x) => x.id === id)!
    setEntryPrice(c.defaultPrice)
    setStopLoss('')
    setTakeProfit('')
  }, [])

  const params: TradeParams = {
    commodity,
    direction,
    quantity,
    entryPrice,
    stopLoss: stopLoss ? parseFloat(stopLoss) : null,
    takeProfit: takeProfit ? parseFloat(takeProfit) : null,
  }

  const result = computeResult(params)
  const slVal = stopLoss ? parseFloat(stopLoss) : null
  const tpVal = takeProfit ? parseFloat(takeProfit) : null

  const handleSave = async () => {
    setSaving(true)
    try {
      await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          commodity,
          direction,
          quantity,
          entryPrice,
          stopLoss: slVal,
          takeProfit: tpVal,
          notional: result.notional,
          pnlAtTarget: result.maxGain,
          riskReward: result.riskReward,
        }),
      })
      onSave()
    } finally {
      setSaving(false)
    }
  }

  // Distance feedback for SL/TP inputs
  const slDist = slVal ? Math.abs(entryPrice - slVal) : null
  const tpDist = tpVal ? Math.abs(entryPrice - tpVal) : null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* ── Left column: form ── */}
      <div className="space-y-5">

        {/* Commodity */}
        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wider">
            Commodity
          </label>
          <div className="grid grid-cols-2 gap-2">
            {COMMODITIES.map((c) => (
              <button
                key={c.id}
                onClick={() => handleCommodityChange(c.id)}
                className={clsx(
                  'flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm transition-all text-left',
                  commodity === c.id
                    ? 'border-accent-blue bg-blue-500/10 text-text-primary'
                    : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-card'
                )}
              >
                <span>{c.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{c.label}</div>
                  <div className="text-[10px] text-text-muted">{c.unit}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Direction */}
        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wider">
            Direction
          </label>
          <div className="flex gap-2">
            {(['LONG', 'SHORT'] as TradeDirection[]).map((d) => (
              <button
                key={d}
                onClick={() => setDirection(d)}
                className={clsx(
                  'flex-1 py-2.5 rounded-lg border text-sm font-semibold transition-all',
                  direction === d && d === 'LONG'  ? 'border-green-500 bg-green-500/15 text-accent-green' :
                  direction === d && d === 'SHORT' ? 'border-red-500 bg-red-500/15 text-accent-red' :
                  'border-border-subtle bg-bg-surface text-text-muted hover:bg-bg-card'
                )}
              >
                {d === 'LONG' ? '▲ LONG' : '▼ SHORT'}
              </button>
            ))}
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">
              Quantité
            </label>
            <div className="relative">
              <input
                type="number" min={1} value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full bg-bg-surface border border-border-subtle rounded-lg px-3 py-2.5 pr-14 text-sm font-mono text-text-primary focus:outline-none focus:border-accent-blue"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-text-muted">
                {selectedCommodity.unit.split('/')[1] || 'u'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">
              Prix d'entrée
            </label>
            <div className="relative">
              <input
                type="number" step="0.01" value={entryPrice}
                onChange={(e) => setEntryPrice(parseFloat(e.target.value) || 0)}
                className="w-full bg-bg-surface border border-border-subtle rounded-lg px-3 py-2.5 pr-16 text-sm font-mono text-text-primary focus:outline-none focus:border-accent-blue"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-text-muted">
                {selectedCommodity.unit}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">
              Stop-Loss
              {slDist != null && (
                <span className="ml-2 text-accent-red font-mono normal-case">
                  −{slDist.toFixed(2)} ({((slDist / entryPrice) * 100).toFixed(1)}%)
                </span>
              )}
            </label>
            <input
              type="number" step="0.01"
              placeholder={direction === 'LONG' ? `< ${entryPrice.toFixed(2)}` : `> ${entryPrice.toFixed(2)}`}
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              className="w-full bg-bg-surface border border-border-subtle rounded-lg px-3 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-accent-red placeholder-text-muted"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5 uppercase tracking-wider">
              Take-Profit
              {tpDist != null && (
                <span className="ml-2 text-accent-green font-mono normal-case">
                  +{tpDist.toFixed(2)} ({((tpDist / entryPrice) * 100).toFixed(1)}%)
                </span>
              )}
            </label>
            <input
              type="number" step="0.01"
              placeholder={direction === 'LONG' ? `> ${entryPrice.toFixed(2)}` : `< ${entryPrice.toFixed(2)}`}
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              className="w-full bg-bg-surface border border-border-subtle rounded-lg px-3 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-accent-green placeholder-text-muted"
            />
          </div>
        </div>

        {/* Metrics */}
        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
            Calculs de la Position
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                label: 'Notionnel',
                value: result.notional.toLocaleString('fr-FR', { maximumFractionDigits: 0 }),
                suffix: selectedCommodity.unit,
                color: 'text-text-primary',
              },
              {
                label: 'Risk / Reward',
                value: result.riskReward != null ? `1 : ${result.riskReward.toFixed(2)}` : '—',
                color: result.riskReward == null ? 'text-text-muted'
                  : result.riskReward >= 2 ? 'text-accent-green'
                  : result.riskReward >= 1 ? 'text-amber-400' : 'text-accent-red',
              },
              {
                label: 'Perte max (SL)',
                value: result.maxLoss != null
                  ? `−${result.maxLoss.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}` : '—',
                color: result.maxLoss != null ? 'text-accent-red' : 'text-text-muted',
              },
              {
                label: 'Gain max (TP)',
                value: result.maxGain != null
                  ? `+${result.maxGain.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}` : '—',
                color: result.maxGain != null ? 'text-accent-green' : 'text-text-muted',
              },
            ].map((m) => (
              <div key={m.label} className="bg-bg-card rounded-lg p-3">
                <div className="text-[10px] text-text-muted mb-1">{m.label}</div>
                <div className={clsx('text-sm font-mono font-bold', m.color)}>
                  {m.value}
                  {'suffix' in m && m.suffix && (
                    <span className="text-xs font-normal text-text-muted ml-1">{m.suffix}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-2.5 rounded-lg bg-accent-blue text-white text-sm font-semibold hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Enregistrement...' : '💾 Enregistrer le Trade'}
        </button>
      </div>

      {/* ── Right column: P&L chart + tips ── */}
      <div className="space-y-5">
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-5">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">
            Courbe P&L — {direction} {quantity} × {selectedCommodity.label}
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <ComposedChart data={result.pnlCurve} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="pnl-gain" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="pnl-loss" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              {/* Background zones */}
              <ReferenceArea y1={0} y2={result.pnlCurve[result.pnlCurve.length - 1].pnl} fill="#22c55e08" fillOpacity={1} />
              <ReferenceArea y1={result.pnlCurve[0].pnl} y2={0} fill="#ef444408" fillOpacity={1} />

              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="price"
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: '#1e293b' }}
                tickFormatter={(v) => v.toFixed(0)}
                interval={10}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => v.toLocaleString('fr-FR')}
                width={58}
              />
              <Tooltip content={<PnlTooltip unit={selectedCommodity.unit} />} />

              {/* Reference lines */}
              <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
              <ReferenceLine
                x={entryPrice}
                stroke="#64748b"
                strokeDasharray="4 4"
                label={{ value: 'Entry', position: 'insideTopRight', fontSize: 9, fill: '#64748b' }}
              />
              {slVal != null && (
                <ReferenceLine
                  x={slVal}
                  stroke="#ef4444"
                  strokeDasharray="3 3"
                  label={{ value: 'SL', position: 'insideTopLeft', fontSize: 9, fill: '#ef4444' }}
                />
              )}
              {tpVal != null && (
                <ReferenceLine
                  x={tpVal}
                  stroke="#22c55e"
                  strokeDasharray="3 3"
                  label={{ value: 'TP', position: 'insideTopRight', fontSize: 9, fill: '#22c55e' }}
                />
              )}

              {/* P&L line */}
              <Line
                type="monotone"
                dataKey="pnl"
                stroke={direction === 'LONG' ? '#22c55e' : '#ef4444'}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: direction === 'LONG' ? '#22c55e' : '#ef4444' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Risk rules */}
        <div className="rounded-lg border border-border-subtle bg-bg-surface p-4 text-xs text-text-secondary space-y-2">
          <div className="font-semibold text-text-primary">Règles de gestion des risques</div>
          <ul className="space-y-1.5 leading-relaxed">
            <li>• <strong className="text-text-primary">Risk/Reward ≥ 2:1</strong> — minimum recommandé en trading systématique</li>
            <li>• <strong className="text-text-primary">Notionnel</strong> = Qté × Prix — mesure l'exposition brute du livre</li>
            <li>• En énergie, les positions sont exprimées en <strong className="text-text-primary">MWh ou lots</strong> (1 lot EEX = 1 MW × heures)</li>
            <li>• Le <strong className="text-text-primary">VaR livre</strong> limite le notionnel total, pas la perte SL par trade</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
