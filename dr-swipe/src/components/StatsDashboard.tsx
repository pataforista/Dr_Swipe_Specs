import React from 'react';
import { motion } from 'framer-motion';
import { X, Trophy, FileCheck, TrendingUp, AlertCircle, Target, type LucideIcon } from 'lucide-react';
import { useCodexStore } from '../store/useCodexStore';
import { internSpriteUrl } from '../utils/dialogEngine';
interface StatsDashboardProps {
  onClose: () => void;
}

const RANK_THRESHOLDS = [
  { min: 0, label: 'ESTUDIANTE MÉDICO' },
  { min: 500, label: 'INTERNO DE GUARDIA' },
  { min: 2000, label: 'MÉDICO RESIDENTE' },
  { min: 5000, label: 'ESPECIALISTA' },
  { min: 10000, label: 'JEFE DE ENSEÑANZA' },
  { min: 25000, label: 'DIRECTOR MÉDICO' },
];

function getRank(xp: number) {
  let rank = RANK_THRESHOLDS[0].label;
  for (const t of RANK_THRESHOLDS) {
    if (xp >= t.min) rank = t.label;
  }
  return rank;
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({ onClose }) => {
  const { stats } = useCodexStore();

  const totalSwipes = stats.correct_swipes + stats.mistakes;
  const accuracy = totalSwipes > 0
    ? Math.round((stats.correct_swipes / totalSwipes) * 100)
    : 0;

  const rank = getRank(stats.xp);
  const nextThreshold = RANK_THRESHOLDS.find(t => t.min > stats.xp);
  const xpProgress = nextThreshold
    ? Math.min(100, Math.round((stats.xp / nextThreshold.min) * 100))
    : 100;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 40 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 40 }}
      className="paper-sheet p-6 sm:p-10 md:p-14 max-w-md w-full text-left shadow-2xl relative overflow-hidden bg-white mx-4 my-auto shrink-0"
    >
      {/* Paper texture overlay (Dot Grid) */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid z-0" />

      {/* Washi Tape Header */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 sm:w-48 h-7 sm:h-10 washi-tape -rotate-1 shadow-sm border-x-2 border-white/40 z-20" />

      {/* Header */}
      <div className="flex justify-between items-center mb-6 sm:mb-8 pt-4 sm:pt-6 relative z-10 gap-2">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="text-xs sm:text-[12px] font-black tracking-[0.3em] sm:tracking-[0.4em] text-primary/60 uppercase lettering">
            LIBRETA DE LOGROS
          </span>
          <div className="h-1 w-20 sm:w-24 bg-cyan-100 rounded-full" />
        </div>
        <button
          onClick={onClose}
          className="w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-2xl bg-slate-50 border-2 border-white shadow-sm text-slate-500 hover:text-rose-400 transition-colors flex-shrink-0"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
        </button>
      </div>

      {/* Rank badge */}
      <div className="flex items-center gap-4 sm:gap-5 mb-5 sm:mb-7 p-4 sm:p-6 bg-slate-50 rounded-[1.8rem] sm:rounded-[2.2rem] border-2 border-white shadow-inner relative overflow-hidden">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white border-2 border-[#CBC0D3] overflow-hidden shadow-sm flex-shrink-0">
          <img
            src={internSpriteUrl('active')}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <span className="text-xs font-black text-slate-500 uppercase tracking-[0.22em] block mb-1 lettering">RANGO ACTUAL</span>
          <span className="text-base sm:text-xl font-bold text-slate-800 lettering tracking-tight break-words block">{rank}</span>
          <span className="text-[11px] font-bold text-slate-500 mt-0.5 block">
            {stats.total_sessions} {stats.total_sessions === 1 ? 'guardia jugada' : 'guardias jugadas'}
          </span>
        </div>
      </div>

      {/* XP progress */}
      <div className="mb-5 sm:mb-7 px-1 sm:px-2 relative z-10">
        <div className="flex justify-between mb-2 items-end gap-2">
          <span className="text-xs font-black text-slate-500 uppercase tracking-[0.25em] lettering">
            {nextThreshold ? `SIGUIENTE: ${nextThreshold.label}` : 'RANGO MÁXIMO'}
          </span>
          <span className="text-xs font-bold text-primary italic lettering whitespace-nowrap">
            {nextThreshold ? `${stats.xp.toLocaleString()} / ${nextThreshold.min.toLocaleString()} XP` : `${stats.xp.toLocaleString()} XP`}
          </span>
        </div>
        <div className="w-full h-3 sm:h-4 bg-slate-100 rounded-full overflow-hidden border-2 border-white p-0.5 shadow-inner">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${xpProgress}%` }}
            transition={{ duration: 1.5, type: 'spring', bounce: 0.2 }}
            className="h-full bg-primary rounded-full shadow-sm"
          />
        </div>
      </div>

      {/* Stats 2x2 grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-5 sm:mb-7 relative z-10">
        <StatCard label="RESUELTOS" value={stats.cases_solved} icon={FileCheck} color="primary" />
        <StatCard label="MEJOR CASO" value={stats.best_score ?? 0} icon={Trophy} color="secondary" />
        <StatCard label="ACIERTOS" value={stats.correct_swipes} icon={TrendingUp} color="primary" />
        <StatCard label="FALLOS" value={stats.mistakes} icon={AlertCircle} color="accent-alert" />
      </div>

      {/* Accuracy Metric */}
      <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-[1.8rem] sm:rounded-[2.5rem] p-4 sm:p-8 relative z-10">
        <div className="flex justify-between items-center mb-3 sm:mb-6 px-1 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Target className="w-5 h-5 sm:w-6 sm:h-6 text-slate-500 flex-shrink-0" aria-hidden="true" />
            <span className="text-xs text-slate-500 uppercase tracking-[0.25em] sm:tracking-[0.4em] font-black lettering">PRECISIÓN</span>
          </div>
          <span className="text-2xl sm:text-3xl text-slate-700 font-bold lettering italic flex-shrink-0">{accuracy}%</span>
        </div>
        <div className="w-full h-3 sm:h-4 bg-slate-100 rounded-full overflow-hidden border-2 border-white p-0.5 shadow-inner">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${accuracy}%` }}
            transition={{ duration: 2, delay: 0.5, type: 'spring' }}
            className={`h-full rounded-full ${
              accuracy >= 80 ? 'bg-emerald-400' :
              accuracy >= 60 ? 'bg-amber-400' : 'bg-rose-400'
            }`}
          />
        </div>
      </div>

      <div className="mt-6 sm:mt-8 flex justify-center relative z-10">
         <button onClick={onClose} className="marker-btn py-4 sm:py-5 px-8 sm:px-16 text-base sm:text-xl">CERRAR DIARIO</button>
      </div>
    </motion.div>
  );
};

