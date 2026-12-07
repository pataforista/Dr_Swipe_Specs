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
      colors: {
        paper: 'rgb(var(--paper-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        primary: 'rgb(var(--primary-rgb) / <alpha-value>)',
        secondary: 'rgb(var(--secondary-rgb) / <alpha-value>)',
        'accent-alert': 'rgb(var(--accent-alert-rgb) / <alpha-value>)',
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
