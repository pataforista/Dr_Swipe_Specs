import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { useMachine } from '@xstate/react';
import { gameMachine } from './machines/gameMachine';
import { SwipeDeck } from './components/SwipeDeck';
import { X, AlertOctagon, AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { ToastQueue, toastHoldMs, type ToastType } from './utils/toastQueue';
import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import type { Card, ClinicalCase } from './types/game';
import { dataLoader } from './utils/dataLoader';
import { useGameAudio } from './hooks/useGameAudio';
import { shuffleBossQuestion } from './utils/formatters';
import { triggerHaptic } from './utils/hapticFeedback';
import { calculatePerfectRoundBonus, getDailyStreakMultiplier, computeTimeLimit, computeAdaptiveDifficulty, isLethalCard, COMBO_MILESTONES } from './utils/scoringEngine';
import { safeStorage } from './utils/safeStorage';
import { LIFELINE_COST, UNDO_COST, DAILY_GOAL_CORRECT, DAILY_GOAL_REWARD, currentDailyGoal } from './store/useCodexStore';
import { pickDialog, seededRng, greetingContext, MENTOR_NAMES, mentorSpriteUrl, preloadMentorSprites, splitSignature, readingTimeMs, type CommentSigner } from './utils/dialogEngine';
import { favorsForCase, REVIVE_FAVOR_COST } from './utils/favorsEngine';
import { computeSuccessOutcome, rewardPayoutKey } from './utils/rewardsEngine';
import { useCodexStore, type SessionProgress } from './store/useCodexStore';
import { useFocusTrap } from './hooks/useFocusTrap';
import { useSessionCommit } from './hooks/useSessionCommit';
import { computeSessionMetrics, specialtyFromCaseId, specialtyBreakdown } from './utils/sessionEngine';
import { PerformanceReview } from './components/overlays/PerformanceReview';
import { monitoringEnabled } from './utils/monitoring';
import { rankFor, rankUp } from './utils/rankEngine';
import { exportProgress, importProgress } from './utils/progressFile';
import { SPECIALTY_LABELS } from './utils/codexStats';

// None of these are needed for the first paint (idle screen / first card),
// so they ship as separate chunks instead of bloating the initial bundle.
const TutorialOverlay = lazy(() => import('./components/TutorialOverlay').then(m => ({ default: m.TutorialOverlay })));
const CodexScreen = lazy(() => import('./components/CodexScreen').then(m => ({ default: m.CodexScreen })));
const StatsDashboard = lazy(() => import('./components/StatsDashboard').then(m => ({ default: m.StatsDashboard })));
const RetrospectiveView = lazy(() => import('./components/RetrospectiveView').then(m => ({ default: m.RetrospectiveView })));
const ShockRoom = lazy(() => import('./components/ShockRoom').then(m => ({ default: m.ShockRoom })));

import { RewardToast } from './components/overlays/RewardToast';
import { FailProtectionOverlay } from './components/overlays/FailProtectionOverlay';
import { TelemetryHUD } from './components/TelemetryHUD';
import { resolveRewardEffect } from './utils/rewardEffects';
import { shuffleDeck, applyDeckOrder } from './utils/deckOrder';
import { AvatarFeedback } from './components/AvatarFeedback';
import { ReloadPrompt } from './components/overlays/ReloadPrompt';
import { LootScreen } from './components/overlays/LootScreen';
import { DoodleToggle } from './components/ui/DoodleToggle';
import { useImpactFeedback, HIT_STOP_MS } from './hooks/useImpactFeedback';
const DISCLAIMER = 'Herramienta educativa para preparar el ENARM. No sustituye el juicio clínico ni la consulta de las guías vigentes.';
/** Minimum swipes between two mentor praises for critical cards (combo milestones always speak). */
const PRAISE_GAP = 4;

/** Partial Fisher-Yates: up to `n` distinct random items from `items`. */
function pickRandom<T>(items: T[], n: number): T[] {
  const pool = [...items];
  const count = Math.min(n, pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function App() {
  const [state, send, actorRef] = useMachine(gameMachine);
  const { playFeedback, playGacha, playCodeRed, playUndo, playLifeline, playVictory, playDefeat, startTriageAlarm, stopTriageAlarm } = useGameAudio();
  const { rootRef, vignetteRef, playImpact } = useImpactFeedback();
  const [currentCase, setCurrentCase] = useState<ClinicalCase | null>(null);
  const { addXp, addCoins, registerCaseSolved, unlockPearl, updateSwipeResult, incrementSessions, spendCoins, updateDailyStreak, earnFavors, spendFavors, favors, recordRevive, noteCombo, unlockEarnedAchievements, unlockedPearls, achievements, saveSessionProgress, clearSessionProgress, sessionProgress, stats, dailyStreak, lastPlayedDate, settings = { soundEnabled: true, hapticsEnabled: true, darkMode: false }, updateSettings, commitSession, caseProgress, activeCardTheme, dailyGoal, claimDailyGoal } = useCodexStore();
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [showSettings, setShowSettings] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const timeLimitRef = useRef<number>(60);
  const pendingDeckRef = useRef<Card[]>([]);
  // Guards the reward effect: a case must only be paid out once. "Cobrar y
  // continuar" calls setCurrentCase(nextCase) while the machine is still in
  // `reward`, which re-fires the effect. The guard used to compare case ids, so
  // the new id slipped through and the previous score was paid again under the
  // next case's name (3 cases registered as 5 solved, DEFICIENCIAS A1). Each
  // entry to `reward` appends exactly one case result, so the shift start plus
  // the result count identifies a payout whatever case is on screen.
  const rewardedKeyRef = useRef<string | null>(null);
  // Holds the saved snapshot between resumeSession() and the intro button.
  const pendingResumeRef = useRef<SessionProgress | null>(null);
  const mentorTimerRef = useRef<number | null>(null);
  // Swipes since the mentor last praised; critical-card praise waits for a gap
  // so it keeps its weight (a quarter of all cards are critical).
  const swipesSincePraiseRef = useRef(PRAISE_GAP);
  const [showTutorial, setShowTutorial] = useState(() => !safeStorage.getItem('dr_swipe_tutorial_seen'));
  const [showStats, setShowStats] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isStudyModeActive, setIsStudyModeActive] = useState(false);
  const [isEnarmModeActive, setIsEnarmModeActive] = useState(false);
  const [isLoadingCase, setIsLoadingCase] = useState(false);
  const [showRetro, setShowRetro] = useState(false);
  const [caseQueue, setCaseQueue] = useState<ClinicalCase[]>([]);
  // Which patient of the shift is on screen, so the file and the loot screen
  // can say "2 de 3" (the player had no idea how long a shift was).
  const [shiftPosition, setShiftPosition] = useState({ index: 1, total: 1 });
  const [rewardToast, setRewardToast] = useState<{ show: boolean; text: string; type: ToastType }>({ show: false, text: '', type: 'coins' });
  const [showIntro, setShowIntro] = useState(false);
  const [lastSwipePoints, setLastSwipePoints] = useState<number | null>(null);
  // Points of a correct swipe float over the deck; `id` restarts the animation
  // when two swipes score the same.
  const [pointsPop, setPointsPop] = useState<{ value: number; id: number } | null>(null);
  const [hitStop, setHitStop] = useState(false);
  const [mentorDialogue, setMentorDialogue] = useState<string | null>(null);
  // What the swiped card said and what was right, so a mistake teaches.
  const [mistakeContext, setMistakeContext] = useState<{ cardText: string; expected: 'keep' | 'discard' } | null>(null);
  const [mentorSigner, setMentorSigner] = useState<CommentSigner | null>(null);
  const [mentorHeadline, setMentorHeadline] = useState<string | null>(null);
  const [mentorExpression, setMentorExpression] = useState<'neutral' | 'happy' | 'angry' | 'shocked'>('neutral');
  const [timeLeft, setTimeLeft] = useState(60);
  // XP/coins actually granted this shift (they depend on score and daily streak),
  // so the summary matches what the player received.
  const [shiftPayout, setShiftPayout] = useState({ xp: 0, coins: 0 });
  useSessionCommit(state.context.session.startedAt, state.context.session.caseResults, commitSession);

  const isTriage = state.matches('triage');
  // Loot, events and penalties no longer open blocking sheets (they resolve
  // as toasts, see below); the intro sheet is the only overlay left in triage.
  const isOverlayActive = showIntro;
  // The clock also stands still during a lethal hit-stop.
  const clockRunning = isTriage && !isPaused && !isOverlayActive && !hitStop && !state.context.isSandiaMode;

  const settingsTrapRef = useFocusTrap<HTMLDivElement>(showSettings, () => setShowSettings(false));
  const pauseTrapRef = useFocusTrap<HTMLDivElement>(isPaused && state.matches('triage'), () => setIsPaused(false));
  const statsTrapRef = useFocusTrap<HTMLDivElement>(showStats, () => setShowStats(false));
  const codexTrapRef = useFocusTrap<HTMLDivElement>(showCodex, () => setShowCodex(false));
  const retroTrapRef = useFocusTrap<HTMLDivElement>(showRetro, () => setShowRetro(false));

  useEffect(() => { preloadMentorSprites(); }, []);

  // Sync night-shift palette (C10) onto <html> and mobile status-bar theme-color.
  const isDarkMode = !!settings.darkMode;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDarkMode ? '#12141E' : '#5C6784');
  }, [isDarkMode]);

  // A phone held sideways leaves ~390px of height: the HUD, the card and the
  // action row cannot all fit, so the shift pauses and asks to rotate instead
  // of clipping the card. The installed PWA is locked to portrait; this only
  // happens in the browser.
  const CRAMPED_LANDSCAPE = '(orientation: landscape) and (max-height: 520px)';
  const [isCrampedLandscape, setIsCrampedLandscape] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.(CRAMPED_LANDSCAPE).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.(CRAMPED_LANDSCAPE);
    if (!mq) return;
    const onChange = () => {
      setIsCrampedLandscape(mq.matches);
      // Rotated mid-shift: stop the clock until the phone is upright again.
      if (mq.matches && actorRef.getSnapshot().matches('triage')) setIsPaused(true);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [actorRef]);

  const toastQueueRef = useRef(new ToastQueue());
  const toastTimersRef = useRef<number[]>([]);
  const pumpToastRef = useRef<() => void>(() => {});
  useEffect(() => {
   pumpToastRef.current = () => {
    const next = toastQueueRef.current.start();
    if (!next) return;
    setRewardToast({ show: true, text: next.text, type: next.type });
    const hide = window.setTimeout(() => {
      setRewardToast(prev => ({ ...prev, show: false }));
      // Short gap so the exit animation finishes before the next one enters.
      const gap = window.setTimeout(() => {
        toastQueueRef.current.finish();
        pumpToastRef.current();
      }, 350);
      toastTimersRef.current.push(gap);
    }, toastHoldMs(next.text));
    toastTimersRef.current.push(hide);
   };
  }, []);
  useEffect(() => {
    const timers = toastTimersRef;
    const queue = toastQueueRef.current;
    return () => { timers.current.forEach(window.clearTimeout); queue.reset(); };
  }, []);

  // Toasts sit over the top of the screen. News from the screen the player
  // just left (a payout, an achievement) covered the titles of the Diario, the
  // Códex, the card review and the next patient's file (DEFICIENCIAS B2).
  const dismissToasts = useCallback(() => {
    toastTimersRef.current.forEach(window.clearTimeout);
    toastTimersRef.current = [];
    toastQueueRef.current.reset();
    setRewardToast(prev => (prev.show ? { ...prev, show: false } : prev));
  }, []);
  const screenOpened = showStats || showCodex || showRetro || showSettings || showIntro;
  useEffect(() => {
    if (!screenOpened) return;
    // Deferred a tick, like showToast: no setState while React commits.
    const t = window.setTimeout(dismissToasts, 0);
    return () => window.clearTimeout(t);
  }, [screenOpened, dismissToasts]);

  const showToast = useCallback((text: string, type: ToastType = 'coins') => {
    if (!toastQueueRef.current.enqueue({ text, type })) return;
    // Deferred a tick: the reward payout effect calls this while React is
    // still committing, and a synchronous setState there cascades renders.
    window.setTimeout(() => pumpToastRef.current(), 0);
  }, []);

  // Alert toasts (a penalty item, a systemic event) only make sense on the
  // triage screen. Fired on the last swipe, they used to queue up behind the
  // case-end rewards and show on the loot screen or the main menu.
  const isTriageState = state.matches('triage');
  useEffect(() => {
    if (isTriageState) return;
    if (toastQueueRef.current.drop('alert')) {
      setRewardToast(prev => (prev.type === 'alert' ? { ...prev, show: false } : prev));
    }
  }, [isTriageState]);

  useEffect(() => {
    if (state.matches('reward') || state.matches('victoria_guardia') || state.matches('ghosted') || state.matches('debrief')) clearSessionProgress();
  }, [state, clearSessionProgress]);

  // The interval depends only on whether the clock runs. It used to depend on
  // the whole machine snapshot, which changes on every swipe: each swipe
  // cleared and re-armed the interval, so swiping faster than once a second
  // froze the clock entirely.
  useEffect(() => {
    if (!clockRunning) return;
    const timer = window.setInterval(() => setTimeLeft(t => Math.max(0, t - 1)), 1000);
    return () => clearInterval(timer);
  }, [clockRunning]);

  // Leaving the app (a call, the notification shade) pauses the shift instead
  // of letting the clock run out in the background.
  useEffect(() => {
    if (!isTriage) return;
    const onVisibility = () => { if (document.hidden) setIsPaused(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isTriage]);

  useEffect(() => {
    if (isTriage && timeLeft === 0 && !state.context.isSandiaMode) {
      triggerHaptic('timeoutAlarm');
      send({ type: 'TIME_OUT' });
    }
  }, [isTriage, timeLeft, state.context.isSandiaMode, send]);

  // Code red: the beat between the last card and the critical phase used to
  // be 1.5 s of empty screen. Siren + haptic + a full-screen alert instead.
  // The audio helpers are new functions every render, so the ref keeps the
  // siren to once per alert instead of once per re-render.
  const isCriticalAlert = state.matches('critical_alert');
  const codeRedPlayedRef = useRef(false);
  useEffect(() => {
    if (!isCriticalAlert) {
      codeRedPlayedRef.current = false;
      return;
    }
    if (codeRedPlayedRef.current) return;
    codeRedPlayedRef.current = true;
    // Toasts still queued from triage (a lab hint, a loot item) would cover the
    // Shock Room header and no longer apply; drop them here.
    toastTimersRef.current.forEach(window.clearTimeout);
    toastTimersRef.current = [];
    toastQueueRef.current.reset();
    setRewardToast(prev => ({ ...prev, show: false }));
    stopTriageAlarm();
    playCodeRed();
    triggerHaptic('timeoutAlarm');
  }, [isCriticalAlert, stopTriageAlarm, playCodeRed]);

  // Clock-tick alarm during the last 10 seconds of triage
  useEffect(() => {
    if (state.matches('triage') && !isPaused && !showIntro && timeLeft > 0 && timeLeft <= 10 && !state.context.isSandiaMode) {
      startTriageAlarm();
    } else {
      stopTriageAlarm();
    }
  }, [state, timeLeft, isPaused, showIntro, startTriageAlarm, stopTriageAlarm]);

  // Gacha jingle when a loot box appears
  useEffect(() => {
    if (state.context.lootBoxReward?.active) playGacha();
  }, [state.context.lootBoxReward, playGacha]);

  // AUTO-SAVE SESSION every 3 swipes
  useEffect(() => {
    if (state.matches('triage') && currentCase && state.context.currentCardIndex > 0 && state.context.currentCardIndex % 3 === 0) {
      saveSessionProgress({
        caseId: currentCase.case_id,
        currentCardIndex: state.context.currentCardIndex,
        score: state.context.score,
        combo: state.context.combo,
        multiplier: state.context.multiplier,
        caseStreak: state.context.caseStreak,
        coinsEarnedThisCase: state.context.coinsEarnedThisCase,
        mistakesThisCase: state.context.mistakesThisCase,
        difficulty: state.context.difficulty,
        deckOrder: state.context.deck.map(c => c.card_id),
        isSandiaMode: state.context.isSandiaMode,
        isEnarmMode: state.context.isEnarmMode,
        savedAt: Date.now()
      });
    }
  }, [state, currentCase, saveSessionProgress]);

  useEffect(() => {
    if (state.matches('reward') && currentCase) {
      const payoutKey = rewardPayoutKey(state.context.session);
      if (rewardedKeyRef.current === payoutKey) return; // already paid out
      rewardedKeyRef.current = payoutKey;
      // The case being paid is the machine's, not whichever case is on screen.
      if (state.context.caseId && state.context.caseId !== currentCase.case_id) return;
      playVictory();
      const streakMult = getDailyStreakMultiplier(dailyStreak);
      // The score can go negative (lethal misses), XP never does.
      const xpGained = Math.max(0, Math.floor(state.context.score * streakMult));
      const xpBefore = useCodexStore.getState().stats.xp;
      addXp(xpGained);
      const promoted = rankUp(xpBefore, xpBefore + xpGained);
      if (promoted) {
        showToast(`¡Ascenso! Ahora eres ${promoted.label}`, 'milestone');
        triggerHaptic('criticalSuccess');
      }
      let totalCoins = state.context.coinsEarnedThisCase;
      const isPerfectRound = state.context.mistakesThisCase === 0 && !state.context.wasRescued && !state.context.usedUndoThisCase;
      if (isPerfectRound) {
        const bonus = calculatePerfectRoundBonus(state.context.deck.length, state.context.difficulty);
        totalCoins += bonus;
        showToast(`¡GUARDIA PERFECTA! +${bonus} cr.`, 'milestone');
      } else if (totalCoins > 0) {
        showToast(`+${totalCoins} cr.`, 'coins');
      }
      addCoins(totalCoins);
      const favorsGained = favorsForCase(
        computeSuccessOutcome(state.context.wasRescued, state.context.mistakesThisCase),
        state.context.mistakesThisCase,
      );
      if (favorsGained > 0) {
        earnFavors(favorsGained);
        showToast(`+${favorsGained} Favor${favorsGained > 1 ? 'es' : ''} del Adjunto`, 'milestone');
      }
      // Deferred like the toast: setState inside this effect would cascade renders.
      window.setTimeout(() => setShiftPayout(p => ({ xp: p.xp + xpGained, coins: p.coins + totalCoins })), 0);
      registerCaseSolved(currentCase.case_id, state.context.score, state.context.mistakesThisCase);
      const pearl = currentCase.enarm_pearl ?? currentCase.perla_enarm;
      if (pearl) unlockPearl({ ...pearl, id: pearl.id || pearl.title, category: pearl.category || currentCase.theme_config?.toUpperCase() });
    } else if (!state.matches('reward')) {
      rewardedKeyRef.current = null;
    }
  }, [state, currentCase, dailyStreak, addXp, addCoins, earnFavors, registerCaseSolved, unlockPearl, showToast, playVictory]);

  // Subtle defeat cue once when entering ghosted state
  const isGhosted = state.matches('ghosted');
  useEffect(() => {
    if (isGhosted) playDefeat();
  }, [isGhosted, playDefeat]);

  // Cases without a boss triad (or with 0 questions) skip the ShockRoom instead
  // of crashing on questions[currentStep].
  useEffect(() => {
    if (state.matches('boss_fight') && !(currentCase?.boss_fight_triad?.questions?.length)) {
      send({ type: 'ANSWER_CORRECT' });
    }
  }, [state, currentCase, send]);

  // Best combo of the run, for the "Dr. Mandrake" achievements.
  useEffect(() => { noteCombo(state.context.combo); }, [state.context.combo, noteCombo]);

  // Achievements are re-evaluated whenever the numbers they read change. The
  // store only reports the ones that are new, so this is idempotent.
  useEffect(() => {
    const earned = unlockEarnedAchievements();
    if (earned.length === 0) return;
    // Name only: the mentor quote that followed it was cut off at three lines,
    // and its generic praise read wrong on failure achievements.
    const extra = earned.length > 1 ? ` (+${earned.length - 1} más)` : '';
    showToast(`Logro desbloqueado: ${earned[0].nombre}${extra}`, 'milestone');
    triggerHaptic('criticalSuccess');
  }, [stats, caseProgress, unlockedPearls, favors, dailyStreak, achievements, unlockEarnedAchievements, showToast]);

  // One greeting per visit to the menu (Dra. Navarro / Dr. Vázquez).
  const [menuGreeting] = useState(() => pickDialog(greetingContext(lastPlayedDate, new Date().toISOString().slice(0, 10))));
  // One line per case: the opening remark on the intro sheet and the verdict on the loot screen.
  const rewardIsPerfect = state.context.mistakesThisCase === 0 && !state.context.wasRescued && !state.context.usedUndoThisCase;
  const caseKey = currentCase?.case_id;
  const caseSpecialty = caseKey ? specialtyFromCaseId(caseKey) : undefined;
  const introLine = useMemo(() => (caseKey ? pickDialog('guardia_inicio', seededRng(caseKey), undefined, caseSpecialty) : null), [caseKey, caseSpecialty]);
  const rewardLine = useMemo(() => pickDialog(rewardIsPerfect ? 'caso_perfecto' : 'caso_con_errores', seededRng(caseKey ?? ''), undefined, caseSpecialty), [caseKey, rewardIsPerfect, caseSpecialty]);
  const ghostedLine = useMemo(() => pickDialog('paciente_perdido', seededRng(`${caseKey ?? ''}:ghosted`), undefined, caseSpecialty), [caseKey, caseSpecialty]);

  const startNewCase = async (studyMode = false, specialty = 'all', enarmMode = false) => {
    setIsPaused(false);
    setIsLoadingCase(true);
    setIsStudyModeActive(studyMode);
    // ENARM mode is mutually exclusive with study mode
    setIsEnarmModeActive(enarmMode && !studyMode);
    setShiftPayout({ xp: 0, coins: 0 });
    try {
      send({ type: 'RESTART' });
      const excludeIds = useCodexStore.getState().history.slice(-30);
      const loadedCases = await dataLoader.loadRandomCases(3, specialty, excludeIds);
      // Counted only once the cases loaded: an offline attempt is not a session
      // and must not keep the daily streak alive.
      incrementSessions();
      updateDailyStreak();
      for (const c of loadedCases) {
        if (c.boss_fight_triad?.questions) c.boss_fight_triad.questions = c.boss_fight_triad.questions.map(q => shuffleBossQuestion(q));
      }
      const caseData = loadedCases[0];
      setCurrentCase(caseData);
      setCaseQueue(loadedCases.slice(1));
      setShiftPosition({ index: 1, total: loadedCases.length });
      const timeLimit = computeTimeLimit(caseData.card_stream.length, caseData.difficulty);
      timeLimitRef.current = timeLimit;
      // Shuffled per game (see utils/deckOrder.ts): authored order made the
      // first card, usually the vitals card, a 76% discard tell. The deck has no
      // "option A/B/C" cards, so nothing depends on sequence.
      pendingDeckRef.current = shuffleDeck(caseData.card_stream);
      setShowIntro(true);
    } catch (err) {
      console.error('Failed to start a new shift:', err);
      showToast('SIN CONEXIÓN: no se pudo cargar la guardia', 'milestone');
      send({ type: 'RESTART' });
    } finally {
      setIsLoadingCase(false);
    }
  };

  const resumeSession = async () => {
    if (!sessionProgress || !sessionProgress.caseId) return;
    setIsPaused(false);
    setIsLoadingCase(true);
    setIsStudyModeActive(!!sessionProgress.isSandiaMode);
    setIsEnarmModeActive(!!sessionProgress.isEnarmMode);
    setShiftPayout({ xp: 0, coins: 0 });
    try {
      // Find the specific case file
      const caseData = await dataLoader.loadCaseById(sessionProgress.caseId);
      incrementSessions();
      updateDailyStreak();
      if (caseData.boss_fight_triad?.questions) {
         caseData.boss_fight_triad.questions = caseData.boss_fight_triad.questions.map(q => shuffleBossQuestion(q));
      }
      setCurrentCase(caseData);
      setCaseQueue([]); // Clearing queue for resumed cases to avoid complexity
      setShiftPosition({ index: 1, total: 1 });

      const timeLimit = computeTimeLimit(caseData.card_stream.length, caseData.difficulty);
      setTimeLeft(timeLimit);
      timeLimitRef.current = timeLimit;
      // The saved currentCardIndex maps to the order the deck was played in;
      // saves from before decks were shuffled have none and use authored order.
      pendingDeckRef.current = applyDeckOrder(caseData.card_stream, sessionProgress.deckOrder);
      pendingResumeRef.current = sessionProgress;
      setShowIntro(true);
    } catch (err) {
      console.error("Failed to resume session", err);
      showToast('No se pudo reanudar la guardia', 'milestone');
      clearSessionProgress();
    } finally {
      setIsLoadingCase(false);
    }
  };

  const startMistakesRepass = async () => {
    const failedCaseIds = useCodexStore.getState().getCasesDueForReview();

    if (failedCaseIds.length === 0) {
      showToast("¡No tienes casos pendientes de repaso!", "milestone");
      return;
    }
    
    setIsPaused(false);
    setIsLoadingCase(true);
    setIsStudyModeActive(true); // Study mode default for review
    setIsEnarmModeActive(false);
    setShiftPayout({ xp: 0, coins: 0 });

    try {
      send({ type: 'RESTART' });
      // Pick up to 3 random case IDs from failedCaseIds
      const finalIds = pickRandom(failedCaseIds, 3);

      const loadedCases = await Promise.all(finalIds.map(id => dataLoader.loadCaseById(id)));
      incrementSessions();
      updateDailyStreak();
      for (const c of loadedCases) {
        if (c.boss_fight_triad?.questions) c.boss_fight_triad.questions = c.boss_fight_triad.questions.map(q => shuffleBossQuestion(q));
      }
      const caseData = loadedCases[0];
      setCurrentCase(caseData);
      setCaseQueue(loadedCases.slice(1));
      setShiftPosition({ index: 1, total: loadedCases.length });
      const timeLimit = computeTimeLimit(caseData.card_stream.length, caseData.difficulty);
      timeLimitRef.current = timeLimit;
      pendingDeckRef.current = shuffleDeck(caseData.card_stream);
      setShowIntro(true);
    } catch (err) {
      console.error('Failed to load review cases:', err);
      showToast('Error al cargar repaso', 'milestone');
      send({ type: 'RESTART' });
    } finally {
      setIsLoadingCase(false);
    }
  };

  // Loot boxes, random events and the 5-errors penalty used to open sheets
  // that had to be dismissed: on a ~3 s swipe loop they broke the flow every
  // few cards. They now apply on the spot and announce themselves as toasts.
  const resolveSwipeEvents = useCallback((ctx: ReturnType<typeof actorRef.getSnapshot>['context']) => {
    const { lootBoxReward, activeEvent, activePenalty } = ctx;
    if (!lootBoxReward && !activeEvent && !activePenalty) return;
    if (lootBoxReward?.item) {
      const fx = resolveRewardEffect(lootBoxReward.item.efecto);
      send({ type: 'APPLY_REWARD', heal: fx.heal, shield: fx.shield, undo: fx.undo, hint: fx.hint });
      if (fx.seconds) setTimeLeft(t => t + fx.seconds);
      showToast(`Premio · ${lootBoxReward.item.nombre}: ${fx.description}`, 'milestone');
    }
    if (activeEvent) {
      if (activeEvent.type === 'archive') {
        addCoins(10);
        showToast(`${activeEvent.item.nombre}: +10 créditos`, 'coins');
      } else if (activeEvent.type === 'systemic') {
        setTimeLeft(t => Math.max(0, t - 10));
        showToast(`${activeEvent.item.nombre}: −10 s`, 'alert');
      } else {
        send({ type: 'USE_LIFELINE' });
        showToast(`Laboratorio · ${activeEvent.item.nombre}: pista revelada`, 'milestone');
      }
    }
    if (activePenalty?.item) {
      showToast(`${activePenalty.item.nombre} · 5 errores seguidos: relee con calma. −1 deshacer`, 'alert');
    }
    send({ type: 'CLEAR_OVERLAYS' });
  }, [actorRef, send, addCoins, showToast]);

  const handleSwipe = useCallback((direction: 'left' | 'right') => {
    if (isPaused) return;
    const before = actorRef.getSnapshot().context.feedbackHistory.length;
    send({ type: 'SWIPE', direction });
    // The machine processes SWIPE synchronously; read the authoritative result
    // from the actor snapshot instead of re-running the scoring engine here.
    const ctx = actorRef.getSnapshot().context;
    if (ctx.feedbackHistory.length === before) return; // swipe was ignored (no card)
    const last = ctx.feedbackHistory[ctx.feedbackHistory.length - 1];
    updateSwipeResult(last.isCorrect);
    if (last.isCorrect) {
      const goalCoins = claimDailyGoal();
      if (goalCoins > 0) showToast(`¡Meta diaria cumplida! +${goalCoins} cr.`, 'milestone');
    }
    resolveSwipeEvents(ctx);
    // The card that was just swiped: currentCardIndex has already advanced.
    const swipedCard = ctx.deck[ctx.currentCardIndex - 1];
    const isLethalMistake = !last.isCorrect && !!swipedCard && isLethalCard(swipedCard);
    const clearMentor = () => {
      if (mentorTimerRef.current !== null) clearTimeout(mentorTimerRef.current);
      mentorTimerRef.current = null;
      setMentorDialogue(null);
      setMentorExpression('neutral');
      setLastSwipePoints(null);
      setMistakeContext(null);
      setMentorSigner(null);
      setMentorHeadline(null);
    };
    if (last.isCorrect) {
      playFeedback('correct', ctx.combo);
      // Weight follows the stakes: a light tick for a routine card, more for
      // a critical one, the full pattern only for a combo milestone.
      const isMilestone = (COMBO_MILESTONES as readonly number[]).includes(ctx.combo);
      const isCriticalCard = !!swipedCard && (isLethalCard(swipedCard) || !!swipedCard.safety_flags?.decision_critical);
      triggerHaptic(isMilestone ? 'criticalSuccess' : isCriticalCard ? 'correctCritical' : 'correctTap');
      if (isMilestone) playGacha();
      // A routine correct swipe needs no lecture: the mentor stays quiet and
      // the points float over the deck. Any open mistake note is dismissed.
      clearMentor();
      setPointsPop({ value: last.points, id: Date.now() });
      // Combo milestones and critical cards earn a short word from a mentor,
      // so the mentor is not only the voice of mistakes.
      swipesSincePraiseRef.current += 1;
      if (isMilestone || (isCriticalCard && swipesSincePraiseRef.current >= PRAISE_GAP)) {
        swipesSincePraiseRef.current = 0;
        const line = pickDialog(isMilestone ? 'racha' : 'acierto_critico');
        setMentorSigner(line.quien);
        setMentorHeadline(isMilestone ? `RACHA x${ctx.combo}` : 'BIEN VISTO');
        setMentorDialogue(line.texto);
        setMentorExpression('happy');
        mentorTimerRef.current = window.setTimeout(clearMentor, 2600);
      }
      return;
    }
    setPointsPop(null);
    if (isLethalMistake) {
      // The error that teaches the stakes of the game deserves to feel like
      // one: its own low sound and haptic, and a real hit-stop (input and
      // clock frozen while the screen holds the hit).
      playFeedback('lethal');
      triggerHaptic('lethalError');
      playImpact('lethal');
      setHitStop(true);
      window.setTimeout(() => setHitStop(false), HIT_STOP_MS);
    } else {
      playFeedback('wrong');
      triggerHaptic('warning');
      playImpact('normal');
    }
    // Mistakes stay up long enough to read the card, the right call and why.
    // Extract the signer from the raw card comment before cleanMentorComment strips it.
    clearMentor();
    const { signer } = splitSignature(swipedCard?.scoring?.vazquez_comment ?? '');
    setLastSwipePoints(last.points);
    setMentorSigner(signer);
    setMentorDialogue(last.feedback);
    setMistakeContext({ cardText: last.cardText, expected: last.expectedAction });
    setMentorExpression(isLethalMistake ? 'shocked' : 'angry');
    // The next swipe dismisses the note at once, so a long stay never blocks play.
    mentorTimerRef.current = window.setTimeout(clearMentor, readingTimeMs(last.feedback.length + last.cardText.length, isLethalMistake ? 6000 : 5000));
  }, [isPaused, actorRef, send, updateSwipeResult, claimDailyGoal, showToast, resolveSwipeEvents, playFeedback, playGacha, playImpact]);

  useEffect(() => () => {
    if (mentorTimerRef.current !== null) clearTimeout(mentorTimerRef.current);
  }, []);

  // Mirrors the machine's own UNDO_SWIPE guard: with no lastAction snapshot
  // there is nothing to revert, so don't let the paid path spend coins for
  // a swipe that silently no-ops. Also blocked while an event/loot overlay
  // from the swipe being undone is still on screen, so it can't be claimed
  // after the swipe that triggered it has been reverted.
  const canUndo = state.context.currentCardIndex > 0
    && state.context.lastAction !== null
    && !state.context.activeEvent
    && !state.context.activePenalty
    && !state.context.lootBoxReward;

  const handleUndo = () => {
    if (!canUndo) return;
    const clearUndoFeedback = () => {
      if (mentorTimerRef.current !== null) clearTimeout(mentorTimerRef.current);
      mentorTimerRef.current = null;
      setMentorDialogue(null);
      setMentorExpression('neutral');
      setLastSwipePoints(null);
      setMistakeContext(null);
      setMentorSigner(null);
      setMentorHeadline(null);
      setPointsPop(null);
    };
    if (state.context.undoCharges > 0) {
      clearUndoFeedback();
      send({ type: 'UNDO_SWIPE' });
      playUndo();
      triggerHaptic('warning');
    } else if (stats.coins >= UNDO_COST && spendCoins(UNDO_COST)) {
      clearUndoFeedback();
      send({ type: 'BUY_UNDO' });
      send({ type: 'UNDO_SWIPE' });
      playUndo();
      triggerHaptic('criticalSuccess');
      showToast("+1 Deshacer", 'coins');
    }
  };

  const handleCaseTransition = () => {
    if (caseQueue.length === 0) return send({ type: 'RESTART' });
    const nextCase = caseQueue[0];
    setCurrentCase(nextCase);
    setCaseQueue(caseQueue.slice(1));
    setShiftPosition(p => ({ ...p, index: p.index + 1 }));
    const { timeMultiplier } = computeAdaptiveDifficulty(state.context.session.maxCombo);
    const timeLimit = Math.max(30, Math.round(computeTimeLimit(nextCase.card_stream.length, nextCase.difficulty) * timeMultiplier));
    setTimeLeft(timeLimit);
    timeLimitRef.current = timeLimit;
    pendingDeckRef.current = shuffleDeck(nextCase.card_stream);
    setShowIntro(true); // Trigger intro card for next patient
  };

  const handleLifeline = useCallback(() => {
    if (isLoadingCase || isPaused) return;
    if (spendCoins(LIFELINE_COST)) {
      send({ type: 'USE_LIFELINE' });
      playLifeline();
      triggerHaptic('warning');
    }
  }, [isLoadingCase, isPaused, spendCoins, send, playLifeline]);


  const handleBossGhosted = useCallback((error: string) => {
    stopTriageAlarm();
    playFeedback('wrong');
    if (actorRef.getSnapshot().context.isSandiaMode) showToast('Modo estudio: repasa la respuesta y reintenta la fase crítica', 'milestone');
    send({ type: 'ANSWER_WRONG', error });
  }, [stopTriageAlarm, playFeedback, actorRef, showToast, send]);

  // Long panels (loot, defeat, debrief) can exceed the phone viewport while the
  // app root is overflow-hidden. `min-h-full` + centering keeps short ones
  // centered; taller ones scroll instead of being clipped top and bottom.
  const scrollPanel = (node: ReactNode) => (
    <div role="main" className="fixed inset-0 z-[120] overflow-y-auto overscroll-contain bg-paper" style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}>
      <div className="min-h-full flex items-center justify-center py-6 px-2">{node}</div>
    </div>
  );

  const renderCurrentView = () => {
    if (showIntro && currentCase) {
      return (
        <div className="fixed inset-0 bg-paper flex flex-col items-center justify-center p-4 sm:p-8 z-[120] overflow-y-auto">
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="paper-sheet p-6 sm:p-10 short:p-5 short:sm:p-6 land:p-4 land:sm:p-4 max-w-md land:max-w-3xl w-full text-center shadow-xl relative bg-surface my-auto shrink-0 land:grid land:grid-cols-2 land:gap-5 land:items-center">
            <div>
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 sm:w-40 h-6 sm:h-8 washi-tape -rotate-1 shadow-sm" />
            <span className="text-label font-black text-muted-500 uppercase tracking-[0.2em] block mt-3 sm:mt-4 land:mt-2 mb-1 sm:mb-2">EXPEDIENTE MÉDICO{shiftPosition.total > 1 && ` · PACIENTE ${shiftPosition.index} DE ${shiftPosition.total}`}</span>
            <h2 className="text-3xl sm:text-5xl short:sm:text-4xl land:text-2xl land:sm:text-3xl font-black text-muted-800 lettering mb-3 sm:mb-4 land:mb-2 land:sm:mb-2 break-words">{currentCase.patient_intro.name}</h2>
            <div className="bg-muted-50 p-4 sm:p-6 short:p-3 short:sm:p-4 rounded-2xl mb-4 land:mb-0 border-2 border-dashed border-muted-200 text-sm sm:text-base font-medium text-muted-700 leading-relaxed">"{currentCase.patient_intro.arrival_scenario}"</div>
            </div>
            <div>
            {introLine && (
              <div className="flex items-center gap-2.5 text-left bg-paper border border-lilac rounded-2xl px-3.5 py-2.5 mb-6 sm:mb-8 short:mb-4 short:sm:mb-4 land:mb-3 land:sm:mb-3">
                <img
                  src={mentorSpriteUrl(introLine.quien, 'neutral') ?? undefined}
                  alt=""
                  className="w-11 h-11 rounded-full bg-white border-2 border-thistle object-cover flex-shrink-0 shadow-sm"
                />
                <p className="text-xs sm:text-sm text-muted-600 leading-relaxed">
                  <span className="font-black text-muted-800">{MENTOR_NAMES[introLine.quien]}: </span>
                  {introLine.texto}
                </p>
              </div>
            )}
            <button
              onClick={() => {
                setShowIntro(false);
                setTimeLeft(timeLimitRef.current);
                // Started sideways: begin paused on the rotate hint, clock stopped.
                if (isCrampedLandscape) setIsPaused(true);
                if (pendingResumeRef.current) {
                  const snapshot = pendingResumeRef.current;
                  pendingResumeRef.current = null;
                  send({
                    type: 'RESUME_GUARD',
                    deck: pendingDeckRef.current,
                    difficulty: snapshot.difficulty,
                    pearl: currentCase.enarm_pearl ?? currentCase.perla_enarm,
                    case_id: currentCase.case_id,
                    isSandiaMode: !!snapshot.isSandiaMode,
                    isEnarmMode: !!snapshot.isEnarmMode,
                    snapshot: {
                      currentCardIndex: snapshot.currentCardIndex,
                      score: snapshot.score,
                      combo: snapshot.combo,
                      multiplier: snapshot.multiplier,
                      caseStreak: snapshot.caseStreak,
                      coinsEarnedThisCase: snapshot.coinsEarnedThisCase,
                      mistakesThisCase: snapshot.mistakesThisCase,
                    }
                  });
                } else if (state.matches('idle')) {
                  send({ type: 'START_GUARD', deck: pendingDeckRef.current, difficulty: currentCase.difficulty || 'standard', pearl: currentCase.enarm_pearl ?? currentCase.perla_enarm, isSandiaMode: isStudyModeActive, isEnarmMode: isEnarmModeActive, case_id: currentCase.case_id });
                } else {
                  send({ type: 'CONTINUE_SHIFT', deck: pendingDeckRef.current, puzzle: currentCase.enarm_pearl ?? currentCase.perla_enarm, isSandiaMode: isStudyModeActive, isEnarmMode: isEnarmModeActive, case_id: currentCase.case_id });
                }
              }}
              className="marker-btn w-full py-4 sm:py-5 short:py-3 short:sm:py-3 text-base sm:text-xl short:sm:text-base group"
            >
              INICIAR CONSULTA
            </button>
            </div>
          </motion.div>
        </div>
      );
    }
    switch (true) {
      case state.matches('idle'):
        return (
          <div role="main" className="fixed inset-0 bg-paper overflow-y-auto overscroll-contain z-[120]" style={{ touchAction: 'pan-y' }}>
           <div className="min-h-full flex flex-col items-center justify-center p-4 sm:p-8 short:p-3 short:sm:p-4 tiny:py-2 land:flex-row land:gap-8 land:py-1">
            {/* Hero column (side by side with the controls on a landscape phone) */}
            <div className="flex flex-col items-center land:max-w-[18rem]">
            <div className="text-center mb-5 sm:mb-5 short:mb-3 tiny:mb-2 flex flex-col items-center short:flex-row short:gap-3 land:flex-col land:gap-0">
              <img
                src={`${import.meta.env.BASE_URL}sprites/emblem.webp`}
                alt="Dr. Swipe"
                className="w-24 h-24 sm:w-28 sm:h-28 short:w-16 short:h-16 short:sm:w-16 short:sm:h-16 tiny:w-12 tiny:h-12 short:mb-0 land:mb-1 rounded-3xl short:rounded-2xl border-4 border-white shadow-md mb-2 object-cover bg-paper"
              />
              <div className="flex flex-col items-center short:items-start land:items-center">
              <span className="text-label font-black tracking-[0.22em] text-primary uppercase mb-1 short:mb-0 block">NOTAS DE ESTUDIO</span>
              <h1 className="text-5xl sm:text-6xl md:text-7xl short:text-4xl short:sm:text-5xl short:md:text-5xl tiny:text-3xl font-black text-muted-800 lettering drop-shadow-sm">Dr. Swipe</h1>
              <div className="h-2 w-32 sm:w-48 washi-tape mx-auto mt-3 sm:mt-4 short:mt-1.5 short:sm:mt-1.5 short:w-28 short:mx-0 land:mx-auto rotate-1" />
              </div>
            </div>
            <div className="max-w-xs flex items-center gap-2.5 text-left bg-surface/90 border border-lilac rounded-2xl px-3.5 py-2.5 short:py-1.5 mb-4 sm:mb-5 short:mb-3 short:sm:mb-3 tiny:mb-2 land:mb-0 shadow-sm">
              <img
                src={mentorSpriteUrl(menuGreeting.quien, 'neutral') ?? undefined}
                alt=""
                className="w-11 h-11 tiny:w-9 tiny:h-9 rounded-full bg-white border-2 border-thistle object-cover flex-shrink-0"
              />
              <p className="text-xs sm:text-sm short:sm:text-xs tiny:text-label text-muted-600 leading-relaxed short:leading-snug">
                <span className="font-black text-muted-800">{MENTOR_NAMES[menuGreeting.quien]}: </span>
                {menuGreeting.texto}
              </p>
            </div>
            {(stats.total_sessions > 0 || dailyStreak > 0) && (() => {
              const playedToday = lastPlayedDate === new Date().toISOString().slice(0, 10);
              return (
                <div className="flex flex-wrap items-center justify-center gap-2 mb-5 sm:mb-6 short:mb-3 short:sm:mb-3 land:mt-3 land:mb-0">
                  <button
                    type="button"
                    onClick={() => setShowStats(true)}
                    className="px-3 py-2 short:py-1.5 rounded-2xl shadow-sm font-black uppercase text-label tracking-wider bg-surface border border-lilac text-muted-700 hover:border-primary/40 cursor-pointer"
                    aria-label={`Rango actual: ${rankFor(stats.xp).label}. Abrir el diario`}
                  >
                    {rankFor(stats.xp).label}
                  </button>
                  {(() => {
                    const goal = currentDailyGoal(dailyGoal);
                    const done = goal.correct >= DAILY_GOAL_CORRECT;
                    return (
                      <div
                        className={`px-3 py-2 short:py-1.5 rounded-2xl shadow-sm font-black uppercase text-label tracking-wider flex items-center gap-2 ${done ? 'bg-success-100 text-success-700' : 'bg-surface border border-lilac text-muted-700'}`}
                        aria-label={`Meta diaria: ${Math.min(goal.correct, DAILY_GOAL_CORRECT)} de ${DAILY_GOAL_CORRECT} aciertos${done ? ', cumplida' : `, premio ${DAILY_GOAL_REWARD} créditos`}`}
                      >
                        <span>Meta {done ? 'cumplida' : `${Math.min(goal.correct, DAILY_GOAL_CORRECT)}/${DAILY_GOAL_CORRECT}`}</span>
                        {!done && (
                          <span className="w-10 h-1.5 bg-muted-200 rounded-full overflow-hidden" aria-hidden="true">
                            <span className="block h-full bg-primary rounded-full" style={{ width: `${(goal.correct / DAILY_GOAL_CORRECT) * 100}%` }} />
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  {dailyStreak > 0 && (
                    <div className={`px-3 sm:px-4 py-2 short:py-1.5 rounded-2xl shadow-sm font-black uppercase text-label tracking-wider ${
                      playedToday ? 'bg-gold-100 text-gold-700' : 'bg-danger-100 text-danger-600 animate-pulse'
                    }`}>
                      Racha: {dailyStreak} {dailyStreak === 1 ? 'día' : 'días'}{!playedToday && ' — ¡juega hoy para no perderla!'}
                    </div>
                  )}
                </div>
              );
            })()}
            
            </div>

            {/* Controls column */}
            <div className="flex flex-col items-center w-full max-w-md land:max-w-sm">
            {/* Specialty Selector Chips: major ENARM areas separated, minor areas grouped */}
            <div className="mb-5 sm:mb-5 short:mb-3 short:sm:mb-3 tiny:mb-2 land:mb-2 text-center max-w-md w-full z-20">
              <span className="text-label font-black text-muted-500 uppercase tracking-widest block mb-2.5 short:mb-1.5 land:mb-1">ESPECIALIDAD:</span>
              <div className="flex flex-wrap justify-center gap-2 short:gap-1.5 mb-2.5 short:mb-1.5">
                {[
                  { id: 'all', label: 'Mixta' },
                  { id: 'im', label: 'Med. Interna' },
                  { id: 'ped', label: 'Pediatría' },
                  { id: 'go', label: 'Gineco-Obstetricia' },
                  { id: 'surg', label: 'Cirugía' },
                ].map(spec => (
                  <button
                    key={spec.id}
                    onClick={() => setSelectedSpecialty(spec.id)}
                    className={`px-3.5 py-1.5 short:px-3 short:py-1 tiny:py-0.5 tiny:text-label rounded-full text-xs font-black tracking-wider uppercase transition-all duration-150 active:scale-95 cursor-pointer border-2 ${
                      selectedSpecialty === spec.id
                        ? 'bg-primary border-primary text-white shadow-sm'
                        : 'bg-surface border-muted-200 text-muted-600 hover:border-muted-300'
                    }`}
                  >
                    {spec.label}
                  </button>
                ))}
              </div>
              <span className="text-micro font-bold text-muted-400 uppercase tracking-widest block mb-1.5 short:mb-1 tiny:sr-only">Otras áreas agrupadas</span>
              <div className="flex flex-wrap justify-center gap-1.5">
                {[
                  { id: 'inf_neur', label: 'Infecto · Neuro' },
                  { id: 'sub', label: 'ORL · Derm · Oftalmo · Psiq' },
                  { id: 'bases', label: 'Estadística · Inglés · Prev.' },
                ].map(spec => (
                  <button
                    key={spec.id}
                    onClick={() => setSelectedSpecialty(spec.id)}
                    className={`px-3 py-1 short:py-0.5 tiny:px-2 tiny:text-micro rounded-full text-label font-bold tracking-wide transition-all duration-150 active:scale-95 cursor-pointer border-2 ${
                      selectedSpecialty === spec.id
                        ? 'bg-primary border-primary text-white shadow-sm'
                        : 'bg-surface/90 border-muted-200 text-muted-600 hover:border-muted-300'
                    }`}
                  >
                    {spec.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:gap-4 short:gap-2.5 short:sm:gap-2.5 tiny:gap-1.5 w-full max-w-xs px-2 z-10">
              <div className="relative group mt-1 mb-2 short:mt-0 short:mb-1 tiny:mb-0 w-full">
                <button onClick={() => startNewCase(false, selectedSpecialty, false)} disabled={isLoadingCase} className="marker-btn w-full py-4 sm:py-5 short:py-3 short:sm:py-3 tiny:py-2.5 land:py-2 land:sm:py-2 text-base sm:text-xl short:sm:text-base">
                  {isLoadingCase ? 'PREPARANDO...' : 'INICIAR GUARDIA'}
                </button>
              </div>

              <button onClick={() => startNewCase(true, selectedSpecialty, false)} disabled={isLoadingCase} className="marker-btn relative py-4 sm:py-5 short:py-3 short:sm:py-3 tiny:py-2.5 land:py-2 land:sm:py-2 text-base sm:text-xl short:sm:text-base !bg-success-700 !border-success-600 shadow-success-200">
                 {isLoadingCase ? 'PREPARANDO...' : 'MODO ESTUDIO'}
                 <div className="absolute -top-3 right-0 sm:-right-4 bg-gold-400 text-muted-900 font-bold text-xs px-2 py-0.5 rounded-full shadow-md pointer-events-none">SIN DAÑO</div>
              </button>

              {/* Modo Simulacro ENARM */}
              <button onClick={() => startNewCase(false, selectedSpecialty, true)} disabled={isLoadingCase} className="marker-btn relative py-4 sm:py-5 short:py-3 short:sm:py-3 tiny:py-2.5 land:py-2 land:sm:py-2 text-base sm:text-xl short:sm:text-base !bg-study-700 !border-study-600 shadow-study-200 transition-all">
                 {isLoadingCase ? 'PREPARANDO...' : 'SIMULACRO ENARM'}
                 <div className="absolute -top-3 right-0 sm:-right-4 bg-study-500 text-white font-bold text-xs px-2 py-0.5 rounded-full shadow-md pointer-events-none">EXAMEN</div>
              </button>

              {/* Repasar Errores Button */}
              {Object.values(caseProgress).some(p => p.nextReviewDate <= Date.now()) && (
                <button onClick={() => startMistakesRepass()} disabled={isLoadingCase} className="marker-btn py-4 sm:py-5 short:py-3 short:sm:py-3 tiny:py-2.5 land:py-2 land:sm:py-2 text-base sm:text-xl short:sm:text-base !bg-danger-600 !border-danger-500 shadow-danger-200">
                   REPASO PENDIENTE
                </button>
              )}

              {sessionProgress && (
                <button onClick={() => resumeSession()} disabled={isLoadingCase} className="marker-btn py-4 sm:py-5 short:py-3 short:sm:py-3 tiny:py-2.5 land:py-2 land:sm:py-2 text-base sm:text-xl short:sm:text-base !bg-muted-700 !border-muted-600">
                   REANUDAR GUARDIA
                </button>
              )}

              <div className="flex gap-3 short:gap-1 justify-center pt-2 short:pt-0">
                <button onClick={() => setShowStats(true)} className="text-xs font-black text-muted-500 hover:text-primary transition-colors uppercase tracking-widest cursor-pointer px-3 py-2 short:py-1.5 tiny:py-1 land:py-1 rounded-lg hover:bg-muted-100">Ver mi diario</button>
                <span className="text-muted-300" aria-hidden="true">|</span>
                <button onClick={() => setShowCodex(true)} className="text-xs font-black text-muted-500 hover:text-primary transition-colors uppercase tracking-widest cursor-pointer px-3 py-2 short:py-1.5 tiny:py-1 land:py-1 rounded-lg hover:bg-muted-100">Códex</button>
                <span className="text-muted-300" aria-hidden="true">|</span>
                <button onClick={() => setShowSettings(true)} className="text-xs font-black text-muted-500 hover:text-primary transition-colors uppercase tracking-widest cursor-pointer px-3 py-2 short:py-1.5 tiny:py-1 land:py-1 rounded-lg hover:bg-muted-100">Ajustes</button>
              </div>
            </div>
            <p className="max-w-xs text-center text-xs short:text-micro text-muted-500 leading-snug mt-4 short:mt-2 tiny:mt-1 land:mt-1 px-4">
              {DISCLAIMER}
            </p>
            </div>
           </div>
          </div>
        );
      case state.matches('triage'):
        return (
          <div className="flex flex-col items-center justify-center w-full max-w-sm md:max-w-md gap-2 sm:gap-4 px-2 sm:px-4 h-full pt-1 pb-1 sm:pb-3">
            <div className="relative w-full h-full flex flex-col items-center">
              {/* Mistake notes sit over the card header (subject and number),
                  never over the card text or the action buttons. */}
              <div className="absolute top-5 left-0 right-0 z-avatar pointer-events-none flex justify-center">
                <AvatarFeedback
                  doctor={mentorSigner}
                  headline={mentorHeadline}
                  expression={mentorExpression}
                  dialogueText={mentorDialogue}
                  points={lastSwipePoints}
                  mistake={mistakeContext}
                  isVisible={!!mentorDialogue}
                />
              </div>
              <AnimatePresence>
                {pointsPop && (
                  <motion.span
                    key={pointsPop.id}
                    aria-hidden="true"
                    initial={{ opacity: 0, y: 8, scale: 0.8 }}
                    animate={{ opacity: [0, 1, 1, 0], y: -36, scale: 1 }}
                    transition={{ duration: 0.8, ease: 'easeOut', times: [0, 0.15, 0.6, 1] }}
                    onAnimationComplete={() => setPointsPop(p => (p?.id === pointsPop.id ? null : p))}
                    className="absolute top-1/3 left-1/2 -translate-x-1/2 z-avatar pointer-events-none text-2xl font-black lettering text-primary tabular-nums bg-surface/95 px-3 py-0.5 rounded-full shadow-md border border-thistle"
                  >
                    {pointsPop.value > 0 ? `+${pointsPop.value}` : pointsPop.value}
                  </motion.span>
                )}
              </AnimatePresence>
              {/* Own stacking context: the cards' z-index (up to 1000) must not
                  rise above the mistake note and the floating points. */}
              <div className="relative z-0 isolate w-full h-full flex flex-col items-center">
              {/* Locked under overlays too: the event sheet pauses the clock but
                  left the card draggable, so cards could be decided off the clock. */}
              <SwipeDeck cards={state.context.deck} currentIndex={state.context.currentCardIndex} onSwipe={handleSwipe} isLocked={isLoadingCase || isPaused || hitStop || isOverlayActive} lifelineActive={state.context.lifelineActive} canUseLifeline={stats.coins >= LIFELINE_COST && !state.context.lifelineActive && !state.context.isEnarmMode} onUseLifeline={handleLifeline} revealLethalDirection={state.context.isSandiaMode} undo={{ onUndo: handleUndo, disabled: !canUndo || (state.context.undoCharges === 0 && stats.coins < UNDO_COST) || state.context.isEnarmMode, charges: state.context.isEnarmMode ? 0 : state.context.undoCharges, cost: UNDO_COST }} patientLabel={currentCase?.patient_intro.name} themeId={activeCardTheme} />
              </div>
            </div>
          </div>
        );
      case state.matches('critical_alert'):
        return (
          <div className="fixed inset-0 z-[150] code-red flex flex-col items-center justify-center p-6 text-center text-white" role="alert">
            <motion.div
              initial={{ scale: 2.2, opacity: 0, rotate: -6 }}
              animate={{ scale: 1, opacity: 1, rotate: -2 }}
              transition={{ type: 'spring', stiffness: 380, damping: 18 }}
              className="flex flex-col items-center"
            >
              <AlertOctagon className="w-16 h-16 sm:w-20 sm:h-20 mb-4 text-white animate-pulse" aria-hidden="true" />
              <h2 className="text-5xl sm:text-6xl font-black lettering tracking-tight drop-shadow-lg">CÓDIGO ROJO</h2>
              <p className="mt-3 text-sm sm:text-base font-bold uppercase tracking-[0.25em] opacity-90">El paciente se descompensa</p>
            </motion.div>
          </div>
        );
      case state.matches('boss_fight'):
        if (!currentCase?.boss_fight_triad?.questions?.length) return null; // skipped via effect
        return (
          <Suspense fallback={null}>
            <ShockRoom key={state.context.bossAttempt} questions={currentCase.boss_fight_triad.questions} dossierItems={state.context.dossier} onSurvive={() => { stopTriageAlarm(); send({ type: 'ANSWER_CORRECT' }); }} onGhosted={handleBossGhosted} />
          </Suspense>
        );
      case state.matches('reward'):
        return scrollPanel(
          <LootScreen
            score={state.context.score}
            xpTotal={Math.max(0, Math.floor(state.context.score * getDailyStreakMultiplier(dailyStreak)))}
            coins={state.context.coinsEarnedThisCase}
            isPerfect={rewardIsPerfect}
            mentorLine={rewardLine}
            perfectBonus={calculatePerfectRoundBonus(state.context.deck.length, state.context.difficulty)}
            pearl={currentCase?.enarm_pearl ?? currentCase?.perla_enarm}
            feedbackHistoryCount={state.context.feedbackHistory.length}
            favorsGained={favorsForCase(computeSuccessOutcome(state.context.wasRescued, state.context.mistakesThisCase), state.context.mistakesThisCase)}
            continueLabel={caseQueue.length > 0 ? `SIGUIENTE PACIENTE (${shiftPosition.index + 1}/${shiftPosition.total})` : 'CERRAR GUARDIA'}
            onViewRetro={() => setShowRetro(true)}
            onContinue={() => {
              if (caseQueue.length > 0) handleCaseTransition();
              else send({ type: 'FINISH_SHIFT' });
            }}
          />
        );
      case state.matches('victoria_guardia'):
        return (
          <PerformanceReview
            metrics={computeSessionMetrics(state.context.session, shiftPayout)}
            specialties={isEnarmModeActive ? specialtyBreakdown(state.context.session) : undefined}
            mode="victory"
            onClose={() => send({ type: 'RESTART' })}
          />
        );
      case state.matches('ghosted'):
        return scrollPanel(
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="paper-sheet p-6 sm:p-10 max-w-md w-full text-center shadow-xl relative mx-4">
            <div className="absolute top-0 left-0 w-full h-2 bg-danger-400" />
            <div className="w-16 sm:w-20 h-16 sm:h-20 mx-auto mb-4 sm:mb-6 mt-3 sm:mt-4 rounded-3xl bg-danger-100 flex items-center justify-center text-danger-600 shadow-inner">
              <AlertCircle className="w-10 sm:w-12 h-10 sm:h-12" aria-hidden="true" />
            </div>
            <span className="text-danger-500 font-black block mb-2 text-label tracking-[0.2em] uppercase">Paciente Inestable</span>
            <h2 className="text-4xl sm:text-5xl font-black text-muted-800 mb-3 sm:mb-4 lettering">Error Crítico</h2>
            <div className="bg-danger-50 p-4 sm:p-6 rounded-2xl mb-4 border-2 border-dashed border-danger-200 text-sm sm:text-base font-medium text-muted-700 leading-relaxed">
              "{state.context.fatalError || 'El paciente sufrió una complicación letal.'}"
            </div>
            <div className="flex items-center gap-2.5 text-left bg-paper border border-blush rounded-2xl px-3.5 py-2.5 mb-6 sm:mb-8">
              <img
                src={mentorSpriteUrl(ghostedLine.quien, 'shocked') ?? undefined}
                alt=""
                className="w-11 h-11 rounded-full bg-white border-2 border-blush object-cover flex-shrink-0 shadow-sm"
              />
              <p className="text-xs sm:text-sm text-muted-600 leading-relaxed">
                <span className="font-black text-muted-800">{MENTOR_NAMES[ghostedLine.quien]}: </span>
                {ghostedLine.texto}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:gap-4">
              {favors >= REVIVE_FAVOR_COST && !state.context.isEnarmMode && (
                <button
                  onClick={() => {
                    if (spendFavors(REVIVE_FAVOR_COST)) {
                      setTimeLeft(timeLimitRef.current);
                      recordRevive();
                      send({ type: 'REVIVE_INTERN' });
                      triggerHaptic('criticalSuccess');
                      showToast(`${MENTOR_NAMES.navarro}: "${pickDialog('adjunto_revive').texto}"`, 'milestone');
                    }
                  }}
                  className="marker-btn w-full py-4 sm:py-5 text-base sm:text-xl !bg-success-600 hover:!bg-success-800 !border-success-600 shadow-success-200"
                >
                  LLAMAR AL ADJUNTO ({REVIVE_FAVOR_COST} Favores de {favors})
                </button>
              )}
              {state.context.isEnarmMode && (
                <div className="text-center text-xs font-bold text-muted-400 uppercase tracking-widest py-2">
                  Modo Simulacro ENARM · Sin ayudas
                </div>
              )}
              <button onClick={() => send({ type: 'VIEW_DEBRIEF' })} className="marker-btn w-full py-4 sm:py-5 text-base sm:text-xl !bg-muted-700">VER NOTAS</button>
              <button onClick={() => send({ type: 'RESTART' })} className="text-xs font-bold text-muted-500 hover:text-danger-500 uppercase tracking-widest py-2 transition-all">— Nueva Guardia —</button>
            </div>
          </motion.div>
        );
      case state.matches('debrief'):
        return scrollPanel(
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="paper-sheet p-6 sm:p-10 max-w-md w-full text-left shadow-xl relative mx-4">
            <div className="mb-4 sm:mb-6">
              <span className="bg-danger-500 text-white px-3 sm:px-4 py-1 rounded-lg font-black uppercase tracking-wider text-xs sm:text-sm shadow-sm rotate-[-2deg] inline-block">
                PERLA ENARM DE REPASO
              </span>
            </div>
            {state.context.debriefData?.title && (
              <h3 className="text-lg font-black text-muted-800 mb-2 leading-snug">
                {state.context.debriefData.title}
              </h3>
            )}
            <div className="bg-danger-50 p-4 sm:p-6 rounded-2xl mb-4 sm:mb-6 border-2 border-dashed border-danger-200 text-xs sm:text-sm font-medium leading-relaxed text-muted-700">
              {state.context.debriefData?.text || "Revisa las cartas de tu consulta para repasar los conceptos clave."}
            </div>
            {state.context.debriefData?.gpc && (
              <p className="text-xs font-bold text-muted-500 uppercase mb-3 sm:mb-4">
                GPC: {state.context.debriefData.gpc}
              </p>
            )}
            {isEnarmModeActive && state.context.session.caseResults.length > 0 && (
              <div className="bg-muted-50 rounded-2xl border border-muted-100 p-4 mb-4">
                <span className="text-label font-black uppercase tracking-[0.2em] text-muted-500 block mb-2">Simulacro ENARM · por especialidad</span>
                <ul className="flex flex-col gap-1.5">
                  {specialtyBreakdown(state.context.session).map(row => (
                    <li key={row.specialty} className="flex items-center gap-2 text-sm">
                      <span className="font-bold text-muted-700 flex-1 min-w-0 truncate">{SPECIALTY_LABELS[row.specialty]}</span>
                      <span className="text-xs font-bold text-muted-500 tabular-nums">{Math.round(row.precision * 100)}% · {row.failed > 0 ? 'perdido' : 'estable'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {state.context.feedbackHistory.length > 0 && (
              <button onClick={() => setShowRetro(true)} className="marker-btn w-full py-3 sm:py-4 text-sm sm:text-base !bg-muted-700 mb-3 sm:mb-4">VER REPASO DE CARTAS</button>
            )}
            <button onClick={() => send({ type: 'RESTART' })} className="marker-btn w-full py-4 sm:py-5 text-base sm:text-lg">Continuar Estudiando</button>
          </motion.div>
        );
      default: return null;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div ref={rootRef} role="main" className="fixed inset-0 bg-paper flex flex-col items-center select-none overflow-hidden text-ink p-safe-top p-safe-bottom p-safe-left p-safe-right">
      <div className="absolute inset-0 pointer-events-none opacity-[0.02] medical-grid" />
      {/* Hit vignette (driven by useImpactFeedback) and the last-10-seconds pulse. */}
      <div ref={vignetteRef} className="vignette z-[90]" aria-hidden="true" />
      {clockRunning && timeLeft <= 10 && <div className="vignette vignette-pulse z-[90]" aria-hidden="true" />}
      <TelemetryHUD
        timeLeft={timeLeft}
        state={state.value as string}
        score={state.context.score}
        combo={state.context.combo}
        vitality={state.context.vitality}
        lives={state.context.lives}
        coins={stats.coins}
        favors={favors}
        shield={state.context.shieldCharges}
        lastVitals={state.context.lastVitals}
        onPause={() => setIsPaused(true)}
        difficulty={state.context.difficulty}
      />

      <div className="w-full flex-grow flex items-center justify-center relative z-10">{renderCurrentView()}</div>
      <AnimatePresence>{showTutorial && <Suspense fallback={null}><TutorialOverlay onComplete={() => { safeStorage.setItem('dr_swipe_tutorial_seen', '1'); setShowTutorial(false); }} /></Suspense>}</AnimatePresence>
      <AnimatePresence>{showCodex && <div ref={codexTrapRef} role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-center justify-center bg-paper/90 backdrop-blur-sm p-4 overflow-hidden"><motion.div initial={{ opacity: 0, scale: 0.9, y: 40 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 40 }} transition={{ duration: 0.25 }} className="w-full h-full flex items-center justify-center"><Suspense fallback={null}><CodexScreen onClose={() => setShowCodex(false)} /></Suspense></motion.div></div>}</AnimatePresence>
      <AnimatePresence>{showStats && <div ref={statsTrapRef} role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex flex-col items-center overflow-y-auto overscroll-contain bg-paper/90 backdrop-blur-sm p-6"><motion.div initial={{ opacity: 0, scale: 0.9, y: 40 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 40 }} transition={{ duration: 0.25 }} className="w-full flex flex-col items-center"><Suspense fallback={null}><StatsDashboard onClose={() => setShowStats(false)} /></Suspense></motion.div></div>}</AnimatePresence>
      <AnimatePresence>{state.matches('fail_protection') && (
        <FailProtectionOverlay
          error={state.context.fatalError || "Error Clínico"}
          livesRemaining={state.context.lives}
          retriesBoss={state.context.failedInBoss}
          onRescue={() => {
            setTimeLeft(timeLimitRef.current);
            send({ type: 'RESCUE' });
          }}
          onRestart={() => { clearSessionProgress(); send({ type: 'RESTART' }); }}
        />
      )}</AnimatePresence>
      {showRetro && <div ref={retroTrapRef} role="dialog" aria-modal="true" className="fixed inset-0 z-[150] bg-paper/90 backdrop-blur-md p-3 sm:p-6"><motion.div initial={{ opacity: 0, scale: 0.9, y: 40 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 40 }} transition={{ duration: 0.25 }} className="w-full h-full"><Suspense fallback={null}><RetrospectiveView history={state.context.feedbackHistory} onClose={() => setShowRetro(false)} /></Suspense></motion.div></div>}
      <RewardToast toast={rewardToast} />
      <AnimatePresence>{isPaused && state.matches('triage') && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[130] flex flex-col items-center justify-center bg-paper/80 backdrop-blur-sm">
          <motion.div ref={pauseTrapRef} role="dialog" aria-modal="true" initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="paper-sheet p-10 land:p-6 max-w-xs w-full text-center border-primary/20 shadow-xl relative">
            <p className="text-muted-600 text-sm font-medium mb-8 land:mb-5 leading-relaxed">
              {isCrampedLandscape
                ? 'Gira el teléfono en vertical: la tarjeta necesita ese espacio. La guardia te espera en pausa.'
                : 'Guardia en pausa. Tus notas están seguras.'}
            </p>
            <button onClick={() => setIsPaused(false)} className="marker-btn w-full py-4 land:py-3 text-sm mb-4 land:mb-2">REANUDAR</button>
            <button onClick={() => { setIsPaused(false); stopTriageAlarm(); clearSessionProgress(); send({ type: 'RESTART' }); }} className="text-xs font-bold text-muted-500 uppercase py-2">ABANDONAR</button>
          </motion.div>
        </motion.div>
      )}</AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-paper/90 backdrop-blur-sm p-6 overflow-hidden">
            <motion.div
              ref={settingsTrapRef}
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.9, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 40 }}
              className="paper-sheet p-8 max-w-sm w-full text-left shadow-2xl relative overflow-x-hidden overflow-y-auto max-h-full bg-surface"
            >
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 washi-tape -rotate-1 shadow-sm border-x-2 border-surface/40 z-20" />
              
              <div className="flex justify-between items-center mb-6 pt-4">
                <span className="text-label font-black tracking-[0.28em] text-primary/70 uppercase">AJUSTES</span>
                <button
                  onClick={() => { setShowSettings(false); setBackupMessage(null); }}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-muted-50 border-2 border-surface shadow-sm text-muted-500 hover:text-danger-400 cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-4 mb-8">
                {/* Sound Setting */}
                <div className="flex justify-between items-center gap-3 bg-muted-50 p-4 pr-5 rounded-2xl border border-muted-100">
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-black text-muted-700 uppercase tracking-wider">Sonido</span>
                    <span className="text-xs text-muted-500">Efectos y alarmas</span>
                  </div>
                  <DoodleToggle
                    id="sound-toggle"
                    checked={settings.soundEnabled}
                    onChange={(c) => updateSettings({ soundEnabled: c })}
                    label="ON"
                  />
                </div>

                {/* Haptics Setting */}
                <div className="flex justify-between items-center gap-3 bg-muted-50 p-4 pr-5 rounded-2xl border border-muted-100">
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-black text-muted-700 uppercase tracking-wider">Vibración</span>
                    <span className="text-xs text-muted-500">Al deslizar y en errores</span>
                  </div>
                  <DoodleToggle
                    id="haptics-toggle"
                    checked={settings.hapticsEnabled}
                    onChange={(c) => updateSettings({ hapticsEnabled: c })}
                    label="ON"
                  />
                </div>

                {/* Night Shift Theme Setting (C10) */}
                <div className="flex justify-between items-center gap-3 bg-muted-50 p-4 pr-5 rounded-2xl border border-muted-100">
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-black text-muted-700 uppercase tracking-wider">Guardia nocturna</span>
                    <span className="text-xs text-muted-500">Tema oscuro para estudiar de noche</span>
                  </div>
                  <DoodleToggle
                    id="dark-mode-toggle"
                    checked={!!settings.darkMode}
                    onChange={(c) => updateSettings({ darkMode: c })}
                    label="ON"
                  />
                </div>

                {/* Replay Tutorial */}
                <button
                  onClick={() => {
                    setShowSettings(false);
                    setShowTutorial(true);
                  }}
                  className="marker-btn py-3 text-xs w-full"
                >
                  VER TUTORIAL
                </button>

                {/* Backup (F1) */}
                <div className="bg-muted-50 p-4 rounded-2xl border border-muted-100">
                  <span className="text-xs font-black text-muted-700 uppercase tracking-wider block">Respaldo del progreso</span>
                  <span className="text-xs text-muted-500 block mb-3">Guárdalo en un archivo para pasarlo a otro teléfono o recuperarlo si borras los datos.</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { if (!exportProgress()) setBackupMessage('Aún no hay progreso que guardar.'); }}
                      className="flex-1 py-2.5 rounded-xl bg-surface border-2 border-muted-200 text-label font-black uppercase tracking-wider text-muted-700 hover:border-primary cursor-pointer"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="flex-1 py-2.5 rounded-xl bg-surface border-2 border-muted-200 text-label font-black uppercase tracking-wider text-muted-700 hover:border-primary cursor-pointer"
                    >
                      Cargar
                    </button>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      aria-label="Archivo de respaldo"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (!window.confirm('Cargar el respaldo reemplaza el progreso de este dispositivo. ¿Continuar?')) return;
                        const result = importProgress(await file.text());
                        if (result.ok) window.location.reload();
                        else setBackupMessage(result.error);
                      }}
                    />
                  </div>
                  {backupMessage && <p role="alert" className="mt-2 text-xs font-bold text-danger-600">{backupMessage}</p>}
                </div>
              </div>

              <p className="text-xs text-muted-500 leading-snug mb-4">
                {DISCLAIMER} Tu progreso se guarda únicamente en este dispositivo. Las tipografías vienen incluidas en la app; no se piden a servidores externos.{monitoringEnabled && ' Si la app falla, envía un reporte técnico sin datos personales para corregirlo.'} Versión {__APP_VERSION__}.
              </p>

              <button
                onClick={() => setShowSettings(false)}
                className="w-full py-3.5 bg-muted-100 border-2 border-surface rounded-xl text-xs font-black tracking-widest text-muted-600 uppercase hover:bg-muted-200 transition-colors"
              >
                Cerrar Ajustes
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <ReloadPrompt />
    </div>
    </MotionConfig>
  );
}

export default App;
