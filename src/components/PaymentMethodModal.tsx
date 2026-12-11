import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Loader2, Lock, Wifi, X } from 'lucide-react';
import { formatCurrency } from '../i18n/translations';
import { StoreSettings } from '../types/store';
import { PaymentCardBrandBadge } from './PaymentBrandIcons';

export type PaymentMethodId = 'jazzcash' | 'easypaisa' | 'ibft' | 'card' | 'cod';

interface PaymentMethodModalProps {
  isOpen: boolean;
  total: number;
  currency?: StoreSettings['currency'];
  selectedMethod: PaymentMethodId;
  customerName: string;
  paymentPhone: string;
  cardNumber?: string;
  cardExpiry?: string;
  onSelectMethod: (method: PaymentMethodId) => void;
  onClose: () => void;
  onConfirmComplete: (finalMethod: PaymentMethodId) => Promise<void> | void;
}

type PayPhase = 'idle' | 'processing' | 'complete';

interface MethodVisual {
  id: PaymentMethodId;
  title: string;
  cardTitle: string;
  tag: string;
  gradient: string;
  swatchGradient: string;
  subtitle: (phone: string, cardNumber?: string, cardExpiry?: string) => string;
}

const METHOD_VISUALS: MethodVisual[] = [
  {
    id: 'jazzcash',
    title: 'JazzCash Wallet',
    cardTitle: 'JazzCash Pay',
    tag: 'WALLET',
    gradient: 'linear-gradient(135deg, #4C0D14 0%, #B91C1C 52%, #F59E0B 100%)',
    swatchGradient: 'linear-gradient(135deg, #7F1D1D, #F59E0B)',
    subtitle: (phone) => (phone ? `Account ${phone}` : 'Instant Mobile Wallet'),
  },
  {
    id: 'easypaisa',
    title: 'Easypaisa Wallet',
    cardTitle: 'Easypaisa Pay',
    tag: 'WALLET',
    gradient: 'linear-gradient(135deg, #043927 0%, #059669 55%, #34D399 100%)',
    swatchGradient: 'linear-gradient(135deg, #065F46, #34D399)',
    subtitle: (phone) => (phone ? `Account ${phone}` : 'Instant Mobile Wallet'),
  },
  {
    id: 'ibft',
    title: 'Meezan IBFT Transfer',
    cardTitle: 'Meezan Bank',
    tag: 'IBFT',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #334155 52%, #94A3B8 100%)',
    swatchGradient: 'linear-gradient(135deg, #1E293B, #64748B)',
    subtitle: () => 'Direct Bank · Karar Matab',
  },
  {
    id: 'card',
    title: 'Debit / Credit Card',
    cardTitle: 'Karar Pay',
    tag: 'CARD',
    gradient: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 52%, #818CF8 100%)',
    swatchGradient: 'linear-gradient(135deg, #312E81, #818CF8)',
    subtitle: (_phone, cardNumber, cardExpiry) => {
      const digits = (cardNumber || '').replace(/\D/g, '');
      const last4 = digits.length >= 4 ? digits.slice(-4) : '••••';
      return cardExpiry ? `Ends in ${last4} · ${cardExpiry}` : `Ends in ${last4}`;
    },
  },
  {
    id: 'cod',
    title: 'Cash on Delivery',
    cardTitle: 'Karar Express COD',
    tag: 'COD',
    gradient: 'linear-gradient(135deg, #451A03 0%, #B45309 52%, #FBBF24 100%)',
    swatchGradient: 'linear-gradient(135deg, #78350F, #F59E0B)',
    subtitle: () => 'Pay cash at your doorstep',
  },
];

