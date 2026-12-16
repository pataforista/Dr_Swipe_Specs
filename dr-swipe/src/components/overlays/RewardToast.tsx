import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Coins, Trophy, TriangleAlert } from 'lucide-react';

const TOAST_STYLE = {
  milestone: { className: 'bg-gold-50 border-secondary text-gold-700', Icon: Trophy },
  alert: { className: 'bg-danger-50 border-danger-200 text-danger-700', Icon: TriangleAlert },
  coins: { className: 'bg-surface border-success-100 text-primary', Icon: Coins },
} as const;

interface RewardToastProps {
  toast: {
    show: boolean;
    text: string;
    type: string;
  };
}

export const RewardToast: React.FC<RewardToastProps> = ({ toast }) => {
  const { className, Icon } = TOAST_STYLE[toast.type as keyof typeof TOAST_STYLE] ?? TOAST_STYLE.coins;
  return (
    <AnimatePresence>
      {toast.show && (
        <div className="fixed left-0 right-0 top-0 pt-[max(0.5rem,env(safe-area-inset-top))] z-[200] flex justify-center px-3 pointer-events-none">
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, y: -20 }}
            className={`max-w-md w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 rounded-2xl shadow-xl border-2 flex items-center gap-3 sm:gap-4 font-bold ${className}`}
          >
            <Icon className="w-5 h-5 sm:w-6 sm:h-6 flex-shrink-0" aria-hidden="true" />
            <span className="uppercase text-xs sm:text-sm tracking-wider leading-snug break-words min-w-0 line-clamp-3">{toast.text}</span>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
