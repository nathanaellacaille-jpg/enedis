# EGM Prep — Engie Global Markets Interview Preparation

A complete interactive web application for preparing for an energy trading interview at Engie Global Markets (EGM). Five modules covering all key topics: quotes terminal, forward curves, trade simulator, adaptive quiz, and interactive glossary.

## Quick Start

```bash
npm install
npm run db:push     # Create SQLite database (runs Prisma migrations)
npm run dev         # Start dev server on http://localhost:3000
```

> **Prerequisites**: Node.js 18+
> Create a `.env` file at the root with: `DATABASE_URL="file:./dev.db"`

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS + CSS custom properties (dark/light theme) |
| Database | SQLite via Prisma ORM |
| Charts | Recharts (ComposedChart, RadarChart, AreaChart) |
| Sparklines | Custom SVG (zero dependency) |
| Icons | Emoji + Lucide React |

---

## Modules

### 1 · Terminal de Cotations (`/quotes`)

Live price terminal with 16 simulated products across 4 categories.

**Products:**
- **Power**: FR Baseload Cal+1, DE Baseload Cal+1, FR Peak Cal+1, UK Baseload Cal+1
- **Gas**: TTF Day-Ahead, TTF M+1, NBP M+1, Henry Hub M+1
- **Carbon**: EUA Dec-24, EUA Dec-25, EUA Dec-26, UKA Dec-24
- **Oil**: Brent M+1, WTI M+1, Gasoil M+1, Naphtha

**Features:**
- Prices tick every 3 seconds (±0.5% volatility with mean reversion)
- SVG sparklines of last 20 values per product
- Bid/Ask spread indicator with gradient bar
- Flash animation on price change (green up, red down)
- Category filter (All / Power / Gas / Carbon / Oil)

---

### 2 · Courbes Forward (`/forward-curves`)

Interactive forward curve visualization with automatic shape detection.

**Commodities:**
- Power FR Baseload — W-shape seasonal (winter peaks, summer troughs)
- TTF Natural Gas — Contango front + winter seasonality
- EUA CO₂ — Pure structural contango (~4%/year)
- Brent Crude — Pure backwardation (geopolitical premium)

**Shape detection algorithm:**
- ≥3 inflection points → **Seasonal**
- ≥75% contango segments → **Contango**
- ≥75% backwardation segments → **Backwardation**
- Otherwise → **Mixed**

**Features:**
- 24-maturity forward curve (M+0 to M+24)
- Red/green dots: contango (price > spot) / backwardation (price < spot)
- Reference line at spot price
- Rich tooltip: tenor, delivery date, Δ vs spot (abs + %), Δ vs M-1, monthly carry
- Automatic curve analysis: contango/backwardation segment count, max premium/discount, avg carry, annualized carry, inflection count
- 24-row term structure table with Shape pill (▲ CT / ▼ BW)

---

### 3 · Simulateur de Trades (`/simulator`)

Long/Short position structuring with P&L visualization and SQLite persistence.

**Features:**
- 4 commodity selector (Power FR, TTF Gas, EUA CO₂, Brent)
- Long/Short direction toggle
- Volume, entry price, stop-loss, take-profit inputs
- Inline SL/TP distance feedback (absolute + % from entry)
- Real-time calculations: Notional, Max Loss, Max Gain, Risk/Reward ratio
- P&L curve chart: split-at-zero (green zone above 0, red zone below) with SL/TP reference lines
- **Save trade → persisted to SQLite** via `/api/trades`
- Trade history table with MTM price simulation (ticks every 3s)
- Cumulative P&L chart: Bar per trade + Line (running total)
- Clear history button

**Risk metrics explained:**
- **Notional** = Quantity × Entry Price (gross exposure)
- **Max Loss** = |Entry − SL| × Quantity
- **Max Gain** = |TP − Entry| × Quantity
- **Risk/Reward** = Max Gain / Max Loss (target ≥ 2:1)

---

### 4 · Quiz Adaptatif (`/quiz`)

50 QCM across 5 categories with 3 difficulty levels, timer, DB persistence, and revision mode.

**Categories & Topics:**

