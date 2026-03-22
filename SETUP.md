# EGM Prep — Setup Instructions

## Prérequis

Node.js 18+ est requis. [Télécharger Node.js](https://nodejs.org/en/download)

## Installation

```bash
# 1. Installer les dépendances
npm install

# 2. Initialiser la base de données SQLite
npm run db:push

# 3. Lancer le serveur de développement
npm run dev
```

L'application sera disponible sur **http://localhost:3000**

## Scripts disponibles

| Commande | Description |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run db:push` | Créer/migrer la base SQLite |
| `npm run db:studio` | Interface Prisma Studio pour la BDD |
| `npm run db:generate` | Régénérer le client Prisma |

## Structure du projet

```
src/
├── app/
│   ├── page.tsx              # Dashboard
│   ├── quotes/               # Module 1 - Terminal cotations
│   ├── forward-curves/       # Module 2 - Courbes forward
│   ├── simulator/            # Module 3 - Simulateur trades
│   ├── quiz/                 # Module 4 - Quiz adaptatif
│   ├── glossary/             # Module 5 - Glossaire
│   └── api/                  # API routes (Prisma/SQLite)
├── components/
│   ├── layout/               # Sidebar + TopBar
│   ├── quotes/               # QuoteCard, Sparkline
│   ├── forward-curves/       # ForwardCurveChart (Recharts)
│   ├── simulator/            # TradeForm + P&L chart
│   ├── quiz/                 # QuizCard, ScoreBoard
│   └── glossary/             # GlossaryCard
├── lib/
│   ├── prisma.ts             # Client Prisma singleton
│   ├── quotes-data.ts        # Prix initiaux + tick generator
│   ├── forward-data.ts       # Courbes forward (4 commodités)
│   ├── quiz-data.ts          # 50 questions QCM
│   └── glossary-data.ts      # 55+ termes
└── types/index.ts            # TypeScript interfaces
```
