import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Smartphone, ChevronRight, X, Check } from 'lucide-react';
import QRCode from 'qrcode';

interface WebsiteQrShareProps {
  forceOpenKey?: number;
}

export const WebsiteQrShare: React.FC<WebsiteQrShareProps> = ({ forceOpenKey = 0 }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [statusMode, setStatusMode] = useState<'default' | 'copied' | 'ios' | 'android'>('default');

  const siteUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://kararmatab.com/';
    return `${window.location.origin}/`;
  }, []);

  useEffect(() => {
    if (forceOpenKey > 0) {
      setIsOpen(true);
    }
  }, [forceOpenKey]);

  useEffect(() => {
    if (!isOpen) {
      setStatusMode('default');
    }
  }, [isOpen]);

  // Generate real scannable QR matrix with High error correction ('H' = 30%) so center logo scans reliably
  const qrData = useMemo(() => {
    try {
      const qr = QRCode.create(siteUrl, { errorCorrectionLevel: 'H' });
      const size = qr.modules.size;
      const cells: Array<{ r: number; c: number }> = [];

      // Keep clear ~24% square zone in dead center for the Karar Matab logo emblem
      const centerMargin = Math.floor(size * 0.13);
      const midStart = Math.floor(size / 2) - centerMargin;
      const midEnd = Math.ceil(size / 2) + centerMargin;

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const inCenterLogoZone = r >= midStart && r <= midEnd && c >= midStart && c <= midEnd;
          if (!inCenterLogoZone && qr.modules.get(r, c)) {
            cells.push({ r, c });
          }
        }
      }
      return { size, cells };
    } catch {
      return null;
    }
  }, [siteUrl]);

  const copySiteUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(siteUrl);
      }
    } catch {
      // clipboard fallback ignored
    }
  };

  const handleQrClick = async () => {
    await copySiteUrl();
    setStatusMode('copied');
  };

  const handlePlatformClick = async (platform: 'ios' | 'android') => {
    setStatusMode(platform);
    await copySiteUrl();
    if (platform === 'android' && typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Karar Matab — Pure Unani Herbal Care',
          text: 'Open Karar Matab official herbal store',
          url: siteUrl,
        });
      } catch {
        // user dismissed native share sheet
      }
    }
  };

  const statusHeadline =
    statusMode === 'copied'
      ? 'Website link copied!'
      : statusMode === 'ios'
      ? 'Ready for iPhone & iPad'
      : statusMode === 'android'
      ? 'Ready for Android Phone'
      : 'Scan with your phone';

  const statusSubtext =
    statusMode === 'copied'
      ? 'Paste or scan QR to open Karar Matab'
      : statusMode === 'ios'
      ? 'Point iPhone Camera to open in Safari'
      : statusMode === 'android'
      ? 'Scan with Camera or Google Lens'
      : 'Opens Karar Matab website directly';

  return (
    <div className="flex flex-col items-center justify-center">
      {/* Shared container morph matching the pill-to-QR-card transition */}
      <motion.div
        layout
        transition={{
          layout: { type: 'spring', stiffness: 320, damping: 28 },
        }}
        className={
          isOpen
            ? 'w-[286px] sm:w-[304px] rounded-[28px] border border-gray-200/90 dark:border-emerald-800 bg-white dark:bg-[#0D2112] p-5 text-[#142314] dark:text-white shadow-[0_24px_56px_rgba(0,0,0,0.16)] overflow-hidden'
            : 'inline-flex rounded-full bg-[#111517] dark:bg-[#023F12] shadow-[0_14px_30px_rgba(0,0,0,0.22)] ring-1 ring-white/15 overflow-hidden'
        }
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {!isOpen ? (
            <motion.button
              key="qr-pill-content"
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsOpen(true)}
              className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-bold text-white hover:bg-black/60 dark:hover:bg-[#055a1c] transition-colors cursor-pointer"
            >
              <Smartphone className="h-4 w-4 text-[#4ADE80]" />
              <span>Open Website · QR</span>
              <ChevronRight className="h-4 w-4 text-white/65" />
            </motion.button>
          ) : (
            <motion.div
              key="qr-card-content"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, delay: 0.05 }}
            >
              {/* Card Header: Website Logo + Title + Close Button */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#023F12] p-1.5 shadow-xs">
                    <img
                      src="/assets/extracted/logo_leaf.png"
                      alt="Karar Matab Logo"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-extrabold leading-tight truncate text-[#142314] dark:text-white">
                      Karar Matab
                    </p>
                    <p className="text-[10.5px] font-medium text-gray-500 dark:text-emerald-200/70 truncate">
                      Pure Unani Herbal Care
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close QR card"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-emerald-950 text-gray-500 dark:text-emerald-200 hover:bg-gray-200 dark:hover:bg-emerald-900 hover:text-gray-800 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Scannable QR Code with Website Logo in Center */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleQrClick}
                title="Tap to copy website link or scan with phone"
                className="group relative mx-auto mt-4 flex h-[176px] w-[176px] items-center justify-center rounded-2xl border border-gray-200/80 bg-white p-3 shadow-inner cursor-pointer"
              >
                {qrData && (
                  <motion.svg
                    viewBox={`0 0 ${qrData.size} ${qrData.size}`}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.1, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full"
                    role="img"
                    aria-label="QR code to open Karar Matab website"
                  >
                    {qrData.cells.map((cell) => (
                      <rect
                        key={`${cell.r}-${cell.c}`}
                        x={cell.c}
                        y={cell.r}
                        width={1}
                        height={1}
                        rx={0.22}
                        fill="#142314"
                      />
                    ))}
                  </motion.svg>
                )}

                {/* Center Website Logo Emblem */}
                <motion.div
                  initial={{ scale: 0.65, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.18, type: 'spring', stiffness: 320, damping: 20 }}
                  className="absolute flex h-11 w-11 items-center justify-center rounded-xl border-2 border-white bg-[#023F12] p-1.5 shadow-[0_6px_16px_rgba(2,63,18,0.28)]"
                >
                  <img
                    src="/assets/extracted/logo_leaf.png"
                    alt="Karar Matab"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </motion.div>
              </motion.button>

              {/* Animated Status Caption */}
              <div className="mt-3.5 min-h-[36px] text-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={statusMode}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    <p className="inline-flex items-center justify-center gap-1 text-xs font-extrabold text-[#142314] dark:text-white">
                      {statusMode === 'copied' && (
                        <Check className="h-3.5 w-3.5 text-[#0AA725] stroke-[3]" />
                      )}
                      <span>{statusHeadline}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-emerald-200/70">
                      {statusSubtext}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Bottom iOS / Android Quick Platform Buttons */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePlatformClick('ios')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer ${
                    statusMode === 'ios'
                      ? 'border-[#0AA725] bg-[#EFF9EE] text-[#023F12]'
                      : 'border-gray-200 dark:border-emerald-800 bg-[#F9FAFB] dark:bg-[#06140A] text-[#142314] dark:text-emerald-100 hover:bg-gray-100 dark:hover:bg-emerald-950'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>iOS</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePlatformClick('android')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer ${
                    statusMode === 'android'
                      ? 'border-[#0AA725] bg-[#EFF9EE] text-[#023F12]'
                      : 'border-gray-200 dark:border-emerald-800 bg-[#F9FAFB] dark:bg-[#06140A] text-[#142314] dark:text-emerald-100 hover:bg-gray-100 dark:hover:bg-emerald-950'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Android</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>
        {!isOpen && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-2.5 text-[11px] font-medium text-gray-500 dark:text-emerald-200/65"
          >
            Karar Matab · Scan to share or open website
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
};
