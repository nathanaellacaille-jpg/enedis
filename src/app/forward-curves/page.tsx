'use client'

import { useState, useMemo } from 'react'
import ForwardCurveChart from '@/components/forward-curves/ForwardCurveChart'
import { getForwardCurves, SHAPE_META } from '@/lib/forward-data'
import type { CommodityId, ForwardCurve } from '@/types'
import clsx from 'clsx'

const TABS: { id: CommodityId; label: string; icon: string }[] = [
  { id: 'POWER_FR', label: 'Power FR', icon: '⚡' },
  { id: 'TTF_GAS', label: 'TTF Gas',  icon: '🔥' },
  { id: 'EUA_CO2', label: 'EUA CO₂',  icon: '🌿' },
  { id: 'BRENT',   label: 'Brent',    icon: '🛢️' },
]

// ─── Commodity selector card ──────────────────────────────────────────────────

function SelectorCard({
  curve,
  selected,
  onClick,
}: {
  curve: ForwardCurve
  selected: boolean
  onClick: () => void
}) {
  const tab = TABS.find((t) => t.id === curve.id)!
  const { analysis, points, unit } = curve
  const shapeMeta = SHAPE_META[analysis.shape]
  const spot = points[0]?.price ?? 0
  const m12 = points[12]?.price ?? 0
  const m24 = points[24]?.price ?? 0

  return (
    <button
      onClick={onClick}
      className={clsx(
        'w-full text-left rounded-xl border p-4 transition-all duration-150',
        selected
          ? 'border-border-strong bg-bg-elevated shadow-card'
          : 'border-border-subtle bg-bg-surface hover:bg-bg-card'
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">{tab.icon}</span>
          <div>
            <div className="text-xs font-semibold text-text-primary">{curve.label}</div>
            <div className="text-[10px] text-text-muted">{unit}</div>
          </div>
        </div>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
          style={{
            color: shapeMeta.color,
            borderColor: `${shapeMeta.color}40`,
            backgroundColor: `${shapeMeta.color}15`,
          }}
        >
          {shapeMeta.badge}
        </span>
      </div>

      {/* Key prices */}
      <div className="grid grid-cols-3 gap-1 text-center mb-3">
        {[['Spot', spot], ['M+12', m12], ['M+24', m24]].map(([lbl, val]) => (
          <div key={lbl as string} className="bg-bg-base rounded p-1.5">
            <div className="text-[9px] text-text-muted mb-0.5">{lbl}</div>
            <div className="text-[11px] font-mono text-text-primary">
              {(val as number).toFixed(spot < 10 ? 3 : spot < 100 ? 2 : 1)}
            </div>
          </div>
        ))}
      </div>

      {/* Carry bar */}
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-text-muted">Carry ann.</span>
        <span
          className="font-mono font-semibold"
          style={{ color: analysis.annualizedCarryPct >= 0 ? '#ef4444' : '#22c55e' }}
        >
          {analysis.annualizedCarryPct >= 0 ? '+' : ''}{analysis.annualizedCarryPct.toFixed(1)}%/an
        </span>
      </div>
    </button>
  )
}

// ─── Analysis panel ───────────────────────────────────────────────────────────

function AnalysisPanel({ curve }: { curve: ForwardCurve }) {
  const { analysis, points, unit } = curve
  const shapeMeta = SHAPE_META[analysis.shape]
  const spot = points[0]?.price ?? 0
  const decimals = spot < 10 ? 3 : spot < 1000 ? 2 : 1

  const metrics = [
    {
      label: 'Structure détectée',
      value: shapeMeta.label,
      sub: shapeMeta.badge,
      color: shapeMeta.color,
    },
    {
      label: 'Segments contango',
      value: `${analysis.contangoSegments}`,
      sub: `/${analysis.contangoSegments + analysis.backwardationSegments} pts`,
      color: '#ef4444',
    },
    {
      label: 'Segments backwardation',
      value: `${analysis.backwardationSegments}`,
      sub: `/${analysis.contangoSegments + analysis.backwardationSegments} pts`,
      color: '#22c55e',
    },
    {
      label: 'Prime max vs spot',
      value: analysis.maxPremiumPct > 0 ? `+${analysis.maxPremiumPct.toFixed(1)}%` : '—',
      sub: analysis.maxPremiumPct > 0 ? `M+${analysis.maxPremiumMonth}` : '',
      color: '#ef4444',
    },
    {
      label: 'Décote max vs spot',
      value: analysis.maxDiscountPct < 0 ? `${analysis.maxDiscountPct.toFixed(1)}%` : '—',
      sub: analysis.maxDiscountPct < 0 ? `M+${analysis.maxDiscountMonth}` : '',
      color: '#22c55e',
    },
    {
      label: 'Carry moyen',
      value: `${analysis.avgCarryPctPerMonth >= 0 ? '+' : ''}${analysis.avgCarryPctPerMonth.toFixed(3)}%`,
      sub: 'par mois',
      color: analysis.avgCarryPctPerMonth >= 0 ? '#ef4444' : '#22c55e',
    },
    {
      label: 'Carry annualisé',
      value: `${analysis.annualizedCarryPct >= 0 ? '+' : ''}${analysis.annualizedCarryPct.toFixed(1)}%`,
      sub: 'par an',
      color: analysis.annualizedCarryPct >= 0 ? '#ef4444' : '#22c55e',
    },
    {
      label: 'Points d\'inflexion',
      value: `${analysis.inflectionCount}`,
      sub: 'changements de direction',
      color: '#06b6d4',
    },
  ]

  return (
    <div className="rounded-xl border border-border-subtle bg-bg-surface overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border-subtle">
        <div
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: shapeMeta.color }}
        />
        <span className="text-xs font-semibold text-text-primary">
          Analyse automatique — {shapeMeta.label}
        </span>
        <p className="text-[11px] text-text-muted ml-2 leading-snug hidden md:block">
          {shapeMeta.description}
        </p>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y divide-border-subtle">
        {metrics.map((m) => (
          <div key={m.label} className="px-4 py-3">
            <div className="text-[10px] text-text-muted mb-1">{m.label}</div>
            <div className="text-sm font-bold font-mono" style={{ color: m.color }}>
              {m.value}
            </div>
            {m.sub && <div className="text-[10px] text-text-muted mt-0.5">{m.sub}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Term structure table ─────────────────────────────────────────────────────

function TermStructureTable({ curve }: { curve: ForwardCurve }) {
  const { points, unit } = curve
  const spot = points[0]?.price ?? 0
  const decimals = spot < 10 ? 3 : spot < 1000 ? 2 : 1

  return (
    <div className="rounded-xl border border-border-subtle bg-bg-surface overflow-hidden">
      <div className="px-4 py-3 border-b border-border-subtle">
        <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
          Structure de Terme — 24 maturités
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-bg-card border-b border-border-subtle">
              {['Tenor', 'Livraison', 'Prix', 'Δ Spot', 'Δ Spot %', 'Δ M−1', 'Carry/mois', 'Shape'].map((h) => (
                <th key={h} className="px-3 py-2.5 text-left font-semibold text-text-muted whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {points.map((p, i) => {
              const isContango = p.vsSpot > 0
              const isFirst = i === 0
              // Quarter grouping background
              const quarter = Math.floor(i / 3)
              const bg = quarter % 2 === 0 ? 'bg-bg-card/30' : ''

              return (
                <tr
                  key={p.tenor}
                  className={clsx(
                    'transition-colors hover:bg-bg-elevated/50 font-mono',
                    bg
                  )}
                >
                  {/* Tenor */}
                  <td className="px-3 py-1.5 text-text-primary font-semibold whitespace-nowrap">
                    {p.tenor}
                  </td>

                  {/* Delivery date */}
                  <td className="px-3 py-1.5 text-text-secondary whitespace-nowrap">
                    {new Date(p.deliveryDate + 'T00:00:00').toLocaleDateString('fr-FR', {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>

                  {/* Price */}
                  <td className="px-3 py-1.5 text-text-primary font-semibold">
                    {p.price.toFixed(decimals)}
                    {isFirst && (
                      <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-bg-card border border-border-subtle text-text-muted">
                        SPOT
                      </span>
                    )}
                  </td>

                  {/* Δ Spot */}
                  <td className={clsx(
                    'px-3 py-1.5 whitespace-nowrap',
                    isFirst ? 'text-text-muted' : isContango ? 'text-red-400' : 'text-green-400'
                  )}>
                    {isFirst ? '—' : `${p.vsSpot >= 0 ? '+' : ''}${p.vsSpot.toFixed(decimals)}`}
                  </td>

                  {/* Δ Spot % */}
                  <td className={clsx(
                    'px-3 py-1.5 whitespace-nowrap',
                    isFirst ? 'text-text-muted' : isContango ? 'text-red-400' : 'text-green-400'
                  )}>
                    {isFirst ? '—' : `${p.vsSpotPct >= 0 ? '+' : ''}${p.vsSpotPct.toFixed(2)}%`}
                  </td>

                  {/* Δ M-1 */}
                  <td className={clsx(
                    'px-3 py-1.5 whitespace-nowrap',
                    p.vsPrev == null ? 'text-text-muted'
                      : p.vsPrev >= 0 ? 'text-red-400' : 'text-green-400'
                  )}>
                    {p.vsPrev == null
                      ? '—'
                      : `${p.vsPrev >= 0 ? '+' : ''}${p.vsPrev.toFixed(decimals)}`}
                  </td>

                  {/* Carry/mois */}
                  <td className={clsx(
                    'px-3 py-1.5 whitespace-nowrap',
                    p.carryPctPerMonth == null ? 'text-text-muted'
                      : p.carryPctPerMonth >= 0 ? 'text-red-400' : 'text-green-400'
                  )}>
                    {p.carryPctPerMonth == null
                      ? '—'
                      : `${p.carryPctPerMonth >= 0 ? '+' : ''}${p.carryPctPerMonth.toFixed(3)}%`}
                  </td>

                  {/* Shape pill */}
                  <td className="px-3 py-1.5">
                    {isFirst ? (
                      <span className="text-text-muted">—</span>
                    ) : (
                      <span
                        className="inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{
                          color: p.slope === 'up' ? '#ef4444' : '#22c55e',
                          backgroundColor: p.slope === 'up' ? '#ef444420' : '#22c55e20',
                        }}
                      >
                        {p.slope === 'up' ? '▲ CT' : '▼ BW'}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ForwardCurvesPage() {
  const [selected, setSelected] = useState<CommodityId>('POWER_FR')
  const curves = useMemo(() => getForwardCurves(), [])
  const active = curves.find((c) => c.id === selected)!

  return (
    <div className="max-w-7xl mx-auto space-y-5 animate-fade-in">

      {/* Commodity selector — 4 cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {curves.map((curve) => (
          <SelectorCard
            key={curve.id}
            curve={curve}
            selected={selected === curve.id}
            onClick={() => setSelected(curve.id)}
          />
        ))}
      </div>

      {/* Chart panel */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-5">
        {/* Chart title */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: active.color }} />
          <span className="text-sm font-semibold text-text-primary">{active.label}</span>
          <span className="text-xs text-text-muted">{active.unit} · 24 maturités</span>
          <span
            className="ml-auto text-[10px] font-bold px-2.5 py-1 rounded-full border"
            style={{
              color: SHAPE_META[active.analysis.shape].color,
              borderColor: `${SHAPE_META[active.analysis.shape].color}40`,
              backgroundColor: `${SHAPE_META[active.analysis.shape].color}12`,
            }}
          >
            {SHAPE_META[active.analysis.shape].label}
          </span>
        </div>
        <ForwardCurveChart curve={active} />
      </div>

      {/* Analysis panel */}
      <AnalysisPanel curve={active} />

      {/* Term structure table */}
      <TermStructureTable curve={active} />
    </div>
  )
}
