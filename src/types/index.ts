// ─── Quotes ───────────────────────────────────────────────────────────────────

export type QuoteCategory = 'Power' | 'Gas' | 'Carbon' | 'Oil'

export type ProductId =
  | 'PWR_FR_BASE' | 'PWR_DE_BASE' | 'PWR_FR_PEAK' | 'PWR_UK_BASE'
  | 'TTF_DA' | 'TTF_M1' | 'NBP_M1' | 'HH_M1'
  | 'EUA_DEC24' | 'EUA_DEC25' | 'EUA_DEC26' | 'UKA_DEC24'
  | 'BRENT_M1' | 'WTI_M1' | 'GASOIL_M1' | 'NAPHTHA'

export interface QuoteData {
  id: ProductId
  label: string
  sublabel: string        // e.g. "Cal+1", "Month+1", "Day-Ahead"
  category: QuoteCategory
  unit: string
  price: number
  bid: number
  ask: number
  halfSpread: number      // fixed half-spread in unit
  open: number            // session open for day change
  change: number
  changePct: number
  volume: string
  history: number[]       // last 20 values
  color: string
  icon: string
  volatility: number      // per-tick ±%
}

/** Keep for ForwardCurves / Simulator compatibility */
export type CommodityId = 'POWER_FR' | 'TTF_GAS' | 'EUA_CO2' | 'BRENT'

// ─── Forward Curves ──────────────────────────────────────────────────────────

export interface ForwardPoint {
  label: string          // "Avr 2025"
  deliveryDate: string   // ISO "2025-04-01"
  tenor: string          // "M+1", "M+6", …
  month: number          // 1..24
  price: number
  vsSpot: number         // price − spot
  vsSpotPct: number      // (price − spot) / spot × 100
  vsPrev: number | null  // price − prev price
  carryPctPerMonth: number | null // ((price/prev) − 1) × 100
  slope: 'up' | 'down'
}

export type CurveShape = 'contango' | 'backwardation' | 'seasonal' | 'mixed'

export interface CurveAnalysis {
  shape: CurveShape
  contangoSegments: number
  backwardationSegments: number
  maxPremiumPct: number      // max % above spot
  maxDiscountPct: number     // min % vs spot (≤ 0 if ever below)
  maxPremiumMonth: number
  maxDiscountMonth: number
  avgCarryPctPerMonth: number
  annualizedCarryPct: number
  inflectionCount: number
}

export interface ForwardCurve {
  id: CommodityId
  label: string
  unit: string
  color: string
  points: ForwardPoint[]
  shape: CurveShape        // legacy quick-access
  analysis: CurveAnalysis
}

// ─── Simulator ────────────────────────────────────────────────────────────────

export type TradeDirection = 'LONG' | 'SHORT'

export interface TradeParams {
  commodity: CommodityId
  direction: TradeDirection
  quantity: number
  entryPrice: number
  stopLoss: number | null
  takeProfit: number | null
}

export interface TradeResult {
  notional: number
  stopLossDistance: number | null
  takeProfitDistance: number | null
  maxLoss: number | null
  maxGain: number | null
  riskReward: number | null
  pnlCurve: { price: number; pnl: number }[]
  breakEven: number
}

// ─── Quiz ─────────────────────────────────────────────────────────────────────

export type QuizCategory =
  | 'Marchés Énergie'
  | 'Dérivés & Structuration'
  | 'Gestion des Risques'
  | 'Marchés Électricité'
  | 'Réglementation & ESG'

export interface QuizQuestion {
  id: number
  category: QuizCategory
  difficulty: 'easy' | 'medium' | 'hard'
  question: string
  options: string[]
  answer: number // index of correct option
  explanation: string
}

export interface QuizState {
  currentIndex: number
  answers: Record<number, number>
  score: number
  completed: boolean
  category: string
}

// ─── Glossary ─────────────────────────────────────────────────────────────────

export type GlossaryCategory =
  | 'Commodités'
  | 'Dérivés'
  | 'Risque'
  | 'Électricité'
  | 'Gaz'
  | 'Carbone'
  | 'Réglementation'

export interface GlossaryTerm {
  id: string
  term: string
  category: GlossaryCategory
  shortDef: string
  fullDef: string
  formula?: string
  example?: string
  related?: string[]
  tags?: string[]
}
