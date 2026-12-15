import type { Card } from '../types/game';

export interface GameContextForScoring {
  combo: number;
  multiplier: number;
  difficulty: string;
  lastCardPresentedAt: number;
}

export interface ScoreBreakdown {
  basePoints: number;
  comboMultiplier: number;
  difficultyMultiplier: number;
  speedBonus: number; // Represents critical action bonus (keeps interface compatibility)
  finalPoints: number;
  coinsEarned: number;
  bonusType: 'critical' | 'combo' | 'none';
}

/**
 * Coin thresholds for combo milestones.
 * The combo resets every case and the longest case has 17 cards, so 16 and 20
 * were (almost) never reachable: every milestone here fits in a single case.
 */
export const COMBO_MILESTONES = [3, 5, 8, 12] as const;
export const COMBO_MILESTONE_COINS = { 3: 4, 5: 8, 8: 15, 12: 25 } as const;

/**
 * Bonus coins for a perfect round (zero mistakes across all cards).
 *
 * It used to be 10 coins per card (x2 hard, x3 extreme): ~280 per case, about
 * 85% of a shift's income. A perfect shift paid for 30+ hints, so the hint (25)
 * and the rewind (40) stopped being decisions after the first shift
 * (DEFICIENCIAS A3). At 3 per card a perfect shift earns ~250-300 coins and a
 * messy one ~60-80: a hint costs a real share of a shift again.
 */
export const PERFECT_BONUS_PER_CARD = 3;
export function calculatePerfectRoundBonus(totalCards: number, difficulty: string): number {
  const base = totalCards * PERFECT_BONUS_PER_CARD;
  const mult = difficulty === 'extreme' ? 3 : difficulty === 'hard' ? 2 : 1;
  return base * mult;
}

/**
 * Calculate daily streak multiplier (caps at x2.0 after 7 consecutive days).
 */
export function getDailyStreakMultiplier(streak: number): number {
  return Math.min(2.0, 1 + streak * 0.1);
}

/**
 * Calculate card score with full breakdown.
 * Centralized scoring logic for consistent calculations across the game.
 */
export function calculateCardScore(
  card: Card,
  context: GameContextForScoring,
  isCorrect: boolean,
  _timeTaken?: number
): ScoreBreakdown {
  void _timeTaken; // Used by GameMachine but unused in scoring engine logic
  // Base points
  let basePoints = card.scoring.points;
  if (!isCorrect) {
    // Lethal risks have heavy penalties. Both lethal_risk and lethal_if_discarded
    // are surfaced to the player as "¡Letal!", so they must carry the same weight.
    if (card.safety_flags?.lethal_risk || card.safety_flags?.lethal_if_discarded) {
      basePoints = -1000;
    } else {
      basePoints = -Math.floor(card.scoring.points / 2);
    }
  }

  // Add bonus for decision critical cards
  if (isCorrect && card.safety_flags?.decision_critical) {
    basePoints += 50;
  }

  if (!isCorrect) {
    return {
      basePoints,
      comboMultiplier: 1,
      difficultyMultiplier: 1,
      speedBonus: 1,
      finalPoints: basePoints,
      coinsEarned: 0,
      bonusType: 'none'
    };
  }

  // Combo multiplier
  const nextCombo = context.combo + 1;
  const comboMultiplier = 1 + Math.floor(nextCombo / 5) * 0.5;

  // Difficulty multiplier
  const difficultyMultiplier =
    context.difficulty === 'extreme' ? 2 : context.difficulty === 'hard' ? 1.5 : 1;

  // Critical Action Success Bonus (x1.2) instead of speed-based bonus
  let speedBonus = 1;
  let bonusType: 'critical' | 'combo' | 'none' = 'none';

  const isCriticalAction = !!(card.safety_flags?.lethal_risk || card.safety_flags?.lethal_if_discarded || card.safety_flags?.decision_critical);

  if (isCorrect && isCriticalAction) {
    speedBonus = 1.2;
    bonusType = 'critical';
  }

  // If we have a combo multiplier, surface it as the bonus
  if (comboMultiplier > 1 && bonusType === 'none') {
    bonusType = 'combo';
  }

  const finalPoints = Math.floor(
    basePoints * comboMultiplier * difficultyMultiplier * speedBonus
  );

  // Coin calculation: 1 base + bonus for speed/combo milestones
  let coinsEarned = 1;
  if (speedBonus > 1) coinsEarned += 2; // Critical action bonus coins
  if (comboMultiplier > 1) coinsEarned += Math.floor(comboMultiplier); // Combo coins
  // Milestone bonus coins
  const milestone = COMBO_MILESTONES.find(m => m === nextCombo);
  if (milestone) coinsEarned += COMBO_MILESTONE_COINS[milestone];

  return {
    basePoints,
    comboMultiplier,
    difficultyMultiplier,
    speedBonus,
    finalPoints,
    coinsEarned,
    bonusType
  };
}

/**
 * Triage clock for a case. Seconds per card scale with difficulty so the
 * clock is an actual pressure: the old 18 s/card (capped at 180 s) meant the
 * last-10-seconds alarm almost never fired.
 */
export const SECONDS_PER_CARD = { standard: 10, hard: 9, extreme: 8 } as const;
export function computeTimeLimit(cardCount: number, difficulty: string = 'standard'): number {
  const perCard = SECONDS_PER_CARD[difficulty as keyof typeof SECONDS_PER_CARD] ?? SECONDS_PER_CARD.standard;
  return Math.max(45, Math.min(180, cardCount * perCard));
}

/** Vitality cost of a wrong swipe: a lethal miss must hurt more than a trivial one. */
export const VITALITY_HIT = { normal: 15, lethal: 40 } as const;

/** Free undo charges per case: the study mode stays forgiving, the shift does not. */
export function undoChargesFor(isSandiaMode: boolean): number {
  return isSandiaMode ? 5 : 1;
}

export function isLethalCard(card: Pick<Card, 'safety_flags'>): boolean {
  return !!(card.safety_flags?.lethal_risk || card.safety_flags?.lethal_if_discarded);
}

/**
 * Compute adaptive difficulty based on consecutive correct answers (winning streak).
 * - Streak >= 10: timeMultiplier 0.8 (20% less time), pointsMultiplier 1.5
 * - Streak >= 5:  timeMultiplier 0.9 (10% less time), pointsMultiplier 1.2
 * - Streak < 5:   no adjustment (both multipliers = 1.0)
 */
export function computeAdaptiveDifficulty(consecutiveCorrect: number): {
  timeMultiplier: number;
  pointsMultiplier: number;
} {
  if (consecutiveCorrect >= 10) {
    return { timeMultiplier: 0.8, pointsMultiplier: 1.5 };
  }
  if (consecutiveCorrect >= 5) {
    return { timeMultiplier: 0.9, pointsMultiplier: 1.2 };
  }
  return { timeMultiplier: 1.0, pointsMultiplier: 1.0 };
}
