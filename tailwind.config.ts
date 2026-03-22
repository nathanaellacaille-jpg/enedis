import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          base:     'rgb(var(--color-bg-base)     / <alpha-value>)',
          surface:  'rgb(var(--color-bg-surface)  / <alpha-value>)',
          card:     'rgb(var(--color-bg-card)     / <alpha-value>)',
          elevated: 'rgb(var(--color-bg-elevated) / <alpha-value>)',
        },
        accent: {
          green:  '#22c55e',
          red:    '#ef4444',
          blue:   '#3b82f6',
          amber:  '#f59e0b',
          cyan:   '#06b6d4',
          purple: '#a855f7',
        },
        border: {
          subtle:  'rgb(var(--color-border-subtle)  / <alpha-value>)',
          DEFAULT: 'rgb(var(--color-border)         / <alpha-value>)',
          strong:  'rgb(var(--color-border-strong)  / <alpha-value>)',
        },
        text: {
          primary:   'rgb(var(--color-text-primary)   / <alpha-value>)',
          secondary: 'rgb(var(--color-text-secondary) / <alpha-value>)',
          muted:     'rgb(var(--color-text-muted)     / <alpha-value>)',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-green': 'pulse-green 2s ease-in-out infinite',
        'ticker':      'ticker 20s linear infinite',
        'fade-in':     'fade-in 0.3s ease-out',
        'slide-up':    'slide-up 0.3s ease-out',
        'price-up':    'price-up 0.6s ease-out',
        'price-down':  'price-down 0.6s ease-out',
      },
      keyframes: {
        'pulse-green': { '0%, 100%': { opacity: '1' }, '50%': { opacity: '0.4' } },
        'ticker':      { '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'translateX(-100%)' } },
        'fade-in':     { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up':    { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'price-up':    { '0%': { color: '#22c55e', transform: 'scale(1.02)' }, '100%': { color: 'inherit', transform: 'scale(1)' } },
        'price-down':  { '0%': { color: '#ef4444', transform: 'scale(1.02)' }, '100%': { color: 'inherit', transform: 'scale(1)' } },
      },
      boxShadow: {
        'card':       '0 0 0 1px rgba(51, 65, 85, 0.5), 0 4px 24px rgba(0,0,0,0.4)',
        'card-light': '0 0 0 1px rgba(203,213,225,0.8), 0 4px 24px rgba(0,0,0,0.08)',
        'glow-green': '0 0 20px rgba(34, 197, 94, 0.15)',
        'glow-blue':  '0 0 20px rgba(59, 130, 246, 0.15)',
      },
    },
  },
  plugins: [],
}

export default config
