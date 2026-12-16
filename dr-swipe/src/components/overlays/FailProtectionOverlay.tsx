import React from 'react';
import { motion } from 'framer-motion';
import { internSpriteUrl } from '../../utils/dialogEngine';
import { useFocusTrap } from '../../hooks/useFocusTrap';

interface FailProtectionOverlayProps {
  error: string;
  livesRemaining: number;
  /** The failure came from the critical phase: the rescue retries only it. */
  retriesBoss?: boolean;
  onRescue: () => void;
  onRestart: () => void;
}

export const FailProtectionOverlay: React.FC<FailProtectionOverlayProps> = ({
  error, livesRemaining, retriesBoss = false, onRescue, onRestart
}) => {
  // No onEscape here: both choices (rescue/restart) have real consequences,
  // so an accidental Escape must not silently pick either one.
  const trapRef = useFocusTrap<HTMLDivElement>(true);
  return (
    <div className="fixed inset-0 flex flex-col items-center overflow-y-auto overscroll-contain z-fail-protection p-6">
      <motion.div
        className="absolute inset-0 bg-danger-50/95 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        initial={{ scale: 0.9, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="paper-sheet p-10 max-w-md w-full text-center border-danger-200 shadow-2xl relative overflow-hidden my-auto shrink-0"
      >
        <div className="absolute top-0 left-0 w-full h-2 bg-danger-400 sticker-glow" />
        <div className="w-24 h-24 mx-auto mb-5 rounded-full bg-white border-4 border-blush flex items-center justify-center overflow-hidden shadow-md">
          <img
            src={internSpriteUrl('tired')}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
        <span className="lettering text-danger-500 font-bold block mb-2 text-xs uppercase">
          Incidente en la Guardia
        </span>
        <h3 className="text-4xl font-black text-slate-800 mb-6 mt-2 leading-tight lettering tracking-tighter">
          RELEVO MÉDICO
        </h3>
        <div className="bg-white p-6 rounded-2xl mb-8 border-2 border-dashed border-danger-100 text-left relative overflow-hidden">
          <p className="text-xs font-black text-danger-300 uppercase tracking-widest mb-1 lettering">
            NOTAS DEL DIRECTOR:
          </p>
          <p className="text-lg font-medium text-slate-600 italic leading-relaxed relative z-10 lettering">
            "{error}"
          </p>
        </div>
        <div className="flex flex-col gap-4 relative z-10">
          <button
            onClick={onRescue}
            className="marker-btn w-full py-6 text-xl flex flex-col items-center justify-center gap-1 group"
          >
            <span className="text-sm font-black uppercase whitespace-nowrap">CAMBIAR DE INTERNO</span>
            <span className="text-xs opacity-60 font-bold uppercase tracking-widest">
              ({livesRemaining - 1} DISPONIBLES)
            </span>
            <span className="text-xs opacity-80 font-bold normal-case tracking-normal">
              {retriesBoss ? 'Reintentas solo la fase crítica' : 'El caso vuelve a empezar'}
            </span>
          </button>
          <button
            onClick={onRestart}
            className="text-xs font-bold text-slate-500 hover:text-danger-500 uppercase tracking-widest py-2 transition-all lettering"
          >
            — Terminar Turno —
          </button>
        </div>
      </motion.div>
    </div>
  );
};
