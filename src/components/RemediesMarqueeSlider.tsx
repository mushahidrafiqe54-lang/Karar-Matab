import React, { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star } from 'lucide-react';
import { ProductItem } from '../data/catalog';
import { StoreProduct, StoreSettings } from '../types/store';
import { formatCurrency } from '../i18n/translations';

interface RemediesMarqueeSliderProps {
  products: (ProductItem | StoreProduct)[];
  currency: StoreSettings['currency'];
  onSelectProduct: (product: ProductItem | StoreProduct) => void;
}

const CATEGORY_ACCENT: Record<string, { color: string; bg: string; label: string }> = {
  herbs: { color: '#0AA725', bg: '#EFF9EE', label: 'Pure Unani Herbs' },
  joint: { color: '#D97706', bg: '#FEF3C7', label: 'Joint & Pain Relief' },
  vitality: { color: '#7C3AED', bg: '#F3E8FF', label: "Men's Vitality" },
  immunity: { color: '#0D9488', bg: '#CCFBF1', label: 'Immunity & Stamina' },
  oils: { color: '#B45309', bg: '#FEF3C7', label: 'Cold-Pressed Oils' },
};

function getAccent(category?: string) {
  return (
    CATEGORY_ACCENT[(category || '').toLowerCase()] || {
      color: '#024414',
      bg: '#EFF9EE',
      label: 'Unani Remedy',
    }
  );
}

function buildTrackItems(list: (ProductItem | StoreProduct)[]): (ProductItem | StoreProduct)[] {
  if (list.length === 0) return [];
  const filled = [...list];
  while (filled.length < 7) {
    filled.push(...list);
  }
  return filled;
}

