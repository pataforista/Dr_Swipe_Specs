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
      // Small-type scale below text-xs (12px is text-xs's size without its
      // line-height). Font-size only, like the text-[Npx] values they replace.
      fontSize: {
        micro: '10px',   // counters inside chips
        label: '11px',   // uppercase labels, tags
        caption: '12px', // secondary lines under a value
      },
      colors: {
        paper: 'rgb(var(--paper-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        primary: 'rgb(var(--primary-rgb) / <alpha-value>)',
        secondary: 'rgb(var(--secondary-rgb) / <alpha-value>)',
        'accent-alert': 'rgb(var(--accent-alert-rgb) / <alpha-value>)',
        // Semantic neutral scale backed by CSS variables so dark mode flips cleanly.
        muted: {
          50: 'rgb(var(--muted-50-rgb) / <alpha-value>)',
          100: 'rgb(var(--muted-100-rgb) / <alpha-value>)',
          200: 'rgb(var(--muted-200-rgb) / <alpha-value>)',
          300: 'rgb(var(--muted-300-rgb) / <alpha-value>)',
          400: 'rgb(var(--muted-400-rgb) / <alpha-value>)',
          500: 'rgb(var(--muted-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--muted-600-rgb) / <alpha-value>)',
          700: 'rgb(var(--muted-700-rgb) / <alpha-value>)',
          800: 'rgb(var(--muted-800-rgb) / <alpha-value>)',
          900: 'rgb(var(--muted-900-rgb) / <alpha-value>)',
        },
        // Lavender support tones (CSS-variable backed for light & night themes).
        thistle: 'rgb(var(--thistle-rgb) / <alpha-value>)',
        lilac: 'rgb(var(--lilac-rgb) / <alpha-value>)',
        blush: 'rgb(var(--blush-rgb) / <alpha-value>)',
        'lethal-wash': 'rgb(var(--lethal-wash-rgb) / <alpha-value>)',
        'critical-wash': 'rgb(var(--critical-wash-rgb) / <alpha-value>)',
        // Six clinical card category header colours (all >= 5.0:1 vs white text, GUIA_ESTETICA §2).
        'cat-history': '#9A4D16',
        'cat-exam': '#0F766E',
        'cat-lab': '#6D28D9',
        'cat-imaging': '#1D4ED8',
        'cat-therapy': '#15803D',
        'cat-dx': '#BE123C',
        // Semantic scales: components must use these, not raw Tailwind palettes
        // (enforced by src/tests/designTokens.test.ts).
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
