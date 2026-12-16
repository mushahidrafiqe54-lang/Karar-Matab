import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Volume2 } from 'lucide-react';

export function speakVoicePrompt(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const cleanSpeech = text.replace(/\s*&\s*/g, ' and ').trim();
    if (!cleanSpeech) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    utterance.rate = 0.98;
    utterance.pitch = 1.04;
    utterance.volume = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(
        (v) =>
          /en[-_](gb|us)/i.test(v.lang) &&
          /google|natural|samantha|libby|sonia|aria|zira|female/i.test(v.name)
      ) ||
      voices.find((v) => /^en/i.test(v.lang));
    if (preferred) {
      utterance.voice = preferred;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser speech synthesis restrictions
  }
}

interface VoiceGreetingHologramProps {
  open: boolean;
  message?: string | null;
  onClose: () => void;
}

export const VoiceGreetingHologram: React.FC<VoiceGreetingHologramProps> = ({
  open,
  message,
  onClose,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-[330px] flex-col items-center overflow-hidden rounded-2xl border border-cyan-400/35 bg-gradient-to-b from-[#071B29] via-[#05121D] to-[#030A11] px-6 pt-7 pb-5 shadow-[0_24px_80px_rgba(34,211,238,0.3)]"
          >
            {/* Soft cyan holographic spotlight cone */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-10 h-44 opacity-75"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 85%, rgba(34,211,238,0.34) 0%, rgba(14,165,233,0.12) 45%, transparent 72%)',
              }}
            />

            {/* Floating Karar Matab Circular Emblem + Label */}
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 flex flex-col items-center"
            >
              <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-cyan-300/70 bg-white p-2 shadow-[0_0_32px_rgba(34,211,238,0.55)]">
                <img
                  src="/assets/extracted/logo_leaf.png"
                  alt="Karar Matab"
                  className="h-16 w-16 object-contain"
                />
                <motion.span
                  animate={{ scale: [1, 1.18, 1], opacity: [0.45, 0.12, 0.45] }}
                  transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute -inset-2 rounded-full border border-cyan-300/60"
                />
              </div>

              <span className="mt-3 text-sm font-extrabold tracking-[0.18em] text-cyan-50 uppercase drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]">
                KARAR MATAB
              </span>
            </motion.div>

            {/* Hologram Projection Pedestal Rings */}
            <div className="relative z-10 mt-2 flex h-12 w-48 items-center justify-center">
              <motion.div
                animate={{ scaleX: [0.96, 1.04, 0.96], opacity: [0.55, 0.95, 0.55] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="h-8 w-44 rounded-[100%] border border-cyan-400/60 shadow-[0_0_18px_rgba(34,211,238,0.45)]"
              />
              <div className="absolute h-5 w-32 rounded-[100%] border border-cyan-300/50" />
              <div className="absolute h-2.5 w-16 rounded-[100%] bg-cyan-300/35 blur-[2px]" />
            </div>

            {/* Spoken Prompt Pill */}
            <div className="relative z-10 mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-cyan-400/30 bg-[#0A2233]/90 px-4 py-1.5 text-center text-xs font-semibold text-cyan-50 shadow-inner">
              <Volume2 className="h-3.5 w-3.5 text-cyan-300 animate-pulse shrink-0" />
              <span className="truncate">&ldquo;{message || 'Hello sir, I can help you'}&rdquo;</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

interface HologramSearchOverlayProps {
  query: string | null;
  onCancel?: () => void;
}

export const HologramSearchOverlay: React.FC<HologramSearchOverlayProps> = ({
  query,
  onCancel,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {query && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={onCancel}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#02080E]/96 backdrop-blur-md p-6 select-none"
        >
          {/* Ambient Holographic Backdrop Glow */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(34,211,238,0.18) 0%, rgba(14,116,144,0.06) 35%, transparent 65%)',
            }}
          />

          {/* Top Floating Halo Ring & Cyan Beacon */}
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative mb-2 flex h-12 w-44 items-center justify-center"
          >
            <div className="h-8 w-40 rounded-[100%] border border-cyan-300/50 shadow-[0_0_20px_rgba(34,211,238,0.4)]" />
            <motion.span
              animate={{ scale: [0.9, 1.25, 0.9], opacity: [0.85, 1, 0.85] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute h-4 w-4 rounded-full bg-cyan-300 shadow-[0_0_22px_6px_rgba(34,211,238,0.85)]"
            />
          </motion.div>

          {/* 3D Rotating Hologram Sphere + Orbital Ring + Centered Karar Matab Emblem */}
          <div className="relative flex h-[min(62vw,52dvh,288px)] w-[min(62vw,52dvh,288px)] min-h-[190px] min-w-[190px] items-center justify-center">
            {/* Wireframe Globe SVG */}
            <motion.svg
              viewBox="0 0 260 260"
              animate={{ rotate: 360 }}
              transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-0 h-full w-full drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]"
            >
              <defs>
                <radialGradient id="holoSphereGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.22" />
                  <stop offset="70%" stopColor="#0891B2" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.32" />
                </radialGradient>
              </defs>
              <circle
                cx="130"
                cy="130"
                r="106"
                fill="url(#holoSphereGrad)"
                stroke="#22D3EE"
                strokeOpacity="0.55"
                strokeWidth="1.5"
              />
              <ellipse
                cx="130"
                cy="130"
                rx="46"
                ry="106"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.45"
                strokeWidth="1.1"
              />
              <ellipse
                cx="130"
                cy="130"
                rx="82"
                ry="106"
                fill="none"
                stroke="#22D3EE"
                strokeOpacity="0.35"
                strokeWidth="1"
              />
              <ellipse
                cx="130"
                cy="130"
                rx="106"
                ry="38"
                fill="none"
                stroke="#67E8F9"
                strokeOpacity="0.4"
                strokeWidth="1.1"
              />
              <ellipse
                cx="130"
                cy="130"
                rx="106"
                ry="76"
                fill="none"
                stroke="#22D3EE"
                strokeOpacity="0.3"
                strokeWidth="1"
              />
            </motion.svg>

            {/* Counter-Rotating Outer Orbital Energy Ring */}
            <motion.div
              animate={{ rotateZ: [-14, 14, -14], scale: [0.98, 1.03, 0.98] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute h-16 sm:h-20 w-[min(86vw,370px)] rounded-[100%] border-2 border-cyan-300/75 shadow-[0_0_24px_rgba(34,211,238,0.65)]"
            />

            {/* Center Glowing Karar Matab Badge */}
            <motion.div
              initial={{ scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex flex-col items-center"
            >
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-cyan-200 bg-white p-2 shadow-[0_0_30px_rgba(34,211,238,0.75)]">
                <img
                  src="/assets/extracted/logo_leaf.png"
                  alt="Karar Matab"
                  className="h-12 w-12 object-contain"
                />
              </div>
              <span className="mt-2 rounded-full border border-cyan-400/40 bg-[#04131E]/90 px-3 py-0.5 text-[11px] font-extrabold tracking-[0.18em] text-cyan-100 uppercase shadow">
                KARAR MATAB
              </span>
            </motion.div>
          </div>

          {/* Bottom Pedestal Rings */}
          <div className="relative -mt-3 flex h-12 sm:h-14 w-[min(74vw,288px)] items-center justify-center">
            <motion.div
              animate={{ scale: [0.96, 1.04, 0.96], opacity: [0.55, 0.95, 0.55] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="h-9 sm:h-10 w-[min(66vw,256px)] rounded-[100%] border-2 border-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.6)]"
            />
            <div className="absolute h-5 sm:h-6 w-[min(46vw,176px)] rounded-[100%] border border-cyan-200/60" />
          </div>

          {/* Spoken Query Label */}
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 max-w-full text-center rounded-full border border-cyan-400/30 bg-[#071A27]/90 px-5 py-2 text-xs sm:text-sm font-semibold text-cyan-100 shadow-lg"
          >
            Searching for <span className="font-extrabold text-white">&ldquo;{query}&rdquo;</span>...
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
