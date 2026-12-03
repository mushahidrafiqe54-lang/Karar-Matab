import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Printer } from 'lucide-react';
import { OrderRecord } from './CartDrawer';
import { formatCurrency } from '../i18n/translations';
import { StoreSettings } from '../types/store';

interface ThermalReceiptPrinterProps {
  order: OrderRecord;
  currency?: StoreSettings['currency'];
  paymentLabel?: string;
  autoPrint?: boolean;
  compact?: boolean;
}

type PrinterPhase = 'idle' | 'printing' | 'printed' | 'retracting';

function buildBarcodeBars(code: string): Array<{ x: number; w: number }> {
  const clean = code || 'KM-10001';
  const bars: Array<{ x: number; w: number }> = [];
  let x = 2;
  for (let i = 0; i < 34; i++) {
    const ch = clean.charCodeAt(i % clean.length);
    const seed = (ch * (i + 3) + i * 17) % 10;
    const width = seed < 3 ? 1.4 : seed < 7 ? 2.4 : 3.6;
    const gap = seed % 2 === 0 ? 1.8 : 2.8;
    if (x + width > 178) break;
    bars.push({ x, w: width });
    x += width + gap;
  }
  return bars;
}

const SerratedEdge: React.FC<{ position: 'top' | 'bottom' }> = ({ position }) => {
  const teethCount = 24;
  const width = 240;
  const step = width / teethCount;
  const points: string[] = [];

  if (position === 'top') {
    points.push(`0,6`);
    for (let i = 0; i < teethCount; i++) {
      const mid = i * step + step / 2;
      const end = (i + 1) * step;
      points.push(`${mid.toFixed(2)},0`);
      points.push(`${end.toFixed(2)},6`);
    }
    points.push(`${width},6`);
  } else {
    points.push(`0,0`);
    for (let i = 0; i < teethCount; i++) {
      const mid = i * step + step / 2;
      const end = (i + 1) * step;
      points.push(`${mid.toFixed(2)},6`);
      points.push(`${end.toFixed(2)},0`);
    }
    points.push(`${width},0`);
  }

  return (
    <svg
      viewBox={`0 0 ${width} 6`}
      preserveAspectRatio="none"
      className="block h-[6px] w-full shrink-0"
      aria-hidden="true"
    >
      <polygon points={points.join(' ')} fill="#FBFBF7" />
    </svg>
  );
};

