import { setup, assign } from 'xstate';
import type { Card, EnarmPearl, LoreItem, SessionState } from '../types/game';
import { cleanMentorComment } from '../utils/formatters';
import { parseVitalsFromText } from '../utils/vitalsParser';
import { calculateCardScore, computeAdaptiveDifficulty, isLethalCard, undoChargesFor, VITALITY_HIT } from '../utils/scoringEngine';
import { buildCaseResult } from '../utils/sessionEngine';
import { computeSuccessOutcome } from '../utils/rewardsEngine';
import rewardData from '../data/lore/rewardItems.json';
import penaltyData from '../data/lore/penaltyItems.json';

const rewardItemsList = rewardData.rewardItems;
const penaltyItemsList = penaltyData.penaltyItems;

import labData from '../data/lore/labEvents.json';
import archiveData from '../data/lore/archiveEvents.json';
import systemicData from '../data/lore/systemicEvents.json';

const labEventsList = labData.labEvents;
const archiveEventsList = archiveData.archiveEvents;
const systemicEventsList = systemicData.systemicEvents;

/** Snapshot persisted by the auto-save; used by RESUME_GUARD to restore a session. */
export interface ResumeSnapshot {
  currentCardIndex: number;
  score: number;
  combo: number;
  multiplier: number;
  caseStreak: number;
  coinsEarnedThisCase: number;
  mistakesThisCase: number;
}

export interface GameContext {
  deck: Card[];
  dossier: Card[];
  discarded: Card[];
  currentCardIndex: number;
  fatalError: string | null;
  score: number;
  combo: number;
  multiplier: number;
  difficulty: string;
  caseStreak: number;
  lastCardPresentedAt: number;
  debriefData: { title: string; text: string; gpc: string; comment: string } | null;
  // Coin & lifeline context
  coinsEarnedThisCase: number;
  mistakesThisCase: number;
  lifelineActive: boolean; // true = hint is currently showing
  vitality: number; // 0-100 (Health/Life)
  consecutiveErrors: number;
  lootBoxReward: { active: boolean; item: LoreItem } | null;
  activePenalty: { active: boolean; item: LoreItem } | null;
  activeEvent: { type: 'lab' | 'archive' | 'systemic'; item: LoreItem } | null;
  session: SessionState;
  lethalErrorsThisCase: number;
  caseStartedAt: number;
  wasRescued: boolean;
  /** The last failure happened in the boss phase: a rescue retries the boss,
   *  not the whole case (the cards were already decided). */
  failedInBoss: boolean;
  /** Bumped on every boss retry; the ShockRoom is keyed on it so it remounts fresh. */
  bossAttempt: number;
  caseId: string;
  pearlId: string | null;
  feedbackHistory: Array<{
    cardId: string;
    cardText: string;
    isCorrect: boolean;
    feedback: string;
    category: string;
    points: number;
    expectedAction: 'keep' | 'discard';
  }>;
  lastVitals: { ta?: string; fc?: number; temp?: number; status: string } | null;
  // Shift (Guardia) context
  isSandiaMode: boolean;
  isEnarmMode: boolean; // Modo simulacro ENARM: sin ayudas (revive, lifelines, undo)
  lives: number; // Number of interns left (max 5)
  // Loot-box shield: mistakes that cost no vitality
  shieldCharges: number;
  // Rewind (Undo) context
  undoCharges: number;
  // Undo reverts a swipe after its verdict is shown, so a case that used it
  // can no longer count as a perfect round.
  usedUndoThisCase: boolean;
  lastAction: {
    vitality: number;
    score: number;
    combo: number;
    multiplier: number;
    dossier: Card[];
    discarded: Card[];
    consecutiveErrors: number;
    feedbackHistory: GameContext['feedbackHistory'];
    coinsEarnedThisCase: number;
    mistakesThisCase: number;
    lethalErrorsThisCase: number;
    shieldCharges: number;
    lastVitals: { ta?: string; fc?: number; temp?: number; status: string } | null;
  } | null;
}

