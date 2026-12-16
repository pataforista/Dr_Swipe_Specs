import colors from 'tailwindcss/colors'

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Height-based variants. The width breakpoints alone gave a 1366x768
      // laptop or a 320x568 phone the tall layout, which then had to scroll.
      // Order matters: later ones win (tiny over short, land over both).
      screens: {
        short: { raw: '(max-height: 860px)' },
        tiny: { raw: '(max-height: 620px)' },
        land: { raw: '(orientation: landscape) and (max-height: 520px)' },
      },
      // Channels + <alpha-value>: with a bare var() Tailwind 3 silently drops
      // every opacity variant (bg-primary/10, bg-secondary/90...).
      // Small-type scale below text-xs (12px is text-xs's size without its
      // line-height). Font-size only, like the text-[Npx] values they replace.
      fontSize: {
        micro: '10px',  // counters inside chips
        label: '11px',  // uppercase labels, tags
        caption: '12px', // secondary lines under a value
      },
      colors: {
        paper: 'rgb(var(--paper-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        primary: 'rgb(var(--primary-rgb) / <alpha-value>)',
        secondary: 'rgb(var(--secondary-rgb) / <alpha-value>)',
        'accent-alert': 'rgb(var(--accent-alert-rgb) / <alpha-value>)',
        // Lavender support tones (were hex literals scattered in components).
        thistle: '#CBC0D3',
        lilac: '#E7E2F0',
        blush: '#EFD3D7',
        'lethal-wash': '#FEF2F4',
        'critical-wash': '#FDFBFF',
        // Semantic scales: same shades as the Tailwind palettes they alias,
        // named by what they mean in the game. Components must use these,
        // not the raw palette (enforced by src/tests/designTokens.test.ts).
        success: colors.emerald, // correct answer, gains, done
        danger: colors.rose,     // wrong answer, damage, lethal
        gold: colors.amber,      // rewards: XP, credits, streak, achievements
        study: colors.indigo,    // spaced repetition / review
      },
      borderRadius: {
        button: 'var(--radius-button)',
        panel: 'var(--radius-panel)',
        container: 'var(--radius-container)',
        dialog: 'var(--radius-dialog)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
      },
    },
  },
  plugins: [],
}
