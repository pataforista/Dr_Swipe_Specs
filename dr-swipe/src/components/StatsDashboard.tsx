import React from 'react';
import { motion } from 'framer-motion';
import { X, Trophy, FileCheck, TrendingUp, AlertCircle, Target, type LucideIcon } from 'lucide-react';
import { useCodexStore } from '../store/useCodexStore';
import { internSpriteUrl } from '../utils/dialogEngine';
import { rankFor, nextRank, rankProgress } from '../utils/rankEngine';

interface StatsDashboardProps {
  onClose: () => void;
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({ onClose }) => {
  const { stats } = useCodexStore();

  const totalSwipes = stats.correct_swipes + stats.mistakes;
  const accuracy = totalSwipes > 0
    ? Math.round((stats.correct_swipes / totalSwipes) * 100)
    : 0;

  const rank = rankFor(stats.xp).label;
  const nextThreshold = nextRank(stats.xp);
  const xpProgress = rankProgress(stats.xp);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 40 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 40 }}
      className="paper-sheet p-6 sm:p-10 md:p-14 max-w-md w-full text-left shadow-2xl relative overflow-hidden bg-surface mx-4 my-auto shrink-0"
    >
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid z-0" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 sm:w-48 h-7 sm:h-10 washi-tape -rotate-1 shadow-sm border-x-2 border-surface/40 z-20" />

      {/* Header */}
      <div className="flex justify-between items-center mb-6 sm:mb-8 pt-4 sm:pt-6 relative z-10 gap-2">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="text-label sm:text-caption font-black tracking-[0.25em] text-primary/70 uppercase">
            DIARIO DE GUARDIA
          </span>
          <div className="h-1 w-20 sm:w-24 bg-lilac rounded-full" />
        </div>
        <button
          onClick={onClose}
          className="w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-2xl bg-muted-50 border-2 border-surface shadow-sm text-muted-500 hover:text-danger-400 transition-colors flex-shrink-0"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
        </button>
      </div>

      {/* Rank badge */}
      <div className="flex items-center gap-4 sm:gap-5 mb-5 sm:mb-7 p-4 sm:p-6 bg-muted-50 rounded-[1.8rem] sm:rounded-[2.2rem] border-2 border-surface shadow-inner relative overflow-hidden">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white border-2 border-thistle overflow-hidden shadow-sm flex-shrink-0">
          <img
            src={internSpriteUrl('active')}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <span className="text-label font-black text-muted-500 uppercase tracking-[0.2em] block mb-1">RANGO ACTUAL</span>
          <span className="text-lg sm:text-xl font-black text-muted-800 lettering tracking-tight break-words block">{rank}</span>
          <span className="text-label font-bold text-muted-500 mt-0.5 block">
            {stats.total_sessions} {stats.total_sessions === 1 ? 'guardia jugada' : 'guardias jugadas'}
          </span>
        </div>
      </div>

      {/* XP progress */}
      <div className="mb-5 sm:mb-7 px-1 sm:px-2 relative z-10">
        <div className="flex justify-between mb-2 items-end gap-2">
          <span className="text-label font-black text-muted-500 uppercase tracking-[0.18em]">
            {nextThreshold ? `SIGUIENTE: ${nextThreshold.label}` : 'RANGO MÁXIMO'}
          </span>
          <span className="text-xs font-bold text-primary whitespace-nowrap tabular-nums">
            {nextThreshold ? `${stats.xp.toLocaleString()} / ${nextThreshold.min.toLocaleString()} XP` : `${stats.xp.toLocaleString()} XP`}
          </span>
        </div>
        <div className="w-full h-3 sm:h-4 bg-muted-100 rounded-full overflow-hidden border-2 border-surface p-0.5 shadow-inner">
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
      <div className="bg-muted-50 border-2 border-dashed border-muted-200 rounded-[1.8rem] sm:rounded-[2.5rem] p-4 sm:p-8 relative z-10">
        <div className="flex justify-between items-center mb-3 sm:mb-6 px-1 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Target className="w-5 h-5 sm:w-6 sm:h-6 text-muted-500 flex-shrink-0" aria-hidden="true" />
            <span className="text-label text-muted-500 uppercase tracking-[0.22em] font-black">PRECISIÓN</span>
          </div>
          <span className="text-2xl sm:text-3xl text-muted-700 font-bold lettering tabular-nums flex-shrink-0">{accuracy}%</span>
        </div>
        <div className="w-full h-3 sm:h-4 bg-muted-100 rounded-full overflow-hidden border-2 border-surface p-0.5 shadow-inner">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${accuracy}%` }}
            transition={{ duration: 2, delay: 0.5, type: 'spring' }}
            className={`h-full rounded-full ${
              accuracy >= 80 ? 'bg-success-400' :
              accuracy >= 60 ? 'bg-gold-400' : 'bg-danger-400'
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
    <div className="bg-surface border-2 border-muted-100 rounded-[1.5rem] sm:rounded-[2.2rem] p-4 sm:p-6 flex flex-col justify-between shadow-sm relative overflow-hidden transition-all hover:border-primary/20 group cursor-default">
      <div className="flex justify-between items-start mb-2 sm:mb-3 gap-2">
        <span className="text-label font-black text-muted-500 uppercase tracking-[0.2em] leading-tight">{label}</span>
        <span className="opacity-60 group-hover:opacity-100 transition-opacity flex-shrink-0"><Icon className="w-4 h-4 sm:w-5 sm:h-5 text-muted-500" aria-hidden="true" /></span>
      </div>
      <div className="flex items-baseline gap-1.5 relative z-10">
        <span className={`text-2xl sm:text-3xl font-bold lettering tracking-tighter tabular-nums ${
          color === 'primary' ? 'text-primary' : color === 'secondary' ? 'text-secondary' : 'text-danger-500'
        }`}>{value.toLocaleString()}</span>
      </div>
    </div>
  );
};