| Category | Topics |
|---|---|
| Marchés Énergie | TTF, EUA, Spark Spread, Merit Order, ARENH, Day-Ahead, Intraday, Balancing |
| Dérivés & Structuration | Futures, Swaps, Options, Black-76 model, Tolling agreements, PPA |
| Gestion des Risques | VaR, CVaR, Delta, Gamma, Vega, Stress testing, Margin call |
| Marchés Électricité | EPEX, Market coupling, Negative prices, Baseload/Peak, Interconnection |
| Réglementation & ESG | EU ETS, REMIT, MiFID II, MACF, Fit for 55, Taxonomie verte |

**Features:**
- 15 questions per session (shuffled from category pool)
- Live timer per session
- Score + time saved to SQLite on completion
- **Radar chart** showing mastery profile across all 5 themes
- **Révision mode**: replay only incorrectly answered questions
- Session history on start screen
- Category filter

---

### 5 · Glossaire Interactif (`/glossary`)

60 terms across 5 categories with definitions, numeric examples, formulas, and EGM usage context.

**Categories (12 terms each):**

| Category | Key Terms |
|---|---|
| Trading | Contango, Backwardation, Spark/Dark/Clean Spread, Fuel Switch Price, Basis Risk, Calendar Spread, Crack Spread, Arbitrage, Market Making |
| Risk | VaR, CVaR/ES, Delta, Gamma, Vega, MTM, Notional, Stop-Loss, Stress Testing, Correlation Risk, Liquidity Risk, Margin Call |
| Produits | Futures, Forward OTC, Swap, Call/Put Option, Cap/Floor/Collar, Asian Option, Tolling Agreement, PPA, Swaption, Spread Option |
| Réglementation | REMIT, MiFID II, EU ETS, MACF, ARENH, EMIR, Position Limit, Market Abuse, REPowerEU, Green Taxonomy, Fit for 55, SFDR |
| Fondamentaux | Merit Order, Heat Rate, Load Factor, Baseload/Peakload, Interconnexion, Demand Response, Day-Ahead, Intraday, Balancing, CO₂ EF, LCOE, Cannibalisation ENR |

**Features:**
- Live search (term, definition, tags)
- Category filter
- Expandable cards: full definition, formula, **numeric example**, **"Chez EGM" usage block**
- **★ Favorites** persisted to SQLite via `/api/glossary/favorites`
- **Flashcard mode**: fullscreen flip cards with ✓/✗ tracking, "Revoir les erreurs" at end
- Spread reference table with typical values

---

## Key Concepts Covered

### Spreads

| Spread | Formula | Typical Value |
|---|---|---|
| Spark Spread | P_élec − (P_gaz × HR) | 2–8 €/MWh |
| Dark Spread | P_élec − (P_coal × HR) | 10–25 €/MWh |
| Clean Spark Spread | SS − (EF_gaz × P_EUA) | −5 to 3 €/MWh |
| Clean Dark Spread | DS − (EF_coal × P_EUA) | −15 to 5 €/MWh |
| Fuel Switch Price | P_EUA where CSS = CDS | 55–75 €/tCO₂ |
| Crack Spread | P_product − P_crude | 15–35 $/bbl |

### Risk Metrics

| Metric | Formula |
|---|---|
| VaR (parametric) | σ × z_α × Valeur |
| CVaR / ES | E[Loss \| Loss > VaR] |
| Delta | ∂V/∂S |
| Gamma | ∂²V/∂S² |
| Vega | ∂V/∂σ |

### Forward Curve Theory

| Concept | Formula |
|---|---|
| Cost of Carry | F = S × e^(r + s − y)T |
| Monthly Carry % | (F_n / F_{n-1} − 1) × 100 |
| Annualized Carry | (1 + avg_monthly_carry)^12 − 1 |

### Regulatory Framework

- **EU ETS (Phase IV)**: Free allocations phasing out to 2034; MACF from 2026
- **REMIT II**: Insider trading + market manipulation rules for energy markets; reinforced in 2024
- **MiFID II**: Position limits on commodity derivatives; transaction reporting
- **ARENH**: 100 TWh/year at 42 €/MWh (discontinued end of 2025)
- **Fit for 55**: 55% GHG reduction by 2030 vs 1990; REPowerEU accelerates
- **EMR 2024**: Electricity Market Reform — contracts for difference, strategic reserves

---

## Database Schema