export const RemediesMarqueeSlider: React.FC<RemediesMarqueeSliderProps> = ({
  products,
  currency,
  onSelectProduct,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<{
    product: ProductItem | StoreProduct;
    row: 1 | 2;
    key: string;
    x: number;
    y: number;
  } | null>(null);

  const { row1, row2 } = useMemo(() => {
    const clean = products.filter((p) => p && p.title && p.image);
    const evens = clean.filter((_, idx) => idx % 2 === 0);
    const odds = clean.filter((_, idx) => idx % 2 === 1);
    const base1 = evens.length > 0 ? evens : clean;
    const base2 = odds.length > 0 ? odds : [...clean].reverse();
    return {
      row1: buildTrackItems(base1),
      row2: buildTrackItems(base2),
    };
  }, [products]);

  if (row1.length === 0) return null;

  const handleHoverEnter = (
    product: ProductItem | StoreProduct,
    row: 1 | 2,
    key: string,
    el: HTMLElement
  ) => {
    const box = containerRef.current;
    if (!box) return;
    const itemRect = el.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const rawCenter = itemRect.left - boxRect.left + itemRect.width / 2;
    const clampedX = Math.min(Math.max(rawCenter, 148), Math.max(148, boxRect.width - 148));
    const y =
      row === 1
        ? itemRect.top - boxRect.top - 10
        : itemRect.bottom - boxRect.top + 10;

    setHovered({ product, row, key, x: clampedX, y });
  };

  const renderChip = (
    prod: ProductItem | StoreProduct,
    row: 1 | 2,
    chipKey: string
  ) => {
    const isActive = hovered?.key === chipKey;
    const accent = getAccent(prod.category);

    return (
      <button
        key={chipKey}
        type="button"
        onMouseEnter={(e) => handleHoverEnter(prod, row, chipKey, e.currentTarget)}
        onFocus={(e) => handleHoverEnter(prod, row, chipKey, e.currentTarget)}
        onClick={() => onSelectProduct(prod)}
        className={`group/chip relative flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2 transition-all duration-200 cursor-pointer focus:outline-none ${
          isActive
            ? 'opacity-100 scale-[1.04] bg-[#F7FBF6] dark:bg-[#0D2112] shadow-xs'
            : hovered
            ? 'opacity-45 hover:opacity-100'
            : 'opacity-80 hover:opacity-100'
        }`}
      >
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200/80 dark:border-emerald-900 bg-white p-0.5 transition-all duration-200"
          style={
            isActive
              ? { borderColor: accent.color, boxShadow: `0 0 0 2px ${accent.color}22` }
              : undefined
          }
        >
          <img
            src={prod.image}
            alt={prod.title}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-contain transition-all duration-200 ${
              isActive ? 'grayscale-0 scale-105' : 'grayscale-[35%] group-hover/chip:grayscale-0'
            }`}
          />
        </span>
        <span
          className="whitespace-nowrap text-[14px] sm:text-[15px] font-extrabold tracking-tight transition-colors duration-200"
          style={{ color: isActive ? accent.color : undefined }}
        >
          <span className={isActive ? '' : 'text-[#526055] dark:text-emerald-200/80'}>
            {prod.title}
          </span>
        </span>
      </button>
    );
  };

  const activeAccent = hovered ? getAccent(hovered.product.category) : null;
  const benefitLine = hovered
    ? ('shortDescription' in hovered.product && hovered.product.shortDescription) ||
      hovered.product.description ||
      'Authentic Unani formulation crafted with pure natural botanicals.'
    : '';

  return (
    <section className="relative bg-white dark:bg-[#06140A] py-9 px-2 sm:px-4 border-t border-gray-100 dark:border-emerald-900/60 overflow-x-clip">
      <div
        ref={containerRef}
        onMouseLeave={() => setHovered(null)}
        className="relative mx-auto max-w-[1160px]"
      >
        {/* Top Centered Editorial Title */}
        <p className="text-center text-xs sm:text-[13px] font-medium text-gray-500 dark:text-emerald-200/70 mb-6">
          Trusted Unani Remedies ·{' '}
          <strong className="font-extrabold text-[#142314] dark:text-white">
            {products.length}+ Authentic Herbal Formulations
          </strong>
        </p>

        {/* Floating Smoothly Gliding Popover Card */}
        <AnimatePresence>
          {hovered && activeAccent && (
            <motion.div
              key="remedy-marquee-popover"
              initial={{
                opacity: 0,
                scale: 0.92,
                x: hovered.x - 140,
                y: hovered.y,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                x: hovered.x - 140,
                y: hovered.y,
              }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
              className="pointer-events-none absolute left-0 top-0 z-30 w-[280px]"
            >
              <div className={hovered.row === 1 ? '-translate-y-full' : ''}>
                <div className="relative rounded-2xl border border-gray-200/90 dark:border-emerald-800 bg-white dark:bg-[#0D2112] p-3.5 shadow-[0_20px_50px_rgba(2,48,18,0.16)]">
                  {/* Pointer notch */}
                  {hovered.row === 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-gray-200/90 dark:border-emerald-800 bg-white dark:bg-[#0D2112]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-gray-200/90 dark:border-emerald-800 bg-white dark:bg-[#0D2112]"
                    />
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wide"
                      style={{
                        color: activeAccent.color,
                        backgroundColor: activeAccent.bg,
                      }}
                    >
                      {activeAccent.label}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      {hovered.product.originalPrice && hovered.product.originalPrice > hovered.product.price && (
                        <span className="text-[10px] text-gray-400 line-through tabular-nums">
                          {formatCurrency(hovered.product.originalPrice, currency)}
                        </span>
                      )}
                      <span className="text-[11px] font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                        {formatCurrency(hovered.product.price, currency)}
                      </span>
                    </div>
                  </div>

                  <h4 className="mt-1.5 text-[13px] font-extrabold text-[#142314] dark:text-white leading-snug line-clamp-1">
                    {hovered.product.title}
                  </h4>

                  <p className="mt-1 text-[11.5px] font-medium text-gray-600 dark:text-emerald-100/80 leading-snug line-clamp-2">
                    {benefitLine}
                  </p>

                  <div className="mt-2 flex items-center justify-between border-t border-gray-100 dark:border-emerald-900/60 pt-1.5 text-[10.5px] text-gray-500 dark:text-emerald-200/70">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Star className={`h-3 w-3 ${hovered.product.reviews > 0 ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
                      {hovered.product.reviews > 0
                        ? `${hovered.product.rating.toFixed(1)} (${hovered.product.reviews})`
                        : 'stock' in hovered.product && hovered.product.stock <= 0
                        ? 'Out of Stock'
                        : 'In Stock · Pure Unani'}
                    </span>
                    <span className="font-bold text-[#0AA725]">Shop now →</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Marquee Viewport with Soft Left/Right Edge Fade */}
        <div className="space-y-3 py-2 marquee-edge-mask">
          {/* Row 1 — scrolls smoothly left, pauses while inspecting */}
          <div className="flex overflow-hidden">
            <div
              className={`flex w-max items-center gap-3 sm:gap-5 animate-marquee-left ${
                hovered ? 'marquee-paused' : ''
              }`}
            >
              {row1.map((p, idx) => renderChip(p, 1, `r1a-${p.id}-${idx}`))}
              {row1.map((p, idx) => renderChip(p, 1, `r1b-${p.id}-${idx}`))}
            </div>
          </div>

          {/* Row 2 — scrolls smoothly right, pauses while inspecting */}
          <div className="flex overflow-hidden">
            <div
              className={`flex w-max items-center gap-3 sm:gap-5 animate-marquee-right ${
                hovered ? 'marquee-paused' : ''
              }`}
            >
              {row2.map((p, idx) => renderChip(p, 2, `r2a-${p.id}-${idx}`))}
              {row2.map((p, idx) => renderChip(p, 2, `r2b-${p.id}-${idx}`))}
            </div>
          </div>
        </div>

        {/* Bottom Interactive Hint */}
        <p className="mt-4 text-center text-[11.5px] font-medium text-gray-400 dark:text-emerald-200/60">
          Hover a remedy to see its Unani benefits · Click to open product details
        </p>
      </div>
    </section>
  );
};
