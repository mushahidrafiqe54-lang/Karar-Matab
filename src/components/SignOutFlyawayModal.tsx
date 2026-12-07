import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, LogIn } from 'lucide-react';

interface SignOutFlyawayModalProps {
  open: boolean;
  userName?: string;
  onClose: () => void;
  onSignInAgain: () => void;
}

export const SignOutFlyawayModal: React.FC<SignOutFlyawayModalProps> = ({
  open,
  userName = 'User',
  onClose,
  onSignInAgain,
}) => {
  const [flying, setFlying] = useState(false);

  if (typeof document === 'undefined') return null;

  const handleFlyAway = () => {
    setFlying(true);
    window.setTimeout(() => {
      setFlying(false);
      onClose();
    }, 950);
  };

  const handleSignInClick = () => {
    setFlying(true);
    window.setTimeout(() => {
      setFlying(false);
      onSignInAgain();
    }, 950);
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none p-4">
          {/* Backdrop blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-xs pointer-events-auto"
            onClick={handleFlyAway}
          />

          {/* Floating Card / Paper Airplane Animation Container */}
          <div className="relative z-10 flex items-center justify-center">
            {!flying ? (
              <motion.div
                initial={{ opacity: 0, y: 35, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8, y: -20 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-auto flex items-center gap-3.5 rounded-2xl border border-gray-200/80 dark:border-[#1E3522] bg-white dark:bg-[#0B160D] p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.22)] max-w-sm w-full"
              >
                {/* User Initials Avatar */}
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold uppercase">
                  {userName.slice(0, 2)}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#142314] dark:text-white truncate">
                    {userName} signed out
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Session ended securely · just now
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSignInClick}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#024414] dark:bg-[#0AA725] px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-[#033010] transition-colors"
                  >
                    <LogIn className="h-3 w-3" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFlyAway}
                    aria-label="Close"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-emerald-950/60 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            ) : (
              /* Paper Airplane Flyaway Animation */
              <motion.div
                initial={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
                animate={{
                  x: [0, 180, 480, 750],
                  y: [0, -40, -180, -380],
                  rotate: [0, -12, -28, -45],
                  scale: [1, 1.1, 0.9, 0.5],
                  opacity: [1, 1, 0.85, 0],
                }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_10px_30px_rgba(2,68,20,0.5)]"
              >
                <Send className="h-6 w-6 transform rotate-45 translate-x-0.5" />
              </motion.div>
            )}
          </div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
