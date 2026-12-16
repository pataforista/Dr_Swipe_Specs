import React from 'react';
import { motion } from 'framer-motion';
import { Zap, Coins, ChevronRight, Brain } from 'lucide-react';
import type { SessionMetrics } from '../../types/game';
import type { SpecialtyResult } from '../../utils/sessionEngine';
import { SPECIALTY_LABELS } from '../../utils/codexStats';

interface PerformanceReviewProps {
  metrics: SessionMetrics;
  /** Per-specialty grades, shown for the ENARM simulation (E5). */
  specialties?: SpecialtyResult[];
  mode: 'victory' | 'failure';
  onClose: () => void;
}

const STAMP_VARIANTS = {
  hidden: { scale: 3, opacity: 0, rotate: -20 },
  visible: {
    scale: 1,
    opacity: 1,
    rotate: -12,
    transition: { type: 'spring' as const, stiffness: 300, damping: 20, delay: 0.1 }
  }
};

const ITEM_VARIANTS = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 }
};

export const PerformanceReview: React.FC<PerformanceReviewProps> = ({ metrics, specialties, mode, onClose }) => {
  const isVictory = mode === 'victory';

  const gradeColors = {
    'S': 'text-gold-500 border-gold-500',
    'A': 'text-success-500 border-success-500',
    'B': 'text-study-500 border-study-500',
    'C': 'text-danger-500 border-danger-500'
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center overflow-y-auto overscroll-contain p-4 sm:p-6 bg-paper/90 backdrop-blur-sm">
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="paper-sheet w-full max-w-md bg-surface rounded-3xl shadow-2xl overflow-hidden relative my-auto shrink-0"
      >
        {/* Top Tape */}
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-32 h-8 washi-tape rotate-2 z-10" />

        <div className="p-6 sm:p-8 relative">
          {/* 1. Grade Stamp (Delay: 0ms) — kawaii rubber stamp SVG frame */}
          <motion.div
            variants={STAMP_VARIANTS}
            initial="hidden"
            animate="visible"
            className={`absolute top-5 right-5 w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center text-4xl sm:text-5xl font-black lettering opacity-95 ${gradeColors[metrics.grade]}`}
          >
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
              <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="3.5" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
              <path d="M50 8 L52 13 L57 13 L53 16 L54.5 21 L50 18 L45.5 21 L47 16 L43 13 L48 13 Z" fill="currentColor" opacity="0.85" />
            </svg>
            <span className="relative z-10 mt-1">{metrics.grade}</span>
          </motion.div>

          {/* 2. Title (Delay: 200ms) */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-8 pr-20"
          >
            <span className="text-label font-black uppercase tracking-[0.2em] text-muted-500 block mb-1">
              EXPEDIENTE CERRADO
            </span>
            <h2 className={`text-3xl sm:text-4xl font-black tracking-tight leading-none ${isVictory ? 'text-muted-800' : 'text-danger-600'}`}>
              {isVictory ? 'Guardia Superada' : 'Turno Complicado'}
            </h2>
          </motion.div>

          <motion.div
            variants={{ visible: { transition: { staggerChildren: 0.15, delayChildren: 0.4 } } }}
            initial="hidden"
            animate="visible"
            className="space-y-6"
          >
            {/* 3 & 4. Rewards */}
            <motion.div variants={ITEM_VARIANTS} className="flex gap-4">
              <div className="flex-1 bg-gold-50 rounded-2xl p-4 border border-gold-100 flex flex-col items-center justify-center">
                <Zap className="w-6 h-6 text-gold-500 mb-1" />
                <span className="text-2xl font-black text-gold-600 lettering tabular-nums">+{metrics.xpEarned}</span>
                <span className="text-label font-bold text-gold-700 uppercase tracking-widest">XP Ganada</span>
              </div>
              <div className="flex-1 bg-success-50 rounded-2xl p-4 border border-success-100 flex flex-col items-center justify-center">
                <Coins className="w-6 h-6 text-success-500 mb-1" />
                <span className="text-2xl font-black text-success-600 lettering tabular-nums">+{metrics.coinsEarned}</span>
                <span className="text-label font-bold text-success-700 uppercase tracking-widest">Monedas</span>
              </div>
            </motion.div>

            {/* 5. Metrics Cards */}
            <motion.div variants={ITEM_VARIANTS} className="grid grid-cols-3 gap-2">
              <div className="bg-muted-50 p-3 rounded-xl border border-muted-100 flex flex-col items-center text-center">
                <span className="text-xl font-black text-muted-700 lettering tabular-nums">{Math.round(metrics.precision * 100)}%</span>
                <span className="text-label font-bold text-muted-500 uppercase tracking-wider leading-tight mt-1">Precisión<br/>Clínica</span>
              </div>
              <div className="bg-muted-50 p-3 rounded-xl border border-muted-100 flex flex-col items-center text-center">
                <span className="text-xl font-black text-muted-700 lettering tabular-nums">x{metrics.maxCombo}</span>
                <span className="text-label font-bold text-muted-500 uppercase tracking-wider leading-tight mt-1">Combo<br/>Máximo</span>
              </div>
              <div className="bg-muted-50 p-3 rounded-xl border border-muted-100 flex flex-col items-center text-center">
                <span className="text-xl font-black text-muted-700 lettering tabular-nums">{metrics.casesCompleted}/{metrics.casesCompleted + metrics.casesFailed}</span>
                <span className="text-label font-bold text-muted-500 uppercase tracking-wider leading-tight mt-1">Pacientes<br/>Estables</span>
              </div>
            </motion.div>

            {specialties && specialties.length > 0 && (
              <motion.div variants={ITEM_VARIANTS} className="bg-muted-50 rounded-2xl border border-muted-100 p-4">
                <span className="text-label font-black uppercase tracking-[0.2em] text-muted-500 block mb-2">Simulacro ENARM · por especialidad</span>
                <ul className="flex flex-col gap-1.5">
                  {specialties.map(row => (
                    <li key={row.specialty} className="flex items-center gap-2 text-sm">
                      <span className={`w-7 h-7 rounded-full border-2 flex items-center justify-center font-black text-xs flex-shrink-0 ${gradeColors[row.grade]}`}>{row.grade}</span>
                      <span className="font-bold text-muted-700 flex-1 min-w-0 truncate">{SPECIALTY_LABELS[row.specialty]}</span>
                      <span className="text-xs font-bold text-muted-500 tabular-nums">{Math.round(row.precision * 100)}%{row.failed > 0 && ' · perdido'}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}

            {/* 6. SRS Hook */}
            <motion.div variants={ITEM_VARIANTS} className="bg-study-50 border-l-4 border-study-500 p-4 rounded-r-xl">
              <div className="flex items-start gap-3">
                <Brain className="w-5 h-5 text-study-500 flex-shrink-0 mt-0.5" />
                <div>
                  {metrics.casesScheduledAhead > 0 ? (
                    <>
                      <p className="text-sm font-bold text-study-900">
                        {metrics.casesScheduledAhead} {metrics.casesScheduledAhead === 1 ? 'caso' : 'casos'} para repasar
                      </p>
                      <p className="text-xs font-medium text-study-700 mt-0.5 leading-tight">
                        {metrics.casesScheduledAhead === 1 ? 'Volverá' : 'Volverán'} pronto en «Repaso pendiente» para fijar lo que costó.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-bold text-study-900">Nada urgente que repasar</p>
                      <p className="text-xs font-medium text-study-700 mt-0.5 leading-tight">
                        Los casos de hoy volverán en unos días, espaciados, para que no se olviden.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </motion.div>

            {/* 7. Action Button — unified paper-and-ink marker button (C1) */}
            <motion.div variants={ITEM_VARIANTS} className="pt-2">
              <button
                onClick={onClose}
                className="marker-btn w-full py-4 text-base flex items-center justify-center gap-2 group"
              >
                <span>Regresar al Menú</span>
                <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </motion.div>

          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
