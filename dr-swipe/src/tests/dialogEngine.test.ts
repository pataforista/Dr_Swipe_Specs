import { describe, it, expect } from 'vitest';
import dialogs from '../data/lore/mentorDialogs.json';
import {
  internSpriteUrl,
  mentorSpriteUrl,
  pickDialog,
  readingTimeMs,
  splitSignature,
  type CommentSigner,
  type MentorExpression,
} from '../utils/dialogEngine';

describe('splitSignature', () => {
  it('separates a known signer and strips the prefix', () => {
    expect(splitSignature('Castillo: El riesgo persiste.')).toEqual({ signer: 'castillo', text: 'El riesgo persiste.' });
    expect(splitSignature('Dra. Navarro: Bien.')).toEqual({ signer: 'navarro', text: 'Bien.' });
    expect(splitSignature('López: Ojo.')).toEqual({ signer: 'lopez', text: 'Ojo.' });
  });
  it('leaves unsigned or unknown-prefix comments intact', () => {
    expect(splitSignature('No te detengas, R1.')).toEqual({ signer: null, text: 'No te detengas, R1.' });
    expect(splitSignature('Nota: dato clave.')).toEqual({ signer: null, text: 'Nota: dato clave.' });
  });
});

describe('readingTimeMs', () => {
  it('stays within 5–12 s and grows with length', () => {
    expect(readingTimeMs(10)).toBe(5000);
    expect(readingTimeMs(150)).toBe(10_500);
    expect(readingTimeMs(1000)).toBe(12_000);
    expect(readingTimeMs(10, 6000)).toBe(6000);
  });
});

describe('mentor dialog pools', () => {
  it('has short lines for celebrated correct swipes', () => {
    for (const ctx of ['racha', 'acierto_critico'] as const) {
      const pool = dialogs.contextos[ctx];
      expect(pool.length).toBeGreaterThan(1);
      for (const l of pool) expect(l.texto.length).toBeLessThanOrEqual(70);
      expect(pickDialog(ctx).texto).toBeTruthy();
    }
  });
  it('speaks to the player as usted, without the masculine vocative "doctor"', () => {
    const all = JSON.stringify(dialogs);
    expect(all).not.toMatch(/\bdoctor\b/);
    expect(all).not.toMatch(/Échale|interno favorito|verlo de vuelta/);
  });
});

describe('sprite and brand asset completeness', () => {
  const publicAssets = import.meta.glob('../../public/**/*.{webp,png,svg}');
  const hasPublicFile = (rel: string) => `../../public/${rel.replace(/^\//, '')}` in publicAssets;
  const signers: CommentSigner[] = ['navarro', 'vazquez', 'castillo', 'mendoza', 'lopez'];
  const expressions: MentorExpression[] = ['neutral', 'happy', 'angry', 'shocked'];

  it('resolves existing WebP files for all 5 mentor signers and 4 expressions', () => {
    for (const signer of signers) {
      for (const expr of expressions) {
        const url = mentorSpriteUrl(signer, expr);
        expect(url).toBeTruthy();
        expect(hasPublicFile(url!), `missing ${url}`).toBe(true);
      }
    }
  });

  it('resolves existing WebP/SVG/PNG files for interns, emblem, favicon, and PWA icons', () => {
    for (const state of ['active', 'tired'] as const) {
      const url = internSpriteUrl(state);
      expect(hasPublicFile(url), `missing ${url}`).toBe(true);
    }
    for (const rel of ['sprites/emblem.webp', 'favicon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'og-image.png']) {
      expect(hasPublicFile(rel), `missing ${rel}`).toBe(true);
    }
    expect(hasPublicFile('icons.svg')).toBe(false);
  });
});