export const PaymentMethodModal: React.FC<PaymentMethodModalProps> = ({
  isOpen,
  total,
  currency = 'PKR',
  selectedMethod,
  customerName,
  paymentPhone,
  cardNumber,
  cardExpiry,
  onSelectMethod,
  onClose,
  onConfirmComplete,
}) => {
  const [payPhase, setPayPhase] = useState<PayPhase>('idle');
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    if (!isOpen) {
      clearTimers();
      setPayPhase('idle');
    }
    return () => clearTimers();
  }, [isOpen]);

  const activeVisual =
    METHOD_VISUALS.find((m) => m.id === selectedMethod) || METHOD_VISUALS[0];

  const handlePayClick = () => {
    if (payPhase !== 'idle') return;
    clearTimers();
    setPayPhase('processing');

    const t1 = window.setTimeout(() => {
      setPayPhase('complete');
      const t2 = window.setTimeout(async () => {
        await onConfirmComplete(selectedMethod);
      }, 920);
      timersRef.current.push(t2);
    }, 1150);

    timersRef.current.push(t1);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && payPhase === 'idle') onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[392px] rounded-[28px] border border-white/12 bg-[#121418] p-5 sm:p-6 text-white shadow-[0_28px_72px_rgba(0,0,0,0.68)]"
          >
            {/* Header Row: Payment method + Total */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold tracking-tight text-white/95">
                Payment method
              </h3>
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <span className="text-[11px] font-medium text-white/45 mr-1.5">Total</span>
                  <span className="text-[15px] font-extrabold text-white tabular-nums">
                    {formatCurrency(total, currency)}
                  </span>
                </div>
                {payPhase === 'idle' && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close payment window"
                    className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* 3D Floating Holographic Card Preview */}
            <div className="my-4" style={{ perspective: '900px' }}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeVisual.id}
                  initial={{ opacity: 0, rotateY: -22, scale: 0.94 }}
                  animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                  exit={{ opacity: 0, rotateY: 22, scale: 0.94 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    background: activeVisual.gradient,
                    transformStyle: 'preserve-3d',
                  }}
                  className="relative mx-auto aspect-[1.68/1] w-[86%] overflow-hidden rounded-2xl border border-white/20 p-4 shadow-[0_18px_38px_rgba(0,0,0,0.48)] flex flex-col justify-between"
                >
                  {/* Glossy Ambient Highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/20 blur-2xl"
                  />

                  {/* Processing Sweep Sheen */}
                  {payPhase === 'processing' && (
                    <motion.div
                      initial={{ x: '-120%' }}
                      animate={{ x: '160%' }}
                      transition={{ duration: 1.0, repeat: Infinity, ease: 'easeInOut' }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    />
                  )}

                  {/* Top Line */}
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="text-xs font-extrabold tracking-wide text-white drop-shadow-xs">
                      {activeVisual.cardTitle}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-white/70">
                      Karar Matab
                    </span>
                  </div>

                  {/* Chip & Contactless Icon + Brand Logo */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-8 rounded-md border border-white/35 bg-gradient-to-br from-white/30 to-white/10 shadow-inner" />
                      <Wifi className="h-4 w-4 rotate-90 text-white/80" />
                    </div>
                    <PaymentCardBrandBadge
                      method={activeVisual.id}
                      className="h-11 w-11 shrink-0"
                    />
                  </div>

                  {/* Bottom Name & Tag */}
                  <div className="relative z-10 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-white/95">
                        {customerName.trim() || 'Valued Customer'}
                      </p>
                      <p className="text-[10px] font-medium text-white/70 tabular-nums">
                        {activeVisual.subtitle(paymentPhone, cardNumber, cardExpiry)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-black tracking-[0.14em] text-white/90">
                      {activeVisual.tag}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Selectable Payment Method List */}
            <div className="space-y-1.5">
              {METHOD_VISUALS.map((m) => {
                const isSelected = m.id === selectedMethod;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={payPhase !== 'idle'}
                    onClick={() => onSelectMethod(m.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-all cursor-pointer disabled:cursor-default ${
                      isSelected
                        ? 'bg-white/10 ring-1 ring-white/20'
                        : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PaymentCardBrandBadge
                        method={m.id}
                        className={m.id === 'ibft' ? 'h-6 w-6 shrink-0 mx-1' : 'h-6 w-8 shrink-0 rounded-md p-0.5'}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white leading-tight truncate">
                          {m.title}
                        </p>
                        <p className="text-[10.5px] text-white/50 truncate">
                          {m.subtitle(paymentPhone, cardNumber, cardExpiry)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all ${
                        isSelected
                          ? 'bg-white text-[#121418]'
                          : 'border border-white/25 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Morphing Pay -> Processing -> Payment complete Button */}
            <motion.button
              type="button"
              disabled={payPhase !== 'idle'}
              onClick={handlePayClick}
              whileTap={payPhase === 'idle' ? { scale: 0.98 } : undefined}
              animate={{
                backgroundColor:
                  payPhase === 'complete'
                    ? '#5CE199'
                    : payPhase === 'processing'
                    ? '#E5E7EB'
                    : '#FFFFFF',
                color: payPhase === 'complete' ? '#052E16' : '#101216',
              }}
              transition={{ duration: 0.28 }}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs sm:text-[13px] font-extrabold shadow-lg cursor-pointer disabled:cursor-default overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                {payPhase === 'idle' && (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="inline-flex items-center gap-2"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Pay {formatCurrency(total, currency)}</span>
                  </motion.span>
                )}

                {payPhase === 'processing' && (
                  <motion.span
                    key="processing"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="inline-flex items-center gap-2"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processing</span>
                  </motion.span>
                )}

                {payPhase === 'complete' && (
                  <motion.span
                    key="complete"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="inline-flex items-center gap-2"
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                    <span>Payment complete</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
