import Link from 'next/link'

const MODULES = [
  {
    href: '/quotes',
    icon: '📊',
    title: 'Terminal de Cotations',
    description: 'Prix fictifs animés avec sparklines — Power FR, TTF Gas, EUA CO₂, Brent. Bid/ask spreads, volumes et variations en temps réel.',
    color: 'from-blue-600/20 to-cyan-600/10',
    borderColor: 'border-blue-500/30',
    badge: 'LIVE',
    badgeColor: 'bg-blue-500/20 text-blue-300',
  },
  {
    href: '/forward-curves',
    icon: '📈',
    title: 'Courbes Forward',
    description: 'Visualisation interactive contango/backwardation sur 24 mois. Shapes saisonnière (Power), contango pur (TTF), backwardation (Brent).',
    color: 'from-amber-600/20 to-orange-600/10',
    borderColor: 'border-amber-500/30',
    badge: '4 CURVES',
    badgeColor: 'bg-amber-500/20 text-amber-300',
  },
  {
    href: '/simulator',
    icon: '⚡',
    title: 'Simulateur de Trades',
    description: 'Structurez des positions Long/Short. Calculez notionnel, P&L, risk/reward. Définissez stop-loss et take-profit avec visualisation de la courbe de gain/perte.',
    color: 'from-purple-600/20 to-pink-600/10',
    borderColor: 'border-purple-500/30',
    badge: 'TRADE',
    badgeColor: 'bg-purple-500/20 text-purple-300',
  },
  {
    href: '/quiz',
    icon: '🎯',
    title: 'Quiz Adaptatif',
    description: '50 questions sur les marchés énergie, dérivés, gestion des risques, marchés électricité et réglementation. Score et progression sauvegardés.',
    color: 'from-green-600/20 to-emerald-600/10',
    borderColor: 'border-green-500/30',
    badge: '50 QCM',
    badgeColor: 'bg-green-500/20 text-green-300',
  },
  {
    href: '/glossary',
    icon: '📚',
    title: 'Glossaire Interactif',
    description: '50+ termes clés avec définitions complètes, formules, exemples concrets. Spark spread, VaR, contango, EUA, merit order, ARENH…',
    color: 'from-rose-600/20 to-pink-600/10',
    borderColor: 'border-rose-500/30',
    badge: '55 TERMES',
    badgeColor: 'bg-rose-500/20 text-rose-300',
  },
]

const KEY_CONCEPTS = [
  { term: 'Spark Spread', desc: 'Marge brute centrale gaz', formula: 'P_élec − P_gaz × HR' },
  { term: 'Clean Spark Spread', desc: 'Spark spread net carbone', formula: 'SS − EF × P_EUA' },
  { term: 'VaR 95%', desc: 'Perte max probable J1', formula: 'σ × 1.645 × Valeur' },
  { term: 'Delta Neutre', desc: 'Portefeuille insensible au spot', formula: 'Σ Δᵢ × posᵢ = 0' },
  { term: 'Contango', desc: 'Futures > Spot (F > S)', formula: 'F = S × e^(r+s−y)T' },
  { term: 'Merit Order', desc: 'Dispatch coût marginal croissant', formula: 'P = MC(dernière unité)' },
]

export default function HomePage() {
  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br from-bg-surface via-bg-card to-bg-surface p-8">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 via-transparent to-cyan-600/5" />
        <div className="relative">
          <div className="flex items-start justify-between">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 font-mono mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                Entretien Engie Global Markets
              </div>
              <h2 className="text-3xl font-bold text-text-primary mb-3">
                Préparez votre entretien<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400">
                  Trading Énergie
                </span>
              </h2>
              <p className="text-text-secondary max-w-xl leading-relaxed">
                5 modules interactifs pour maîtriser les marchés de l'énergie — cotations live,
                courbes forward, simulation de trades, quiz adaptatif et glossaire complet.
              </p>
            </div>
            <div className="hidden lg:flex flex-col items-end gap-2 text-right">
              <div className="text-4xl">🏭</div>
              <div className="text-xs text-text-muted font-mono">EGM Trading Desk</div>
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <Link
              href="/quiz"
              className="px-5 py-2.5 rounded-lg bg-accent-blue text-white text-sm font-medium hover:bg-blue-500 transition-colors"
            >
              Commencer le Quiz →
            </Link>
            <Link
              href="/quotes"
              className="px-5 py-2.5 rounded-lg border border-border-DEFAULT text-text-secondary text-sm font-medium hover:text-text-primary hover:border-border-strong transition-colors"
            >
              Ouvrir le Terminal
            </Link>
          </div>
        </div>
      </div>

      {/* Modules grid */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-4">
          Modules de Préparation
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className={`card-hover relative block rounded-xl border ${mod.borderColor} bg-gradient-to-br ${mod.color} p-5 hover:border-opacity-60 transition-all`}
            >
              <div className="flex items-start justify-between mb-3">
                <span className="text-2xl">{mod.icon}</span>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${mod.badgeColor}`}>
                  {mod.badge}
                </span>
              </div>
              <h4 className="text-sm font-semibold text-text-primary mb-2">{mod.title}</h4>
              <p className="text-xs text-text-secondary leading-relaxed">{mod.description}</p>
              <div className="mt-3 text-[11px] text-text-muted flex items-center gap-1">
                Accéder <span>→</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Key formulas quick reference */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-text-muted mb-4">
          Formules Clés — Référence Rapide
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {KEY_CONCEPTS.map((c) => (
            <div
              key={c.term}
              className="bg-bg-surface border border-border-subtle rounded-lg px-4 py-3"
            >
              <div className="text-xs font-semibold text-text-primary mb-1">{c.term}</div>
              <div className="text-[11px] text-text-muted mb-2">{c.desc}</div>
              <code className="text-[11px] font-mono text-accent-cyan bg-bg-base px-2 py-1 rounded">
                {c.formula}
              </code>
            </div>
          ))}
        </div>
      </div>

      {/* Study tips */}
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
        <div className="flex items-start gap-3">
          <span className="text-xl mt-0.5">💡</span>
          <div>
            <h4 className="text-sm font-semibold text-amber-300 mb-2">Conseils pour l'entretien EGM</h4>
            <ul className="text-xs text-text-secondary space-y-1.5 leading-relaxed">
              <li>• Maîtrisez les <strong className="text-text-primary">spreads croisés</strong> (spark, dark, clean) — c'est la base du trading électricité/gaz</li>
              <li>• Sachez expliquer la <strong className="text-text-primary">structure de la courbe forward</strong> et pourquoi TTF est en contango saisonnier</li>
              <li>• Préparez-vous à des questions sur la <strong className="text-text-primary">crise énergétique 2022</strong> (TTF à 350 €/MWh, rôle du LNG américain)</li>
              <li>• Connaissez les <strong className="text-text-primary">Grecs des options</strong> et le delta hedging — EGM trade des options énergie</li>
              <li>• Suivez l'actualité <strong className="text-text-primary">EU ETS, REMIT II, réforme marché électricité</strong> (EMR 2024)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