const StatCard: React.FC<{
  label: string;
  value: string | number;
  icon: LucideIcon;
  color: 'primary' | 'secondary' | 'accent-alert';
}> = ({ label, value, icon: Icon, color }) => {
  return (
    <div className="bg-white border-2 border-slate-100 rounded-[1.5rem] sm:rounded-[2.2rem] p-4 sm:p-6 flex flex-col justify-between shadow-sm relative overflow-hidden transition-all hover:border-primary/20 group cursor-default">
      <div className="flex justify-between items-start mb-2 sm:mb-3 gap-2">
        <span className="text-xs font-black text-slate-500 uppercase tracking-[0.25em] sm:tracking-[0.3em] lettering leading-tight">{label}</span>
        <span className="opacity-60 group-hover:opacity-100 transition-opacity flex-shrink-0"><Icon className="w-4 h-4 sm:w-5 sm:h-5 text-slate-500" aria-hidden="true" /></span>
      </div>
      <div className="flex items-baseline gap-1.5 relative z-10">
        <span className={`text-2xl sm:text-3xl font-bold lettering tracking-tighter ${
          color === 'primary' ? 'text-primary' : color === 'secondary' ? 'text-secondary' : 'text-rose-500'
        }`}>{value.toLocaleString()}</span>
      </div>
    </div>
  );
};