type GameEvent =
  | { type: 'START_GUARD'; deck: Card[]; difficulty: string; pearl?: EnarmPearl; isSandiaMode?: boolean; isEnarmMode?: boolean; case_id?: string }
  | { type: 'RESUME_GUARD'; deck: Card[]; difficulty: string; pearl?: EnarmPearl; snapshot: ResumeSnapshot; isSandiaMode?: boolean; isEnarmMode?: boolean; case_id?: string }
  | { type: 'SWIPE'; direction: 'left' | 'right' }
  | { type: 'UNDO_SWIPE' }
  | { type: 'ANSWER_CORRECT' }
  | { type: 'ANSWER_WRONG'; error: string }
  | { type: 'RESTART' }
  | { type: 'TIME_OUT' }
  | { type: 'CLEAR_OVERLAYS' }
  | { type: 'VIEW_DEBRIEF' }
  | { type: 'USE_LIFELINE' }
  | { type: 'APPLY_REWARD_HEAL'; value: number }
  | { type: 'APPLY_REWARD'; heal: number; shield: number; undo: number; hint: boolean }
  | { type: 'CONTINUE_SHIFT'; deck: Card[]; puzzle?: EnarmPearl; isSandiaMode?: boolean; isEnarmMode?: boolean; case_id?: string } // deck of the NEXT case
  | { type: 'FINISH_SHIFT' } // reward -> victoria_guardia when no cases are left in the queue
  | { type: 'RESCUE' }
  | { type: 'BUY_UNDO' }
  | { type: 'REVIVE_INTERN' };

const EMPTY_SESSION: SessionState = { startedAt: 0, caseResults: [], maxCombo: 0 };

