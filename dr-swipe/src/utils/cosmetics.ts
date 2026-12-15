/**
 * Card covers ("fundas"), the coin sink (DEFICIENCIAS E3). Purely cosmetic:
 * they recolour the frame, header and footer of ordinary cards and never touch
 * the high-risk tint, the timer or the scoring, so buying one cannot change
 * the difficulty (principle 3.4).
 *
 * Prices against ~400-550 coins for a perfect shift and ~100-200 for a messy
 * one: the first cover is a shift or two away, the last one about fifteen.
 * Class strings are written out whole so Tailwind's scanner keeps them.
 */
export interface CardTheme {
  id: string;
  name: string;
  price: number;
  /** Border and shadow of the card. */
  frame: string;
  /** Header and footer strip. */
  strip: string;
  /** Footer text colour. */
  ink: string;
  /** Swatch shown in the shop. */
  swatch: string;
}

export const DEFAULT_CARD_THEME = 'lavanda';

export const CARD_THEMES: readonly CardTheme[] = [
  { id: 'lavanda', name: 'Lavanda (clásica)', price: 0, frame: 'border-[#CBC0D3] shadow-[rgba(142,154,175,0.15)]', strip: 'bg-[#FEFAFF]', ink: 'text-[#5C6784]', swatch: 'bg-[#CBC0D3]' },
  { id: 'menta', name: 'Menta de quirófano', price: 300, frame: 'border-[#A7D7C5] shadow-[rgba(110,180,150,0.18)]', strip: 'bg-[#F2FBF7]', ink: 'text-[#2F6B55]', swatch: 'bg-[#A7D7C5]' },
  { id: 'durazno', name: 'Durazno de pediatría', price: 600, frame: 'border-[#F3C6A5] shadow-[rgba(230,160,120,0.18)]', strip: 'bg-[#FFF7F1]', ink: 'text-[#8A4B24]', swatch: 'bg-[#F3C6A5]' },
  { id: 'cielo', name: 'Cielo de urgencias', price: 1200, frame: 'border-[#A9C8EC] shadow-[rgba(100,150,210,0.18)]', strip: 'bg-[#F3F8FE]', ink: 'text-[#2D5A8C]', swatch: 'bg-[#A9C8EC]' },
  { id: 'pizarra', name: 'Pizarra de guardia nocturna', price: 2500, frame: 'border-[#64748B] shadow-[rgba(51,65,85,0.25)]', strip: 'bg-[#F1F5F9]', ink: 'text-[#334155]', swatch: 'bg-[#64748B]' },
  { id: 'oro', name: 'Oro del Director Médico', price: 6000, frame: 'border-[#E2B84A] shadow-[rgba(210,170,60,0.3)]', strip: 'bg-[#FFFAEB]', ink: 'text-[#7A5A0B]', swatch: 'bg-[#E2B84A]' },
];

export function cardTheme(id: string | undefined): CardTheme {
  return CARD_THEMES.find(t => t.id === id) ?? CARD_THEMES[0];
}
