import { motion, AnimatePresence } from 'framer-motion';
import { Skull, ArrowLeft, ArrowRight, Stethoscope } from 'lucide-react';
import { mentorSpriteUrl, type CommentSigner } from '../utils/dialogEngine';
import ErrorBoundary from './ErrorBoundary';

interface AvatarFeedbackProps {
  /** Who signs the note; null = unsigned team note (stethoscope icon, no name). */
  doctor: CommentSigner | null;
  expression: 'neutral' | 'happy' | 'angry' | 'shocked';
  dialogueText: string | null;
  isVisible: boolean;
  /** Points of the swipe being commented; shown in the bubble header so the
   *  score no longer needs a separate toast on top of the action buttons. */
  points?: number | null;
  /** On a mistake: the card that was swiped and the right call, so the note
   *  teaches instead of only scolding (the card has already flown away). */
  mistake?: { cardText: string; expected: 'keep' | 'discard' } | null;
  /** Overrides the header label (e.g. "RACHA x5"). */
  headline?: string | null;
}

export const AvatarFeedback: React.FC<AvatarFeedbackProps> = ({
  doctor = null,
  expression = 'neutral',
  dialogueText,
  isVisible,
  points = null,
  mistake = null,
  headline = null
}) => {
  const mentorInitials: Record<CommentSigner, string> = {
    mendoza: 'MD',
    castillo: 'CT',
    navarro: 'NV',
    vazquez: 'VZ',
    lopez: 'LP'
  };
  const mentorNames: Record<CommentSigner, string> = {
    mendoza: 'Mendoza',
    castillo: 'Castillo',
    navarro: 'Dra. Navarro',
    vazquez: 'Dr. Vázquez',
    lopez: 'López'
  };

  const expressionColors = {
    neutral: 'text-slate-500',
    happy: 'text-success-500',
    angry: 'text-danger-500',
    shocked: 'text-gold-500'
  };

  const bubbleColors = {
    neutral: 'border-slate-100 bg-white',
    happy: 'border-success-100 bg-success-50',
    angry: 'border-danger-100 bg-danger-50',
    shocked: 'border-gold-100 bg-gold-50'
  };

  const validDoctor = doctor && doctor in mentorInitials ? doctor : null;
  const validExpression = (expression in expressionColors) ? expression : 'neutral';
  const spriteSrc = mentorSpriteUrl(validDoctor, validExpression);

  const avatarMotion = {
    neutral: { scale: 1, rotate: 0 },
    happy: { scale: [1, 1.15, 1], rotate: [0, 5, -5, 0] },
    angry: { scale: [1, 1.05, 1.1, 1], rotate: [0, -8, 8, -4, 0] },
    shocked: { scale: [1, 1.25, 1.1], rotate: [0, -10, 10, 0] }
  };

  return (
    <ErrorBoundary fallback={
      <div className="paper-sheet p-4 border-danger-200 text-center animate-pulse bg-danger-50">
        <p className="text-danger-500 font-bold text-xs uppercase lettering">Notas Perdidas...</p>
      </div>
    }>
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
            className="flex items-start gap-2 py-0 px-3 relative pointer-events-none max-w-sm w-full"
          >
            {/* Backing strip: the round avatar and the bubble left gaps where the
                card header (subject label, type chip) peeked through. It comes
                and goes with the bubble, so no empty white band is left behind
                while one note swaps for the next. */}
            <AnimatePresence>
              {dialogueText && (
                <motion.div
                  key="backing"
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.25, delay: 0.1 }}
                  className="absolute inset-x-1 -top-1 -bottom-1 rounded-[1.75rem] bg-white/95 backdrop-blur-sm z-0"
                />
              )}
            </AnimatePresence>
            {/* Avatar Circle - Styled as a kawaii circular sticker */}
            <motion.div
              key={`avatar-${validDoctor ?? 'team'}-${validExpression}`}
              animate={avatarMotion[validExpression]}
              transition={{ duration: 0.6, ease: 'easeInOut' }}
              className="w-12 sm:w-14 h-12 sm:h-14 flex-shrink-0 rounded-full flex items-center justify-center shadow-md relative z-10 border-4 border-white bg-white transition-colors duration-500"
            >
              {spriteSrc ? (
                <img
                  src={spriteSrc}
                  alt=""
                  className="w-full h-full object-cover rounded-full relative z-10"
                />
              ) : (
                <span className="relative z-10 font-black text-xs sm:text-sm text-slate-700 tracking-wider">
                  {validDoctor ? mentorInitials[validDoctor] : <Stethoscope className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />}
                </span>
              )}

              {/* Playful ring pulse for high emotion */}
              {(validExpression === 'angry' || validExpression === 'shocked') && (
                <motion.div
                  className={`absolute inset-0 rounded-full border-4 ${validExpression === 'angry' ? 'border-danger-300' : 'border-gold-300'}`}
                  initial={{ scale: 1, opacity: 0.6 }}
                  animate={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 0.8, repeat: 2 }}
                />
              )}
            </motion.div>

            {/* Dialogue Bubble - Styled as a handwritten note bubble */}
            <div className="flex flex-col flex-1 min-w-0 relative z-20">
              <AnimatePresence mode="wait">
                {dialogueText && (
                  <motion.div
                    key={dialogueText}
                    role="status"
                    aria-live="polite"
                    initial={{ opacity: 0, y: 15, scale: 0.85, rotate: -2 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.85, rotate: 2 }}
                    transition={{ duration: 0.45, delay: 0.1, ease: 'easeOut' }}
                    className={`paper-sheet px-3 py-2 sm:px-4 sm:py-3 text-left relative border-2 rounded-panel shadow-lg overflow-hidden ${bubbleColors[validExpression]}`}
                  >
                    {/* Washi Tape Accent */}
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-12 sm:w-16 h-5 sm:h-6 washi-tape opacity-60 -rotate-2" />

                    <span className="flex justify-between items-baseline gap-2 text-xs font-black tracking-[0.2em] uppercase mb-1 lettering">
                      <span className={validExpression === 'shocked' ? 'flex items-center gap-1 text-danger-600' : 'opacity-50'}>
                        {validExpression === 'shocked' && <Skull className="w-3.5 h-3.5" aria-hidden="true" />}
                        {headline ?? (validExpression === 'angry' ? '¡OJO!' : validExpression === 'happy' ? 'CORRECTO' : validExpression === 'shocked' ? 'ERROR LETAL' : 'CONSEJO')}
                        {validDoctor && <span className="normal-case tracking-normal font-bold"> · {mentorNames[validDoctor]}</span>}
                      </span>
                      {points !== null && (
                        <span className={`tabular-nums tracking-normal text-xs ${expressionColors[validExpression]}`}>
                          {points > 0 ? `+${points}` : points} PTS
                        </span>
                      )}
                    </span>

                    {mistake && (
                      <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-600">
                        <span className="min-w-0 truncate">«{mistake.cardText}»</span>
                        <span className={`flex-shrink-0 flex items-center gap-0.5 font-black uppercase tracking-wider ${mistake.expected === 'keep' ? 'text-primary' : 'text-danger-600'}`}>
                          <span className="font-bold normal-case tracking-normal text-slate-500 mr-0.5">era</span>
                          {mistake.expected === 'keep'
                            ? <>Aceptar <ArrowRight className="w-3 h-3" strokeWidth={3} aria-hidden="true" /></>
                            : <><ArrowLeft className="w-3 h-3" strokeWidth={3} aria-hidden="true" /> Descartar</>}
                        </span>
                      </div>
                    )}
                    <p className={`text-xs sm:text-sm font-bold leading-snug italic lettering line-clamp-6 ${expressionColors[validExpression]}`}>
                      "{dialogueText}"
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ErrorBoundary>
  );
};