export const gameMachine = setup({
  types: {
    context: {} as GameContext,
    events: {} as GameEvent,
  },
  actions: {
    // Append the finished case to the shift. These must not touch per-case
    // counters: the reward/debrief screens still read them (mistakes, score,
    // rescue flag); CONTINUE_SHIFT / RESTART reset them.
    recordSuccess: assign(({ context }) => ({
      session: {
        ...context.session,
        caseResults: [
          ...context.session.caseResults,
          buildCaseResult(context, computeSuccessOutcome(context.wasRescued, context.mistakesThisCase), Date.now()),
        ],
      },
    })),
    recordFailure: assign(({ context }) => ({
      session: {
        ...context.session,
        caseResults: [...context.session.caseResults, buildCaseResult(context, 'failed', Date.now())],
      },
    })),
    resetGame: assign({
      deck: [],
      dossier: [],
      discarded: [],
      currentCardIndex: 0, // Restart current case cards for learning
      fatalError: null,
      score: 0,
      combo: 0,
      multiplier: 1,
      caseStreak: 0,
      lastCardPresentedAt: 0,
      debriefData: null,
      coinsEarnedThisCase: 0,
      mistakesThisCase: 0,
      lifelineActive: false,
      vitality: 100,
      consecutiveErrors: 0,
      lootBoxReward: null,
      activePenalty: null,
      activeEvent: null,
      // The session is kept: a failure recorded in the same transition
      // (abandoning a lost case) must still reach useSessionCommit. START_GUARD
      // and RESUME_GUARD open a fresh session, so nothing carries over.
      feedbackHistory: [],
      lastVitals: null,
      isSandiaMode: false,
      isEnarmMode: false,
      undoCharges: undoChargesFor(false),
      wasRescued: false,
      failedInBoss: false,
      bossAttempt: 0,
      lethalErrorsThisCase: 0,
      caseStartedAt: Date.now(),
      caseId: '',
      pearlId: null,
      usedUndoThisCase: false,
      lastAction: null,
      shieldCharges: 0
    }),
    retryBoss: assign(({ context }) => ({
      bossAttempt: context.bossAttempt + 1,
      lives: context.lives - 1,
      combo: 0,
      multiplier: 1,
      wasRescued: true,
      failedInBoss: false,
    })),
    clearOverlays: assign({
      lootBoxReward: null,
      activePenalty: null,
      activeEvent: null
    }),
    applyRewardHeal: assign(({ context, event }) => {
      if (event.type !== 'APPLY_REWARD_HEAL') return {};
      // Sandia mode: no heal needed as there is no damage, but we allow it for consistency
      return {
        vitality: Math.min(100, context.vitality + event.value),
        lootBoxReward: null
      };
    }),
    applyReward: assign(({ context, event }) => {
      if (event.type !== 'APPLY_REWARD') return {};
      return {
        vitality: Math.min(100, context.vitality + event.heal),
        shieldCharges: context.shieldCharges + event.shield,
        undoCharges: context.undoCharges + event.undo,
        lifelineActive: context.lifelineActive || event.hint,
        lootBoxReward: null
      };
    }),
    handleCardSwipe: assign(({ context, event }) => {
      if (event.type !== 'SWIPE') return {};
      const card = context.deck[context.currentCardIndex];
      if (!card) return {};

      // Parse and persist vitals if category matches ('vitals' or legacy 'Signos Vitales')
      let nextVitals = context.lastVitals;
      const catLower = (card.category || '').toLowerCase();
      if (catLower === 'vitals' || catLower === 'signos vitales' || catLower === 'signo vital' || catLower === 'vitales') {
        const parsed = parseVitalsFromText(card.card_text);
        if (parsed) nextVitals = parsed;
      }

      // Store current state for Undo
      const lastActionState = {
        vitality: context.vitality,
        score: context.score,
        combo: context.combo,
        multiplier: context.multiplier,
        dossier: [...context.dossier],
        discarded: [...context.discarded],
        consecutiveErrors: context.consecutiveErrors,
        feedbackHistory: [...context.feedbackHistory],
        coinsEarnedThisCase: context.coinsEarnedThisCase,
        mistakesThisCase: context.mistakesThisCase,
        lethalErrorsThisCase: context.lethalErrorsThisCase,
        shieldCharges: context.shieldCharges,
        lastVitals: context.lastVitals
      };

      const isCorrect = (event.direction === 'right' && card.expected_action === 'keep') ||
                        (event.direction === 'left' && card.expected_action === 'discard');

      const timeTaken = Date.now() - context.lastCardPresentedAt;

      // Use centralized scoring engine
      const scoreBreakdown = calculateCardScore(
        card,
        {
          combo: context.combo,
          multiplier: context.multiplier,
          difficulty: context.difficulty,
          lastCardPresentedAt: context.lastCardPresentedAt
        },
        isCorrect,
        timeTaken
      );

      const nextCombo = isCorrect ? context.combo + 1 : 0;
      const adaptive = computeAdaptiveDifficulty(nextCombo);
      const awardedPoints = isCorrect
        ? Math.floor(scoreBreakdown.finalPoints * adaptive.pointsMultiplier)
        : scoreBreakdown.finalPoints;

      // Vitality Logic: +8 on correct; a wrong swipe costs 15, a lethal one 40
      // (it used to cost the same as a trivial miss). SANDIA MODE: no damage.
      const vitalityHit = isLethalCard(card) ? VITALITY_HIT.lethal : VITALITY_HIT.normal;
      const shielded = !isCorrect && context.shieldCharges > 0;
      const vitalityChange = isCorrect ? 8 : (context.isSandiaMode || shielded ? 0 : -vitalityHit);
      const nextVitality = Math.max(0, Math.min(100, context.vitality + vitalityChange));

      // Error Tracking
      // Changed from 3 to 5 consecutive errors to avoid frustration during learning phase
      const nextConsecutiveErrors = isCorrect ? 0 : context.consecutiveErrors + 1;
      let nextPenalty = context.activePenalty;
      let nextUndoCharges = context.undoCharges;
      if (nextConsecutiveErrors >= 5) {
        nextPenalty = {
          active: true,
          item: penaltyItemsList[Math.floor(Math.random() * penaltyItemsList.length)]
        };
        nextUndoCharges = Math.max(0, context.undoCharges - 1);
      }

      // Loot Box logic: Trigger every 8 combo hits (más frecuente para permitir recuperación)
      // Cambio: 10 → 8 para dar más oportunidades de curación y motivar racha positiva
      let nextLootBox = context.lootBoxReward;
      if (!context.isEnarmMode && isCorrect && nextCombo > 0 && nextCombo % 8 === 0) {
        nextLootBox = {
          active: true,
          item: rewardItemsList[Math.floor(Math.random() * rewardItemsList.length)]
        };
      }

      // Dossier tracking (kept cards feed the dossier synergy multiplier & the boss room)
      const nextDossier = [...context.dossier];
      const nextDiscarded = [...context.discarded];
      if (event.direction === 'right') {
        nextDossier.push(card);
      } else {
        nextDiscarded.push(card);
      }

      // Random Probabilistic Events (Lab, Archive, Systemic) - 5% chance if answering correctly
      let nextEvent = context.activeEvent;
      if (!context.isEnarmMode && isCorrect && !nextEvent && Math.random() < 0.05) {
        const eventPool = Math.random();
        if (eventPool < 0.4) {
          nextEvent = { type: 'lab', item: labEventsList[Math.floor(Math.random() * labEventsList.length)] };
        } else if (eventPool < 0.8) {
          nextEvent = { type: 'archive', item: archiveEventsList[Math.floor(Math.random() * archiveEventsList.length)] };
        } else {
          nextEvent = { type: 'systemic', item: systemicEventsList[Math.floor(Math.random() * systemicEventsList.length)] };
        }
      }

      // Calculate feedback for history
      const feedbackText = cleanMentorComment(card.scoring?.vazquez_comment, isCorrect, card);
      const newHistoryItem = {
        cardId: card.card_id,
        cardText: card.card_text,
        isCorrect,
        feedback: feedbackText,
        category: card.category,
        points: awardedPoints,
        expectedAction: card.expected_action
      };

      return {
        combo: nextCombo,
        vitality: nextVitality,
        consecutiveErrors: nextConsecutiveErrors >= 5 ? 0 : nextConsecutiveErrors,
        lootBoxReward: nextLootBox,
        shieldCharges: shielded ? context.shieldCharges - 1 : context.shieldCharges,
        activePenalty: nextPenalty,
        activeEvent: nextEvent,
        multiplier: scoreBreakdown.comboMultiplier,
        // No floor at 0: a lethal miss on the first card must still cost
        // something (XP is clamped at payout instead).
        score: context.score + (context.isSandiaMode ? Math.floor(awardedPoints * 0.5) : awardedPoints),
        dossier: nextDossier,
        discarded: nextDiscarded,
        currentCardIndex: context.currentCardIndex + 1,
        lastCardPresentedAt: Date.now(),
        coinsEarnedThisCase: context.coinsEarnedThisCase + (context.isSandiaMode ? Math.floor(scoreBreakdown.coinsEarned * 0.5) : scoreBreakdown.coinsEarned),
        mistakesThisCase: isCorrect ? context.mistakesThisCase : context.mistakesThisCase + 1,
        // An explicit lethal miss counts on its own; losing the patient adds
        // one more on entering `ghosted` (ADR 013).
        lethalErrorsThisCase: !isCorrect && isLethalCard(card) ? context.lethalErrorsThisCase + 1 : context.lethalErrorsThisCase,
        lifelineActive: false, // Reset lifeline after swipe
        lastVitals: nextVitals,
        feedbackHistory: [...context.feedbackHistory, newHistoryItem],
        lastAction: lastActionState,
        undoCharges: nextUndoCharges,
        session: nextCombo > context.session.maxCombo
          ? { ...context.session, maxCombo: nextCombo }
          : context.session
      };
    })
  }
}).createMachine({
  id: 'drSwipeEngine',
  initial: 'idle',
  context: {
    deck: [],
    dossier: [],
    discarded: [],
    currentCardIndex: 0, // Restart current case cards for learning
    fatalError: null,
    score: 0,
    combo: 0,
    multiplier: 1,
    difficulty: 'standard',
    caseStreak: 0,
    lastCardPresentedAt: 0,
    debriefData: null,
    coinsEarnedThisCase: 0,
    mistakesThisCase: 0,
    lifelineActive: false,
    vitality: 100,
    consecutiveErrors: 0,
    activePenalty: null,
    lootBoxReward: null,
    activeEvent: null,
    session: EMPTY_SESSION,
    feedbackHistory: [],
    lastVitals: null,
    lives: 5,
    shieldCharges: 0,
    isSandiaMode: false,
    isEnarmMode: false,
    undoCharges: undoChargesFor(false),
    wasRescued: false,
    failedInBoss: false,
    bossAttempt: 0,
    lethalErrorsThisCase: 0,
    caseStartedAt: Date.now(),
    caseId: '',
    pearlId: null,
    usedUndoThisCase: false,
    lastAction: null
  },
  states: {
    idle: {
      on: {
        START_GUARD: {
          target: 'triage',
          actions: assign({
            deck: ({ event }) => event.deck,
            dossier: [],
            discarded: [],
            currentCardIndex: 0, // Restart current case cards for learning
            fatalError: null,
            score: 0,
            combo: 0,
            multiplier: 1,
            caseStreak: 0,
            difficulty: ({ event }) => event.difficulty,
            lastCardPresentedAt: Date.now(),
            debriefData: ({ event }) => ({
              title: event.pearl?.title || "Repaso Clínico",
              text: event.pearl?.text || "",
              gpc: event.pearl?.gpc_ref || "GPC en vigor",
              comment: ""
            }),
            coinsEarnedThisCase: 0,
            mistakesThisCase: 0,
            lifelineActive: false,
            vitality: 100,
            consecutiveErrors: 0,
            lootBoxReward: null,
            activePenalty: null,
            activeEvent: null,
            lastVitals: null,
            shieldCharges: 0,
            feedbackHistory: [],
            lives: ({ event }) => event.type === 'START_GUARD' && event.isEnarmMode ? 0 : 5,
            isSandiaMode: ({ event }) => event.type === 'START_GUARD' ? !!event.isSandiaMode : false,
            isEnarmMode: ({ event }) => event.type === 'START_GUARD' ? !!event.isEnarmMode : false,
            undoCharges: ({ event }) => event.type === 'START_GUARD' && event.isEnarmMode ? 0 : undoChargesFor(event.type === 'START_GUARD' && !!event.isSandiaMode),
            wasRescued: false,
            failedInBoss: false,
            bossAttempt: 0,
            lethalErrorsThisCase: 0,
            caseStartedAt: Date.now(),
            caseId: ({ event }) => event.case_id || (event.deck[0] ? event.deck[0].card_id.split('_').slice(0, 2).join('_') : 'unknown'),
            pearlId: ({ event }) => event.pearl?.id || event.pearl?.title || null,
            usedUndoThisCase: false,
            lastAction: null,
            session: () => ({ ...EMPTY_SESSION, startedAt: Date.now() })
          })
        },
        RESUME_GUARD: {
          target: 'triage',
          actions: assign({
            deck: ({ event }) => event.deck,
            dossier: [],
            discarded: [],
            // Restore the persisted per-case progress (vitality/lives are not
            // persisted: a resumed case restarts with full vitality, but keeps
            // its card position, score, combo and coins).
            currentCardIndex: ({ event }) => event.snapshot.currentCardIndex,
            score: ({ event }) => event.snapshot.score,
            combo: ({ event }) => event.snapshot.combo,
            multiplier: ({ event }) => event.snapshot.multiplier,
            caseStreak: ({ event }) => event.snapshot.caseStreak,
            coinsEarnedThisCase: ({ event }) => event.snapshot.coinsEarnedThisCase,
            mistakesThisCase: ({ event }) => event.snapshot.mistakesThisCase,
            fatalError: null,
            difficulty: ({ event }) => event.difficulty,
            lastCardPresentedAt: Date.now(),
            debriefData: ({ event }) => ({
              title: event.pearl?.title || "Repaso Clínico",
              text: event.pearl?.text || "",
              gpc: event.pearl?.gpc_ref || "GPC en vigor",
              comment: ""
            }),
            lifelineActive: false,
            vitality: 100,
            consecutiveErrors: 0,
            lootBoxReward: null,
            activePenalty: null,
            activeEvent: null,
            lastVitals: null,
            shieldCharges: 0,
            feedbackHistory: [],
            lives: ({ event }) => event.type === 'RESUME_GUARD' && event.isEnarmMode ? 0 : 5,
            // A study-mode save resumes in study mode (no damage, no clock).
            isSandiaMode: ({ event }) => event.type === 'RESUME_GUARD' ? !!event.isSandiaMode : false,
            isEnarmMode: ({ event }) => event.type === 'RESUME_GUARD' ? !!event.isEnarmMode : false,
            undoCharges: ({ event }) => event.type === 'RESUME_GUARD' && event.isEnarmMode ? 0 : undoChargesFor(event.type === 'RESUME_GUARD' && !!event.isSandiaMode),
            wasRescued: false,
            failedInBoss: false,
            bossAttempt: 0,
            lethalErrorsThisCase: 0,
            caseStartedAt: Date.now(),
            caseId: ({ event }) => event.case_id || (event.deck[0] ? event.deck[0].card_id.split('_').slice(0, 2).join('_') : 'unknown'),
            pearlId: ({ event }) => event.pearl?.id || event.pearl?.title || null,
            usedUndoThisCase: false,
            lastAction: null,
            session: () => ({ ...EMPTY_SESSION, startedAt: Date.now() })
          })
        }
      }
    },
    triage: {
      always: [
        {
          target: 'fail_protection',
          guard: ({ context }) => context.vitality <= 0,
          actions: assign({
            fatalError: () => "VITALIDAD AGOTADA: El paciente se ha desestabilizado.",
            failedInBoss: false
          })
        },
        {
          target: 'critical_alert',
          guard: ({ context }) => context.currentCardIndex >= context.deck.length && context.deck.length > 0
        }
      ],
      on: {
        SWIPE: {
          target: 'triage',
          actions: ['handleCardSwipe']
        },
        UNDO_SWIPE: {
          target: 'triage',
          guard: ({ context }) => !context.isEnarmMode && context.undoCharges > 0 && context.currentCardIndex > 0 && context.lastAction !== null,
          actions: assign(({ context }) => {
            if (!context.lastAction) return {};
            return {
              currentCardIndex: Math.max(0, context.currentCardIndex - 1),
              vitality: context.lastAction.vitality,
              score: context.lastAction.score,
              combo: context.lastAction.combo,
              multiplier: context.lastAction.multiplier,
              dossier: context.lastAction.dossier,
              discarded: context.lastAction.discarded,
              consecutiveErrors: context.lastAction.consecutiveErrors,
              feedbackHistory: context.lastAction.feedbackHistory,
              coinsEarnedThisCase: context.lastAction.coinsEarnedThisCase,
              mistakesThisCase: context.lastAction.mistakesThisCase,
              lethalErrorsThisCase: context.lastAction.lethalErrorsThisCase,
              shieldCharges: context.lastAction.shieldCharges,
              lastVitals: context.lastAction.lastVitals,
              undoCharges: context.undoCharges - 1,
              usedUndoThisCase: true,
              lastAction: null
            };
          })
        },
        TIME_OUT: {
          target: 'fail_protection',
          actions: assign({
            fatalError: () => "Tiempo agotado. El paciente se desestabilizó.",
            failedInBoss: false
          })
        },
        CLEAR_OVERLAYS: {
          actions: 'clearOverlays'
        },
        APPLY_REWARD_HEAL: {
          actions: 'applyRewardHeal'
        },
        APPLY_REWARD: {
          actions: 'applyReward'
        },
        USE_LIFELINE: {
          guard: ({ context }) => !context.isEnarmMode,
          actions: assign({ lifelineActive: true })
        },
        // "Abandonar" from the pause menu. A case left after deciding cards
        // counts as failed, like abandoning a lost one, so SM-2 brings it back;
        // otherwise quitting was a free way out of a case going badly.
        RESTART: [
          { target: 'idle', guard: ({ context }) => context.currentCardIndex > 0, actions: ['recordFailure', 'resetGame'] },
          { target: 'idle', actions: ['resetGame'] },
        ],
        BUY_UNDO: {
          guard: ({ context }) => !context.isEnarmMode,
          actions: assign({
            undoCharges: ({ context }) => context.undoCharges + 1
          })
        }
      }
    },
    critical_alert: {
      after: {
        1500: { target: 'boss_fight' }
      }
    },
    boss_fight: {
      // The ShockRoom component drives this phase and owns its own timer,
      // emitting ANSWER_CORRECT / ANSWER_WRONG. (The legacy QTE fallback was
      // unreachable dead code and has been removed.)
      on: {
        ANSWER_CORRECT: {
          target: 'reward',
          actions: assign({
            caseStreak: ({ context }) => context.caseStreak + 1,
            score: ({ context }) => context.score + (context.caseStreak * 500) // Streak Bonus
          })
        },
        ANSWER_WRONG: [{
          // Study mode does no damage anywhere else, so the boss doesn't
          // either: no intern, no combo, straight back to the questions. The
          // case still counts as rescued, so spaced repetition brings it back.
          target: 'boss_fight',
          reenter: true,
          guard: ({ context }) => context.isSandiaMode,
          actions: assign({
            bossAttempt: ({ context }) => context.bossAttempt + 1,
            wasRescued: true
          })
        }, {
          target: 'fail_protection',
          actions: assign({
            fatalError: ({ event }) => event.type === 'ANSWER_WRONG' ? event.error : "Error en Shock Room",
            caseStreak: 0,
            failedInBoss: true
          })
        }]
      }
    },
    reward: {
      entry: ['recordSuccess'],
      on: {
        CONTINUE_SHIFT: {
          target: 'triage',
          actions: assign({
            deck: ({ event }) => event.deck,
            currentCardIndex: 0, // Restart current case cards for learning
            debriefData: ({ event }) => ({
              title: event.puzzle?.title || "Siguiente Paciente",
              text: event.puzzle?.text || "",
              gpc: event.puzzle?.gpc_ref || "GPC en vigor",
              comment: ""
            }),
            lastCardPresentedAt: Date.now(),
            feedbackHistory: [],
            mistakesThisCase: 0,
            coinsEarnedThisCase: 0,
            // Reset per-case state for the new patient
            // score resets per patient so XP (granted on reward = score) is not
            // double-counted across the shift (was: 3·S1 + 2·S2 + S3).
            score: 0,
            vitality: 100,
            combo: 0,
            multiplier: 1,
            consecutiveErrors: 0,
            dossier: [],
            discarded: [],
            isEnarmMode: ({ event }) => event.type === 'CONTINUE_SHIFT' ? !!event.isEnarmMode : false,
            undoCharges: ({ context, event }) => (event.type === 'CONTINUE_SHIFT' && event.isEnarmMode) ? 0 : undoChargesFor(context.isSandiaMode),
            usedUndoThisCase: false,
            lastAction: null,
            lootBoxReward: null,
            activePenalty: null,
            activeEvent: null,
            lastVitals: null,
            lifelineActive: false,
            wasRescued: false,
            failedInBoss: false,
            bossAttempt: 0,
            lethalErrorsThisCase: 0,
            caseStartedAt: Date.now(),
            caseId: ({ event }) => event.case_id || (event.deck[0] ? event.deck[0].card_id.split('_').slice(0, 2).join('_') : 'unknown'),
            pearlId: ({ event }) => event.puzzle?.id || event.puzzle?.title || null
          })
        },
        FINISH_SHIFT: { target: 'victoria_guardia' },
        RESTART: { target: 'idle', actions: ['resetGame'] }
      }
    },
    victoria_guardia: {
      // Shift cleared: the summary (PerformanceReview) is shown from here.
      // Cleared via RESTART; a failed shift ends in `debrief` instead (ADR 006).
      on: { RESTART: { target: 'idle', actions: ['resetGame'] } }
    },
    fail_protection: {
      always: [
        {
          target: 'ghosted',
          guard: ({ context }) => context.lives <= 0
        }
      ],
      on: {
        RESCUE: [{
          // Boss checkpoint: the intern is spent and the combo lost, but the
          // decided cards stand. Repeating 13 cards for one wrong answer
          // punished time, not judgement.
          target: 'boss_fight',
          guard: ({ context }) => context.failedInBoss,
          actions: 'retryBoss'
        }, {
          target: 'triage',
          actions: assign({
            lives: ({ context }) => context.lives - 1,
            vitality: 100,
            currentCardIndex: 0, // Restart current case cards for learning
            lastCardPresentedAt: Date.now(),
            caseStreak: 0,
            score: 0,
            // A timeout or a wrong boss answer leaves the combo standing; the
            // restarted case must not inherit its multiplier.
            combo: 0,
            multiplier: 1,
            coinsEarnedThisCase: 0,
            dossier: [],
            discarded: [],
            feedbackHistory: [],
            mistakesThisCase: 0,
            consecutiveErrors: 0,
            lootBoxReward: null,
            activePenalty: null,
            activeEvent: null,
            lastVitals: null,
            lifelineActive: false,
            undoCharges: ({ context }) => undoChargesFor(context.isSandiaMode),
            wasRescued: true,
            usedUndoThisCase: false,
            lastAction: null
          })
        }],
        // Abandoning a failed case counts as a failure so SM-2 brings it back.
        RESTART: { target: 'idle', actions: ['recordFailure', 'resetGame'] }
      }
    },
    ghosted: {
      entry: [
        assign({
          lethalErrorsThisCase: ({ context }) => context.lethalErrorsThisCase + 1
        })
      ],
      on: {
        VIEW_DEBRIEF: { target: 'debrief' },
        RESTART: { target: 'idle', actions: ['recordFailure', 'resetGame'] },
        REVIVE_INTERN: [{
          // lives is 0 here: retryBoss would take it to -1, so set it after.
          target: 'boss_fight',
          guard: ({ context }) => !context.isEnarmMode && context.failedInBoss,
          actions: ['retryBoss', assign({ lives: 1 })]
        }, {
          target: 'triage',
          guard: ({ context }) => !context.isEnarmMode,
          actions: assign({
            lives: 1,
            vitality: 100,
            currentCardIndex: 0, // Restart current case cards for learning
            lastCardPresentedAt: Date.now(),
            caseStreak: 0,
            score: 0,
            // A timeout or a wrong boss answer leaves the combo standing; the
            // restarted case must not inherit its multiplier.
            combo: 0,
            multiplier: 1,
            coinsEarnedThisCase: 0,
            dossier: [],
            discarded: [],
            feedbackHistory: [],
            mistakesThisCase: 0,
            consecutiveErrors: 0,
            lootBoxReward: null,
            activePenalty: null,
            activeEvent: null,
            lastVitals: null,
            lifelineActive: false,
            undoCharges: ({ context }) => undoChargesFor(context.isSandiaMode),
            wasRescued: true,
            usedUndoThisCase: false,
            lastAction: null
          })
        }]
      }
    },
    debrief: {
      entry: ['recordFailure'],
      on: { RESTART: { target: 'idle', actions: ['resetGame'] } }
    }
  }
});
