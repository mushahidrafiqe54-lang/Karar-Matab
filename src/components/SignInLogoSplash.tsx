import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { EASE_OUT_EXPO } from './MotionPrimitives';

interface SignInLogoSplashProps {
  open: boolean;
  variant?: 'fullscreen' | 'translucent';
  contained?: boolean;
  onDismiss?: () => void;
}

export const SignInLogoSplash: React.FC<SignInLogoSplashProps> = ({
  open,
  variant = 'fullscreen',
  contained = false,
  onDismiss,
}) => {
  useEffect(() => {
    if (!open || !onDismiss) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onDismiss]);

  const positionClass = contained ? 'absolute inset-0 z-40 rounded-[28px]' : 'fixed inset-0 z-[95]';
  const surfaceClass =
    variant === 'translucent'
      ? 'bg-[#EAF3EC]/78 dark:bg-[#06170B]/78 backdrop-blur-md'
      : 'bg-[#EAF3EC] dark:bg-[#06170B]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="karar-signin-logo-splash"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          onClick={onDismiss}
          role="status"
          aria-live="polite"
          aria-label="Karar Matab Sign In"
          className={`${positionClass} ${surfaceClass} flex items-center justify-center overflow-hidden select-none`}
        >
          {/* Ambient radial glow ring */}
          <motion.div
            aria-hidden="true"
            initial={{ scale: 0.85, opacity: 0.35 }}
            animate={{ scale: [0.9, 1.24, 0.9], opacity: [0.38, 0.14, 0.38] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute h-44 w-44 sm:h-52 sm:w-52 rounded-full bg-[#0AA725]/20 dark:bg-[#0AA725]/25 blur-2xl"
          />

          {/* Subtle expanding halo ring */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [0.88, 1.38], opacity: [0.45, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
            className="pointer-events-none absolute h-28 w-28 sm:h-32 sm:w-32 rounded-full border-2 border-[#0AA725]/40 dark:border-[#86EFAC]/35"
          />

          {/* Centered Animated Karar Matab Logo Emblem */}
          <motion.div
            initial={{ scale: 0.72, opacity: 0 }}
            animate={{ scale: [1, 1.07, 1], opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{
              opacity: { duration: 0.26, ease: EASE_OUT_EXPO },
              scale: { duration: 2.0, repeat: Infinity, ease: 'easeInOut' },
            }}
            className="relative z-10 flex items-center justify-center"
          >
            <img
              src="/assets/extracted/logo_leaf.png"
              alt="Karar Matab Logo"
              referrerPolicy="no-referrer"
              className="h-24 w-24 sm:h-28 sm:w-28 object-contain drop-shadow-[0_12px_28px_rgba(10,167,37,0.22)]"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