```prisma
model QuizScore {
  id        Int      @id @default(autoincrement())
  sessionId String
  score     Int
  total     Int
  category  String   @default("all")
  timeTaken Int      @default(0)   // seconds
  createdAt DateTime @default(now())
}

model QuizAttempt {
  id         Int      @id @default(autoincrement())
  sessionId  String
  questionId Int
  correct    Boolean
  category   String
  answeredAt DateTime @default(now())
}

model SavedTrade {
  id          Int      @id @default(autoincrement())
  sessionId   String
  commodity   String
  direction   String   // "LONG" | "SHORT"
  quantity    Float
  entryPrice  Float
  stopLoss    Float?
  takeProfit  Float?
  notional    Float
  pnlAtTarget Float?
  riskReward  Float?
  createdAt   DateTime @default(now())
}

model GlossaryProgress {
  id        Int      @id @default(autoincrement())
  sessionId String
  termId    String
  learned   Boolean  @default(false)
  updatedAt DateTime @updatedAt
  @@unique([sessionId, termId])
}
```

---

## API Routes

| Method | Route | Description |
|---|---|---|
| GET | `/api/trades?sessionId=` | Get all trades for session |
| POST | `/api/trades` | Save a new trade |
| DELETE | `/api/trades?sessionId=` | Clear all trades for session |
| GET | `/api/quiz/scores?sessionId=` | Get quiz score history |
| POST | `/api/quiz/scores` | Save a quiz score |
| GET | `/api/quiz/progress?sessionId=` | Get per-question attempts |
| POST | `/api/quiz/progress` | Save a question attempt |
| GET | `/api/glossary/favorites?sessionId=` | Get favorite term IDs |
| POST | `/api/glossary/favorites` | Add a favorite |
| DELETE | `/api/glossary/favorites?sessionId=&termId=` | Remove a favorite |

---

## Theme

The app supports **dark mode** (default) and **light mode**, toggled via the ☀️/🌙 button in the top bar. Preference is persisted in `localStorage`. Theme is applied before first paint (no flash) via an inline script in `<head>`.

Colors use CSS custom properties with Tailwind's `rgb()` + `<alpha-value>` pattern, enabling full opacity modifier support (`bg-bg-card/50`).

---

## Available Scripts

```bash
npm run dev          # Start development server
npm run build        # Production build
npm run start        # Start production server
npm run lint         # ESLint
npm run db:push      # Sync Prisma schema to SQLite (creates/migrates dev.db)
npm run db:studio    # Open Prisma Studio (DB GUI)
npm run db:generate  # Regenerate Prisma client after schema changes
```

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── trades/route.ts
│   │   ├── quiz/scores/route.ts
│   │   ├── quiz/progress/route.ts
│   │   └── glossary/favorites/route.ts
│   ├── forward-curves/page.tsx
│   ├── glossary/page.tsx
│   ├── progress/page.tsx          ← Progress summary + PDF export
│   ├── quiz/page.tsx
│   ├── quotes/page.tsx
│   ├── simulator/page.tsx
│   ├── globals.css                ← CSS variables (dark/light theme)
│   ├── layout.tsx
│   └── page.tsx                   ← Dashboard
├── components/
│   ├── forward-curves/ForwardCurveChart.tsx
│   ├── glossary/
│   │   ├── Flashcard.tsx          ← Flashcard mode
│   │   └── GlossaryCard.tsx
│   ├── layout/
│   │   ├── Sidebar.tsx
│   │   ├── ThemeToggle.tsx        ← Dark/light toggle
│   │   └── TopBar.tsx
│   ├── quiz/
│   │   ├── QuizCard.tsx
│   │   └── ScoreBoard.tsx         ← RadarChart + history
│   ├── quotes/
│   │   ├── QuoteCard.tsx
│   │   └── Sparkline.tsx
│   └── simulator/
│       ├── TradeForm.tsx
│       └── TradeHistory.tsx
├── lib/
│   ├── forward-data.ts            ← Curve generators + shape detection
│   ├── glossary-data.ts           ← 60 terms
│   ├── prisma.ts
│   ├── quiz-data.ts               ← 50 QCM
│   └── quotes-data.ts             ← 16 products + tick engine
└── types/index.ts
```

---

*Données fictives à des fins pédagogiques uniquement. Aucune des informations présentées ne constitue un conseil en investissement.*
