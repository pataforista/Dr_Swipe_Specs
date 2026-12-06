import { describe, it, expect, vi } from 'vitest';
import { createActor } from 'xstate';
import { gameMachine } from '../machines/gameMachine';
import type { Card } from '../types/game';

describe('gameMachine state flow', () => {
  const mockDeck: Card[] = [
    {
      card_id: "card_1",
      ui_icon: "🩺",
      card_text: "Card 1 content",
      category: "neuro",
      expected_action: "keep",
      scoring: { points: 100, vazquez_comment: "cmt1" }
    },
    {
      card_id: "card_2",
      ui_icon: "🩺",
      card_text: "Card 2 content",
      category: "cardio",
      expected_action: "discard",
      scoring: { points: 100, vazquez_comment: "cmt2" }
    },
    {
      card_id: "card_3",
      ui_icon: "🩺",
      card_text: "Card 3 content",
      category: "neuro",
      expected_action: "keep",
      scoring: { points: 100, vazquez_comment: "cmt3" }
    },
    {
      card_id: "card_4",
      ui_icon: "🩺",
      card_text: "Card 4 content",
      category: "cardio",
      expected_action: "discard",
      scoring: { points: 100, vazquez_comment: "cmt4" }
    },
    {
      card_id: "card_5",
      ui_icon: "🩺",
      card_text: "Card 5 content",
      category: "neuro",
      expected_action: "keep",
      scoring: { points: 100, vazquez_comment: "cmt5" }
    },
    {
      card_id: "card_6",
      ui_icon: "🩺",
      card_text: "Card 6 content",
      category: "cardio",
      expected_action: "discard",
      scoring: { points: 100, vazquez_comment: "cmt6" }
    },
    {
      card_id: "card_7",
      ui_icon: "🩺",
      card_text: "Card 7 content",
      category: "neuro",
      expected_action: "keep",
      scoring: { points: 100, vazquez_comment: "cmt7" }
    },
    {
      card_id: "card_8",
      ui_icon: "🩺",
      card_text: "Card 8 content",
      category: "cardio",
      expected_action: "discard",
      scoring: { points: 100, vazquez_comment: "cmt8" }
    }
  ];

  it('should initialize to idle state', () => {
    const actor = createActor(gameMachine);
    actor.start();
    expect(actor.getSnapshot().value).toBe('idle');
  });

  it('should transition to triage on START_GUARD', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({
      type: 'START_GUARD',
      deck: mockDeck,
      difficulty: 'standard'
    });
    const state = actor.getSnapshot();
    expect(state.value).toBe('triage');
    expect(state.context.deck).toEqual(mockDeck);
    expect(state.context.lives).toBe(5);
  });

  it('should handle correct swipe progression and combo increment', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });
    
    // Swipe right (keep) on keep card -> Correct!
    actor.send({ type: 'SWIPE', direction: 'right' });
    
    const state = actor.getSnapshot();
    expect(state.context.currentCardIndex).toBe(1);
    expect(state.context.combo).toBe(1);
    expect(state.context.score).toBeGreaterThan(0);
  });

  it('should support UNDO_SWIPE to revert card index, vitalities, and errors', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });
    
    actor.send({ type: 'SWIPE', direction: 'right' });
    
    expect(actor.getSnapshot().context.currentCardIndex).toBe(1);
    
    actor.send({ type: 'UNDO_SWIPE' });
    
    const state = actor.getSnapshot();
    expect(state.context.currentCardIndex).toBe(0);
    expect(state.context.undoCharges).toBe(0); // a shift starts with 1 free undo
    expect(state.context.usedUndoThisCase).toBe(true); // no perfect round after an undo
  });

  it('keeps 5 free undos in study (sandia) mode', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard', isSandiaMode: true });
    expect(actor.getSnapshot().context.undoCharges).toBe(5);
  });

  it('makes a lethal miss cost more vitality than a trivial one, with no score floor', () => {
    const lethalDeck: Card[] = [
      { ...mockDeck[0], safety_flags: { lethal_if_discarded: true } },
      ...mockDeck.slice(1),
    ];
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: lethalDeck, difficulty: 'standard' });
    actor.send({ type: 'SWIPE', direction: 'left' }); // discards a lethal keep card
    let ctx = actor.getSnapshot().context;
    expect(ctx.vitality).toBe(60);
    expect(ctx.score).toBeLessThan(0); // the -1000 is no longer swallowed by a 0 floor

    actor.send({ type: 'SWIPE', direction: 'right' }); // trivial miss on a discard card
    ctx = actor.getSnapshot().context;
    expect(ctx.vitality).toBe(45);
  });

  it('should support BUY_UNDO to increase undo charges', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });
    
    const initialCharges = actor.getSnapshot().context.undoCharges;
    actor.send({ type: 'BUY_UNDO' });
    
    expect(actor.getSnapshot().context.undoCharges).toBe(initialCharges + 1);
  });

  it('should transition to fail_protection on lives depleted and allow RESCUE', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });

    // Swipe wrong until vitality reaches 0 (7 wrong swipes)
    for (let s = 0; s < 7; s++) {
      const deck = actor.getSnapshot().context.deck;
      const currentIdx = actor.getSnapshot().context.currentCardIndex;
      const card = deck[currentIdx % deck.length];
      const dir = card?.expected_action === 'keep' ? 'left' : 'right';
      actor.send({ type: 'SWIPE', direction: dir });
    }

    expect(actor.getSnapshot().value).toBe('fail_protection');
    
    // Now rescue
    actor.send({ type: 'RESCUE' });
    const state = actor.getSnapshot();
    expect(state.value).toBe('triage');
    expect(state.context.lives).toBe(4);
  });

  it('should transition to ghosted when lives reach 0, and allow REVIVE_INTERN', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });

    // Deplete first 4 lives by rescuing (r = 0 to 3)
    for (let r = 0; r < 4; r++) {
      for (let s = 0; s < 7; s++) {
        const deck = actor.getSnapshot().context.deck;
        const currentIdx = actor.getSnapshot().context.currentCardIndex;
        const card = deck[currentIdx % deck.length];
        const dir = card?.expected_action === 'keep' ? 'left' : 'right';
        actor.send({ type: 'SWIPE', direction: dir });
      }
      
      const snapshot = actor.getSnapshot();
      if (snapshot.value === 'fail_protection') {
        actor.send({ type: 'RESCUE' });
      }
    }

    // Now we are at lives = 1. Deplete the final life to go to ghosted.
    for (let s = 0; s < 7; s++) {
      const deck = actor.getSnapshot().context.deck;
      const currentIdx = actor.getSnapshot().context.currentCardIndex;
      const card = deck[currentIdx % deck.length];
      const dir = card?.expected_action === 'keep' ? 'left' : 'right';
      actor.send({ type: 'SWIPE', direction: dir });
    }

    let snapshot = actor.getSnapshot();
    if (snapshot.value === 'fail_protection') {
      actor.send({ type: 'RESCUE' }); // lives becomes 0, returns to triage
    }

    // Now we are in triage with lives = 0. Swipe wrong 7 times:
    for (let s = 0; s < 7; s++) {
      const deck = actor.getSnapshot().context.deck;
      const currentIdx = actor.getSnapshot().context.currentCardIndex;
      const card = deck[currentIdx % deck.length];
      const dir = card?.expected_action === 'keep' ? 'left' : 'right';
      actor.send({ type: 'SWIPE', direction: dir });
    }

    snapshot = actor.getSnapshot();
    expect(snapshot.value).toBe('ghosted');

    // Revive intern test
    actor.send({ type: 'REVIVE_INTERN' });
    const revivedState = actor.getSnapshot();
    expect(revivedState.value).toBe('triage');
    expect(revivedState.context.lives).toBe(1);
  });

  it('retries only the boss after a boss failure, keeping the decided cards', () => {
    vi.useFakeTimers();
    try {
      const actor = createActor(gameMachine);
      actor.start();
      actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard' });
      for (const card of mockDeck) {
        actor.send({ type: 'SWIPE', direction: card.expected_action === 'keep' ? 'right' : 'left' });
      }
      vi.advanceTimersByTime(1500); // critical_alert -> boss_fight
      expect(actor.getSnapshot().value).toBe('boss_fight');
      const scoreBefore = actor.getSnapshot().context.score;

      actor.send({ type: 'ANSWER_WRONG', error: 'wrong' });
      expect(actor.getSnapshot().value).toBe('fail_protection');
      actor.send({ type: 'RESCUE' });

      const state = actor.getSnapshot();
      expect(state.value).toBe('boss_fight');
      expect(state.context.lives).toBe(4);
      expect(state.context.currentCardIndex).toBe(mockDeck.length);
      expect(state.context.score).toBe(scoreBefore);
      expect(state.context.combo).toBe(0);
      expect(state.context.wasRescued).toBe(true);

      // The checkpoint flag is spent by the retry.
      actor.send({ type: 'ANSWER_CORRECT' });
      expect(actor.getSnapshot().value).toBe('reward');
      expect(actor.getSnapshot().context.failedInBoss).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets study mode retry the boss for free', () => {
    vi.useFakeTimers();
    try {
      const actor = createActor(gameMachine);
      actor.start();
      actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard', isSandiaMode: true });
      for (const card of mockDeck) {
        actor.send({ type: 'SWIPE', direction: card.expected_action === 'keep' ? 'right' : 'left' });
      }
      vi.advanceTimersByTime(1500);
      const before = actor.getSnapshot().context;
      expect(actor.getSnapshot().value).toBe('boss_fight');

      actor.send({ type: 'ANSWER_WRONG', error: 'wrong' });
      const state = actor.getSnapshot();
      expect(state.value).toBe('boss_fight');
      expect(state.context.lives).toBe(before.lives);
      expect(state.context.combo).toBe(before.combo);
      expect(state.context.bossAttempt).toBe(before.bossAttempt + 1);
      expect(state.context.wasRescued).toBe(true); // still scheduled for review
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces strict rules in ENARM mode: no rescues, no undo, no lifelines, no loot boxes', () => {
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard', isEnarmMode: true });

    let state = actor.getSnapshot();
    expect(state.context.isEnarmMode).toBe(true);
    expect(state.context.lives).toBe(0);
    expect(state.context.undoCharges).toBe(0);

    // Lifeline & buy undo are blocked by machine guards
    actor.send({ type: 'USE_LIFELINE' });
    actor.send({ type: 'BUY_UNDO' });
    state = actor.getSnapshot();
    expect(state.context.lifelineActive).toBe(false);
    expect(state.context.undoCharges).toBe(0);

    // 8 correct swipes in ENARM mode must not trigger a loot box, and combo >= 5 gets adaptive bonus
    for (const card of mockDeck) {
      actor.send({ type: 'SWIPE', direction: card.expected_action === 'keep' ? 'right' : 'left' });
      expect(actor.getSnapshot().context.lootBoxReward).toBeNull();
    }

    // Failing in ENARM mode goes straight to ghosted (0 lives) and blocks REVIVE_INTERN
    const failActor = createActor(gameMachine);
    failActor.start();
    failActor.send({ type: 'START_GUARD', deck: mockDeck, difficulty: 'standard', isEnarmMode: true });
    for (let s = 0; s < 7; s++) {
      const idx = failActor.getSnapshot().context.currentCardIndex;
      const card = mockDeck[idx % mockDeck.length];
      failActor.send({ type: 'SWIPE', direction: card.expected_action === 'keep' ? 'left' : 'right' });
    }
    expect(failActor.getSnapshot().value).toBe('ghosted');
    failActor.send({ type: 'REVIVE_INTERN' });
    expect(failActor.getSnapshot().value).toBe('ghosted');
  });

  it('updates lastVitals for legacy category "Signos Vitales" and PA readings', () => {
    const vitalsDeck: Card[] = [
      {
        card_id: "init_vitals",
        ui_icon: "heartbeat",
        card_text: "Signos Iniciales: PA 70/40 mmHg, FC 125 lpm, Temp 36°C",
        category: "Signos Vitales",
        expected_action: "discard",
        scoring: { points: 50, vazquez_comment: "cmt" }
      },
      ...mockDeck.slice(1),
    ];
    const actor = createActor(gameMachine);
    actor.start();
    actor.send({ type: 'START_GUARD', deck: vitalsDeck, difficulty: 'extreme' });
    actor.send({ type: 'SWIPE', direction: 'left' });

    const { lastVitals } = actor.getSnapshot().context;
    expect(lastVitals).not.toBeNull();
    expect(lastVitals?.ta).toBe('70/40');
    expect(lastVitals?.fc).toBe(125);
    expect(lastVitals?.status).toBe('critical');
  });
});
