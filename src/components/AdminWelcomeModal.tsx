import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowRight, ShieldCheck, PlayCircle } from 'lucide-react';

interface AdminWelcomeModalProps {
  open: boolean;
  adminName?: string;
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onClose: () => void;
  onJoin: () => void;
}

export const AdminWelcomeModal: React.FC<AdminWelcomeModalProps> = ({
  open,
  adminName = 'Guest',
  title = 'Karar Matab Live Masterclass & Herbal Care',
  subtitle = 'Discover 100% pure Unani herbal remedies and classical formulations.',
  actionLabel = 'Join now',
  onClose,
  onJoin,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Interactive Lesson / Live Widget Card matching video */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 15 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-sm overflow-hidden rounded-[24px] border border-emerald-500/30 bg-white dark:bg-[#0B160D] p-6 shadow-[0_24px_80px_rgba(2,68,20,0.35)]"
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 dark:bg-emerald-950/60 text-gray-500 hover:bg-gray-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Live Badge & Countdown */}
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-3 py-0.5 text-[11px] font-bold text-[#024414] dark:text-[#86EFAC]">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live now
              </span>
              <span className="text-xs font-bold text-gray-400 dark:text-gray-500">10:30 · 45 min</span>
            </div>

            {/* Title & Description */}
            <h3 className="text-lg font-extrabold text-[#142314] dark:text-white leading-snug">
              {title}
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {subtitle} (Welcome, {adminName}!)
            </p>

            {/* Instructor / Host Info Row */}
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-gray-50 dark:bg-[#122215] p-3 border border-gray-100 dark:border-[#1E3522]">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#024414] text-white text-xs font-extrabold">
                KM
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#142314] dark:text-white">Hakim Karar Matab</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Lead Unani Specialist</p>
              </div>
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            {/* Progress line indicator */}
            <div className="mt-5 h-1 w-full rounded-full bg-gray-200 dark:bg-emerald-950/80 overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.4, ease: 'easeInOut' }}
                className="h-full bg-emerald-600 dark:bg-emerald-400 rounded-full"
              />
            </div>

            {/* Join Action Button */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-bold text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={onJoin}
                className="inline-flex items-center gap-2 rounded-xl bg-[#024414] dark:bg-[#0AA725] px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-[#033010] transition-colors"
              >
                <PlayCircle className="h-4 w-4" />
                <span>{actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
