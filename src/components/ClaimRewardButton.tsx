import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X } from 'lucide-react';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  flip: number;
  vFlip: number;
  life: number;
  maxLife: number;
  kind: 'confetti' | 'ribbon';
  ribbonLen: number;
  phase: number;
  freq: number;
}

const PALETTE = [
  '#EF4444', // Red
  '#2563EB', // Royal Blue
  '#FACC15', // Gold
  '#10B981', // Emerald
  '#7C3AED', // Purple
  '#EC4899', // Pink
  '#F97316', // Orange
  '#06B6D4', // Cyan
];

export function readUserRewardPoints(email?: string): number {
  if (typeof window === 'undefined' || !email) return 0;
  try {
    const raw = window.localStorage.getItem(`km_reward_points_v1_${email.toLowerCase()}`);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  } catch {
    return 0;
  }
}

export function awardUserRewardPoints(email: string, delta: number): number {
  if (typeof window === 'undefined' || !email) return delta;
  const key = `km_reward_points_v1_${email.toLowerCase()}`;
  const current = readUserRewardPoints(email);
  const next = current > 0 ? current : delta;
  try {
    window.localStorage.setItem(key, String(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

interface ClaimRewardButtonProps {
  userEmail?: string;
  pointsAmount?: number;
  size?: 'md' | 'lg';
  onClaimed?: (points: number) => void;
}

export const ClaimRewardButton: React.FC<ClaimRewardButtonProps> = ({
  userEmail,
  pointsAmount = 500,
  size = 'md',
  onClaimed,
}) => {
  const [phase, setPhase] = useState<'idle' | 'opening' | 'claimed'>('idle');
  const [displayPoints, setDisplayPoints] = useState(0);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ConfettiPiece[]>([]);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const startConfettiLoop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.045);
      last = now;

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const floorY = window.innerHeight - 14;
      const alive: ConfettiPiece[] = [];

      for (const p of particlesRef.current) {
        p.life += dt;
        if (p.life >= p.maxLife) continue;

        if (p.kind === 'ribbon') {
          p.vy += 420 * dt;
          p.vx *= 1 - 1.15 * dt;
          p.vy *= 1 - 0.85 * dt;
          p.x += p.vx * dt + Math.sin(p.life * 6 + p.phase) * 32 * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
        } else {
          p.vy += 520 * dt;
          p.vx *= 1 - 1.45 * dt;
          p.vy *= 1 - 1.15 * dt;
          p.x += p.vx * dt + Math.sin(p.life * 7 + p.phase) * 24 * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
          p.flip += p.vFlip * dt;
        }

        if (p.y > floorY) {
          p.y = floorY;
          p.vy = -Math.abs(p.vy) * 0.22;
          p.vx *= 0.65;
          p.vRot *= 0.6;
        }

        const fadeStart = p.maxLife * 0.72;
        const alpha =
          p.life > fadeStart ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart)) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.kind === 'ribbon') {
          ctx.strokeStyle = p.color;
          ctx.lineCap = 'round';
          ctx.lineWidth = p.size * 0.42;
          ctx.beginPath();
          const segs = 9;
          for (let s = 0; s <= segs; s++) {
            const t = s / segs;
            const rx = (t - 0.5) * p.ribbonLen;
            const ry = Math.sin(t * p.freq + p.life * 7 + p.phase) * (p.size * 0.95);
            if (s === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.stroke();
        } else {
          const scaleY = Math.max(0.18, Math.abs(Math.cos(p.flip)));
          ctx.scale(1, scaleY);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.55, -p.size * 0.34, p.size * 1.1, p.size * 0.68);
        }

        ctx.restore();
        alive.push(p);
      }

      particlesRef.current = alive;
      if (alive.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const spawnBurst = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    const originX = rect ? rect.left + rect.width * 0.32 : window.innerWidth / 2;
    const originY = rect ? rect.top + rect.height * 0.45 : window.innerHeight / 2;
    const widthSpread = rect ? rect.width * 0.55 : 100;

    const pieces: ConfettiPiece[] = [];
    // Colorful falling & fluttering confetti petals
    for (let i = 0; i < 88; i++) {
      const angle = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      const speed = 260 + Math.random() * 540;
      pieces.push({
        x: originX + (Math.random() - 0.4) * widthSpread,
        y: originY + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 140,
        vy: Math.sin(angle) * speed - 90,
        size: 6 + Math.random() * 6,
        color: PALETTE[i % PALETTE.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 11,
        flip: Math.random() * Math.PI * 2,
        vFlip: 5 + Math.random() * 10,
        life: 0,
        maxLife: 2.8 + Math.random() * 1.3,
        kind: 'confetti',
        ribbonLen: 0,
        phase: Math.random() * Math.PI * 2,
        freq: 0,
      });
    }

    // Swirling curly ribbons (just like the video!)
    for (let i = 0; i < 20; i++) {
      const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const speed = 300 + Math.random() * 440;
      pieces.push({
        x: originX + (Math.random() - 0.35) * widthSpread,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        size: 7 + Math.random() * 4,
        color: PALETTE[(i * 3) % PALETTE.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 6,
        flip: 0,
        vFlip: 0,
        life: 0,
        maxLife: 3.1 + Math.random() * 1.1,
        kind: 'ribbon',
        ribbonLen: 36 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        freq: 4.5 + Math.random() * 3.5,
      });
    }

    particlesRef.current = [...particlesRef.current, ...pieces];
    startConfettiLoop();
  }, [startConfettiLoop]);

  const animateCounter = useCallback(() => {
    const start = performance.now();
    const duration = 520;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayPoints(Math.round(eased * pointsAmount));
      if (t < 1) {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  }, [pointsAmount]);

  const handleClick = () => {
    if (phase === 'opening') return;
    clearTimers();
    setPhase('opening');
    setDisplayPoints(0);

    const t1 = window.setTimeout(() => {
      spawnBurst();
      setPhase('claimed');
      animateCounter();
      if (userEmail) {
        awardUserRewardPoints(userEmail, pointsAmount);
      }
      onClaimed?.(pointsAmount);

      const t2 = window.setTimeout(() => {
        setPhase('idle');
      }, 3600);
      timersRef.current.push(t2);
    }, 380);
    timersRef.current.push(t1);
  };

  const isClaimed = phase === 'claimed';
  const isOpening = phase === 'opening';
  const sizeClasses =
    size === 'lg'
      ? 'min-w-[235px] px-7 py-3.5 text-sm'
      : 'min-w-[196px] px-5 py-2.5 text-xs';

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[120] h-full w-full"
      />
      <motion.button
        ref={buttonRef}
        type="button"
        onClick={handleClick}
        whileHover={{ scale: 1.025 }}
        whileTap={{ scale: 0.96 }}
        animate={{
          backgroundColor: isClaimed ? '#F9CD48' : '#161822',
          color: isClaimed ? '#111827' : '#FFFFFF',
          scale: isOpening ? [1, 0.96, 1.03, 1] : isClaimed ? [1.04, 1] : 1,
        }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-2xl font-bold tracking-tight shadow-[0_12px_30px_rgba(17,24,39,0.22)] cursor-pointer select-none ${sizeClasses}`}
      >
        {/* Subtle floating button sparkles (matches video) */}
        {!isClaimed && (
          <>
            <motion.span
              animate={{ opacity: [0.2, 0.9, 0.2], scale: [0.8, 1.2, 0.8] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute right-5 top-2.5 h-1.5 w-1.5 rounded-full bg-white/80"
            />
            <motion.span
              animate={{ opacity: [0.15, 0.75, 0.15], y: [0, -3, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
              className="pointer-events-none absolute right-9 bottom-2.5 h-1 w-1 rounded-full bg-amber-300/80"
            />
          </>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {phase === 'idle' && (
            <motion.span
              key="idle"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.18 }}
              className="inline-flex items-center gap-2"
            >
              <span aria-hidden="true" className="text-base leading-none">
                🎁
              </span>
              <span>Claim reward</span>
            </motion.span>
          )}

          {phase === 'opening' && (
            <motion.span
              key="opening"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-2"
            >
              <motion.span
                aria-hidden="true"
                animate={{ rotate: [-10, 12, -10, 10, 0], scale: [1, 1.18, 1] }}
                transition={{ duration: 0.36 }}
                className="text-base leading-none"
              >
                🎁
              </motion.span>
              <span>Opening your gift...</span>
            </motion.span>
          )}

          {phase === 'claimed' && (
            <motion.span
              key="claimed"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.22 }}
              className="inline-flex items-center gap-2 font-extrabold"
            >
              <Check className="h-4 w-4 stroke-[2.75]" />
              <span>+{displayPoints} points</span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </>
  );
};

interface SignInRewardModalProps {
  isOpen: boolean;
  userName: string;
  userEmail: string;
  onClose: () => void;
  onClaimed?: (points: number) => void;
}

const SPARKLE_DOTS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${8 + ((i * 19) % 84)}%`,
  top: `${10 + ((i * 29) % 78)}%`,
  size: i % 3 === 0 ? 5 : 3,
  delay: (i % 6) * 0.35,
  duration: 2.4 + (i % 4) * 0.6,
}));

export const SignInRewardModal: React.FC<SignInRewardModalProps> = ({
  isOpen,
  userName,
  userEmail,
  onClose,
  onClaimed,
}) => {
  const [claimedNow, setClaimedNow] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setClaimedNow(false);
    }
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-[4px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="relative w-full max-w-[380px] overflow-hidden rounded-[28px] border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D1E12] px-6 py-10 text-center shadow-[0_28px_72px_rgba(0,0,0,0.28)]"
          >
            {/* Subtle background floating sparkles like the video */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {SPARKLE_DOTS.map((d) => (
                <motion.span
                  key={d.id}
                  style={{ left: d.left, top: d.top, width: d.size, height: d.size }}
                  animate={{ opacity: [0.15, 0.75, 0.15], y: [0, -8, 0] }}
                  transition={{
                    duration: d.duration,
                    repeat: Infinity,
                    delay: d.delay,
                    ease: 'easeInOut',
                  }}
                  className="absolute rounded-full bg-gray-300/80 dark:bg-emerald-400/25"
                />
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close reward popup"
              className="absolute right-4 top-4 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 text-gray-500 dark:text-white/70 hover:bg-black/10 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            <div className="relative z-10 space-y-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0AA725]">
                  Welcome, {userName}
                </p>
                <h3 className="mt-1 text-lg font-extrabold text-[#111827] dark:text-white">
                  {claimedNow ? 'Reward Unlocked!' : 'Your Sign-In Gift is Ready'}
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-emerald-200/70">
                  {claimedNow
                    ? '+500 Herbal Loyalty Points added to your account.'
                    : 'Tap the button below to claim your welcome reward.'}
                </p>
              </div>

              <div className="py-2">
                <ClaimRewardButton
                  userEmail={userEmail}
                  pointsAmount={500}
                  size="lg"
                  onClaimed={(pts) => {
                    setClaimedNow(true);
                    onClaimed?.(pts);
                  }}
                />
              </div>

              {claimedNow && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="pt-1"
                >
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-bold text-[#023F12] dark:text-[#86EFAC] hover:underline cursor-pointer"
                  >
                    Continue to Karar Matab →
                  </button>
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
