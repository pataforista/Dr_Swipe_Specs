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
      className="paper-sheet p-6 sm:p-10 short:p-5 short:sm:p-6 max-w-md w-full text-center shadow-2xl relative mx-4 bg-surface overflow-hidden"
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
          className="w-20 sm:w-24 h-20 sm:h-24 short:w-14 short:h-14 short:sm:w-14 short:sm:h-14 short:rounded-2xl bg-gold-100 rounded-[2rem] flex items-center justify-center mx-auto mb-4 short:mb-2 border-4 border-surface shadow-lg"
        >
          <Trophy className="w-10 sm:w-12 h-10 sm:h-12 short:w-7 short:h-7 short:sm:w-7 short:sm:h-7 text-gold-600" aria-hidden="true" />
        </motion.div>
        <h2 className="text-4xl sm:text-5xl short:text-3xl short:sm:text-4xl font-black text-muted-800 uppercase tracking-tight">Botín de Guardia</h2>
        <div className="h-1 w-24 bg-gold-200 mx-auto mt-2 rounded-full" />
        {mentorLine && (
          <div className="mt-4 short:mt-3 flex items-center justify-center gap-2.5 text-left bg-paper border border-lilac rounded-2xl px-3.5 py-2.5">
            <img
              src={mentorSpriteUrl(mentorLine.quien, isPerfect ? 'happy' : 'neutral') ?? undefined}
              alt=""
              className="w-11 h-11 rounded-full bg-white border-2 border-thistle object-cover flex-shrink-0 shadow-sm"
            />
            <p className="text-xs sm:text-sm text-muted-600 leading-relaxed normal-case">
              <span className="font-black text-muted-700">{MENTOR_NAMES[mentorLine.quien]}: </span>
              {mentorLine.texto}
            </p>
          </div>
        )}
      </div>

      {/* Items List */}
      <div className="bg-muted-50 p-5 sm:p-8 short:p-3 short:sm:p-4 rounded-[2.5rem] short:rounded-[1.75rem] mb-6 sm:mb-8 short:mb-3 short:sm:mb-3 border-2 border-dashed border-muted-200 relative z-10 flex flex-col gap-4 short:gap-2">
        {/* Experience Item */}
        <div className="flex justify-between items-center group">
          <div className="flex items-center gap-3">
            <span className="bg-surface w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-xl shadow-sm border border-muted-100 text-gold-500"><Zap className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" /></span>
            <div className="text-left">
              <span className="text-label font-black uppercase text-muted-500 block tracking-widest leading-none">Experiencia</span>
              <span className="text-sm sm:text-base font-bold text-muted-600">Puntaje: {score}{xpTotal !== score ? ' × racha diaria' : ''}</span>
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-primary lettering tabular-nums">+{xpShown}</span>
        </div>

        <div className="h-px w-full bg-muted-200/60" />

        {/* Coins Item */}
        <div className="flex justify-between items-center group">
          <div className="flex items-center gap-3">
             <span className="bg-surface w-10 sm:w-12 h-10 sm:h-12 flex items-center justify-center rounded-xl shadow-sm border border-muted-100 text-gold-500"><Coins className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" /></span>
             <div className="text-left">
               <span className="text-label font-black uppercase text-muted-500 block tracking-widest leading-none">Monedas</span>
               <span className="text-sm sm:text-base font-bold text-muted-600">Créditos de hospital</span>
             </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-secondary lettering tabular-nums">+{coinsShown}</span>
        </div>

        {isPerfect && (
          <div className="mt-2 bg-success-100 text-success-700 px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-widest border border-success-200 animate-pulse">
            Incluye bono de Guardia Perfecta: +{perfectBonus} créditos
          </div>
        )}
        {favorsGained > 0 && (
          <div className="bg-surface text-muted-600 px-4 py-2 rounded-2xl text-xs font-bold border border-lilac flex items-center justify-center gap-2">
            <Handshake className="w-4 h-4 text-success-600 flex-shrink-0" aria-hidden="true" />
            +{favorsGained} {favorsGained === 1 ? 'Favor' : 'Favores'} del Adjunto: pagan el rescate si pierdes a un paciente
          </div>
        )}
      </div>

      {/* ENARM Pearl Display */}
      {pearl && (
        <div className="bg-gold-50 p-4 sm:p-5 short:p-3 rounded-[2rem] border border-gold-100 text-left mb-6 short:mb-3 relative overflow-hidden z-10 -rotate-1">
          <div className="absolute top-3 right-3 text-gold-500/40"><BookOpen className="w-4 h-4" aria-hidden="true" /></div>
          <span className="text-label font-black uppercase text-gold-600 block tracking-widest mb-1 leading-none">Perla ENARM Desbloqueada</span>
          <h4 className="text-sm sm:text-base font-black text-muted-800 mb-1 leading-snug">{pearl.title}</h4>
          <p className="text-xs text-muted-600 leading-relaxed">{pearl.text}</p>
          {pearl.gpc_ref && <span className="text-xs font-bold text-muted-500 mt-2 block">GPC: {pearl.gpc_ref}</span>}
        </div>
      )}

      {/* Utility Message */}
      <div className="mb-6 sm:mb-8 px-4 relative z-10 short:hidden">
        <p className="text-xs text-muted-500 leading-relaxed font-semibold">
          Usa tus monedas para escanear cartas difíciles o desbloquear fundas en la Tienda del Códex.
        </p>
      </div>

      {/* Call to Action */}
      <div className="relative z-10 flex flex-col gap-3">
        {onViewRetro && feedbackHistoryCount > 0 && (
          <button
            onClick={onViewRetro}
            className="w-full py-3 sm:py-4 rounded-full bg-muted-100 hover:bg-muted-200 border-2 border-muted-200 text-muted-700 font-black uppercase tracking-wider text-xs sm:text-sm transition-colors"
          >
            VER REPASO DE CARTAS
          </button>
        )}
        <button
          onClick={onContinue}
          className="marker-btn w-full py-4 sm:py-5 short:py-3 short:sm:py-3 text-base sm:text-xl short:sm:text-base group"
        >
          {continueLabel}
        </button>
      </div>

      {/* Decorative Washi Tape */}
      <div className="absolute bottom-4 -right-10 w-40 h-8 bg-lilac -rotate-12 opacity-40" />
    </motion.div>
  );
};
