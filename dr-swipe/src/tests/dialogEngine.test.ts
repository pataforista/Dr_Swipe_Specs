import { describe, it, expect } from 'vitest';
import dialogs from '../data/lore/mentorDialogs.json';
import { pickDialog, readingTimeMs, splitSignature } from '../utils/dialogEngine';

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
