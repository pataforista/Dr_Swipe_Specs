import React from 'react';
import { motion } from 'framer-motion';
import { X, Check } from 'lucide-react';

interface FeedbackItem {
  cardId: string;
  cardText: string;
  isCorrect: boolean;
  feedback: string;
  category: string;
  points: number;
  expectedAction: 'keep' | 'discard';
}

interface RetrospectiveViewProps {
  history: FeedbackItem[];
  onClose: () => void;
  caseId?: string;
}

export const RetrospectiveView: React.FC<RetrospectiveViewProps> = ({ history, onClose, caseId }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 30, scale: 0.98 }}
      className="paper-sheet p-4 sm:p-8 short:sm:p-6 w-full max-w-2xl h-full max-h-full sm:h-auto sm:max-h-[85vh] mx-auto flex flex-col shadow-2xl relative z-[150] bg-surface overflow-hidden"
    >
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] medical-grid z-0" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 sm:w-48 h-7 sm:h-10 washi-tape -rotate-1 shadow-sm border-x-2 border-surface/40 z-20" />

      <div className="flex justify-between items-center gap-3 mb-3 sm:mb-8 short:sm:mb-5 pt-4 sm:pt-6 relative z-10 border-b-2 border-muted-100 pb-3 sm:pb-6 short:sm:pb-4 shrink-0">
        <div className="min-w-0">
          <span className="text-label sm:text-caption font-black tracking-[0.25em] text-primary/70 uppercase block mb-1">
            Log de Aprendizaje{history.length > 0 && ` · ${history.length} ${history.length === 1 ? 'carta' : 'cartas'}`}
          </span>
          <h2 className="text-2xl sm:text-4xl short:sm:text-3xl font-bold text-muted-800 tracking-tight">
            {caseId ? `Caso: ${caseId.split('_').pop()}` : 'Notas de la Guardia'}
          </h2>
        </div>
        <button
          onClick={onClose}
          aria-label="Cerrar notas de la guardia"
          className="w-11 h-11 sm:w-12 sm:h-12 flex-shrink-0 flex items-center justify-center rounded-2xl bg-muted-50 hover:bg-muted-100 transition-colors text-muted-500 font-bold border-2 border-surface shadow-sm"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex flex-col z-10">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-1 sm:px-4 custom-scrollbar space-y-4 sm:space-y-6 pb-8 sm:pb-10">
          {history.length === 0 ? (
            <div className="py-20 text-center opacity-40">
              <p className="text-xl font-semibold">Todavía no hay notas en este diario.</p>
            </div>
          ) : (
            history.map((item, idx) => (
              <motion.div
                key={`${item.cardId}-${idx}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.04 }}
                className={`p-4 sm:p-7 rounded-[1.75rem] sm:rounded-[2.25rem] border-2 relative overflow-hidden bg-surface shadow-sm transition-all hover:shadow-md ${
                  item.isCorrect ? 'border-success-100' : 'border-danger-200'
                }`}
              >
                <div className="flex justify-between items-start gap-2 mb-3 sm:mb-4">
                  <span className="bg-muted-100 text-muted-600 px-3.5 py-1 rounded-full text-label font-bold uppercase tracking-widest">
                    {item.category}
                  </span>
                  <span className={`text-caption font-black px-3.5 py-1 rounded-full border tabular-nums ${item.points >= 0 ? 'bg-success-50 text-success-700 border-success-200' : 'bg-danger-50 text-danger-700 border-danger-200'}`}>
                    {item.points >= 0 ? '+' : ''}{item.points} pts
                  </span>
                </div>

                <p className="text-base sm:text-xl text-muted-800 mb-3 sm:mb-5 font-semibold leading-relaxed">
                  «{item.cardText}»
                </p>

                <div className="flex items-center gap-4 mb-3 sm:mb-5">
                  <span className={`text-label font-black px-4 py-1.5 rounded-2xl uppercase tracking-widest ${
                    item.isCorrect ? 'bg-success-600 text-white' : 'bg-danger-600 text-white'
                  }`}>
                    <span className="inline-flex items-center gap-1.5">
                      {item.expectedAction === 'keep' ? 'ACEPTAR' : 'DESCARTAR'}
                      {item.isCorrect ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <X className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                  </span>
                </div>

                <div className={`p-4 sm:p-5 rounded-2xl text-caption sm:text-sm font-medium leading-relaxed border-2 border-dashed ${
                  item.isCorrect ? 'bg-muted-50 border-success-100 text-muted-600' : 'bg-danger-50 border-danger-200 text-danger-700'
                }`}>
                  <span className="text-label uppercase font-black mr-2 opacity-70">PERLA MÉDICA:</span>
                  {item.feedback}
                </div>
              </motion.div>
            ))
          )}
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-8 sm:h-10 bg-gradient-to-t from-surface to-transparent" />
      </div>

      <div className="mt-3 sm:mt-6 short:sm:mt-4 pt-3 sm:pt-6 short:sm:pt-4 shrink-0 border-t-2 border-muted-100 flex justify-center relative z-10">
        <button
          onClick={onClose}
          className="marker-btn py-3 sm:py-4 short:sm:py-3 px-10 sm:px-20 text-base sm:text-lg"
        >
          CERRAR DIARIO
        </button>
      </div>
    </motion.div>
  );
};
