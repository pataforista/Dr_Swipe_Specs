import dialogsData from '../data/lore/mentorDialogs.json';

export type MentorId = 'navarro' | 'vazquez';
export type DialogContext = keyof typeof dialogsData.contextos;
export type SpecialtyKey = keyof typeof dialogsData.especialidades;
export interface MentorLine { quien: MentorId; texto: string }

export const MENTOR_NAMES: Record<MentorId, string> = { navarro: 'Dra. Navarro', vazquez: 'Dr. Vázquez' };
export const MENTOR_ICONS: Record<MentorId, string> = { navarro: '', vazquez: '' };

/** Maps a case specialty code to a dialog specialty key, if one exists. */
function toSpecialtyKey(specialty?: string): SpecialtyKey | null {
  if (!specialty) return null;
  const s = specialty.toLowerCase();
  if (s in dialogsData.especialidades) return s as SpecialtyKey;
  // Map compound specialty codes to the closest dialog key
  if (s === 'gyn' || s === 'go') return 'obs';
  return null;
}

/** Picks a line for the context; `avoid` keeps the same line from repeating back to back.
 *  When `specialty` is provided and specialty-specific dialogs exist, those are preferred. */
export function pickDialog(context: DialogContext, rng: () => number = Math.random, avoid?: string, specialty?: string): MentorLine {
  const specKey = toSpecialtyKey(specialty);
  let lines: MentorLine[] | undefined;

  // Try specialty-specific pool first
  if (specKey) {
    const specDialogs = dialogsData.especialidades[specKey] as Record<string, MentorLine[]> | undefined;
    if (specDialogs) {
      lines = specDialogs[context] as MentorLine[] | undefined;
    }
  }

  // Fall back to generic pool
  if (!lines || lines.length === 0) {
    lines = dialogsData.contextos[context] as MentorLine[];
  }

  const pool = lines.length > 1 && avoid ? lines.filter(l => l.texto !== avoid) : lines;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

/** Whole days since the last session; the greeting changes after 3 days away. */
export function greetingContext(lastPlayedDate: string | null, today: string): DialogContext {
  if (!lastPlayedDate) return 'bienvenida';
  const gap = Math.round((Date.parse(today) - Date.parse(lastPlayedDate)) / 86_400_000);
  return Number.isFinite(gap) && gap >= 3 ? 'regreso' : 'bienvenida';
}

/** Deterministic 0..1 value from a string, so a case keeps the same line across re-renders. */
export function seededRng(seed: string): () => number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return () => (h % 1000) / 1000;
}

/** Mentors who sign per-card comments ("Castillo: …"). The cases use more
 *  voices than the two in the dialog pools; unknown or unsigned → null. */
export type CommentSigner = 'navarro' | 'vazquez' | 'castillo' | 'mendoza' | 'lopez';
export type MentorExpression = 'neutral' | 'happy' | 'angry' | 'shocked';

const SPRITE_SIGNERS = new Set<CommentSigner>(['navarro', 'vazquez', 'castillo', 'mendoza', 'lopez']);

/** Returns the kawaii mentor sprite URL for a signer + expression, or null if none exists. */
export function mentorSpriteUrl(signer: CommentSigner | null | undefined, expression: MentorExpression = 'neutral'): string | null {
  if (!signer || !SPRITE_SIGNERS.has(signer)) return null;
  return `${import.meta.env.BASE_URL}sprites/mentors/${signer}_${expression}.webp`;
}

/** Returns the kawaii intern sprite URL (active or tired/relieved). */
export function internSpriteUrl(state: 'active' | 'tired' = 'active'): string {
  return `${import.meta.env.BASE_URL}sprites/intern_${state}.webp`;
}

const EXPRESSIONS: MentorExpression[] = ['neutral', 'happy', 'angry', 'shocked'];
let spritesPreloaded = false;

/** Warms the browser cache with every mentor and intern sprite (~110 KB in total), so the
 *  first switch to a new expression mid-swipe does not flash an empty circle. */
export function preloadMentorSprites(): void {
  if (spritesPreloaded || typeof Image === 'undefined') return;
  spritesPreloaded = true;
  for (const signer of SPRITE_SIGNERS) {
    for (const expression of EXPRESSIONS) {
      const img = new Image();
      img.decoding = 'async';
      img.src = mentorSpriteUrl(signer, expression)!;
    }
  }
  for (const state of ['active', 'tired'] as const) {
    const img = new Image();
    img.decoding = 'async';
    img.src = internSpriteUrl(state);
  }
}

const SIGNERS: Record<string, CommentSigner> = {
  navarro: 'navarro', vazquez: 'vazquez', castillo: 'castillo', mendoza: 'mendoza', lopez: 'lopez',
};

/** Splits a per-card comment into its signer and the text without the "Name:" prefix. */
export function splitSignature(comment: string): { signer: CommentSigner | null; text: string } {
  const m = /^\s*(?:Dra?\.\s*)?([A-Za-zÁÉÍÓÚáéíóúÑñ]+)\s*:\s*/.exec(comment);
  if (!m) return { signer: null, text: comment.trim() };
  const key = m[1].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const signer = SIGNERS[key];
  return signer ? { signer, text: comment.slice(m[0].length).trim() } : { signer: null, text: comment.trim() };
}

/** How long a mistake note stays up: long enough to read the card, the right
 *  call and the comment (~60 ms per character), within 5–12 s. */
export function readingTimeMs(chars: number, minMs = 5000): number {
  return Math.min(12_000, Math.max(minMs, 1500 + chars * 60));
}
