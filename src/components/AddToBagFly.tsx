import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check } from 'lucide-react';

export interface FlyToBagDetail {
  image: string;
  title?: string;
  startX: number;
  startY: number;
}

export function triggerFlyToBag(detail: FlyToBagDetail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<FlyToBagDetail>('km:fly-to-bag', { detail }));
}

export const KraftBagVisual: React.FC<{
  dropKey: number;
  droppingImage?: string;
  className?: string;
}> = ({ dropKey, droppingImage, className = '' }) => {
  const isDropping = dropKey > 0;

  return (
    <motion.div
      key={`bag-bounce-${dropKey}`}
      animate={
        isDropping
          ? {
              scaleY: [1, 1, 0.91, 1.05, 1],
              scaleX: [1, 1, 1.05, 0.98, 1],
              y: [0, 0, 5, -2, 0],
            }
          : { scaleY: 1, scaleX: 1, y: 0 }
      }
      transition={{
        duration: 0.72,
        times: [0, 0.48, 0.65, 0.84, 1],
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`relative select-none ${className}`}
    >
      {/* Inner Dark Pocket Mouth + Dropping Peek Item */}
      <div className="relative mx-auto h-full w-full overflow-hidden rounded-t-[6px] rounded-b-lg shadow-[0_10px_22px_rgba(20,35,20,0.12)]">
        {/* Top Folded Dark Interior Opening */}
        <div
          className="absolute inset-x-0 top-0 h-[15%] rounded-t-[6px]"
          style={{
            background: 'linear-gradient(180deg, #9A7B56 0%, #7E6240 100%)',
          }}
        />

        {/* Peeking Product Inside Bag Mouth during Drop */}
        <AnimatePresence>
          {isDropping && droppingImage && (
            <motion.div
              key={`peek-${dropKey}`}
              initial={{ y: -28, scale: 0.65, opacity: 0, rotate: 10 }}
              animate={{
                y: [-28, -4, 14],
                scale: [0.65, 0.7, 0.56],
                opacity: [0, 1, 0],
                rotate: [10, 0, -4],
              }}
              transition={{
                delay: 0.28,
                duration: 0.44,
                times: [0, 0.42, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute inset-x-0 top-[4%] z-10 flex justify-center"
            >
              <img
                src={droppingImage}
                alt=""
                referrerPolicy="no-referrer"
                className="h-12 w-12 object-contain drop-shadow-sm"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Front Kraft Paper Bag Body */}
        <div
          className="relative z-20 mt-[11%] flex h-[89%] w-full flex-col items-center justify-center border-t border-[#C4A882]/70"
          style={{
            background: 'linear-gradient(160deg, #E7D5BC 0%, #DBC1A0 58%, #CFAF88 100%)',
          }}
        >
          {/* Subtle top kraft fold crease */}
          <div className="absolute inset-x-0 top-0 h-[7px] bg-black/5" />

          {/* Side vertical gusset highlight */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[6%] bg-white/15" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[6%] bg-black/5" />

          {/* Centered Brand Seal Emblem */}
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border border-[#8A6D4B]/35 bg-[#D4B896]/45 shadow-inner">
            <img
              src="/assets/extracted/logo_leaf.png"
              alt="Karar Matab"
              referrerPolicy="no-referrer"
              className="h-5 w-5 sm:h-6 sm:w-6 object-contain opacity-85"
            />
            <span className="mt-0.5 text-[6px] sm:text-[7px] font-extrabold uppercase tracking-wider text-[#5A442A]">
              Karar
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

interface AddToBagButtonProps {
  label: string;
  addedLabel?: string;
  productImage: string;
  productTitle?: string;
  disabled?: boolean;
  onAdd: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  icon?: React.ReactNode;
}

export const AddToBagMorphButton: React.FC<AddToBagButtonProps> = ({
  label,
  addedLabel = 'Added',
  productImage,
  productTitle,
  disabled = false,
  onAdd,
  className = '',
  icon,
}) => {
  const [added, setAdded] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFlyToBag({
      image: productImage,
      title: productTitle,
      startX: rect.left + rect.width / 2,
      startY: rect.top - 26,
    });
    onAdd(e);
    setAdded(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setAdded(false), 1550);
  };

  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileTap={{ scale: 0.96 }}
      onClick={handleClick}
      className={`relative overflow-hidden ${className} ${
        added ? '!bg-[#111517] !text-white' : ''
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {added ? (
          <motion.span
            key="added-state"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center justify-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5 text-[#4ADE80] stroke-[3]" />
            <span>{addedLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle-state"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center justify-center gap-1.5"
          >
            {icon}
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

interface ActiveFlight {
  id: number;
  image: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export const GlobalFlyToBagOverlay: React.FC<{
  targetRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ targetRef }) => {
  const [flights, setFlights] = useState<ActiveFlight[]>([]);

  useEffect(() => {
    const handleFly = (evt: Event) => {
      const custom = evt as CustomEvent<FlyToBagDetail>;
      const d = custom.detail;
      if (!d?.image) return;

      const targetRect = targetRef.current?.getBoundingClientRect();
      const endX = targetRect ? targetRect.left + targetRect.width / 2 : window.innerWidth - 96;
      const endY = targetRect ? targetRect.top + targetRect.height / 2 : 52;

      const id = Date.now() + Math.floor(Math.random() * 1000);
      setFlights((prev) => [
        ...prev.slice(-3),
        { id, image: d.image, startX: d.startX, startY: d.startY, endX, endY },
      ]);

      window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => f.id !== id));
      }, 780);
    };

    window.addEventListener('km:fly-to-bag', handleFly as EventListener);
    return () => window.removeEventListener('km:fly-to-bag', handleFly as EventListener);
  }, [targetRef]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {flights.map((f) => {
          const midX = (f.startX + f.endX) / 2;
          const arcY = Math.min(f.startY, f.endY) - 90;
          return (
            <React.Fragment key={f.id}>
              {/* Burst motion arcs near launch */}
              <motion.svg
                viewBox="0 0 80 60"
                initial={{ opacity: 0.9, scale: 0.5, x: f.startX - 40, y: f.startY - 30 }}
                animate={{ opacity: 0, scale: 1.25 }}
                transition={{ duration: 0.34, ease: 'easeOut' }}
                className="fixed left-0 top-0 h-14 w-16"
              >
                <path
                  d="M14 42 Q8 22 24 14"
                  fill="none"
                  stroke="#0AA725"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <path
                  d="M66 42 Q72 22 56 14"
                  fill="none"
                  stroke="#FACC15"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </motion.svg>

              {/* Parabolic leaping product thumbnail flying into header bag */}
              <motion.div
                initial={{
                  x: f.startX - 24,
                  y: f.startY - 24,
                  scale: 1,
                  rotate: 0,
                  opacity: 1,
                }}
                animate={{
                  x: [f.startX - 24, midX - 20, f.endX - 18],
                  y: [f.startY - 24, arcY, f.endY - 18],
                  scale: [1, 0.85, 0.34],
                  rotate: [0, -14, 16],
                  opacity: [1, 1, 0.25],
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
                className="fixed left-0 top-0 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-white p-1 shadow-lg"
              >
                <img
                  src={f.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain"
                />
              </motion.div>
            </React.Fragment>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
