import React from 'react';
import { motion, useScroll, useSpring, HTMLMotionProps } from 'motion/react';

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

export const PageLoaderOverlay: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 0.45, delay: 0.35, ease: EASE_OUT_EXPO }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#023F12] pointer-events-none"
      aria-hidden="true"
    >
      <motion.div
        initial={{ scale: 0.86, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
        className="flex flex-col items-center gap-3"
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/extracted/footer_leaf.png"
            alt=""
            className="h-12 w-12 object-contain"
          />
          <div className="leading-[1.05] text-white">
            <span className="block text-[22px] font-extrabold tracking-tight">Karar</span>
            <span className="block text-[22px] font-extrabold tracking-tight text-[#FACC15]">
              Matab
            </span>
          </div>
        </div>
        <div className="h-1 w-32 overflow-hidden rounded-full bg-white/15">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#FACC15] to-[#86EFAC]"
          />
        </div>
      </motion.div>
    </motion.div>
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
}> = ({ children, className = '', stagger = 0.055 }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 0.08 }}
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

export const StaggerItem: React.FC<HTMLMotionProps<'div'>> = ({
  children,
  className = '',
  ...rest
}) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 18, scale: 0.98 },
      visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.45, ease: EASE_OUT_EXPO },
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
