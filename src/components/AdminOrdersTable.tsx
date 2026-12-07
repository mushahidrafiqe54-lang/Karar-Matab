import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RotateCw,
  Check,
  Truck,
  Package,
  Clock,
  Mail,
  Loader2,
  ChevronDown,
  Phone,
  MapPin,
} from 'lucide-react';
import { OrderRecord } from './CartDrawer';
import { formatCurrency } from '../i18n/translations';
import { StoreSettings } from '../types/store';

interface AdminOrdersTableProps {
  orders: (OrderRecord & { paymentMethod?: string })[];
  currency: StoreSettings['currency'];
  updatingOrderId: string | null;
  onUpdateStatus: (trackingId: string, nextStep: number) => Promise<void> | void;
  onReload: () => Promise<void>;
}

const AVATAR_COLORS = [
  'bg-blue-500/20 text-blue-300 ring-blue-400/30',
  'bg-indigo-500/20 text-indigo-300 ring-indigo-400/30',
  'bg-purple-500/20 text-purple-300 ring-purple-400/30',
  'bg-emerald-500/20 text-emerald-300 ring-emerald-400/30',
  'bg-amber-500/20 text-amber-300 ring-amber-400/30',
  'bg-rose-500/20 text-rose-300 ring-rose-400/30',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const DIGIT_HEIGHT = 20;

const RollingDigit: React.FC<{ char: string; delay: number }> = ({ char, delay }) => {
  const isDigit = /\d/.test(char);
  if (!isDigit) {
    return (
      <span className="inline-block h-[20px] leading-[20px] align-middle whitespace-pre">
        {char}
      </span>
    );
  }
  const target = Number(char);
  const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const startOffset = target === 0 ? -5 * DIGIT_HEIGHT : 0;

  return (
    <span className="relative inline-block h-[20px] overflow-hidden align-middle tabular-nums">
      <motion.span
        initial={{ y: startOffset }}
        animate={{ y: -(target * DIGIT_HEIGHT) }}
        transition={{ duration: 0.52, delay, ease: [0.16, 1, 0.3, 1] }}
        className="block"
      >
        {digits.map((d) => (
          <span
            key={d}
            className="flex h-[20px] items-center justify-center leading-[20px]"
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
};

const RollingAmount: React.FC<{ formatted: string }> = ({ formatted }) => {
  const chars = formatted.split('');
  return (
    <span className="inline-flex items-center whitespace-nowrap font-semibold text-white/95 tabular-nums">
      {chars.map((c, idx) => (
        <RollingDigit key={`${idx}-${c}`} char={c} delay={idx * 0.025} />
      ))}
    </span>
  );
};

function getStatusPillMeta(step: number) {
  if (step >= 3) {
    return {
      label: 'Delivered',
      classes: 'bg-emerald-500/18 text-emerald-400 border-emerald-400/30',
      icon: Check,
    };
  }
  if (step === 2) {
    return {
      label: 'In Transit',
      classes: 'bg-sky-500/18 text-sky-400 border-sky-400/30',
      icon: Truck,
    };
  }
  if (step === 1) {
    return {
      label: 'Packed',
      classes: 'bg-indigo-500/18 text-indigo-300 border-indigo-400/30',
      icon: Package,
    };
  }
  return {
    label: 'Confirmed',
    classes: 'bg-amber-500/18 text-amber-300 border-amber-400/30',
    icon: Clock,
  };
}

export const AdminOrdersTable: React.FC<AdminOrdersTableProps> = ({
  orders,
  currency,
  updatingOrderId,
  onUpdateStatus,
  onReload,
}) => {
  const [phase, setPhase] = useState<'loading' | 'revealing' | 'ready'>('loading');
  const [revealedCount, setRevealedCount] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const playRevealSequence = (count: number) => {
    clearTimers();
    setPhase('loading');
    setRevealedCount(0);

    const startRevealTimer = window.setTimeout(() => {
      setPhase('revealing');
      const totalRows = Math.max(count, 1);
      for (let i = 1; i <= totalRows; i++) {
        const rowTimer = window.setTimeout(() => {
          setRevealedCount(i);
          if (i === totalRows) {
            const doneTimer = window.setTimeout(() => {
              setPhase('ready');
            }, 220);
            timersRef.current.push(doneTimer);
          }
        }, (i - 1) * 115);
        timersRef.current.push(rowTimer);
      }
    }, 680);

    timersRef.current.push(startRevealTimer);
  };

  useEffect(() => {
    playRevealSequence(orders.length);
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReloadClick = async () => {
    setReloading(true);
    setExpandedId(null);
    playRevealSequence(orders.length);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  };

  const skeletonRowCount = useMemo(() => {
    if (orders.length > 0) return orders.length;
    return 5;
  }, [orders.length]);

  const isLoadingHeader = phase === 'loading' || reloading;

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-[#0D1014] text-white shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
      {/* Subtle Ambient Top Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/3 h-48 w-72 rounded-full bg-emerald-500/10 blur-3xl"
      />

      {/* Card Header */}
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] px-5 sm:px-7 pt-5 pb-4">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-white/45">
            Karar Matab &rsaquo; Store
          </p>
          <h3 className="mt-0.5 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Orders
          </h3>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative h-5 min-w-[106px] overflow-hidden text-right text-xs font-medium text-white/50">
            <AnimatePresence mode="wait">
              {isLoadingHeader ? (
                <motion.span
                  key="loading-label"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="inline-block"
                >
                  Loading orders...
                </motion.span>
              ) : (
                <motion.span
                  key={`count-${orders.length}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-flex items-center gap-1 tabular-nums text-white/65 font-semibold"
                >
                  <span>{orders.length}</span>
                  <span>{orders.length === 1 ? 'order' : 'orders'}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={handleReloadClick}
            disabled={reloading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-white/[0.1] active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
          >
            <RotateCw
              className={`h-3.5 w-3.5 text-white/75 ${isLoadingHeader ? 'animate-spin' : ''}`}
            />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {/* Table Area */}
      <div className="relative overflow-x-auto">
        {/* Diagonal Single Light Sweep across all skeleton rows */}
        {phase === 'loading' && (
          <motion.div
            initial={{ x: '-110%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-20 w-44 -skew-x-12 bg-gradient-to-r from-transparent via-white/[0.09] to-transparent"
          />
        )}

        {/* Column Header */}
        <div className="grid grid-cols-12 items-center gap-3 border-b border-white/[0.06] px-5 sm:px-7 py-2.5 text-[11px] font-semibold tracking-wide text-white/40 min-w-[540px]">
          <div className="col-span-3">Order</div>
          <div className="col-span-5">Customer</div>
          <div className="col-span-2 text-right">Amount</div>
          <div className="col-span-2 text-right">Status</div>
        </div>

        {/* Rows */}
        <div className="divide-y divide-white/[0.05] min-w-[540px]">
          {orders.length === 0 && phase === 'ready' ? (
            <div className="px-6 py-10 text-center text-xs text-white/50">
              No orders recorded yet. New storefront orders will appear here automatically.
            </div>
          ) : (
            Array.from({ length: skeletonRowCount }).map((_, idx) => {
              const ord = orders[idx];
              const isRowRevealed = Boolean(ord) && idx < revealedCount && phase !== 'loading';
              const isExpanded = Boolean(ord && expandedId === ord.trackingId);
              const isUpdating = Boolean(ord && updatingOrderId === ord.trackingId);

              if (!ord && isRowRevealed) return null;

              const statusMeta = ord ? getStatusPillMeta(ord.statusStep) : null;
              const StatusIcon = statusMeta?.icon || Check;
              const avatarClass = AVATAR_COLORS[idx % AVATAR_COLORS.length];

              return (
                <div key={ord ? ord.trackingId : `skeleton-${idx}`}>
                  <div
                    onClick={() => {
                      if (!isRowRevealed || !ord) return;
                      setExpandedId((prev) =>
                        prev === ord.trackingId ? null : ord.trackingId
                      );
                    }}
                    className={`grid grid-cols-12 items-center gap-3 px-5 sm:px-7 py-3.5 transition-colors ${
                      isRowRevealed
                        ? 'cursor-pointer hover:bg-white/[0.03]'
                        : ''
                    }`}
                  >
                    {/* Order ID */}
                    <div className="col-span-3">
                      <AnimatePresence mode="wait">
                        {!isRowRevealed ? (
                          <motion.div
                            key="sk-id"
                            exit={{ opacity: 0, scaleX: 0.65 }}
                            transition={{ duration: 0.18 }}
                            className="h-3 w-16 origin-left rounded-full bg-white/[0.09]"
                          />
                        ) : (
                          <motion.span
                            key="real-id"
                            initial={{ opacity: 0, x: -4 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.24 }}
                            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-white/60 tabular-nums"
                          >
                            <span>#{ord.trackingId}</span>
                            <ChevronDown
                              className={`h-3 w-3 text-white/30 transition-transform ${
                                isExpanded ? 'rotate-180 text-emerald-400' : ''
                              }`}
                            />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Customer */}
                    <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                      <AnimatePresence mode="wait">
                        {!isRowRevealed ? (
                          <motion.div
                            key="sk-cust"
                            exit={{ opacity: 0, scaleX: 0.72 }}
                            transition={{ duration: 0.18 }}
                            className="flex items-center gap-2.5 w-full origin-left"
                          >
                            <span className="h-7 w-7 shrink-0 rounded-full bg-white/[0.09]" />
                            <span className="h-3 w-28 sm:w-36 rounded-full bg-white/[0.09]" />
                          </motion.div>
                        ) : (
                          <motion.div
                            key="real-cust"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.26 }}
                            className="flex items-center gap-2.5 min-w-0"
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ring-1 ${avatarClass}`}
                            >
                              {getInitials(ord.customerName)}
                            </span>
                            <span className="truncate text-xs sm:text-sm font-semibold text-white/95">
                              {ord.customerName}
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Amount */}
                    <div className="col-span-2 flex justify-end">
                      <AnimatePresence mode="wait">
                        {!isRowRevealed ? (
                          <motion.div
                            key="sk-amt"
                            exit={{ opacity: 0, scaleX: 0.65 }}
                            transition={{ duration: 0.18 }}
                            className="h-3 w-14 origin-right rounded-full bg-white/[0.09]"
                          />
                        ) : (
                          <motion.div
                            key="real-amt"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.2 }}
                            className="text-xs sm:text-[13px]"
                          >
                            <RollingAmount formatted={formatCurrency(ord.total, currency)} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Status Pill */}
                    <div className="col-span-2 flex justify-end">
                      <AnimatePresence mode="wait">
                        {!isRowRevealed ? (
                          <motion.div
                            key="sk-status"
                            exit={{ opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.18 }}
                            className="h-6 w-20 rounded-full bg-white/[0.07]"
                          />
                        ) : (
                          statusMeta && (
                            <motion.span
                              key={`real-status-${ord.statusStep}`}
                              initial={{ opacity: 0, scale: 0.88 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.classes}`}
                            >
                              <StatusIcon className="h-3 w-3 shrink-0" />
                              <span>{statusMeta.label}</span>
                            </motion.span>
                          )
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Expandable Order Details & Admin Action Bar */}
                  <AnimatePresence>
                    {isExpanded && ord && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden border-t border-white/[0.05] bg-white/[0.02]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-3.5 text-xs">
                          <div className="space-y-1 text-white/70">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3 text-emerald-400" />
                                {ord.phone}
                              </span>
                              <span>·</span>
                              <span>{ord.email || 'No email provided'}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-emerald-400" />
                                {ord.address}
                              </span>
                              {ord.paymentMethod && (
                                <>
                                  <span>·</span>
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white/90">
                                    {ord.paymentMethod}
                                  </span>
                                </>
                              )}
                            </div>
                            {Array.isArray(ord.items) && ord.items.length > 0 && (
                              <p className="text-[11px] text-white/50">
                                Items:{' '}
                                {ord.items
                                  .map((it) => `${it.title} x${it.quantity || 1}`)
                                  .join(', ')}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={ord.statusStep}
                              disabled={isUpdating}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateStatus(ord.trackingId, Number(e.target.value))
                              }
                              className="rounded-lg border border-white/15 bg-[#161B22] px-3 py-1.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none disabled:opacity-60"
                            >
                              <option value={0}>Order Confirmed</option>
                              <option value={1}>Herbal Lab Packed</option>
                              <option value={2}>In Transit</option>
                              <option value={3}>Delivered</option>
                            </select>

                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={(e) => {
                                e.stopPropagation();
                                const targetConfirmStep =
                                  ord.statusStep === 1 ? 0 : ord.statusStep;
                                onUpdateStatus(ord.trackingId, targetConfirmStep);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0AA725] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#098f20] disabled:opacity-60 cursor-pointer"
                            >
                              {isUpdating ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Mail className="h-3.5 w-3.5" />
                              )}
                              {ord.statusStep === 1 ? 'Confirm & Email' : 'Email Update'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
