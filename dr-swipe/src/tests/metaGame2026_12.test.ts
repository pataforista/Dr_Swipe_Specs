import { describe, it, expect, beforeEach } from 'vitest';
import { useCodexStore, DAILY_GOAL_CORRECT, DAILY_GOAL_REWARD, currentDailyGoal } from '../store/useCodexStore';
import { CARD_THEMES, DEFAULT_CARD_THEME, cardTheme } from '../utils/cosmetics';
import { buildProgressFile, parseProgressFile } from '../utils/progressFile';
import { specialtyBreakdown, specialtyFromCaseId } from '../utils/sessionEngine';
import type { CaseResult } from '../types/game';

const baseStats = { xp: 0, coins: 0, correct_swipes: 0, mistakes: 0, cases_solved: 0, best_score: 0, total_sessions: 0 };

describe('fundas de carta (E3)', () => {
  beforeEach(() => useCodexStore.setState({
    stats: { ...baseStats, coins: 1000 },
    ownedCardThemes: [DEFAULT_CARD_THEME],
    activeCardTheme: DEFAULT_CARD_THEME,
  }));

  it('compra una funda, cobra su precio y la deja en uso', () => {
    const menta = CARD_THEMES.find(t => t.id === 'menta')!;
    expect(useCodexStore.getState().buyCardTheme('menta')).toBe(true);
    const s = useCodexStore.getState();
    expect(s.stats.coins).toBe(1000 - menta.price);
    expect(s.ownedCardThemes).toContain('menta');
    expect(s.activeCardTheme).toBe('menta');
  });

  it('no cobra dos veces ni vende lo que no alcanza', () => {
    useCodexStore.getState().buyCardTheme('menta');
    const coins = useCodexStore.getState().stats.coins;
    expect(useCodexStore.getState().buyCardTheme('menta')).toBe(false);
    expect(useCodexStore.getState().buyCardTheme('oro')).toBe(false);
    expect(useCodexStore.getState().stats.coins).toBe(coins);
  });

  it('solo deja usar fundas compradas', () => {
    useCodexStore.getState().setCardTheme('oro');
    expect(useCodexStore.getState().activeCardTheme).toBe(DEFAULT_CARD_THEME);
  });

  it('cae en la clásica con un id desconocido', () => {
    expect(cardTheme('no-existe').id).toBe(DEFAULT_CARD_THEME);
  });

  it('tiene precios crecientes y la clásica gratis', () => {
    expect(CARD_THEMES[0].price).toBe(0);
    for (let i = 1; i < CARD_THEMES.length; i++) expect(CARD_THEMES[i].price).toBeGreaterThan(CARD_THEMES[i - 1].price);
  });
});

describe('meta diaria (E2)', () => {
  beforeEach(() => useCodexStore.setState({ stats: { ...baseStats }, dailyGoal: undefined }));

  it('cuenta aciertos del día y paga una sola vez', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < DAILY_GOAL_CORRECT - 1; i++) useCodexStore.getState().updateSwipeResult(true);
    useCodexStore.getState().updateSwipeResult(false);
    expect(useCodexStore.getState().claimDailyGoal(today)).toBe(0);
    useCodexStore.getState().updateSwipeResult(true);
    expect(useCodexStore.getState().claimDailyGoal(today)).toBe(DAILY_GOAL_REWARD);
    expect(useCodexStore.getState().claimDailyGoal(today)).toBe(0);
    expect(useCodexStore.getState().stats.coins).toBe(DAILY_GOAL_REWARD);
  });

  it('empieza de cero al día siguiente', () => {
    const goal = currentDailyGoal({ date: '2026-12-14', correct: 40, claimed: true }, '2026-12-15');
    expect(goal).toEqual({ date: '2026-12-15', correct: 0, claimed: false });
  });
});

describe('respaldo del progreso (F1)', () => {
  const stored = JSON.stringify({ state: { stats: { ...baseStats, xp: 5000, coins: 120 } }, version: 2 });

  it('ida y vuelta conserva el store tal cual', () => {
    const file = buildProgressFile(stored, new Date('2026-12-15T10:00:00Z'))!;
    const parsed = parseProgressFile(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(JSON.parse(parsed.codex)).toEqual(JSON.parse(stored));
  });

  it('rechaza archivos ajenos, incompletos o de una versión más nueva', () => {
    expect(parseProgressFile('no es json').ok).toBe(false);
    expect(parseProgressFile(JSON.stringify({ app: 'otra', format: 1 })).ok).toBe(false);
    expect(parseProgressFile(JSON.stringify({ app: 'dr-swipe', format: 1, codex: { state: {} } })).ok).toBe(false);
    expect(parseProgressFile(JSON.stringify({ app: 'dr-swipe', format: 99, codex: JSON.parse(stored) })).ok).toBe(false);
  });

  it('no exporta nada si aún no hay progreso', () => {
    expect(buildProgressFile(null)).toBeNull();
  });
});

describe('simulacro ENARM por especialidad (E5)', () => {
  const result = (caseId: string, outcome: CaseResult['outcome'], cardsSeen: number, mistakes: number): CaseResult => ({
    caseId, specialty: specialtyFromCaseId(caseId), outcome, mistakes, lethalErrors: 0, timeSpentMs: 0, cardsSeen, xpEarned: 0, coinsEarned: 0, pearlId: null,
  });

  it('califica cada especialidad y pone primero la más floja', () => {
    const rows = specialtyBreakdown({
      startedAt: 1, maxCombo: 0, caseResults: [
        result('PROC_PED_A_001_001', 'perfect', 10, 0),
        result('PROC_OBS_B_001_001', 'correct_with_errors', 10, 4),
        result('PROC_PED_C_001_001', 'failed', 10, 5),
      ],
    });
    expect(rows.map(r => r.specialty)).toEqual(['obs', 'ped']);
    const ped = rows.find(r => r.specialty === 'ped')!;
    expect(ped.cases).toBe(2);
    expect(ped.failed).toBe(1);
    expect(ped.precision).toBeCloseTo(0.75);
  });

  it('ya no cuenta ORL, Oftalmología ni Dermatología como Medicina Interna', () => {
    expect(specialtyFromCaseId('PROC_ORL_EPISTAXIS_001_005')).toBe('orl');
    expect(specialtyFromCaseId('PROC_OPH_GLAUCOMA_001_003')).toBe('oph');
    expect(specialtyFromCaseId('PROC_DERM_X_001_001')).toBe('derm');
    expect(specialtyFromCaseId('PROC_CARD_X_001_001')).toBe('im');
  });
});
