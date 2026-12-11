import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'
const c = (n: string) => `hsl(var(--${n}))`
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: c('border'), input: c('input'), ring: c('ring'), background: c('background'), foreground: c('foreground'),
        primary: { DEFAULT: c('primary'), foreground: c('primary-foreground') },
        secondary: { DEFAULT: c('secondary'), foreground: c('secondary-foreground') },
        destructive: { DEFAULT: c('destructive'), foreground: c('destructive-foreground') },
        muted: { DEFAULT: c('muted'), foreground: c('muted-foreground') },
        accent: { DEFAULT: c('accent'), foreground: c('accent-foreground') },
        popover: { DEFAULT: c('popover'), foreground: c('popover-foreground') },
        card: { DEFAULT: c('card'), foreground: c('card-foreground') },
        success: c('success'), warning: c('warning'), critical: c('critical'), cyan: { DEFAULT: c('cyan') }, violet: { DEFAULT: c('violet') },
      },
      borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
      keyframes: { 'flow-dash': { to: { strokeDashoffset: '-24' } }, 'pulse-soft': { '0%,100%': { opacity: '1' }, '50%': { opacity: '.55' } } },
      animation: { 'flow-dash': 'flow-dash 1.2s linear infinite', 'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite' },
    },
  },
  plugins: [animate],
} satisfies Config
