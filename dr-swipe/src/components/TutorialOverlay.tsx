import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import { FileText, Heart, Award, Hand, X, ClipboardCheck } from 'lucide-react';

interface TutorialOverlayProps {
  onComplete: () => void;
}

interface Slide {
  icon: typeof FileText;
  title: string;
  body: string;
  hint: string;
  practice?: boolean;
}

const SLIDES: Slide[] = [
  {
    icon: FileText,
    title: 'Tu Diario de Guardia.',
    body: 'Cada paciente es una historia. Desliza a la derecha para ACEPTAR los hallazgos que explican el caso, y a la izquierda para DESCARTAR lo irrelevante. Tu criterio es la mejor medicina.',
    hint: '← Descartar  |  Aceptar →',
  },
  {
    icon: Hand,
    title: 'Practica el gesto.',
    body: 'Mujer de 28 años con cefalea súbita. Arrastra cada carta o usa los botones.',
    hint: 'Sin puntos ni reloj: solo práctica',
    practice: true,
  },
  {
    icon: Heart,
    title: 'Cuida tus Notas.',
    body: 'Los errores en el diagnóstico drenan la Vitalidad del paciente. Mantén tu enfoque: las notas impecables salvan vidas y mantienen tu guardia bajo control.',
    hint: 'Error −15 · Letal −40 y −1000 pts · Acierto +8 Vitalidad',
  },
  {
    icon: Award,
    title: 'Colecciona Logros.',
    body: 'Una racha de aciertos te premia con Caja de Suministros. Tus créditos pagan pistas, deshacer y fundas de carta en la Tienda del Códex; cumple la meta diaria para ganar más.',
    hint: 'Racha x8 = Premio · Meta diaria = +60 cr.',
  },
];

const PRACTICE_CARDS: { text: string; expected: 'keep' | 'discard'; why: string }[] = [
  { text: 'Rigidez de nuca y fotofobia.', expected: 'keep', why: 'Explica el caso: sugiere hemorragia subaracnoidea o meningitis.' },
  { text: 'Prefiere el café sin azúcar.', expected: 'discard', why: 'No cambia nada del caso: se descarta.' },
];

