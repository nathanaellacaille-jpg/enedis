import type { QuoteData, QuoteCategory, ProductId } from '@/types'

// ─── Tick engine ──────────────────────────────────────────────────────────────

/** Generate an initial random-walk history of `points` values */
export function generateHistory(base: number, points = 20, vol = 0.005): number[] {
  const h: number[] = [base]
  for (let i = 1; i < points; i++) {
    const prev = h[i - 1]
    h.push(Math.max(prev * (1 + vol * (Math.random() * 2 - 1)), 0.001))
  }
  return h
}

/** Advance price by ±0.5% max with slight mean-reversion */
export function tickPrice(current: number, vol = 0.005): number {
  const shock = current * vol * (Math.random() * 2 - 1)
  const revert = current * 0.00005 * (Math.random() - 0.5)
  return Math.max(current + shock + revert, 0.001)
}

// ─── Category metadata ────────────────────────────────────────────────────────

export const CATEGORY_META: Record<QuoteCategory, { color: string; icon: string; accent: string }> = {
  Power:  { color: '#3b82f6', icon: '⚡', accent: 'blue' },
  Gas:    { color: '#f59e0b', icon: '🔥', accent: 'amber' },
  Carbon: { color: '#22c55e', icon: '🌿', accent: 'green' },
  Oil:    { color: '#a855f7', icon: '🛢️', accent: 'purple' },
}

// ─── 16 Products ─────────────────────────────────────────────────────────────

interface ProductDef {
  id: ProductId
  label: string
  sublabel: string
  category: QuoteCategory
  unit: string
  base: number
  halfSpread: number
  volume: string
  volatility: number
}

const PRODUCTS: ProductDef[] = [
  // ── Power (4) ──────────────────────────────────────────────────────────────
  {
    id: 'PWR_FR_BASE',
    label: 'Power FR Baseload',
    sublabel: 'Cal+1',
    category: 'Power',
    unit: '€/MWh',
    base: 58.40,
    halfSpread: 0.15,
    volume: '1.24 GW',
    volatility: 0.005,
  },
  {
    id: 'PWR_DE_BASE',
    label: 'Power DE Baseload',
    sublabel: 'Cal+1',
    category: 'Power',
    unit: '€/MWh',
    base: 54.80,
    halfSpread: 0.13,
    volume: '2.15 GW',
    volatility: 0.005,
  },
  {
    id: 'PWR_FR_PEAK',
    label: 'Power FR Peakload',
    sublabel: 'Cal+1',
    category: 'Power',
    unit: '€/MWh',
    base: 78.20,
    halfSpread: 0.22,
    volume: '850 MW',
    volatility: 0.006,
  },
  {
    id: 'PWR_UK_BASE',
    label: 'Power UK Baseload',
    sublabel: 'Season+1',
    category: 'Power',
    unit: '£/MWh',
    base: 72.50,
    halfSpread: 0.20,
    volume: '1.08 GW',
    volatility: 0.005,
  },

  // ── Gas (4) ────────────────────────────────────────────────────────────────
  {
    id: 'TTF_DA',
    label: 'TTF Natural Gas',
    sublabel: 'Day-Ahead',
    category: 'Gas',
    unit: '€/MWh',
    base: 28.70,
    halfSpread: 0.025,
    volume: '856 GWh',
    volatility: 0.005,
  },
  {
    id: 'TTF_M1',
    label: 'TTF Natural Gas',
    sublabel: 'Month+1',
    category: 'Gas',
    unit: '€/MWh',
    base: 29.45,
    halfSpread: 0.035,
    volume: '1.24 TWh',
    volatility: 0.005,
  },
  {
    id: 'NBP_M1',
    label: 'NBP Natural Gas',
    sublabel: 'Month+1',
    category: 'Gas',
    unit: 'p/therm',
    base: 75.20,
    halfSpread: 0.10,
    volume: '640 mcm',
    volatility: 0.005,
  },
  {
    id: 'HH_M1',
    label: 'Henry Hub',
    sublabel: 'Month+1',
    category: 'Gas',
    unit: '$/MMBtu',
    base: 2.85,
    halfSpread: 0.005,
    volume: '45 Bcf',
    volatility: 0.005,
  },

  // ── Carbon (4) ────────────────────────────────────────────────────────────
  {
    id: 'EUA_DEC24',
    label: 'EUA CO₂',
    sublabel: 'Dec 2024',
    category: 'Carbon',
    unit: '€/tCO₂',
    base: 62.30,
    halfSpread: 0.05,
    volume: '4.2M t',
    volatility: 0.004,
  },
  {
    id: 'EUA_DEC25',
    label: 'EUA CO₂',
    sublabel: 'Dec 2025',
    category: 'Carbon',
    unit: '€/tCO₂',
    base: 64.10,
    halfSpread: 0.06,
    volume: '1.8M t',
    volatility: 0.004,
  },
  {
    id: 'EUA_DEC26',
    label: 'EUA CO₂',
    sublabel: 'Dec 2026',
    category: 'Carbon',
    unit: '€/tCO₂',
    base: 65.80,
    halfSpread: 0.08,
    volume: '0.9M t',
    volatility: 0.004,
  },
  {
    id: 'UKA_DEC24',
    label: 'UKA CO₂',
    sublabel: 'Dec 2024',
    category: 'Carbon',
    unit: '£/tCO₂',
    base: 38.50,
    halfSpread: 0.10,
    volume: '1.2M t',
    volatility: 0.005,
  },

  // ── Oil (4) ───────────────────────────────────────────────────────────────
  {
    id: 'BRENT_M1',
    label: 'Brent Crude',
    sublabel: 'Month+1',
    category: 'Oil',
    unit: '$/bbl',
    base: 83.52,
    halfSpread: 0.015,
    volume: '312K bbl',
    volatility: 0.004,
  },
  {
    id: 'WTI_M1',
    label: 'WTI Crude',
    sublabel: 'Month+1',
    category: 'Oil',
    unit: '$/bbl',
    base: 79.20,
    halfSpread: 0.015,
    volume: '485K bbl',
    volatility: 0.004,
  },
  {
    id: 'GASOIL_M1',
    label: 'Gasoil',
    sublabel: 'Month+1',
    category: 'Oil',
    unit: '$/t',
    base: 852.00,
    halfSpread: 0.25,
    volume: '48K t',
    volatility: 0.004,
  },
  {
    id: 'NAPHTHA',
    label: 'Naphtha Rotterdam',
    sublabel: 'Spot',
    category: 'Oil',
    unit: '$/t',
    base: 645.00,
    halfSpread: 0.50,
    volume: '22K t',
    volatility: 0.004,
  },
]

// ─── Factory ──────────────────────────────────────────────────────────────────

export function getInitialQuotes(): QuoteData[] {
  return PRODUCTS.map((p) => {
    const history = generateHistory(p.base, 20, p.volatility)
    const price = history[history.length - 1]
    const open = history[0]
    const change = price - open
    const changePct = (change / open) * 100
    const { color, icon } = CATEGORY_META[p.category]

    return {
      id: p.id,
      label: p.label,
      sublabel: p.sublabel,
      category: p.category,
      unit: p.unit,
      price,
      bid: price - p.halfSpread,
      ask: price + p.halfSpread,
      halfSpread: p.halfSpread,
      open,
      change,
      changePct,
      volume: p.volume,
      history,
      color,
      icon,
      volatility: p.volatility,
    }
  })
}

export const CATEGORIES: QuoteCategory[] = ['Power', 'Gas', 'Carbon', 'Oil']