export const ThermalReceiptPrinter: React.FC<ThermalReceiptPrinterProps> = ({
  order,
  currency = 'PKR',
  paymentLabel,
  autoPrint = true,
  compact = false,
}) => {
  const [phase, setPhase] = useState<PrinterPhase>('idle');
  const [printCount, setPrintCount] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const triggerPrintSequence = (fromPrinted: boolean) => {
    clearTimers();
    if (fromPrinted) {
      setPhase('retracting');
      const t1 = window.setTimeout(() => {
        setPrintCount((c) => c + 1);
        setPhase('printing');
        const t2 = window.setTimeout(() => {
          setPhase('printed');
        }, 1750);
        timersRef.current.push(t2);
      }, 420);
      timersRef.current.push(t1);
    } else {
      setPrintCount((c) => c + 1);
      setPhase('printing');
      const t1 = window.setTimeout(() => {
        setPhase('printed');
      }, 1750);
      timersRef.current.push(t1);
    }
  };

  useEffect(() => {
    if (!autoPrint) return;
    const startTimer = window.setTimeout(() => {
      triggerPrintSequence(false);
    }, 280);
    return () => {
      window.clearTimeout(startTimer);
      clearTimers();
    };
  }, [order.trackingId, autoPrint]);

  const bars = useMemo(() => buildBarcodeBars(order.trackingId), [order.trackingId]);

  const resolvedPayment =
    paymentLabel ||
    (order.paymentMethod
      ? order.paymentMethod.toUpperCase() === 'COD'
        ? 'Cash on Delivery'
        : `Paid via ${order.paymentMethod.toUpperCase()}`
      : 'Cash on Delivery');

  const isVisible = phase === 'printing' || phase === 'printed';
  const paperY = isVisible ? '0%' : '106%';
  const paperDuration = phase === 'retracting' ? 0.38 : 1.7;

  return (
    <div
      className={`mx-auto flex flex-col items-center select-none ${
        compact ? 'w-full max-w-[268px]' : 'w-full max-w-[310px]'
      }`}
    >
      {/* Thermal Paper Feed Viewport (clips below the printer slot) */}
      <div
        className={`relative w-[86%] overflow-hidden pt-2 ${
          compact ? 'px-1' : 'px-1.5'
        }`}
      >
        <motion.div
          key={printCount}
          initial={{ y: '106%' }}
          animate={{ y: paperY }}
          transition={{
            duration: paperDuration,
            ease: phase === 'retracting' ? [0.4, 0, 1, 1] : [0.22, 0.88, 0.32, 1],
          }}
          className="relative mx-auto w-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.22)]"
        >
          <SerratedEdge position="top" />

          <div
            className={`bg-[#FBFBF7] text-[#1A1D20] font-mono ${
              compact ? 'px-3.5 py-3 text-[10.5px]' : 'px-4 py-3.5 text-[11px]'
            } leading-relaxed`}
          >
            {/* Store & Order Header */}
            <div className="text-center">
              <p className="text-[13px] font-black tracking-[0.14em] uppercase text-[#111418]">
                KARAR MATAB
              </p>
              <p className="text-[10px] text-gray-500">
                Order #{order.trackingId}
              </p>
              <p className="text-[9.5px] text-gray-400">
                {order.createdAt}
              </p>
            </div>

            <div className="my-2 border-t border-dashed border-gray-300" />

            {/* Customer Name & Phone Number */}
            <div className="space-y-0.5 text-[10.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-gray-500 shrink-0">Name</span>
                <span className="font-bold text-right text-[#111418] truncate">
                  {order.customerName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500 shrink-0">Phone</span>
                <span className="font-bold text-right text-[#111418] tabular-nums">
                  {order.phone}
                </span>
              </div>
            </div>

            <div className="my-2 border-t border-dashed border-gray-300" />

            {/* Itemized Remedies */}
            <div className="space-y-1">
              {order.items && order.items.length > 0 ? (
                order.items.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="flex items-start justify-between gap-2"
                  >
                    <span className="text-[#23272D] leading-snug">
                      {item.quantity} {item.title}
                    </span>
                    <span className="shrink-0 font-semibold text-[#111418] tabular-nums">
                      {formatCurrency(item.price * item.quantity, currency)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex justify-between">
                  <span>Herbal Order</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(order.total, currency)}
                  </span>
                </div>
              )}

              {typeof order.shippingFee === 'number' && order.shippingFee > 0 && (
                <div className="flex justify-between text-gray-500 text-[10px]">
                  <span>Delivery</span>
                  <span className="tabular-nums">
                    {formatCurrency(order.shippingFee, currency)}
                  </span>
                </div>
              )}
              {typeof order.discountAmount === 'number' && order.discountAmount > 0 && (
                <div className="flex justify-between text-[#0AA725] text-[10px]">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    -{formatCurrency(order.discountAmount, currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="my-2 border-t border-dashed border-gray-300" />

            {/* Total Price */}
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-extrabold text-[#111418]">Total</span>
              <span className="text-[14px] font-black text-[#111418] tabular-nums">
                {formatCurrency(order.total, currency)}
              </span>
            </div>

            <p className="mt-1 text-center text-[10px] text-gray-500">
              {resolvedPayment}
            </p>

            {/* Barcode */}
            <div className="mt-2.5 flex justify-center">
              <svg
                viewBox="0 0 180 28"
                className="h-6 w-[145px]"
                aria-label={`Barcode ${order.trackingId}`}
              >
                {bars.map((bar, i) => (
                  <rect
                    key={i}
                    x={bar.x}
                    y={0}
                    width={bar.w}
                    height={28}
                    fill="#181B20"
                  />
                ))}
              </svg>
            </div>

            <p className="mt-1.5 text-center text-[9.5px] italic text-gray-500">
              Thank you, see you soon
            </p>
          </div>

          <SerratedEdge position="bottom" />

          {/* Subtle recessed shadow gradient at printer slot exit */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-black/20 to-transparent"
          />
        </motion.div>
      </div>

      {/* Dark Thermal Printer Hardware Body */}
      <div className="relative z-10 w-full rounded-2xl border border-white/15 bg-gradient-to-b from-[#2A3038] via-[#191E24] to-[#101317] px-4 pt-3 pb-3.5 shadow-[0_14px_30px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.16)]">
        {/* Paper Slot Lip */}
        <div
          aria-hidden="true"
          className="mx-auto mb-2.5 h-[7px] w-[88%] rounded-full bg-[#06080A] border-b border-white/10 shadow-[inset_0_2px_5px_rgba(0,0,0,0.95)]"
        />

        {/* Print / Printing / Print again Trigger */}
        <button
          type="button"
          disabled={phase === 'printing' || phase === 'retracting'}
          onClick={() => triggerPrintSequence(phase === 'printed')}
          className="mx-auto flex items-center justify-center gap-2 rounded-lg px-4 py-1.5 text-xs font-semibold text-white/95 hover:bg-white/10 active:scale-[0.98] disabled:opacity-80 transition-all cursor-pointer"
        >
          <Printer
            className={`h-3.5 w-3.5 text-gray-300 ${
              phase === 'printing' || phase === 'retracting' ? 'animate-pulse text-[#4ADE80]' : ''
            }`}
          />
          <span>
            {phase === 'printing' || phase === 'retracting'
              ? 'Printing'
              : phase === 'printed'
              ? 'Print again'
              : 'Print receipt'}
          </span>
        </button>
      </div>
    </div>
  );
};
