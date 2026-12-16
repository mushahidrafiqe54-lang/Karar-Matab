import React, { useId } from 'react';
import { motion, AnimatePresence, useScroll, useSpring, HTMLMotionProps } from 'motion/react';
import { LiquidGlassSlideButton } from './LiquidGlassSlideButton';

export const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ScrollProgressBar: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 z-50 h-[2.5px] origin-left bg-gradient-to-r from-[#FACC15] via-[#C9E828] to-[#0AA725] pointer-events-none"
      aria-hidden="true"
    />
  );
};

export const PageLoaderOverlay: React.FC<{
  visible: boolean;
  phase?: 'slide' | 'animating';
  onSlideComplete?: () => void;
  onSkip?: () => void;
}> = ({ visible, phase = 'animating', onSlideComplete, onSkip }) => {
  const uid = useId().replace(/:/g, '');
  const flareGradId = `intro-flare-${uid}`;
  const ringGlowId = `intro-ring-glow-${uid}`;

  // Outer dial perimeter stars & pill notches matching the 3D disc frame
  const dialTicks = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="karar-intro-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.48, ease: EASE_OUT_EXPO }}
          onClick={phase === 'animating' ? onSkip : undefined}
          className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden select-none px-4 py-6 ${
            phase === 'animating' ? 'cursor-pointer' : ''
          }`}
          style={{
            perspective: '1100px',
            background:
              'radial-gradient(circle at 50% 50%, #3a4449 0%, #1d2629 48%, #0a1012 82%, #040708 100%)',
          }}
          aria-label="Karar Matab website intro experience"
        >
          {/* Subtle atmospheric grid & depth vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          <AnimatePresence mode="wait">
            {phase === 'slide' ? (
              <motion.div
                key="intro-slide-gate"
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92, y: -8 }}
                transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
                className="relative z-20 flex w-full max-w-[440px] flex-col items-center justify-center text-center px-3 py-4"
              >
                <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-b from-[#06631E] via-[#024414] to-[#01290B] shadow-[0_16px_36px_rgba(0,0,0,0.55),0_0_26px_rgba(74,222,128,0.3)]">
                  <img
                    src="/assets/extracted/footer_leaf.png"
                    alt="Karar Matab Logo"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 sm:h-10 sm:w-10 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
                  />
                </div>

                <h1 className="mt-4 text-[clamp(24px,6vw,38px)] font-extrabold tracking-tight text-white leading-[1.1]">
                  Karar <span className="text-[#FACC15]">Matab</span>
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm font-medium tracking-wide text-white/75">
                  Pure Unani Herbal Care
                </p>

                <div className="mt-6 sm:mt-7 flex w-full justify-center">
                  <LiquidGlassSlideButton
                    label="Slide to explore"
                    openingLabel="Opening"
                    autoReset={false}
                    onComplete={() => onSlideComplete?.()}
                  />
                </div>

                {onSkip && (
                  <button
                    type="button"
                    onClick={onSkip}
                    className="mt-5 inline-flex min-h-[40px] items-center justify-center rounded-full px-4 py-2 text-xs font-semibold text-white/60 hover:text-white transition-colors cursor-pointer"
                  >
                    Skip intro →
                  </button>
                )}
              </motion.div>
            ) : (
              /* 3D Mechanical Concentric Disc Assembly */
              <motion.div
                key="intro-orbital-disc"
                initial={{
                  opacity: 0,
                  scale: 0.56,
                  rotateY: -44,
                  rotateX: 24,
                  rotateZ: -26,
                }}
                animate={{
                  opacity: 1,
                  scale: [0.56, 1.06, 1],
                  rotateY: [-44, 8, 0],
                  rotateX: [24, -4, 0],
                  rotateZ: [-26, 4, 0],
                }}
            transition={{
              duration: 1.4,
              times: [0, 0.72, 1],
              ease: EASE_OUT_EXPO,
            }}
            style={{ transformStyle: 'preserve-3d' }}
            className="relative flex h-[min(78vw,68dvh,460px)] w-[min(78vw,68dvh,460px)] min-h-[210px] min-w-[210px] items-center justify-center shrink-0"
          >
            {/* Outer Chrome Star-Dial Ring */}
            <motion.svg
              viewBox="0 0 500 500"
              initial={{ rotate: -40, scale: 0.92 }}
              animate={{ rotate: 36, scale: 1 }}
              transition={{ duration: 5.0, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_0_24px_rgba(255,255,255,0.18)]"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={ringGlowId} cx="50%" cy="50%" r="50%">
                  <stop offset="58%" stopColor="#141b1e" stopOpacity="0.92" />
                  <stop offset="86%" stopColor="#2c353a" stopOpacity="0.95" />
                  <stop offset="97%" stopColor="#d1d5db" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0.95" />
                </radialGradient>
              </defs>
              <circle
                cx="250"
                cy="250"
                r="240"
                fill={`url(#${ringGlowId})`}
                stroke="rgba(255,255,255,0.72)"
                strokeWidth="3.5"
              />
              <circle
                cx="250"
                cy="250"
                r="224"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              {dialTicks.map((deg, idx) => (
                <g key={deg} transform={`rotate(${deg} 250 250)`}>
                  {idx % 2 === 0 ? (
                    <rect
                      x="243"
                      y="24"
                      width="14"
                      height="24"
                      rx="5"
                      fill="rgba(12,18,20,0.75)"
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="1.4"
                    />
                  ) : (
                    <polygon
                      points="250,27 252.5,33 258.5,33 253.6,36.8 255.4,42.5 250,39 244.6,42.5 246.4,36.8 241.5,33 247.5,33"
                      fill="rgba(255,255,255,0.72)"
                    />
                  )}
                </g>
              ))}
            </motion.svg>

            {/* Layer 1 Segmented Arcs — Fast Clockwise Sweep (Emerald + Dark Chrome) */}
            <motion.svg
              viewBox="0 0 500 500"
              initial={{ rotate: 0, scale: 0.82 }}
              animate={{ rotate: 340, scale: [0.82, 1.05, 1] }}
              transition={{ duration: 5.0, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <circle
                cx="250"
                cy="250"
                r="192"
                fill="none"
                stroke="#0AA725"
                strokeWidth="16"
                strokeDasharray="175 75 110 95 85 115"
                strokeOpacity="0.92"
              />
              <circle
                cx="250"
                cy="250"
                r="176"
                fill="none"
                stroke="#11181c"
                strokeWidth="10"
                strokeDasharray="130 60 95 80"
                strokeDashoffset="40"
              />
            </motion.svg>

            {/* Layer 2 Segmented Arcs — Counter-Clockwise Metallic & Gold Sweep */}
            <motion.svg
              viewBox="0 0 500 500"
              initial={{ rotate: 30, scale: 1.15 }}
              animate={{ rotate: -420, scale: 1 }}
              transition={{ duration: 5.0, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <circle
                cx="250"
                cy="250"
                r="156"
                fill="none"
                stroke="rgba(229,231,235,0.75)"
                strokeWidth="7"
                strokeDasharray="120 55 80 70 140 60"
              />
              <circle
                cx="250"
                cy="250"
                r="142"
                fill="none"
                stroke="#FACC15"
                strokeWidth="5.5"
                strokeDasharray="95 110 70 95"
                strokeOpacity="0.9"
              />
              <circle
                cx="250"
                cy="250"
                r="128"
                fill="none"
                stroke="#16A34A"
                strokeWidth="11"
                strokeDasharray="140 75 65 85"
                strokeDashoffset="25"
                strokeOpacity="0.88"
              />
            </motion.svg>

            {/* Inner Glowing Fine HUD Hairline Rings */}
            <motion.svg
              viewBox="0 0 500 500"
              initial={{ rotate: -20 }}
              animate={{ rotate: 220 }}
              transition={{ duration: 5.0, ease: 'linear' }}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <circle
                cx="250"
                cy="250"
                r="110"
                fill="rgba(209,213,219,0.14)"
                stroke="#4ADE80"
                strokeWidth="2.5"
                strokeDasharray="85 40 45 55"
              />
              <circle
                cx="250"
                cy="250"
                r="96"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="1.5"
                strokeDasharray="150 45"
              />
            </motion.svg>

            {/* Radial Wispy Smoke / Shockwave Ring & Bright Light Flare Burst */}
            <motion.div
              initial={{ scale: 0.35, opacity: 0 }}
              animate={{ scale: [0.35, 1.4, 2.05], opacity: [0, 0.88, 0] }}
              transition={{ delay: 1.85, duration: 1.15, ease: EASE_OUT_EXPO }}
              className="pointer-events-none absolute h-[46%] w-[46%] rounded-full border-4 border-white/80 blur-[2px] shadow-[0_0_50px_rgba(250,204,21,0.9)]"
              aria-hidden="true"
            />
            <motion.svg
              viewBox="0 0 200 200"
              initial={{ scale: 0.2, opacity: 0 }}
              animate={{ scale: [0.2, 2.35, 1.25], opacity: [0, 1, 0] }}
              transition={{ delay: 1.9, duration: 1.05, ease: EASE_OUT_EXPO }}
              className="pointer-events-none absolute z-30 h-[50%] w-[50%]"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={flareGradId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="35%" stopColor="#fef08a" stopOpacity="0.85" />
                  <stop offset="70%" stopColor="#4ade80" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="100" cy="100" r="88" fill={`url(#${flareGradId})`} />
              {/* Horizontal anamorphic lens flare streak */}
              <ellipse cx="100" cy="100" rx="98" ry="6" fill="rgba(255,255,255,0.88)" />
            </motion.svg>

            {/* Center 3D Chrome-Beveled Karar Matab Logo Medallion (replaces YouTube logo) */}
            <motion.div
              initial={{ scale: 0.38, opacity: 0, rotateX: 28, rotateY: -26 }}
              animate={{
                scale: [0.38, 1.22, 1],
                opacity: [0, 1, 1],
                rotateX: [28, -10, 0],
                rotateY: [-26, 12, 0],
              }}
              transition={{
                delay: 0.72,
                duration: 1.18,
                times: [0, 0.68, 1],
                ease: EASE_OUT_EXPO,
              }}
              style={{ transformStyle: 'preserve-3d' }}
              className="relative z-20 flex max-w-[74%] items-center justify-center rounded-[18px] sm:rounded-[26px] bg-gradient-to-br from-[#ffffff] via-[#cbd5e1] to-[#64748b] p-[3px] sm:p-[4px] shadow-[0_18px_45px_rgba(0,0,0,0.65),0_0_28px_rgba(74,222,128,0.45)]"
            >
              <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[15px] sm:rounded-[22px] bg-gradient-to-b from-[#06631E] via-[#024414] to-[#01290B] px-3.5 py-2.5 min-[420px]:px-5 min-[420px]:py-3 sm:px-7 sm:py-4 border border-white/25">
                {/* Glossy top glass highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent"
                />
                <div className="relative z-10 flex items-center gap-2 min-[420px]:gap-2.5 sm:gap-3">
                  <img
                    src="/assets/extracted/footer_leaf.png"
                    alt="Karar Matab Logo"
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 min-[420px]:h-9 min-[420px]:w-9 sm:h-12 sm:w-12 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] shrink-0"
                  />
                  <div className="leading-[1.02] text-left">
                    <span className="block text-[clamp(14px,min(4.2vw,4dvh),24px)] font-extrabold tracking-tight text-white drop-shadow-xs">
                      Karar
                    </span>
                    <span className="block text-[clamp(14px,min(4.2vw,4dvh),24px)] font-extrabold tracking-tight text-[#FACC15] drop-shadow-xs">
                      Matab
                    </span>
                  </div>
                </div>
                <span className="relative z-10 mt-1 sm:mt-1.5 whitespace-nowrap text-[clamp(7px,min(2vw,1.9dvh),10px)] font-bold uppercase tracking-[0.14em] sm:tracking-[0.2em] text-[#D1FAE5]/95">
                  Pure Unani Herbal Care
                </span>
              </div>
            </motion.div>
          </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle skip hint at bottom during orbital animation */}
          {phase === 'animating' && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              transition={{ delay: 0.6, duration: 0.3 }}
              className="pointer-events-none absolute bottom-3 sm:bottom-6 inset-x-4 text-center text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase text-white/70"
            >
              Karar Matab • Tap anywhere to skip
            </motion.span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface SectionRevealProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  delay?: number;
  yOffset?: number;
}

export const SectionReveal: React.FC<SectionRevealProps> = ({
  children,
  delay = 0,
  yOffset = 22,
  className = '',
  ...rest
}) => (
  <motion.div
    initial={{ opacity: 0, y: yOffset }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.08 }}
    transition={{ duration: 0.52, delay, ease: EASE_OUT_EXPO }}
    className={className}
    {...rest}
  >
    {children}
  </motion.div>
);

export const SectionHeadingAnimated: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  lineClassName?: string;
  headingClassName?: string;
  compactLines?: boolean;
}> = ({
  title,
  subtitle,
  lineClassName = 'h-[2px] w-16 sm:w-20 bg-[#276A31]',
  headingClassName = 'text-[19px] sm:text-[21px] font-extrabold text-[#142314] text-center',
  compactLines = false,
}) => (
  <div className="flex flex-col items-center mb-4">
    <div className="flex items-center justify-center gap-4 w-full">
      <motion.span
        initial={{ scaleX: 0, opacity: 0 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className={`${lineClassName} origin-right ${compactLines ? '' : ''}`}
      />
      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        className={headingClassName}
      >
        {title}
      </motion.h2>
      <motion.span
        initial={{ scaleX: 0, opacity: 0 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className={`${lineClassName} origin-left`}
      />
    </div>
    {subtitle && (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT_EXPO }}
      >
        {subtitle}
      </motion.div>
    )}
  </div>
);

export const StaggerGrid: React.FC<{
  children: React.ReactNode;
  className?: string;
  stagger?: number;
  viewportOnce?: boolean;
  viewportAmount?: number;
}> = ({ children, className = '', stagger = 0.055, viewportOnce = true, viewportAmount = 0.08 }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: viewportOnce, amount: viewportAmount }}
    variants={{
      hidden: {},
      visible: {
        transition: {
          staggerChildren: stagger,
        },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<
  HTMLMotionProps<'div'> & { initialY?: number; initialScale?: number; duration?: number }
> = ({
  children,
  className = '',
  initialY = 18,
  initialScale = 0.98,
  duration = 0.45,
  ...rest
}) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: initialY, scale: initialScale },
      visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration, ease: EASE_OUT_EXPO },
      },
    }}
    className={className}
    {...rest}
  >
    {children}
  </motion.div>
);

export const FloatingBotanicalBackdrop: React.FC<{
  variant?: 'hero' | 'trust' | 'footer';
}> = ({ variant = 'hero' }) => {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Soft glowing aura orb */}
      <motion.div
        animate={{
          scale: [1, 1.08, 1],
          opacity: variant === 'hero' ? [0.16, 0.26, 0.16] : [0.08, 0.15, 0.08],
        }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-12 left-[18%] h-56 w-56 rounded-full bg-[#4ADE80]/25 blur-3xl"
      />
      <motion.div
        animate={{
          scale: [1.05, 0.96, 1.05],
          opacity: variant === 'hero' ? [0.12, 0.2, 0.12] : [0.06, 0.12, 0.06],
        }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-14 left-[42%] h-48 w-48 rounded-full bg-[#FACC15]/15 blur-3xl"
      />

      {/* Subtle floating herbal leaf vector outlines */}
      <motion.svg
        viewBox="0 0 64 64"
        animate={{ y: [-5, 5, -5], rotate: [-4, 4, -4] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute left-[5%] top-5 h-9 w-9 text-[#86EFAC]/10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M12 52C12 26 30 12 52 12C52 34 38 52 12 52Z" />
        <path d="M12 52L44 20" />
      </motion.svg>

      <motion.svg
        viewBox="0 0 64 64"
        animate={{ y: [6, -6, 6], rotate: [5, -5, 5] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:block absolute left-[38%] bottom-4 h-7 w-7 text-[#FACC15]/12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M12 52C12 26 30 12 52 12C52 34 38 52 12 52Z" />
        <path d="M12 52L44 20" />
      </motion.svg>
    </div>
  );
};

export const AnimatedDigit: React.FC<{
  value: string | number;
  label: string;
  className?: string;
}> = ({ value, label, className = '' }) => (
  <span className={`inline-flex items-center overflow-hidden ${className}`}>
    <motion.span
      key={`${label}-${value}`}
      initial={{ y: -6, opacity: 0.45 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      className="inline-block"
    >
      {String(value).padStart(2, '0')}
    </motion.span>
    <span>{label}</span>
  </span>
);

export const GlowingOrbitalRing: React.FC<{
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  ringPadding?: string;
  tone?: 'emerald' | 'gold' | 'violet';
}> = ({
  children,
  className = '',
  innerClassName = 'bg-white dark:bg-[#0D2112]',
  ringPadding = 'p-[3px]',
  tone = 'emerald',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradMainId = `orb-main-${uid}`;
  const gradAltId = `orb-alt-${uid}`;

  const palette =
    tone === 'gold'
      ? {
          c1: '#FACC15',
          c2: '#C9E828',
          c3: '#4ADE80',
          c4: '#FDE047',
          conic:
            'conic-gradient(from 0deg, rgba(250,204,21,0.95) 0deg, rgba(201,232,40,0.85) 75deg, rgba(74,222,128,0.18) 150deg, rgba(250,204,21,0.95) 215deg, rgba(134,239,172,0.85) 285deg, rgba(250,204,21,0.18) 340deg, rgba(250,204,21,0.95) 360deg)',
        }
      : tone === 'violet'
      ? {
          c1: '#7C3AED',
          c2: '#A855F7',
          c3: '#6366F1',
          c4: '#C084FC',
          conic:
            'conic-gradient(from 0deg, rgba(124,58,237,0.95) 0deg, rgba(168,85,247,0.8) 80deg, rgba(192,132,252,0.14) 150deg, rgba(99,102,241,0.95) 215deg, rgba(168,85,247,0.85) 295deg, rgba(124,58,237,0.15) 345deg, rgba(124,58,237,0.95) 360deg)',
        }
      : {
          c1: '#0AA725',
          c2: '#4ADE80',
          c3: '#FACC15',
          c4: '#15803D',
          conic:
            'conic-gradient(from 0deg, rgba(10,167,37,0.95) 0deg, rgba(74,222,128,0.88) 72deg, rgba(250,204,21,0.22) 145deg, rgba(21,128,61,0.95) 210deg, rgba(250,204,21,0.85) 285deg, rgba(10,167,37,0.16) 342deg, rgba(10,167,37,0.95) 360deg)',
        };

  return (
    <div className={`relative inline-flex items-center justify-center rounded-full ${ringPadding} ${className}`}>
      {/* Soft blurred luminous aura ring */}
      <span
        aria-hidden="true"
        className="animate-orbital-spin pointer-events-none absolute -inset-[2px] rounded-full opacity-75 blur-[2.5px]"
        style={{ background: palette.conic }}
      />

      {/* Crisp textured glowing brush-stroke orbital SVG */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="animate-orbital-spin pointer-events-none absolute -inset-[1px] h-[calc(100%+2px)] w-[calc(100%+2px)]"
      >
        <defs>
          <linearGradient id={gradMainId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.c1} stopOpacity="1" />
            <stop offset="50%" stopColor={palette.c2} stopOpacity="0.92" />
            <stop offset="100%" stopColor={palette.c3} stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={gradAltId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.c4} stopOpacity="0.95" />
            <stop offset="60%" stopColor={palette.c2} stopOpacity="0.7" />
            <stop offset="100%" stopColor={palette.c1} stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={`url(#${gradMainId})`}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeDasharray="118 46 82 44"
        />
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={`url(#${gradAltId})`}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="48 92 64 86"
          strokeDashoffset="32"
        />
        {/* Subtle luminous orbital spark specks */}
        <circle cx="50" cy="4" r="2.1" fill={palette.c3} opacity="0.9" />
        <circle cx="93" cy="64" r="1.6" fill={palette.c2} opacity="0.85" />
        <circle cx="14" cy="24" r="1.5" fill={palette.c1} opacity="0.8" />
      </svg>

      {/* Inner circular icon surface */}
      <div className={`relative z-10 flex items-center justify-center rounded-full ${innerClassName}`}>
        {children}
      </div>
    </div>
  );
};

function seededUnit(seed: number): number {
  const raw = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return raw - Math.floor(raw);
}

interface ScatterCustom {
  seed: number;
  order: number;
  baseDelay: number;
}

const scatterCharVariants = {
  hidden: ({ seed }: ScatterCustom) => ({
    x: (seededUnit(seed * 3 + 1) - 0.5) * 92,
    y: (seededUnit(seed * 3 + 2) - 0.5) * 76,
    rotate: (seededUnit(seed * 3 + 3) - 0.5) * 58,
    scale: 0.52 + seededUnit(seed * 3 + 4) * 0.84,
    opacity: 0,
    filter: 'blur(7px)',
  }),
  visible: ({ seed, order, baseDelay }: ScatterCustom) => {
    const delay = baseDelay + order * 0.02 + seededUnit(seed * 7 + 5) * 0.11;
    return {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      opacity: 1,
      filter: 'blur(0px)',
      transition: {
        x: { type: 'spring' as const, stiffness: 185, damping: 16, mass: 0.78, delay },
        y: { type: 'spring' as const, stiffness: 185, damping: 16, mass: 0.78, delay },
        rotate: { type: 'spring' as const, stiffness: 175, damping: 15, mass: 0.78, delay },
        scale: { type: 'spring' as const, stiffness: 195, damping: 16, mass: 0.78, delay },
        opacity: { duration: 0.34, delay, ease: EASE_OUT_EXPO },
        filter: { duration: 0.42, delay, ease: EASE_OUT_EXPO },
      },
    };
  },
  exit: ({ seed }: ScatterCustom) => {
    const exitDelay = seededUnit(seed * 6 + 9) * 0.09;
    return {
      x: (seededUnit(seed * 4 + 11) - 0.5) * 108,
      y: (seededUnit(seed * 4 + 12) - 0.5) * 82,
      rotate: (seededUnit(seed * 4 + 13) - 0.5) * 66,
      scale: 0.48 + seededUnit(seed * 4 + 14) * 0.72,
      opacity: 0,
      filter: 'blur(6px)',
      transition: {
        duration: 0.42,
        delay: exitDelay,
        ease: [0.32, 0, 0.67, 0] as [number, number, number, number],
      },
    };
  },
};

export const KineticScatterLine: React.FC<{
  text: string;
  slideSeed?: number;
  baseDelay?: number;
  className?: string;
}> = ({ text, slideSeed = 1, baseDelay = 0, className = '' }) => {
  const hasJoinedScript = /[\u0600-\u06FF]/.test(text);
  const words = text.split(' ');
  let runningOrder = 0;

  return (
    <span className={`block ${className}`} aria-label={text}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex flex-wrap items-baseline gap-x-[0.27em]">
        {words.map((word, wIdx) => {
          if (hasJoinedScript) {
            const idx = runningOrder++;
            const seed = slideSeed * 1009 + wIdx * 37 + 13;
            return (
              <motion.span
                key={`${wIdx}-${word}`}
                variants={scatterCharVariants}
                custom={{ seed, order: idx * 2, baseDelay }}
                className="inline-block will-change-transform"
              >
                {word}
              </motion.span>
            );
          }

          const chars = Array.from(word);
          return (
            <span key={`${wIdx}-${word}`} className="inline-block whitespace-nowrap">
              {chars.map((char, cIdx) => {
                const idx = runningOrder++;
                const seed =
                  slideSeed * 1009 + wIdx * 131 + cIdx * 31 + char.charCodeAt(0);
                return (
                  <motion.span
                    key={`${wIdx}-${cIdx}-${char}`}
                    variants={scatterCharVariants}
                    custom={{ seed, order: idx, baseDelay }}
                    className="inline-block will-change-transform"
                  >
                    {char}
                  </motion.span>
                );
              })}
            </span>
          );
        })}
      </span>
    </span>
  );
};



