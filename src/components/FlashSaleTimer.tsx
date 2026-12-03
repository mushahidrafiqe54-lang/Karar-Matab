import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface FlashSaleTimerProps {
  flashSaleEndsAt: string;
}

interface LapEntry {
  index: number;
  splitMs: number;
  totalMs: number;
  deltaMs: number | null;
}

function formatParts(ms: number, showHoursIfPresent = true) {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const centis = Math.floor((safeMs % 1000) / 10);
  const secs = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mins = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  const main =
    showHoursIfPresent && hours > 0
      ? `${pad(hours)}:${pad(mins)}:${pad(secs)}`
      : `${pad(mins)}:${pad(secs)}`;

  return {
    main,
    centis: pad(centis),
    compact: `${pad(mins)}:${pad(secs)}.${pad(centis)}`,
  };
}

export const FlashSaleTimer: React.FC<FlashSaleTimerProps> = ({ flashSaleEndsAt }) => {
  // Anchor an active target timestamp; if the stored date has expired, roll forward into a live 36h window
  const activeTargetMs = useMemo(() => {
    const parsed = new Date(flashSaleEndsAt).getTime();
    const now = Date.now();
    if (Number.isFinite(parsed) && parsed > now + 5000) {
      return parsed;
    }
    const cycleMs = 36 * 60 * 60 * 1000;
    const remainder = cycleMs - (now % cycleMs);
    return now + Math.max(remainder, 60 * 60 * 1000);
  }, [flashSaleEndsAt]);

  const [mode, setMode] = useState<'sale' | 'stopwatch'>('sale');
  const [running, setRunning] = useState(true);
  const [saleRemainingMs, setSaleRemainingMs] = useState<number>(() =>
    Math.max(0, activeTargetMs - Date.now())
  );
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<LapEntry[]>([]);

  const lastTickRef = useRef<number>(Date.now());
  const lapStartMsRef = useRef<number>(0);

  useEffect(() => {
    setSaleRemainingMs(Math.max(0, activeTargetMs - Date.now()));
  }, [activeTargetMs]);

  useEffect(() => {
    if (!running) return;
    lastTickRef.current = Date.now();

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const dt = now - lastTickRef.current;
      lastTickRef.current = now;

      if (mode === 'sale') {
        setSaleRemainingMs(Math.max(0, activeTargetMs - now));
      } else {
        setElapsedMs((prev) => prev + dt);
      }
      setTickElapsed((prev) => prev + dt);
    }, 40);

    return () => window.clearInterval(intervalId);
  }, [running, mode, activeTargetMs]);

  const [tickElapsed, setTickElapsed] = useState(0);

  const activeDisplayMs = mode === 'sale' ? saleRemainingMs : elapsedMs;
  const formattedMain = formatParts(activeDisplayMs, mode === 'sale');

  const currentLapDurationMs =
    mode === 'sale' ? tickElapsed - lapStartMsRef.current : elapsedMs - lapStartMsRef.current;
  const formattedLap = formatParts(currentLapDurationMs, false);

  // Smooth looping progress bar matching the live 10-second sweep in the stopwatch UI
  const progressPct = ((Math.max(0, currentLapDurationMs) % 10000) / 10000) * 100;

  const handleToggleRun = () => {
    if (running) {
      setRunning(false);
    } else {
      lastTickRef.current = Date.now();
      setRunning(true);
    }
  };

  const handleLeftAction = () => {
    if (running) {
      // Record Lap
      const splitMs = Math.max(10, currentLapDurationMs);
      const prevSplit = laps[0]?.splitMs ?? null;
      const deltaMs = prevSplit !== null ? splitMs - prevSplit : null;
      const newLap: LapEntry = {
        index: laps.length + 1,
        splitMs,
        totalMs: mode === 'sale' ? tickElapsed : elapsedMs,
        deltaMs,
      };
      lapStartMsRef.current = mode === 'sale' ? tickElapsed : elapsedMs;
      setLaps((prev) => [newLap, ...prev]);
      return;
    }

    // Reset into clean stopwatch 00:00.00 state
    setMode('stopwatch');
    setElapsedMs(0);
    setTickElapsed(0);
    lapStartMsRef.current = 0;
    setLaps([]);
  };

  const canReset = !running && (elapsedMs > 0 || laps.length > 0 || mode === 'sale');

  return (
    <div className="relative w-full sm:w-[276px] overflow-hidden rounded-2xl border border-white/12 bg-[#111517]/95 p-4 text-white shadow-[0_14px_36px_rgba(34,197,94,0.22)] backdrop-blur-md">
      {/* Bottom ambient emerald glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-[radial-gradient(ellipse_at_bottom,rgba(34,197,94,0.28),transparent_72%)]"
      />

      {/* Top Bold Time Readout */}
      <div className="relative z-10 text-center tabular-nums leading-none">
        <span className="text-[27px] sm:text-[29px] font-extrabold tracking-tight text-white">
          {formattedMain.main}
        </span>
        <span className="text-[20px] sm:text-[22px] font-bold text-white/50">
          .{formattedMain.centis}
        </span>
      </div>

      {/* Lap / Flash Sale Sub-row & Animated Green Progress Bar */}
      <div className="relative z-10 mt-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="text-white/55">
            {laps.length > 0 ? `Lap ${laps.length + 1}` : mode === 'sale' ? 'Flash Sale' : 'Lap 1'}
          </span>
          <span className="text-white/85 tabular-nums">{formattedLap.compact}</span>
        </div>

        <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full rounded-full bg-[#22C55E] transition-[width] duration-75 ease-linear shadow-[0_0_8px_rgba(34,197,94,0.65)]"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
      </div>

      {/* Dual Action Buttons: Lap / Reset (Left) & Stop / Start (Right) */}
      <div className="relative z-10 mt-3 grid grid-cols-2 gap-2.5">
        <motion.button
          type="button"
          whileTap={running || canReset ? { scale: 0.96 } : undefined}
          disabled={!running && !canReset}
          onClick={handleLeftAction}
          className={`flex h-9 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
            running
              ? 'bg-white/14 text-white hover:bg-white/20 cursor-pointer'
              : canReset
              ? 'bg-white/12 text-white/90 hover:bg-white/18 cursor-pointer'
              : 'bg-white/6 text-white/30 cursor-not-allowed'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={running ? 'lap' : 'reset'}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {running ? 'Lap' : 'Reset'}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={handleToggleRun}
          className={`flex h-9 items-center justify-center rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
            running
              ? 'border border-[#EF4444]/30 bg-[#4A1C24]/90 text-[#F87171] hover:bg-[#5E222B]'
              : 'border border-[#86EFAC]/50 bg-[#4ADE80] text-[#052E16] hover:bg-[#22C55E] shadow-[0_0_18px_rgba(74,222,128,0.35)]'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={running ? 'stop' : 'start'}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {running ? 'Stop' : 'Start'}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Lap Split History Rows */}
      {laps.length > 0 && (
        <div className="relative z-10 mt-3 max-h-[76px] space-y-1.5 overflow-y-auto border-t border-white/10 pt-2.5 pr-0.5 text-[11px] tabular-nums">
          <AnimatePresence initial={false}>
            {laps.map((lap, idx) => {
              const lapStr = formatParts(lap.splitMs, false).compact;
              const deltaSeconds =
                lap.deltaMs !== null ? (lap.deltaMs / 1000).toFixed(2) : null;
              const isFaster = lap.deltaMs !== null && lap.deltaMs < 0;
              return (
                <motion.div
                  key={lap.index}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="flex items-center justify-between gap-2"
                >
                  <span
                    className={`font-semibold ${
                      idx === 0 ? 'text-white' : 'text-white/55'
                    }`}
                  >
                    Lap {lap.index}
                  </span>
                  <div className="flex items-center gap-3">
                    {deltaSeconds !== null && (
                      <span
                        className={`text-[10px] font-semibold ${
                          isFaster ? 'text-[#4ADE80]' : 'text-[#F87171]'
                        }`}
                      >
                        {lap.deltaMs! >= 0 ? `+${deltaSeconds}` : deltaSeconds}
                      </span>
                    )}
                    <span
                      className={`font-bold ${
                        idx === laps.length - 1 ? 'text-[#4ADE80]' : 'text-white/85'
                      }`}
                    >
                      {lapStr}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
