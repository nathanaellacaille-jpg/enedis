import type { CommodityId, ForwardCurve, ForwardPoint, CurveAnalysis, CurveShape } from '@/types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc']

function noise(amplitude = 0.5): number {
  return (Math.random() - 0.5) * amplitude
}

function isoDate(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-01`
}

// ─── Curve analysis ───────────────────────────────────────────────────────────

function analyzeCurve(points: ForwardPoint[]): CurveAnalysis {
  const total = points.length - 1

  let contangoSeg = 0
  let backSeg = 0
  let inflections = 0

  for (let i = 1; i < points.length; i++) {
    const delta = points[i].price - points[i - 1].price
    if (delta >= 0) contangoSeg++
    else backSeg++

    if (i >= 2) {
      const prevDelta = points[i - 1].price - points[i - 2].price
      if (prevDelta * delta < 0) inflections++
    }
  }

  let maxPremiumPct = 0, maxPremiumMonth = 1
  let maxDiscountPct = 0, maxDiscountMonth = 1
  points.forEach((p) => {
    if (p.vsSpotPct > maxPremiumPct) { maxPremiumPct = p.vsSpotPct; maxPremiumMonth = p.month }
    if (p.vsSpotPct < maxDiscountPct) { maxDiscountPct = p.vsSpotPct; maxDiscountMonth = p.month }
  })

  const carries = points.filter((p) => p.carryPctPerMonth != null).map((p) => p.carryPctPerMonth!)
  const avgCarryPctPerMonth = carries.length ? carries.reduce((a, b) => a + b, 0) / carries.length : 0
  const annualizedCarryPct = (Math.pow(1 + avgCarryPctPerMonth / 100, 12) - 1) * 100

  let shape: CurveShape
  if (inflections >= 3) shape = 'seasonal'
  else if (contangoSeg / total >= 0.75) shape = 'contango'
  else if (backSeg / total >= 0.75) shape = 'backwardation'
  else shape = 'mixed'

  return {
    shape,
    contangoSegments: contangoSeg,
    backwardationSegments: backSeg,
    maxPremiumPct,
    maxDiscountPct,
    maxPremiumMonth,
    maxDiscountMonth,
    avgCarryPctPerMonth,
    annualizedCarryPct,
    inflectionCount: inflections,
  }
}

// ─── Point builder ────────────────────────────────────────────────────────────

function buildPoints(rawPrices: number[], now: Date): ForwardPoint[] {
  const spotPrice = rawPrices[0]
  const points: ForwardPoint[] = []

  rawPrices.forEach((price, m) => {
    const calMonth = (now.getMonth() + m) % 12
    const calYear = now.getFullYear() + Math.floor((now.getMonth() + m) / 12)
    const label = `${MONTH_LABELS[calMonth]} ${calYear}`
    const deliveryDate = isoDate(calYear, calMonth)
    const tenor = m === 0 ? 'Spot' : `M+${m}`
    const vsSpot = price - spotPrice
    const vsSpotPct = (vsSpot / spotPrice) * 100
    const prev = m > 0 ? rawPrices[m - 1] : null
    const vsPrev = prev != null ? price - prev : null
    const carryPctPerMonth = prev != null ? ((price / prev) - 1) * 100 : null
    const slope: 'up' | 'down' = vsPrev != null ? (vsPrev >= 0 ? 'up' : 'down') : 'up'

    points.push({ label, deliveryDate, tenor, month: m, price, vsSpot, vsSpotPct, vsPrev, carryPctPerMonth, slope })
  })

  return points
}

// ─── Curve generators ─────────────────────────────────────────────────────────

// Power FR: W-shape seasonal (winter peaks, summer troughs)
function powerFRPrices(now: Date): number[] {
  const seasonalBase = [68, 65, 52, 46, 44, 42, 43, 44, 50, 58, 65, 72]
  return Array.from({ length: 25 }, (_, m) => {
    const monthIdx = (now.getMonth() + m) % 12
    const base = seasonalBase[monthIdx]
    const termPremium = m * 0.05 // slight mid-term contango
    return Math.max(base + termPremium + noise(1.2), 1)
  })
}

// TTF: contango front (storage refill premium) + winter seasonality
function ttfGasPrices(now: Date): number[] {
  const seasonalBase = [34, 32, 28, 25, 23, 22, 23, 25, 28, 31, 34, 36]
  return Array.from({ length: 25 }, (_, m) => {
    const monthIdx = (now.getMonth() + m) % 12
    const base = seasonalBase[monthIdx]
    const contangoPremium = m < 6 ? m * 0.25 : 6 * 0.25 + (m - 6) * 0.05
    return Math.max(base + contangoPremium + noise(0.8), 1)
  })
}

// EUA: structural contango (scarcity + carry ~4%/yr, no seasonality)
function euaCO2Prices(): number[] {
  return Array.from({ length: 25 }, (_, m) => {
    return Math.max(62 + m * 0.22 + noise(0.5), 1)
  })
}

// Brent: pure backwardation (geopolitical premium, OPEP+ discipline)
function brentPrices(): number[] {
  return Array.from({ length: 25 }, (_, m) => {
    return Math.max(83.5 - m * 0.35 + noise(0.6), 60)
  })
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function getForwardCurves(): ForwardCurve[] {
  const now = new Date()

  const datasets: [CommodityId, string, string, string, number[]][] = [
    ['POWER_FR', 'Power FR Baseload', '€/MWh', '#3b82f6', powerFRPrices(now)],
    ['TTF_GAS', 'TTF Natural Gas',   '€/MWh', '#f59e0b', ttfGasPrices(now)],
    ['EUA_CO2', 'EUA CO₂',           '€/tCO₂','#22c55e', euaCO2Prices()],
    ['BRENT',   'Brent Crude',       '$/bbl', '#a855f7', brentPrices()],
  ]

  return datasets.map(([id, label, unit, color, rawPrices]) => {
    const points = buildPoints(rawPrices, now)
    const analysis = analyzeCurve(points)
    return { id, label, unit, color, points, shape: analysis.shape, analysis }
  })
}

// ─── Shape metadata ───────────────────────────────────────────────────────────

export const SHAPE_META: Record<CurveShape, {
  label: string
  description: string
  color: string
  badge: string
}> = {
  contango: {
    label: 'Contango',
    badge: 'F > S',
    description: 'Prix futurs supérieurs au spot. Le marché "paie" pour le stockage (carry positif). Signal bearish court terme : excédent d\'offre immédiate.',
    color: '#ef4444',
  },
  backwardation: {
    label: 'Backwardation',
    badge: 'F < S',
    description: 'Prix futurs inférieurs au spot. Forte demande immédiate ou contrainte d\'offre. Convenience yield élevé. Signal bullish court terme.',
    color: '#22c55e',
  },
  seasonal: {
    label: 'Saisonnalité',
    badge: 'Cyclique',
    description: 'Courbe non-monotone avec plusieurs inflexions, pilotée par les cycles de demande saisonnière (chauffage hiver, climatisation été).',
    color: '#3b82f6',
  },
  mixed: {
    label: 'Mixte',
    badge: 'Mixed',
    description: 'Courbe avec des segments contango et backwardation sans dominante claire. Reflète des tensions contradictoires sur différentes maturités.',
    color: '#94a3b8',
  },
}
