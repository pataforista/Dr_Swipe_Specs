import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pause, Handshake, Shield, Sparkles } from 'lucide-react';
import { internSpriteUrl } from '../utils/dialogEngine';

interface TelemetryHUDProps {
  timeLeft: number;
  state: string;
  score: number;
  combo: number;
  vitality: number;
  /** Interns left in the shift (fail_protection spends one per incident). */
  lives: number;
  maxLives?: number;
  coins: number;
  /** Favores del Adjunto, shown beside the coins to keep the HUD at 390 px. */
  favors?: number;
  /** Loot-box shield charges left (mistakes that cost no vitality). */
  shield?: number;
  lastVitals: { ta?: string; fc?: number; temp?: number; status: string } | null;
  onPause?: () => void;
  /** Current difficulty level for visual indicator */
  difficulty?: string;
}

export const TelemetryHUD: React.FC<TelemetryHUDProps> = React.memo(({
  timeLeft, state, score, combo, vitality, lives, maxLives = 5, coins, favors = 0, shield = 0, lastVitals, onPause, difficulty = 'standard'
}) => {
  // A vitality drop should read as a hit, not just a number changing — flash
  // the bar red for a beat instead of just easing the width down (F2).
  const prevVitalityRef = React.useRef(vitality);
  const [tookDamage, setTookDamage] = React.useState(false);
  React.useEffect(() => {
    if (vitality < prevVitalityRef.current) {
      setTookDamage(true);
      const t = setTimeout(() => setTookDamage(false), 400);
      prevVitalityRef.current = vitality;
      return () => clearTimeout(t);
    }
    prevVitalityRef.current = vitality;
  }, [vitality]);

  if (state !== 'triage' && state !== 'boss_fight') return null;

  // Difficulty badge colors and labels
  const difficultyConfig = {
    standard: { label: 'Normal', bgClass: 'bg-success-100', textClass: 'text-success-700', borderClass: 'border-success-200' },
    hard: { label: 'Difícil', bgClass: 'bg-gold-100', textClass: 'text-gold-700', borderClass: 'border-gold-200' },
    extreme: { label: 'Extremo', bgClass: 'bg-danger-100', textClass: 'text-danger-700', borderClass: 'border-danger-200' },
  };
  const diffConfig = difficultyConfig[difficulty as keyof typeof difficultyConfig] || difficultyConfig.standard;

  // In normal flow (not `fixed`): `.paper-sheet` sets position: relative
  // outside Tailwind's layer, which silently overrode `fixed` and let the flex
  // column squeeze the HUD until its second row was clipped by overflow-hidden.
  // In flow, the deck below simply gets the remaining height.
  return (
    <div className="relative z-hud w-full max-w-md flex-shrink-0 px-2 sm:px-4 pt-1 sm:pt-2 flex flex-col gap-1.5">
      <div className="paper-sheet !overflow-visible shadow-md border-2 border-white/50 bg-white/90 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black tracking-wide text-primary uppercase leading-none lettering">Puntaje</span>
            <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${diffConfig.bgClass} ${diffConfig.textClass} ${diffConfig.borderClass}`}>
              {diffConfig.label}
            </span>
          </div>
          <motion.span
            key={score}
            animate={{ scale: [1, 1.1, 1] }}
            className="text-lg font-bold text-slate-700 leading-none lettering tabular-nums"
          >
            {score}
          </motion.span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-black tracking-wide text-secondary uppercase leading-none lettering">Créditos</span>
          <motion.span
            key={coins}
            animate={{ scale: [1, 1.2, 1] }}
            className="text-lg font-bold text-slate-700 leading-none lettering tabular-nums"
          >
            {coins}
            <span title="Favores del Adjunto" className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-black text-success-600"><Handshake className="w-3.5 h-3.5" aria-hidden="true" />{favors}</span>
          </motion.span>
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-[64px] max-w-[110px]">
          <span className="text-xs font-black tracking-wide text-primary uppercase leading-none lettering">Salud Px</span>
          <div className={`h-2 w-full bg-slate-100 rounded-full overflow-hidden border shadow-inner transition-colors ${
            tookDamage ? 'border-danger-400 ring-2 ring-danger-300/60' : 'border-slate-200'
          }`}>
            {/* framer animates width and colour; a CSS transition on the same
                properties fought it. */}
            <motion.div
              animate={{
                width: `${vitality}%`,
                backgroundColor: vitality > 60 ? '#10B981' : vitality > 30 ? '#F59E0B' : '#F43F5E',
              }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="h-full"
            />
          </div>
          {/* Interns live under the health bar: they used to take a whole second
              row of the HUD that was empty on its right side. */}
          <div className="flex gap-0.5 leading-none mt-1" role="img" aria-label={`${lives} de ${maxLives} internos disponibles`}>
            {Array.from({ length: maxLives }, (_, i) => {
              const active = i < lives;
              return (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  animate={active ? { opacity: 1, scale: 1 } : { opacity: 0.45, scale: 0.88 }}
                  className="w-4 h-4 rounded-full overflow-hidden bg-white border border-thistle flex-shrink-0 shadow-sm"
                >
                  <img
                    src={internSpriteUrl(active ? 'active' : 'tired')}
                    alt=""
                    className={`w-full h-full object-cover ${active ? '' : 'grayscale'}`}
                  />
                </motion.span>
              );
            })}
          </div>
        </div>
        {state !== 'boss_fight' && (
          <div className="flex items-center gap-2 ml-auto">
            <div className="flex flex-col items-end gap-0.5">
              <span className="text-xs font-black tracking-wide text-danger-400 uppercase leading-none lettering">Tiempo</span>
              <span
                className={`text-lg font-bold leading-none lettering tabular-nums ${
                  timeLeft <= 10 ? 'text-danger-500 animate-pulse' : 'text-slate-600'
                }`}
              >
                {timeLeft}s
              </span>
            </div>
            <button
              onClick={onPause}
              className="w-11 h-11 flex items-center justify-center bg-white/80 hover:bg-danger-50 border border-slate-200 rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer"
              aria-label="Pausar juego"
            >
              <Pause className="w-4 h-4" fill="currentColor" aria-hidden="true" />
            </button>
          </div>
        )}
        <VitalsMonitor vitals={lastVitals} />
        {/* Shield and combo pills hang off the HUD's bottom edge instead of
            owning a row: no layout shift when they appear, and no wasted height. */}
        <div className="absolute right-4 -bottom-2.5 z-10 flex items-center gap-2 pointer-events-none">
          {shield > 0 && (
            <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-black bg-sky-100 text-sky-700 border border-sky-200" title="Escudo: errores sin daño">
              <Shield className="w-3 h-3" aria-hidden="true" /> ×{shield}
            </span>
          )}
          <AnimatePresence>
            {combo > 1 && (() => {
              // The pill escalates by tier instead of staying static — a combo
              // of 20 should look and feel different from a combo of 2 (F3).
              const tier = combo >= 12 ? 'rose' : combo >= 5 ? 'amber' : 'slate';
              const tierClass = {
                slate: 'bg-slate-100 text-slate-600 border-slate-200',
                amber: 'bg-gold-100 text-gold-700 border-gold-200',
                rose: 'bg-danger-100 text-danger-600 border-danger-300',
              }[tier];
              const scale = tier === 'rose' ? 1.2 : tier === 'amber' ? 1.1 : 1;
              return (
                <motion.div
                  key={tier}
                  initial={{ scale: 0, rotate: 10 }}
                  animate={{ scale, rotate: -3 }}
                  exit={{ scale: 0 }}
                  className={`flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-xs font-black tracking-wide shadow-sm border lettering ${tierClass}`}
                >
                  {/* The pill itself only re-animates when the tier changes; the number
                      pops on every hit so each correct swipe is acknowledged. */}
                  <motion.span
                    key={combo}
                    initial={{ scale: 1.5, y: -2 }}
                    animate={{ scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 14 }}
                    className="inline-block tabular-nums"
                  >
                    x{combo}
                  </motion.span>{' '}
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                </motion.div>
              );
            })()}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  const v1 = prevProps.lastVitals;
  const v2 = nextProps.lastVitals;
  const vitalsEqual = (!v1 && !v2) || (
    !!v1 && !!v2 &&
    v1.ta === v2.ta &&
    v1.fc === v2.fc &&
    v1.temp === v2.temp &&
    v1.status === v2.status
  );
  return (
    prevProps.timeLeft === nextProps.timeLeft &&
    prevProps.state === nextProps.state &&
    prevProps.score === nextProps.score &&
    prevProps.combo === nextProps.combo &&
    prevProps.vitality === nextProps.vitality &&
    prevProps.lives === nextProps.lives &&
    prevProps.shield === nextProps.shield &&
    prevProps.coins === nextProps.coins &&
    prevProps.favors === nextProps.favors &&
    prevProps.difficulty === nextProps.difficulty &&
    vitalsEqual
  );
});

const Reading: React.FC<{ label: string; value: string; unit?: string; color: string }> = ({ label, value, unit, color }) => (
  <span className="flex items-baseline gap-1 whitespace-nowrap">
    <span className="text-xs font-bold text-slate-500">{label}</span>
    <span className={`text-xs font-black tabular-nums ${color}`}>{value}{unit && <span className="text-xs opacity-60 ml-0.5">{unit}</span>}</span>
  </span>
);

// Slim fixed-height row inside the HUD card: values appear and disappear
// without moving the deck, and it no longer needs a card (and gap) of its own.
const VitalsMonitor: React.FC<{ vitals: TelemetryHUDProps['lastVitals'] }> = ({ vitals }) => {
  const shell = 'basis-full h-[22px] border-t border-slate-100 pt-1 flex items-center gap-2.5';
  if (!vitals) return (
    <div className={`${shell} text-slate-500`}>
      <span className="text-xs font-black uppercase tracking-widest">Telemetría</span>
      {/* An empty bar read as a broken monitor (B7): say what fills it. */}
      <span className="text-xs italic text-slate-400 truncate">sin lectura todavía</span>
    </div>
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'critical': return 'text-danger-500';
      case 'alert': return 'text-gold-600';
      default: return 'text-success-600';
    }
  };
  const dotColor = vitals.status === 'critical' ? 'bg-danger-500' : vitals.status === 'alert' ? 'bg-gold-500' : 'bg-success-500';
  const color = getStatusColor(vitals.status);
  return (
    <div className={shell}>
      <span className="flex items-center gap-1 text-xs font-black uppercase tracking-widest text-slate-500 lettering">
        <span className={`w-1.5 h-1.5 ${dotColor} rounded-full animate-pulse`} />
        <span className={color}>{vitals.status === 'normal' ? 'Estable' : vitals.status === 'alert' ? 'Riesgo' : 'CRÍTICO'}</span>
      </span>
      {vitals.ta && <Reading color={color} label="TA" value={vitals.ta} />}
      {vitals.fc && <Reading color={color} label="FC" value={String(vitals.fc)} unit="lpm" />}
      {vitals.temp && <Reading color={color} label="T°" value={String(vitals.temp)} unit="°C" />}
      {/* A sliding flat line reads as asystole; draw an actual beat whose
          pace follows the patient's status. */}
      <div className="flex-1 min-w-[28px] h-4 bg-slate-100 rounded-md overflow-hidden border border-slate-200/60">
        <motion.svg
          viewBox="0 0 120 20"
          preserveAspectRatio="none"
          className="h-full w-[200%]"
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: vitals.status === 'critical' ? 0.7 : vitals.status === 'alert' ? 1.1 : 1.6, repeat: Infinity, ease: 'linear' }}
          aria-hidden="true"
        >
          <polyline
            fill="none"
            strokeWidth="1.5"
            className={vitals.status === 'critical' ? 'stroke-danger-400' : vitals.status === 'alert' ? 'stroke-gold-400' : 'stroke-success-400'}
            points="0,12 14,12 18,10 22,12 26,12 28,15 31,2 34,17 37,12 46,12 50,9 54,12 60,12 74,12 78,10 82,12 86,12 88,15 91,2 94,17 97,12 106,12 110,9 114,12 120,12"
          />
        </motion.svg>
      </div>
    </div>
  );
};
