'use client'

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
  Scatter,
} from 'recharts'
import type { ForwardCurve, ForwardPoint } from '@/types'
import { SHAPE_META } from '@/lib/forward-data'

interface Props {
  curve: ForwardCurve
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

const ChartTooltip = ({ active, payload, unit }: { active?: boolean; payload?: any[]; unit: string }) => {
  if (!active || !payload?.length) return null
  const p: ForwardPoint = payload[0]?.payload
  if (!p) return null

  const isContango = p.vsSpot > 0
  const vsColor = isContango ? '#ef4444' : '#22c55e'
  const carryColor = p.carryPctPerMonth != null
    ? p.carryPctPerMonth >= 0 ? '#ef4444' : '#22c55e'
    : '#94a3b8'

  return (
    <div className="bg-[#1e293b] border border-[#334155] rounded-xl p-3.5 shadow-xl min-w-[200px] text-xs">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-[#334155]">
        <span className="font-semibold text-[#f1f5f9]">{p.tenor}</span>
        <span className="text-[#94a3b8] font-mono">{p.label}</span>
      </div>

      {/* Price */}
      <div className="mb-2.5">
        <span className="text-2xl font-bold font-mono text-[#f1f5f9]">
          {p.price.toFixed(p.price < 10 ? 3 : 2)}
        </span>
        <span className="text-[#94a3b8] ml-1">{unit}</span>
      </div>

      {/* Metrics */}
      <div className="space-y-1.5">
        <div className="flex justify-between gap-6">
          <span className="text-[#64748b]">vs Spot</span>
          <span className="font-mono" style={{ color: vsColor }}>
            {p.vsSpot >= 0 ? '+' : ''}{p.vsSpot.toFixed(2)} ({p.vsSpotPct.toFixed(2)}%)
          </span>
        </div>
        {p.vsPrev != null && (
          <div className="flex justify-between gap-6">
            <span className="text-[#64748b]">vs M−1</span>
            <span className="font-mono" style={{ color: p.vsPrev >= 0 ? '#ef4444' : '#22c55e' }}>
              {p.vsPrev >= 0 ? '+' : ''}{p.vsPrev.toFixed(2)}
            </span>
          </div>
        )}
        {p.carryPctPerMonth != null && (
          <div className="flex justify-between gap-6">
            <span className="text-[#64748b]">Carry/mois</span>
            <span className="font-mono" style={{ color: carryColor }}>
              {p.carryPctPerMonth >= 0 ? '+' : ''}{p.carryPctPerMonth.toFixed(3)}%
            </span>
          </div>
        )}
        <div className="flex justify-between gap-6 pt-1.5 border-t border-[#1e293b]">
          <span className="text-[#64748b]">Livraison</span>
          <span className="text-[#94a3b8] font-mono">
            {new Date(p.deliveryDate + 'T00:00:00').toLocaleDateString('fr-FR', {
              month: 'long', year: 'numeric'
            })}
          </span>
        </div>
      </div>
    </div>
  )
}

// ─── Custom dot ───────────────────────────────────────────────────────────────

const CustomDot = (props: any) => {
  const { cx, cy, payload, spotPrice } = props
  if (cx == null || cy == null) return null
  const isAboveSpot = payload.price > spotPrice
  const fill = isAboveSpot ? '#ef4444' : '#22c55e'
  const stroke = isAboveSpot ? '#7f1d1d' : '#14532d'
  return (
    <circle cx={cx} cy={cy} r={3.5} fill={fill} stroke={stroke} strokeWidth={1} opacity={0.9} />
  )
}

const CustomActiveDot = (props: any) => {
  const { cx, cy, payload, spotPrice } = props
  if (cx == null || cy == null) return null
  const isAboveSpot = payload.price > spotPrice
  const fill = isAboveSpot ? '#ef4444' : '#22c55e'
  return (
    <g>
      <circle cx={cx} cy={cy} r={7} fill={fill} opacity={0.15} />
      <circle cx={cx} cy={cy} r={4.5} fill={fill} stroke="#0f172a" strokeWidth={1.5} />
    </g>
  )
}

// ─── Main chart ───────────────────────────────────────────────────────────────

export default function ForwardCurveChart({ curve }: Props) {
  const { points, analysis, color, unit } = curve
  const spotPrice = points[0]?.price ?? 0
  const shapeMeta = SHAPE_META[analysis.shape]

  const allPrices = points.map((p) => p.price)
  const rawMin = Math.min(...allPrices)
  const rawMax = Math.max(...allPrices)
  const padding = (rawMax - rawMin) * 0.12
  const yMin = rawMin - padding
  const yMax = rawMax + padding

  const decimals = spotPrice < 10 ? 3 : spotPrice < 1000 ? 2 : 1

  // Tick interval: show every 3 months label
  const visiblePoints = points.filter((_, i) => i % 3 === 0)

  return (
    <div className="space-y-1">
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={points} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
          <defs>
            {/* Commodity color fill */}
            <linearGradient id={`fill-${curve.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>

          {/* Background zones: above spot = contango (red tint), below = backwardation (green tint) */}
          <ReferenceArea y1={spotPrice} y2={yMax} fill="#ef444406" fillOpacity={1} />
          <ReferenceArea y1={yMin}      y2={spotPrice} fill="#22c55e06" fillOpacity={1} />

          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />

          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
            interval={2}
            tickLine={false}
            axisLine={{ stroke: '#1e293b' }}
          />
          <YAxis
            domain={[yMin, yMax]}
            tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono, monospace' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => v.toFixed(decimals === 3 ? 2 : decimals === 2 ? 0 : 0)}
            width={42}
          />

          <Tooltip content={<ChartTooltip unit={unit} />} />

          {/* Spot reference line */}
          <ReferenceLine
            y={spotPrice}
            stroke="#64748b"
            strokeDasharray="6 3"
            strokeWidth={1}
            label={{
              value: `Spot ${spotPrice.toFixed(decimals)}`,
              position: 'insideTopRight',
              fontSize: 9,
              fill: '#64748b',
              fontFamily: 'JetBrains Mono, monospace',
            }}
          />

          {/* Area fill */}
          <Area
            type="monotone"
            dataKey="price"
            stroke="none"
            fill={`url(#fill-${curve.id})`}
          />

          {/* Main line */}
          <Line
            type="monotone"
            dataKey="price"
            stroke={color}
            strokeWidth={2}
            dot={(props: any) => <CustomDot {...props} spotPrice={spotPrice} />}
            activeDot={(props: any) => <CustomActiveDot {...props} spotPrice={spotPrice} />}
          />
        </ComposedChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div className="flex items-center gap-4 px-2 text-[10px] text-text-muted">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
          <span>Point en contango (prix &gt; spot)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
          <span>Point en backwardation (prix &lt; spot)</span>
        </div>
        <div className="flex items-center gap-1.5 ml-auto">
          <div className="w-6 h-px border-t border-dashed border-[#64748b]" />
          <span>Niveau spot</span>
        </div>
      </div>
    </div>
  )
}
