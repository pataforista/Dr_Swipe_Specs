import React from 'react';
import { motion } from 'framer-motion';
import { Trophy, Zap, Coins, BookOpen, Handshake } from 'lucide-react';
import type { EnarmPearl } from '../../types/game';
import { useCountUp } from '../../hooks/useCountUp';
import { MENTOR_NAMES, mentorSpriteUrl, type MentorLine } from '../../utils/dialogEngine';

interface LootScreenProps {
  score: number;
  xpTotal: number;
  coins: number;
  isPerfect: boolean;
  /** Coins added on top of `coins` for a perfect round (already paid out). */
  perfectBonus?: number;
  onContinue: () => void;
  pearl?: EnarmPearl;
  feedbackHistoryCount?: number;
  onViewRetro?: () => void;
  /** Comment from Dra. Navarro / Dr. Vázquez on how the case went. */
  mentorLine?: MentorLine;
  /** Favores del Adjunto earned by this case (they pay for a revive). */
  favorsGained?: number;
  /** Label of the main button: the next patient, or closing the shift. */
  continueLabel?: string;
}

export const LootScreen: React.FC<LootScreenProps> = ({ 
  score, xpTotal, coins, isPerfect, perfectBonus = 0, onContinue, pearl, feedbackHistoryCount = 0, onViewRetro, mentorLine, favorsGained = 0, continueLabel = 'COBRAR Y CONTINUAR'
}) => {
  const xpShown = useCountUp(xpTotal, 900, 350);
  const coinsTotal = coins + (isPerfect ? perfectBonus : 0);
  const coinsShown = useCountUp(coinsTotal, 900, 700);
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.9, y: 30 }} 
      animate={{ opacity: 1, scale: 1, y: 0 }} 
      className="paper-sheet p-6 sm:p-10 short:p-5 short:sm:p-6 max-w-md w-full text-center shadow-2xl relative mx-4 bg-white overflow-hidden"
    >
      {/* Background patterns */}
      <div className="absolute inset-0 medical-grid opacity-[0.03] pointer-events-none" />
      <div className="absolute top-0 left-0 right-0 h-2 bg-secondary" />

      {/* Header Container */}
      <div className="relative z-10 mb-6 sm:mb-8 short:mb-4 short:sm:mb-4">
        <motion.div 
          initial={{ rotate: -10, scale: 0 }}
          animate={{ rotate: 5, scale: 1 }}
          transition={{ type: 'spring', delay: 0.2 }}
          className="w-20 sm:w-24 h-20 sm:h-24 short:w-14 short:h-14 short:sm:w-14 short:sm:h-14 short:rounded-2xl bg-amber-100 rounded-[2rem] flex items-center justify-center mx-auto mb-4 short:mb-2 border-4 border-white shadow-lg"
        >
          <Trophy className="w-10 sm:w-12 h-10 sm:h-12 short:w-7 short:h-7 short:sm:w-7 short:sm:h-7 text-amber-600" aria-hidden="true" />
        </motion.div>
        <h2 className="text-4xl sm:text-5xl short:text-3xl short:sm:text-4xl font-black text-slate-800 lettering uppercase tracking-tight">Botín de Guardia</h2>
        <div className="h-1 w-24 bg-amber-200 mx-auto mt-2 rounded-full" />
        {mentorLine && (
          <div className="mt-4 short:mt-3 flex items-center justify-center gap-2.5 text-left bg-[#FEFAFF] border border-[#E7E2F0] rounded-2xl px-3.5 py-2.5">
            <img
              src={mentorSpriteUrl(mentorLine.quien, isPerfect ? 'happy' : 'neutral') ?? undefined}
              alt=""
              className="w-11 h-11 rounded-full bg-white border-2 border-[#CBC0D3] object-cover flex-shrink-0 shadow-sm"
            />
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed italic normal-case">
              <span className="not-italic font-black text-slate-700">{MENTOR_NAMES[mentorLine.quien]}: </span>
              {mentorLine.texto}
            </p>
          </div>
        )}
      </div>

      {/* Items List */}
      <div className="bg-slate-50 p-5 sm:p-8 short:p-3 short:sm:p-4 rounded-[2.5rem] short:rounded-[1.75rem] mb-6 sm:mb-8 short:mb-3 short:sm:mb-3 border-2 border-dashed border-slate-200 relative z-10 flex flex-col gap-4 short:gap-2">
        {/* Experience Item */}
        <div className="flex justify-between items-center group">
          <div className="flex items-center gap-3">
            <span className="bg-white w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-xl shadow-sm border border-slate-100 text-amber-500"><Zap className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" /></span>
            <div className="text-left">
              <span className="text-xs font-black uppercase text-slate-500 block tracking-widest leading-none">Experiencia</span>
              <span className="text-sm sm:text-base font-bold text-slate-600">Puntaje: {score}{xpTotal !== score ? ' × racha diaria' : ''}</span>
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-primary lettering">+{xpShown}</span>
        </div>

        <div className="h-px w-full bg-slate-200/50" />

        {/* Coins Item */}
        <div className="flex justify-between items-center group">
          <div className="flex items-center gap-3">
             <span className="bg-white w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-xl shadow-sm border border-slate-100 text-amber-500"><Coins className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" /></span>
             <div className="text-left">
               <span className="text-xs font-black uppercase text-slate-500 block tracking-widest leading-none">Monedas</span>
               <span className="text-sm sm:text-base font-bold text-slate-600">Créditos de hospital</span>
             </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-secondary lettering">+{coinsShown}</span>
        </div>

        {isPerfect && (
          <div className="mt-2 bg-emerald-100 text-emerald-700 px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-widest border border-emerald-200 animate-pulse">
            Incluye bono de Guardia Perfecta: +{perfectBonus} créditos
          </div>
        )}
        {/* Shown here as well as in a toast: the toast is dropped as soon as the
            next patient's file opens. */}
        {favorsGained > 0 && (
          <div className="bg-white text-slate-600 px-4 py-2 rounded-2xl text-xs font-bold border border-[#E7E2F0] flex items-center justify-center gap-2">
            <Handshake className="w-4 h-4 text-emerald-600 flex-shrink-0" aria-hidden="true" />
            +{favorsGained} {favorsGained === 1 ? 'Favor' : 'Favores'} del Adjunto: pagan el rescate si pierdes a un paciente
          </div>
        )}
      </div>

      {/* ENARM Pearl Display */}
      {pearl && (
        <div className="bg-amber-50/70 p-4 sm:p-5 short:p-3 rounded-[2rem] border border-amber-100 text-left mb-6 short:mb-3 relative overflow-hidden z-10">
          <div className="absolute top-3 right-3 text-amber-500/30"><BookOpen className="w-4 h-4" aria-hidden="true" /></div>
          <span className="text-xs font-black uppercase text-amber-600 block tracking-widest mb-1 leading-none">Perla ENARM Desbloqueada</span>
          <h4 className="text-sm sm:text-base font-black text-slate-800 mb-1 leading-snug">{pearl.title}</h4>
          <p className="text-xs text-slate-600 leading-relaxed">{pearl.text}</p>
          {pearl.gpc_ref && <span className="text-xs font-bold text-slate-500 mt-2 block">GPC: {pearl.gpc_ref}</span>}
        </div>
      )}

      {/* Utility Message */}
      <div className="mb-6 sm:mb-8 px-4 relative z-10 short:hidden">
        <p className="text-xs text-slate-500 leading-relaxed font-bold lettering uppercase tracking-wide">
          "Usa tus monedas para ESCANEAR cartas difíciles en futuras consultas. Un buen médico invierte en sus herramientas."
        </p>
      </div>

      {/* Call to Action */}
      <div className="relative z-10 flex flex-col gap-3">
        {onViewRetro && feedbackHistoryCount > 0 && (
          <button 
            onClick={onViewRetro} 
            className="marker-btn w-full py-3 sm:py-4 text-sm sm:text-base !bg-slate-700 hover:!bg-slate-800"
          >
            VER REPASO DE CARTAS
          </button>
        )}
        <button 
          onClick={onContinue} 
          className="marker-btn w-full py-4 sm:py-5 short:py-3 short:sm:py-3 text-base sm:text-xl short:sm:text-base group shadow-amber-100/50"
        >
          {continueLabel}
        </button>
      </div>

      {/* Decorative Washi Tape */}
      <div className="absolute bottom-4 -right-10 w-40 h-8 bg-teal-100 -rotate-12 opacity-40" />
    </motion.div>
  );
};
