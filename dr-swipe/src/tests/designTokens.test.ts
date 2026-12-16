import { describe, it, expect } from 'vitest';

// Components speak in semantic tokens (success, danger, gold, study, thistle,
// lilac, blush...) defined in tailwind.config.js. This guard stops the raw
// palettes and hex literals from creeping back. Card cosmetics
// (utils/cosmetics.ts) keep their own palettes on purpose: they are the
// product being bought.
const SOURCES = import.meta.glob<string>(
  ['../**/*.{ts,tsx}', '!../tests/**', '!../utils/cosmetics.ts'],
  { query: '?raw', import: 'default', eager: true },
);
const RAW_SEMANTIC = /-(slate|gray|zinc|stone|neutral|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
const HEX_CLASS = /-\[#[0-9a-f]{3,8}\]/i;
const ARBITRARY_SMALL_TYPE = /text-\[(10|11|12)px\]/;

describe('design tokens', () => {
  const offenders = (pattern: RegExp) =>
    Object.entries(SOURCES).flatMap(([file, text]) =>
      text
        .split('\n')
        .map((line, i) => (pattern.test(line) ? `${file}:${i + 1}` : null))
        .filter((x): x is string => x !== null),
    );

  it('actually scans the component sources', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
  });

  it('uses semantic color scales instead of raw emerald/rose/amber/indigo', () => {
    expect(offenders(RAW_SEMANTIC)).toEqual([]);
  });

  it('uses named colors instead of hex literals in class names', () => {
    expect(offenders(HEX_CLASS)).toEqual([]);
  });

  it('uses the micro/label/caption type scale instead of arbitrary pixel sizes', () => {
    expect(offenders(ARBITRARY_SMALL_TYPE)).toEqual([]);
  });
});
