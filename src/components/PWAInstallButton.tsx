import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Download,
  Monitor,
  Smartphone,
  Share,
  X,
  CheckCircle2,
  ExternalLink,
  FolderDown,
  Loader2,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type InstallPhase = 'idle' | 'downloading' | 'installing' | 'ready' | 'opening';

interface PWAInstallButtonProps {
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ className = '' }) => {
  const { isInstallable, isInstalled, justInstalled, isIOS, isMobile, isInIframe, install } =
    usePWAInstall();
  const [phase, setPhase] = useState<InstallPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [showGuide, setShowGuide] = useState(false);
  const [manualPromptHint, setManualPromptHint] = useState(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // If opened via "Open in Browser Tab & Install App" (?install_app=1), open centered install prompt automatically
  useEffect(() => {
    if (typeof window === 'undefined' || isInstalled || isInIframe) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install_app') === '1') {
      setShowGuide(true);
      params.delete('install_app');
      const cleanSearch = params.toString();
      const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [isInstalled, isInIframe]);

  useEffect(() => {
    if (justInstalled && phase !== 'ready' && phase !== 'opening') {
      clearTimers();
      setProgress(100);
      setPhase('ready');
      setShowGuide(false);
      setManualPromptHint(false);
    }
  }, [justInstalled, phase]);

  useEffect(() => {
    if (isInstallable) {
      setManualPromptHint(false);
    }
  }, [isInstallable]);

  // Hide only when already running inside the installed standalone PC/Mobile app window
  if (isInstalled) {
    return null;
  }

  const runInstallSequence = (onComplete: () => void) => {
    clearTimers();
    setPhase('downloading');
    setProgress(18);

    const steps: Array<[number, number]> = [
      [38, 150],
      [61, 320],
      [87, 510],
      [100, 680],
    ];

    steps.forEach(([pct, delay]) => {
      const id = window.setTimeout(() => setProgress(pct), delay);
      timersRef.current.push(id);
    });

    const installId = window.setTimeout(() => {
      setPhase('installing');
    }, 780);
    timersRef.current.push(installId);

    const readyId = window.setTimeout(() => {
      setPhase('ready');
      onComplete();
    }, 1450);
    timersRef.current.push(readyId);
  };

  const triggerNativeInstall = async () => {
    const accepted = await install();
    if (accepted) {
      setShowGuide(false);
      setManualPromptHint(false);
      setPhase('ready');
      return true;
    }
    return false;
  };

  const handleModalInstallClick = async () => {
    if (window.__kararDeferredPrompt || isInstallable) {
      const accepted = await triggerNativeInstall();
      if (!accepted) {
        setManualPromptHint(true);
      }
      return;
    }
    setManualPromptHint(true);
  };

  const handlePillClick = async () => {
    if (phase === 'downloading' || phase === 'installing' || phase === 'opening') {
      return;
    }

    if (phase === 'ready') {
      setPhase('opening');
      const id = window.setTimeout(() => {
        if (!justInstalled) {
          setShowGuide(true);
        }
        setPhase('ready');
      }, 750);
      timersRef.current.push(id);
      return;
    }

    if (isInstallable || window.__kararDeferredPrompt) {
      // Trigger Chrome/Edge/Android native OS Install dialog immediately inside user gesture
      const promptPromise = triggerNativeInstall();
      runInstallSequence(() => {
        void promptPromise.then((accepted) => {
          if (!accepted) {
            setShowGuide(true);
            setPhase('idle');
            setProgress(0);
          }
        });
      });
      return;
    }

    runInstallSequence(() => {
      setShowGuide(true);
    });
  };

  const newTabInstallUrl = (() => {
    if (typeof window === 'undefined') return '/?install_app=1';
    const url = new URL(window.location.href);
    url.searchParams.set('install_app', '1');
    return url.toString();
  })();

  const modalContent = (
    <AnimatePresence>
      {showGuide && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="relative my-auto w-full max-w-[420px] rounded-2xl border border-[#CBE7C8] dark:border-emerald-800 bg-white dark:bg-[#0D1E12] p-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close install instructions"
              className="absolute right-3.5 top-3.5 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-emerald-900 hover:text-gray-700 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Native App Preview Header with Karar Matab Circular App Icon */}
            <div className="flex items-center gap-3.5 rounded-xl border border-[#E2EFE0] dark:border-emerald-900 bg-[#F7FBF6] dark:bg-[#081A0D] p-3.5 pr-9">
              <img
                src="/pwa-256x256.png"
                alt="Karar Matab"
                className="h-14 w-14 rounded-full bg-white shadow-sm shrink-0 object-contain"
              />
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#023F12] dark:text-[#86EFAC] leading-tight">
                  Karar Matab App
                </h3>
                <p className="mt-0.5 text-xs text-gray-600 dark:text-emerald-200/80">
                  100% Pure Unani Herbal Care
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0AA725]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Works Online &amp; Offline • PC &amp; Phone</span>
                </div>
              </div>
            </div>

            {isInIframe ? (
              <div className="mt-4 space-y-3 text-xs text-gray-700 dark:text-emerald-100/90">
                <div className="rounded-xl border border-amber-200 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200 leading-relaxed">
                  Preview frame ke andar browser direct desktop/phone install block karta hai. Neeche button par click karke site ko <strong>New Browser Tab</strong> mein kholen — wahan <strong>Install App</strong> dabate hi install ho jayegi.
                </div>
                <a
                  href={newTabInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowGuide(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#023F12] hover:bg-[#055a1c] py-3 px-4 text-xs font-extrabold text-white shadow-md transition-colors"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open in Browser Tab &amp; Install App</span>
                </a>
              </div>
            ) : isIOS ? (
              <div className="mt-4 space-y-2.5 text-xs text-gray-700 dark:text-emerald-100/90">
                <p className="font-bold text-[#142314] dark:text-white flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4 text-[#0AA725]" />
                  Install on iPhone / iPad (Safari):
                </p>
                <ol className="space-y-2 rounded-xl bg-gray-50 dark:bg-[#081A0D] p-3 border border-gray-100 dark:border-emerald-900/70">
                  <li className="flex items-start gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#023F12] text-[11px] font-bold text-white">
                      1
                    </span>
                    <span>
                      Safari mein neeche <strong className="inline-flex items-center gap-1">Share <Share className="h-3.5 w-3.5 inline" /></strong> button par tap karen.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#023F12] text-[11px] font-bold text-white">
                      2
                    </span>
                    <span>
                      <strong>Add to Home Screen</strong> select karen aur <strong>Add</strong> dabain.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs text-gray-700 dark:text-emerald-100/90">
                {/* Primary Install Button always shown on the modal */}
                <button
                  type="button"
                  onClick={() => void handleModalInstallClick()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#023F12] hover:bg-[#055a1c] py-3 px-4 text-xs font-extrabold text-white shadow-md transition-colors cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Install Karar Matab App</span>
                </button>

                {manualPromptHint && !isInstallable && (
                  <p className="rounded-xl border border-amber-200 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
                    Agar direct popup open na ho (ya aapne pehle Cancel kiya ho), to neeche step 1 follow karke Chrome/Edge ke top-right <strong>Install icon</strong> se 1 click mein install kar len:
                  </p>
                )}

                <div className="space-y-2">
                  <p className="font-bold text-[#142314] dark:text-white flex items-center gap-1.5">
                    {isMobile ? (
                      <Smartphone className="h-4 w-4 text-[#0AA725]" />
                    ) : (
                      <Monitor className="h-4 w-4 text-[#0AA725]" />
                    )}
                    Install on PC / Phone Browser:
                  </p>
                  <ol
                    className={`space-y-2 rounded-xl p-3 border transition-colors ${
                      manualPromptHint && !isInstallable
                        ? 'bg-[#EFF9EE] dark:bg-emerald-950/60 border-[#0AA725]/40'
                        : 'bg-gray-50 dark:bg-[#081A0D] border-gray-100 dark:border-emerald-900/70'
                    }`}
                  >
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#023F12] text-[11px] font-bold text-white">
                        1
                      </span>
                      <span>
                        {isMobile ? (
                          <>
                            Browser menu (<strong>⋮</strong>) kholen aur <strong>Install app</strong> ya <strong>Add to Home screen</strong> par tap karen.
                          </>
                        ) : (
                          <>
                            Chrome / Edge address bar ke right side par <strong>Install icon</strong> dabain, ya menu (<strong>⋮</strong>) → <strong>Cast, save, and share</strong> → <strong>Install Karar Matab</strong> par click karen.
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#023F12] text-[11px] font-bold text-white">
                        2
                      </span>
                      <span>
                        <strong>Next → Add desktop shortcut → Install</strong> dabate hi Desktop aur Start Menu mein app ban jayegi.
                      </span>
                    </li>
                  </ol>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-3 w-full rounded-xl border border-gray-200 dark:border-emerald-800 hover:bg-gray-50 dark:hover:bg-emerald-950 py-2 text-xs font-bold text-gray-700 dark:text-emerald-100 transition-colors cursor-pointer"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <motion.button
        type="button"
        layout
        whileHover={{ scale: 1.03, y: -1 }}
        whileTap={{ scale: 0.96 }}
        onClick={handlePillClick}
        title="Install Karar Matab App on PC or Mobile"
        aria-label="Install Karar Matab App"
        className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#0D1E12] px-3 sm:px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_6px_18px_rgba(2,63,18,0.28)] transition-colors shrink-0 cursor-pointer select-none min-w-[96px] sm:min-w-[132px] ${className}`}
      >
        {/* Animated gradient progress bar fill during Downloading / Installing */}
        {phase === 'downloading' && (
          <motion.span
            initial={{ width: '0%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#023F12] via-[#0AA725] to-[#34D399]/90"
          />
        )}
        {phase === 'installing' && (
          <motion.span
            initial={{ opacity: 0.85 }}
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 0.7, repeat: Infinity }}
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#064E3B] via-[#0AA725]/80 to-[#023F12]"
          />
        )}
        {(phase === 'ready' || phase === 'opening') && (
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#023F12] to-[#085A1E]" />
        )}

        {/* Content per state */}
        <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
          <AnimatePresence mode="wait" initial={false}>
            {phase === 'idle' && (
              <motion.span
                key="idle"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-1.5"
              >
                <img
                  src="/pwa-192x192.png"
                  alt="Karar Matab App Icon"
                  className="h-4.5 w-4.5 rounded-full object-contain bg-white"
                />
                <Download className="h-3.5 w-3.5 stroke-[2.4] text-[#86EFAC]" />
                <span className="hidden sm:inline">Install App</span>
                <span className="sm:hidden">Install</span>
              </motion.span>
            )}

            {phase === 'downloading' && (
              <motion.span
                key="downloading"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-1.5 tabular-nums"
              >
                {isMobile ? (
                  <Smartphone className="h-3.5 w-3.5 text-white shrink-0" />
                ) : (
                  <Monitor className="h-3.5 w-3.5 text-white shrink-0" />
                )}
                <span className="hidden sm:inline">Downloading</span>
                <span>{progress}%</span>
              </motion.span>
            )}

            {phase === 'installing' && (
              <motion.span
                key="installing"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18 }}
                className="inline-flex items-center gap-1.5"
              >
                <motion.img
                  src="/pwa-192x192.png"
                  alt=""
                  initial={{ x: -6, scale: 0.85 }}
                  animate={{ x: [0, 4, 0], scale: [1, 0.88, 1] }}
                  transition={{ duration: 0.7, repeat: Infinity }}
                  className="h-4 w-4 rounded-full object-contain bg-white"
                />
                <FolderDown className="h-3.5 w-3.5 text-[#86EFAC]" />
                <span>Installing</span>
              </motion.span>
            )}

            {phase === 'ready' && (
              <motion.span
                key="ready"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="inline-flex items-center gap-1.5"
              >
                <img
                  src="/pwa-192x192.png"
                  alt="Karar Matab"
                  className="h-4.5 w-4.5 rounded-full object-contain bg-white"
                />
                <span className="hidden sm:inline">Open Karar Matab</span>
                <span className="sm:hidden">Open App</span>
              </motion.span>
            )}

            {phase === 'opening' && (
              <motion.span
                key="opening"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1.5"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#86EFAC]" />
                <span>Opening...</span>
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </motion.button>

      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null}
    </>
  );
};

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#023F12] border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
      Offline Mode — Cached herbal catalog active
    </div>
  );
};
