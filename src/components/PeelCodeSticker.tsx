import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check } from 'lucide-react';

interface PeelCodeStickerProps {
  lastTrackNumber?: string;
  code?: string;
  stickerLabel?: string;
  ticketSubtitle?: string;
  noBorderTop?: boolean;
}

export const PeelCodeSticker: React.FC<PeelCodeStickerProps> = ({
  lastTrackNumber,
  code,
  stickerLabel = 'Peel for Track Code',
  ticketSubtitle = 'Final Track Number',
  noBorderTop = false,
}) => {
  const revealedCode = code || lastTrackNumber || '';
  const [peeled, setPeeled] = useState(false);
  const [copied, setCopied] = useState(false);

  // Reset state when revealed code changes
  useEffect(() => {
    setCopied(false);
    setPeeled(false);
  }, [revealedCode]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(revealedCode);
      }
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
  };

  const handleStickBack = () => {
    setPeeled(false);
    setCopied(false);
  };

  return (
    <div
      className={`flex flex-col items-center justify-center ${
        noBorderTop ? 'mt-4' : 'mt-4 border-t border-gray-100 dark:border-emerald-900 pt-4'
      }`}
    >
      {/* Underlying Dashed Ticket + Top Peel-Off Red Sticker */}
      <div className="relative h-[74px] w-full max-w-[276px] select-none">
        {/* Base Ticket Revealed Under Sticker */}
        <div className="flex h-full w-full items-center justify-between gap-2 rounded-[18px] border border-dashed border-[#D6CFC2] dark:border-emerald-800 bg-[#FAF6EE] dark:bg-[#0D2112] px-4 py-2.5 shadow-inner">
          <div className="min-w-0 text-left">
            <p className="text-[10px] font-semibold text-gray-500 dark:text-emerald-200/75 truncate">
              {ticketSubtitle}
            </p>
            <p className="mt-0.5 text-[17px] font-black tracking-wide text-[#14171A] dark:text-white tabular-nums truncate">
              {revealedCode}
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={handleCopy}
            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[11.5px] font-bold text-white transition-colors cursor-pointer ${
              copied
                ? 'bg-[#0AA725]'
                : 'bg-[#14171A] hover:bg-black dark:bg-[#023F12] dark:hover:bg-[#055a1c]'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                <span>Copied</span>
              </>
            ) : (
              <span>Copy code</span>
            )}
          </motion.button>
        </div>

        {/* Peelable Glossy Coral-Red Top Sticker */}
        <AnimatePresence>
          {!peeled && (
            <motion.div
              key="peel-cover-sticker"
              drag="x"
              dragConstraints={{ left: -160, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_event, info) => {
                if (info.offset.x < -36 || info.velocity.x < -180) {
                  setPeeled(true);
                }
              }}
              onClick={() => setPeeled(true)}
              initial={{ opacity: 0, scale: 0.96, x: -30, y: -10, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
              exit={{
                x: -135,
                y: -36,
                rotate: -15,
                scale: 0.94,
                opacity: 0,
                transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
              }}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPeeled(true);
                }
              }}
              aria-label={`Peel sticker to reveal code ${revealedCode}`}
              className="group absolute inset-0 flex items-center justify-center overflow-hidden rounded-[18px] bg-gradient-to-br from-[#F43F5E] to-[#E11D48] px-5 text-white shadow-[0_12px_26px_rgba(225,29,72,0.28)] cursor-grab active:cursor-grabbing"
            >
              <span className="text-[14px] font-extrabold tracking-tight drop-shadow-xs">
                {stickerLabel}
              </span>

              {/* Curled Bottom-Right Paper Flap */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 h-6 w-6 transition-transform duration-200 group-hover:scale-110"
              >
                <span className="absolute bottom-0 right-0 h-0 w-0 border-b-[24px] border-l-[24px] border-b-[#FAF6EE] dark:border-b-[#081A0D] border-l-transparent" />
                <span className="absolute bottom-0 right-0 h-6 w-6 rounded-tl-[10px] bg-gradient-to-tl from-[#E8E2D5] via-[#FFFDF8] to-white shadow-[-3px_-3px_8px_rgba(0,0,0,0.22)]" />
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Caption & "Stick it back" Pill Button */}
      <div className="mt-2.5 flex flex-col items-center gap-1.5 text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={peeled ? (copied ? 'copied' : 'ready') : 'unpeeled'}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.16 }}
            className="text-[11px] font-medium text-gray-500 dark:text-emerald-200/75"
          >
            {!peeled
              ? 'Pull the corner, or just tap'
              : copied
              ? 'Code copied'
              : 'Your code is ready'}
          </motion.p>
        </AnimatePresence>

        <AnimatePresence>
          {peeled && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 4 }}
              transition={{ duration: 0.2 }}
              onClick={handleStickBack}
              className="rounded-full border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-4 py-1 text-[11px] font-bold text-[#14171A] dark:text-emerald-100 shadow-xs hover:bg-gray-50 dark:hover:bg-emerald-950 transition-colors cursor-pointer"
            >
              Stick it back
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