const PracticeDeck: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const card = PRACTICE_CARDS[index];
  const done = index >= PRACTICE_CARDS.length;

  const decide = (direction: 'left' | 'right') => {
    if (!card) return;
    const ok = (direction === 'right') === (card.expected === 'keep');
    if (!ok) {
      setFeedback({ ok: false, text: card.expected === 'keep' ? 'Casi: este dato sí explica el caso. Acéptalo (derecha).' : 'Casi: este dato no aporta. Descártalo (izquierda).' });
      return;
    }
    setFeedback({ ok: true, text: card.why });
    const next = index + 1;
    setIndex(next);
    if (next >= PRACTICE_CARDS.length) onDone();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') decide('left');
      if (e.key === 'ArrowRight') decide('right');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 80) decide('right');
    else if (info.offset.x < -80) decide('left');
  };

  return (
    <div className="mb-5">
      <div className="relative h-28 flex items-center justify-center mb-3">
        <AnimatePresence mode="popLayout">
          {!done && (
            <motion.div
              key={index}
              drag="x"
              dragSnapToOrigin
              onDragEnd={onDragEnd}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, x: card.expected === 'keep' ? 200 : -200, rotate: card.expected === 'keep' ? 12 : -12 }}
              className="w-full max-w-[16rem] h-24 rounded-2xl border-2 border-thistle bg-surface shadow-lg flex items-center justify-center px-4 text-base font-semibold text-muted-800 cursor-grab active:cursor-grabbing touch-none"
              role="article"
              aria-label={`Carta de práctica: ${card.text}`}
            >
              {card.text}
            </motion.div>
          )}
          {done && (
            <motion.p key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm font-black text-success-600 uppercase tracking-wider">
              ¡Listo! Ya sabes deslizar.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      {!done && (
        <div className="flex justify-center gap-6 mb-3">
          <button type="button" onClick={() => decide('left')} aria-label="Descartar carta de práctica" className="w-12 h-12 rounded-full bg-surface border border-muted-200 shadow text-accent-alert flex items-center justify-center">
            <X className="w-6 h-6" strokeWidth={3} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => decide('right')} aria-label="Aceptar carta de práctica" className="w-12 h-12 rounded-full bg-surface border border-muted-200 shadow text-primary flex items-center justify-center">
            <ClipboardCheck className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>
      )}
      <p role="status" className={`min-h-[2.5rem] text-xs font-bold leading-snug ${feedback ? (feedback.ok ? 'text-success-700' : 'text-danger-600') : 'text-muted-400'}`}>
        {feedback?.text ?? `Carta ${index + 1} de ${PRACTICE_CARDS.length}`}
      </p>
    </div>
  );
};

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({ onComplete }) => {
  const [current, setCurrent] = useState(0);
  const [practiceDone, setPracticeDone] = useState(false);
  const isLast = current === SLIDES.length - 1;
  const slide = SLIDES[current];
  const blocked = !!slide.practice && !practiceDone;

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center overflow-y-auto overscroll-contain bg-paper/90 backdrop-blur-md p-6">
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid z-0" />

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="paper-sheet p-6 sm:p-12 max-w-md w-full text-center shadow-2xl relative overflow-hidden bg-surface my-auto shrink-0"
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 sm:w-48 h-7 sm:h-10 washi-tape -rotate-1 shadow-sm border-x-2 border-surface/40 z-20" />

        <span className="text-primary block mb-6 sm:mb-8 text-label sm:text-caption font-black tracking-[0.28em] uppercase">
          Guía de Estudio · {current + 1}/{SLIDES.length}
        </span>

        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0, x: 50, rotate: 5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={{ opacity: 0, x: -50, rotate: -5 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="px-2"
          >
            <div className="w-20 sm:w-28 h-20 sm:h-28 mx-auto mb-4 sm:mb-8 rounded-3xl bg-primary/10 border-2 border-lilac flex items-center justify-center text-primary shadow-sm">
              <slide.icon className="w-10 sm:w-14 h-10 sm:h-14" aria-hidden="true" />
            </div>
            <h3 className="text-2xl sm:text-4xl font-bold text-muted-800 mb-4 sm:mb-5 tracking-tighter leading-tight">
              {slide.title}
            </h3>
            <p className={`text-muted-600 leading-relaxed text-sm sm:text-base font-medium px-2 sm:px-4 ${slide.practice ? 'mb-4' : 'mb-6 sm:mb-8'}`}>
              {slide.body}
            </p>

            {slide.practice ? <PracticeDeck onDone={() => setPracticeDone(true)} /> : (
              <div className="relative py-4 sm:py-5 px-3 sm:px-4 bg-muted-50 border-2 border-dashed border-muted-200 rounded-2xl mb-6 sm:mb-8">
                <p className="text-label sm:text-caption font-black text-primary uppercase tracking-[0.18em] relative z-10">
                  {slide.hint}
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Progress Dots */}
        <div className="flex gap-2 sm:gap-3 justify-center mb-6 sm:mb-8">
          {SLIDES.map((_, i) => (
            <motion.div
              key={i}
              animate={{ scale: i === current ? 1.2 : 1 }}
              className={`w-2 sm:w-3 h-2 sm:h-3 rounded-full transition-colors duration-300 ${i === current ? 'bg-primary' : 'bg-muted-200'}`}
            />
          ))}
        </div>

        <button
          onClick={() => (isLast ? onComplete() : setCurrent((s) => s + 1))}
          disabled={blocked}
          className="marker-btn w-full py-4 sm:py-5 text-base sm:text-lg group disabled:opacity-40"
        >
          <span className="flex items-center justify-center gap-2 sm:gap-3">
            {isLast ? 'A LA GUARDIA' : blocked ? 'DESLIZA LAS CARTAS' : 'SIGUIENTE'}
          </span>
        </button>

        {(current === 0 || blocked) && (
          <button
            onClick={onComplete}
            className="mt-4 px-4 py-3 text-label font-black tracking-[0.3em] text-muted-500 hover:text-danger-500 transition-colors uppercase"
          >
            — SALTAR TUTORIAL —
          </button>
        )}
      </motion.div>
    </div>
  );
};
