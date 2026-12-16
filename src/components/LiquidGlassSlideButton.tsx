import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'motion/react';
import { ChevronRight, Check } from 'lucide-react';

type SlidePhase = 'idle' | 'dragging' | 'opening' | 'done';

interface LiquidGlassSlideButtonProps {
  label?: string;
  openingLabel?: string;
  onComplete: () => void;
  autoReset?: boolean;
  className?: string;
}

const KNOB_SIZE = 44;
const TRACK_PADDING = 4;

export const LiquidGlassSlideButton: React.FC<LiquidGlassSlideButtonProps> = ({
  label = 'Slide to explore',
  openingLabel = 'Opening',
  onComplete,
  autoReset = true,
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState(232);
  const [phase, setPhase] = useState<SlidePhase>('idle');
  const timersRef = useRef<number[]>([]);

  const dragX = useMotionValue(0);
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startClientX: number;
    startDragX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startClientX: 0,
    startDragX: 0,
    moved: false,
  });

  const maxDrag = Math.max(trackWidth - KNOB_SIZE - TRACK_PADDING * 2, 120);

  // Measure track width dynamically so resize & responsive breakpoints stay exact
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setTrackWidth(w);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Optical liquid-glass refraction transforms mapped directly from dragX
  const trackTextOpacity = useTransform(dragX, [0, maxDrag * 0.72, maxDrag], [1, 0.45, 0.25]);
  const progressFillWidth = useTransform(dragX, (v) => v + KNOB_SIZE + TRACK_PADDING);
  const magnifiedShiftX = useTransform(dragX, (v) => -(TRACK_PADDING + v));

  const triggerCompletion = useCallback(() => {
    clearTimers();
    animate(dragX, maxDrag, {
      type: 'spring',
      stiffness: 380,
      damping: 30,
    });
    setPhase('opening');

    const t1 = window.setTimeout(() => {
      setPhase('done');
    }, 460);

    const t2 = window.setTimeout(() => {
      onComplete();
    }, 860);

    timersRef.current.push(t1, t2);

    if (autoReset) {
      const t3 = window.setTimeout(() => {
        setPhase('idle');
        animate(dragX, 0, {
          type: 'spring',
          stiffness: 300,
          damping: 26,
        });
      }, 2200);
      timersRef.current.push(t3);
    }
  }, [autoReset, clearTimers, dragX, maxDrag, onComplete]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'opening' || phase === 'done') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startDragX: dragX.get(),
      moved: false,
    };
    setPhase('dragging');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const delta = e.clientX - st.startClientX;
    if (Math.abs(delta) > 5) {
      st.moved = true;
    }
    const nextX = Math.max(0, Math.min(maxDrag, st.startDragX + delta));
    dragX.set(nextX);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    st.pointerId = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const currentX = dragX.get();
    if (!st.moved) {
      // Quick tap / click smoothly slides the liquid glass knob across
      triggerCompletion();
      return;
    }

    if (currentX >= maxDrag * 0.72) {
      triggerCompletion();
    } else {
      setPhase('idle');
      animate(dragX, 0, {
        type: 'spring',
        stiffness: 360,
        damping: 26,
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (phase === 'idle') {
        triggerCompletion();
      }
    }
  };

  const isDragging = phase === 'dragging';
  const isOpeningOrDone = phase === 'opening' || phase === 'done';

  return (
    <div
      ref={trackRef}
      role="button"
      tabIndex={0}
      aria-label={`${label} — drag or press Enter`}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className={`group relative flex h-[52px] w-[224px] sm:w-[244px] items-center rounded-full border border-white/80 bg-[#EEF1F0]/92 p-1 shadow-[0_12px_30px_rgba(0,0,0,0.24),inset_0_2px_4px_rgba(255,255,255,0.85),inset_0_-2px_5px_rgba(0,0,0,0.06)] backdrop-blur-md select-none touch-none cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] ${className}`}
    >
      {/* Subtle luminous emerald wake inside the track as the glass lens moves */}
      <motion.div
        aria-hidden="true"
        style={{ width: progressFillWidth }}
        className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-gradient-to-r from-[#0AA725]/12 via-[#4ADE80]/18 to-transparent"
      />

      {/* Centered Label Layer ("Slide to explore" -> "Opening") */}
      <div className="pointer-events-none relative z-10 flex w-full items-center justify-center pl-8 pr-3">
        <AnimatePresence mode="wait" initial={false}>
          {isOpeningOrDone ? (
            <motion.span
              key="opening-label"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="pr-7 text-[13px] font-bold tracking-tight text-[#142314]"
            >
              {openingLabel}
            </motion.span>
          ) : (
            <motion.span
              key="slide-label"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ opacity: isDragging ? trackTextOpacity : 1 }}
              className="liquid-shimmer-text text-[13px] font-bold tracking-tight whitespace-nowrap"
            >
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Draggable Refractive Liquid Glass Knob */}
      <motion.div
        style={{ x: dragX }}
        animate={{
          scale: isDragging ? 1.16 : isOpeningOrDone ? 1.02 : 1,
        }}
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className={`pointer-events-none absolute left-1 top-1 z-20 flex h-[44px] w-[44px] items-center justify-center rounded-full overflow-hidden transition-colors duration-300 ${
          phase === 'done'
            ? 'bg-[#0AA725] border border-[#86EFAC]/70 shadow-[0_6px_22px_rgba(10,167,37,0.55),inset_0_2px_4px_rgba(255,255,255,0.45)]'
            : isDragging
            ? 'bg-white/24 backdrop-blur-[2px] border border-white/95 shadow-[0_12px_28px_rgba(0,0,0,0.22),inset_0_2px_4px_rgba(255,255,255,0.95),inset_0_-4px_7px_rgba(2,63,18,0.16),inset_2px_0_5px_rgba(186,230,253,0.55),inset_-2px_0_5px_rgba(167,243,208,0.55)]'
            : 'bg-gradient-to-b from-white via-[#F9FAFB] to-[#E5E7EB] border border-white shadow-[0_6px_16px_rgba(0,0,0,0.16),inset_0_2px_3px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.06)]'
        }`}
      >
        {/* Optical Liquid Glass Lens Bending Layer (magnifies text directly underneath while sliding) */}
        {isDragging && (
          <motion.div
            aria-hidden="true"
            style={{ x: magnifiedShiftX }}
            className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-center"
          >
            <div
              style={{ width: trackWidth }}
              className="flex items-center justify-center pl-8 pr-3"
            >
              <span className="scale-[1.2] text-[13px] font-extrabold tracking-tight text-[#023F12]/80 blur-[0.35px] whitespace-nowrap">
                {label}
              </span>
            </div>
          </motion.div>
        )}

        {/* Curved Glass Top Specular Highlight Arc */}
        {phase !== 'done' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-1 h-3 rounded-full bg-gradient-to-b from-white/90 to-transparent"
          />
        )}

        {/* Knob Center Icon State: Chevron -> Spinner -> Checkmark */}
        <span className="relative z-10 flex items-center justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {phase === 'opening' ? (
              <motion.svg
                key="spinner"
                viewBox="0 0 24 24"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1, rotate: 360 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{
                  opacity: { duration: 0.14 },
                  scale: { duration: 0.14 },
                  rotate: { duration: 0.75, repeat: Infinity, ease: 'linear' },
                }}
                className="h-5 w-5 text-[#142314]"
                fill="none"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="8.5"
                  stroke="currentColor"
                  strokeOpacity="0.18"
                  strokeWidth="2.4"
                />
                <path
                  d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </motion.svg>
            ) : phase === 'done' ? (
              <motion.span
                key="check"
                initial={{ opacity: 0, scale: 0.45, rotate: -20 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                className="inline-flex items-center justify-center text-white"
              >
                <Check className="h-5 w-5 stroke-[3]" />
              </motion.span>
            ) : (
              <motion.span
                key="chevron"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.14 }}
                className="inline-flex items-center justify-center text-[#142314]"
              >
                <ChevronRight className="h-5 w-5 stroke-[2.4]" />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </motion.div>
    </div>
  );
};
