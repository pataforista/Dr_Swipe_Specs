import { describe, it, expect, vi } from 'vitest';
import { createActor } from 'xstate';
import { gameMachine } from '../machines/gameMachine';
import { rewardPayoutKey } from '../utils/rewardsEngine';
import { RANK_THRESHOLDS, XP_PER_SHIFT_ESTIMATE, rankFor, nextRank, rankProgress, rankUp } from '../utils/rankEngine';
import type { Card } from '../types/game';

const card = (i: number, expected: 'keep' | 'discard'): Card => ({
  card_id: `c${i}`,
  ui_icon: 'x',
  card_text: `Carta ${i}`,
  category: 'lab',
  expected_action: expected,
  scoring: { points: 100, vazquez_comment: 'ok' },
});
const deck = [card(1, 'keep'), card(2, 'discard'), card(3, 'keep')];

describe('reward payout key (DEFICIENCIAS A1)', () => {
  it('stays the same while only the case on screen changes', () => {
    const session = { startedAt: 1000, caseResults: [{}] };
    // "Cobrar y continuar" swaps the case on screen but the machine is still in
    // `reward` with the same results: the key must not change.
    expect(rewardPayoutKey(session)).toBe(rewardPayoutKey({ ...session }));
  });

  it('changes once per finished case and per shift', () => {
    expect(rewardPayoutKey({ startedAt: 1000, caseResults: [{}] }))
      .not.toBe(rewardPayoutKey({ startedAt: 1000, caseResults: [{}, {}] }));
    expect(rewardPayoutKey({ startedAt: 1000, caseResults: [{}] }))
      .not.toBe(rewardPayoutKey({ startedAt: 2000, caseResults: [{}] }));
  });

  it('gives one distinct key to each case of a 3-case shift', () => {
    vi.useFakeTimers();
    try {
      const actor = createActor(gameMachine).start();
      const keys: string[] = [];
      actor.subscribe(s => {
        const k = rewardPayoutKey(s.context.session);
        if (s.matches('reward') && keys[keys.length - 1] !== k) keys.push(k);
      });
      actor.send({ type: 'START_GUARD', deck, difficulty: 'standard', case_id: 'PROC_0' });
      for (let c = 0; c < 3; c++) {
        for (const k of deck) actor.send({ type: 'SWIPE', direction: k.expected_action === 'keep' ? 'right' : 'left' });
        vi.advanceTimersByTime(1500); // critical_alert -> boss_fight
        actor.send({ type: 'ANSWER_CORRECT' });
        expect(actor.getSnapshot().matches('reward')).toBe(true);
        if (c < 2) actor.send({ type: 'CONTINUE_SHIFT', deck, case_id: `PROC_${c + 1}` });
      }
      expect(keys).toHaveLength(3);
      expect(new Set(keys).size).toBe(3);
      expect(actor.getSnapshot().context.session.caseResults.map(r => r.caseId)).toEqual(['PROC_0', 'PROC_1', 'PROC_2']);
      actor.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rank ladder (DEFICIENCIAS A2)', () => {
  it('keeps the top rank about 150 shifts away', () => {
    const top = RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1];
    const shifts = top.min / XP_PER_SHIFT_ESTIMATE;
    expect(shifts).toBeGreaterThanOrEqual(120);
    expect(shifts).toBeLessThanOrEqual(180);
  });

  it('makes every step dearer than the last', () => {
    for (let i = 2; i < RANK_THRESHOLDS.length; i++) {
      const step = RANK_THRESHOLDS[i].min - RANK_THRESHOLDS[i - 1].min;
      const prev = RANK_THRESHOLDS[i - 1].min - RANK_THRESHOLDS[i - 2].min;
      expect(step).toBeGreaterThan(prev);
    }
  });

  it('does not hand out the top rank for one perfect shift', () => {
    expect(rankFor(30_000).label).not.toBe('DIRECTOR MÉDICO');
    expect(rankFor(0).label).toBe('ESTUDIANTE MÉDICO');
    expect(nextRank(RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1].min)).toBeNull();
  });

  it('measures progress from the current rank floor', () => {
    const [, interno, residente] = RANK_THRESHOLDS;
    expect(rankProgress(interno.min)).toBe(0);
    expect(rankProgress(Math.round((interno.min + residente.min) / 2))).toBe(50);
  });

  it('reports a promotion only when a threshold is crossed', () => {
    expect(rankUp(0, 100)).toBeNull();
    expect(rankUp(11_000, 13_000)?.label).toBe('INTERNO DE GUARDIA');
  });
});

describe('abandoning a case from the pause menu', () => {
  it('records a failure once cards were decided, so the case comes back for review', () => {
    const actor = createActor(gameMachine).start();
    actor.send({ type: 'START_GUARD', deck, difficulty: 'standard', case_id: 'PROC_X' });
    actor.send({ type: 'SWIPE', direction: 'right' });
    actor.send({ type: 'RESTART' });
    const s = actor.getSnapshot();
    expect(s.matches('idle')).toBe(true);
    expect(s.context.session.caseResults).toHaveLength(1);
    expect(s.context.session.caseResults[0].outcome).toBe('failed');
    actor.stop();
  });

  it('records nothing when the case was left before the first card', () => {
    const actor = createActor(gameMachine).start();
    actor.send({ type: 'START_GUARD', deck, difficulty: 'standard', case_id: 'PROC_X' });
    actor.send({ type: 'RESTART' });
    expect(actor.getSnapshot().context.session.caseResults).toHaveLength(0);
    actor.stop();
  });
});
