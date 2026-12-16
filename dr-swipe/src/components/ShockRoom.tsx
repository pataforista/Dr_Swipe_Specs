import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Timer, TriangleAlert, Check, X } from 'lucide-react';
import type { BossQuestion, Card } from '../types/game';
import { useGameAudio } from '../hooks/useGameAudio';
import { triggerHaptic } from '../utils/hapticFeedback';
import { shuffleBossQuestion } from '../utils/formatters';

interface ShockRoomProps {
  questions: BossQuestion[];
  dossierItems: Card[];
  onSurvive: () => void;
  onGhosted: (error: string) => void;
}

const STEP_TIME_LIMIT = 12;
const MAX_WRONG_ATTEMPTS = 2;

const CORRECT_BEAT_MS = 450;
const STABILIZED_BEAT_MS = 900;
const REVEAL_BEAT_MS = 1600;

type Beat =
  | { kind: 'correct'; picked: number }
  | { kind: 'stabilized'; picked: number }
  | { kind: 'wrong'; picked: number }
  | { kind: 'reveal'; picked: number | null; error: string };

export const ShockRoom: React.FC<ShockRoomProps> = ({
  questions: questionsProp,
  dossierItems,
  onSurvive,
  onGhosted
}) => {
  const { playFeedback, playBossCorrect, startTriageAlarm, stopTriageAlarm } = useGameAudio();
  const [questions] = useState(() => questionsProp.map(q => shuffleBossQuestion(q)));
  const [currentStep, setCurrentStep] = useState(0);
  const [timeLeft, setTimeLeft] = useState(STEP_TIME_LIMIT);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const [beat, setBeat] = useState<Beat | null>(null);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const totalSteps = questions.length;
  const question = questions[currentStep];
  const locked = beat !== null && beat.kind !== 'wrong';
  const exitRef = useRef({ onSurvive, onGhosted });
  useEffect(() => { exitRef.current = { onSurvive, onGhosted }; });

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (locked || hidden || timeLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setTimeLeft(timeLeft - 1);
      if (timeLeft <= 1) setBeat({ kind: 'reveal', picked: null, error: 'El tiempo se agotó en la fase crítica.' });
    }, 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, locked, hidden]);

  useEffect(() => {
    if (!locked && !hidden && timeLeft > 0 && timeLeft <= 5) {
      startTriageAlarm();
    } else {
      stopTriageAlarm();
    }
  }, [timeLeft, locked, hidden, startTriageAlarm, stopTriageAlarm]);

  useEffect(() => () => stopTriageAlarm(), [stopTriageAlarm]);

  useEffect(() => {
    if (!beat) return;
    if (beat.kind === 'wrong') {
      const t = window.setTimeout(() => setBeat(null), 500);
      return () => clearTimeout(t);
    }
    const delay = beat.kind === 'correct' ? CORRECT_BEAT_MS : beat.kind === 'stabilized' ? STABILIZED_BEAT_MS : REVEAL_BEAT_MS;
    const t = window.setTimeout(() => {
      if (beat.kind === 'correct') {
        setBeat(null);
        setWrongPicks([]);
        setCurrentStep(prev => prev + 1);
        setTimeLeft(STEP_TIME_LIMIT);
      } else if (beat.kind === 'stabilized') {
        exitRef.current.onSurvive();
      } else {
        exitRef.current.onGhosted(beat.error);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [beat]);

  const handleAnswer = (selectedIndex: number) => {
    if (locked || wrongPicks.includes(selectedIndex)) return;
    const isCorrect = selectedIndex === question.correct_index;
    if (isCorrect) {
      playBossCorrect();
      triggerHaptic('correctCritical');
      setWrongAttempts(0);
      setBeat({ kind: currentStep + 1 >= totalSteps ? 'stabilized' : 'correct', picked: selectedIndex });
      return;
    }
    playFeedback('wrong');
    triggerHaptic('warning');
    setWrongPicks(prev => [...prev, selectedIndex]);
    const nextAttempts = wrongAttempts + 1;
    setWrongAttempts(nextAttempts);
    setBeat(nextAttempts >= MAX_WRONG_ATTEMPTS
      ? { kind: 'reveal', picked: selectedIndex, error: 'Decisión crítica errónea bajo presión.' }
      : { kind: 'wrong', picked: selectedIndex });
  };

  const optionState = (idx: number): 'right' | 'wrong' | 'idle' => {
    if (beat && (beat.kind === 'correct' || beat.kind === 'stabilized') && beat.picked === idx) return 'right';
    if (beat?.kind === 'reveal' && idx === question.correct_index) return 'right';
    if (wrongPicks.includes(idx) || (beat && (beat.kind === 'wrong' || beat.kind === 'reveal') && beat.picked === idx)) return 'wrong';
    return 'idle';
  };

  return (
    <div className="fixed inset-0 z-[150] flex flex-col items-center pt-32 sm:pt-36 pb-4 sm:pb-6 px-4 sm:px-6 bg-paper/90 backdrop-blur-md overflow-y-auto">
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid z-0" />

      <motion.div
        initial={{ scale: 0.9, y: 20, rotate: -2 }}
        animate={beat?.kind === 'wrong' ? { x: [-10, 10, -10, 10, 0] } : { scale: 1, y: 0, rotate: 0 }}
        transition={beat?.kind === 'wrong' ? { duration: 0.4 } : { duration: 0.3 }}
        className="paper-sheet p-4 sm:p-8 md:p-12 max-w-2xl w-full shadow-2xl relative bg-surface border-2 border-danger-200 flex flex-col"
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-20 sm:w-40 h-6 sm:h-10 washi-tape -rotate-1 shadow-sm border-x-2 border-surface/40 z-0" />

        <AnimatePresence>
          {(beat?.kind === 'correct' || beat?.kind === 'stabilized') && (
            <motion.div
              key={`${beat.kind}-${currentStep}`}
              initial={{ scale: 1.8, opacity: 0, rotate: -12 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20 }}
              className="absolute top-16 right-4 sm:right-8 z-30 pointer-events-none bg-surface/95 text-success-600 border-4 border-success-500 rounded-xl px-3 py-1 lettering font-bold text-lg sm:text-2xl shadow-md"
            >
              {beat.kind === 'stabilized' ? '¡ESTABILIZADO!' : 'CORRECTO'}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex justify-between items-center mb-3 sm:mb-8 relative z-10">
          <div className="flex flex-col gap-1">
            <span className="text-danger-500 font-black text-label tracking-[0.25em] uppercase">Fase Crítica</span>
            <div className="h-1.5 w-16 bg-danger-200 rounded-full" />
          </div>
          <div className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-6 sm:py-2 rounded-2xl border-2 font-bold lettering text-lg sm:text-2xl tabular-nums transition-colors ${timeLeft <= 5 && !locked ? 'bg-danger-500 text-white border-surface animate-pulse' : 'bg-muted-50 text-muted-700 border-surface'}`}>
            <Timer className="w-5 h-5" aria-hidden="true" /> {Math.max(0, timeLeft)}s
          </div>
        </div>

        <div className="mb-3 sm:mb-8 relative z-10">
          <div className="flex justify-between items-end mb-2.5">
            <span className="text-label font-black text-muted-500 uppercase tracking-[0.2em]">Progreso del caso</span>
            <span className="text-xs font-bold text-muted-500 tabular-nums">{currentStep + 1} / {totalSteps}</span>
          </div>
          <div className="w-full h-3 bg-muted-100 rounded-full overflow-hidden border-2 border-surface p-0.5 shadow-inner">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${((currentStep + (beat?.kind === 'correct' || beat?.kind === 'stabilized' ? 1 : 0)) / totalSteps) * 100}%` }}
              className="h-full bg-success-500 rounded-full"
            />
          </div>
        </div>

        {beat?.kind === 'reveal' ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="bg-success-50 border border-success-200 text-success-800 px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold mb-4 flex items-center gap-2"
          >
            <Check className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>La respuesta era: <strong>{question.options[question.correct_index]}</strong></span>
          </motion.div>
        ) : wrongAttempts > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="bg-danger-50 border border-danger-200 text-danger-700 px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold mb-4 flex items-center gap-2"
          >
            <TriangleAlert className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>Opción incorrecta. Revisa el diario y los vitales. ¡Queda {MAX_WRONG_ATTEMPTS - wrongAttempts} intento crítico!</span>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="mb-3 sm:mb-8 relative z-10 flex-1 flex flex-col w-full"
          >
            <h3 className="text-lg sm:text-2xl md:text-3xl font-bold text-muted-800 mb-3 sm:mb-6 leading-tight tracking-tight">
              {question.question || question.q}
            </h3>

            {/* Shock Room options use clean Outfit sans-serif (GUIA_ESTETICA §3 & DEFICIENCIAS C3) */}
            <div className="flex flex-col gap-2 sm:gap-3 overflow-y-auto pr-1 sm:pr-2">
              {question.options.map((opt: string, idx: number) => {
                const st = optionState(idx);
                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(idx)}
                    disabled={locked || wrongPicks.includes(idx)}
                    className={`paper-sheet p-3 sm:p-4 text-left transition-all group flex items-center gap-2.5 sm:gap-4 border-2 flex-shrink-0 ${
                      st === 'right' ? 'border-success-400 bg-success-50'
                        : st === 'wrong' ? 'border-danger-300 bg-danger-50'
                        : 'border-muted-100 hover:border-success-300 hover:bg-success-50/40'
                    }`}
                  >
                    <span className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full border-2 flex items-center justify-center font-bold text-xs sm:text-sm transition-colors flex-shrink-0 ${
                      st === 'right' ? 'border-success-500 bg-success-500 text-white'
                        : st === 'wrong' ? 'border-danger-400 bg-danger-400 text-white'
                        : 'border-muted-200 text-muted-500 group-hover:border-success-400 group-hover:text-success-600'
                    }`}>
                      {st === 'right' ? <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />
                        : st === 'wrong' ? <X className="w-4 h-4" strokeWidth={3} aria-hidden="true" />
                        : String.fromCharCode(65 + idx)}
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-muted-700 group-hover:text-muted-900 leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="mt-3 sm:mt-6 pt-3 sm:pt-5 border-t-2 border-muted-100 flex flex-wrap gap-2.5 opacity-75">
          <span className="text-label font-black text-muted-500 uppercase tracking-widest block w-full mb-1">Hallazgos registrados en el diario:</span>
          {dossierItems.slice(-3).map((item, idx) => (
            <span key={idx} className="text-xs bg-muted-50 px-3 py-1 rounded-full border border-muted-200 text-muted-600 font-medium">
              {item.card_text.length > 40 ? `${item.card_text.slice(0, 40)}...` : item.card_text}
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
