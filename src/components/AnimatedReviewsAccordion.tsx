import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, ShieldCheck, Sparkles, Award, Quote, ArrowRight } from 'lucide-react';
import type { CustomerReview } from '../types/store';

interface AnimatedReviewsAccordionProps {
  reviews: CustomerReview[];
  onViewProduct?: (review: CustomerReview) => void;
}

const BADGE_ICONS = [ShieldCheck, Quote, Award, Sparkles];

export const AnimatedReviewsAccordion: React.FC<AnimatedReviewsAccordionProps> = ({
  reviews,
  onViewProduct,
}) => {
  const displayReviews = reviews.slice(0, 4);
  const [activeIndex, setActiveIndex] = useState(0);

  if (displayReviews.length === 0) return null;

  const safeActiveIndex =
    activeIndex >= displayReviews.length ? 0 : activeIndex;

  return (
    <div className="flex flex-col md:flex-row gap-3.5 items-stretch">
      {displayReviews.map((rev, idx) => {
        const isActive = idx === safeActiveIndex;
        const Icon = BADGE_ICONS[idx % BADGE_ICONS.length];

        return (
          <div
            key={rev.id}
            role="button"
            tabIndex={0}
            onMouseEnter={() => setActiveIndex(idx)}
            onFocus={() => setActiveIndex(idx)}
            onClick={() => setActiveIndex(idx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveIndex(idx);
              }
            }}
            aria-expanded={isActive}
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[22px] border p-5 cursor-pointer select-none min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-[#0AA725] transition-[flex-grow,flex-basis,background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isActive
                ? 'md:flex-[2.25] min-h-[250px] md:h-[268px] bg-[#0B0C0E] border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.28)]'
                : 'md:flex-[1] min-h-[140px] md:h-[268px] bg-[#F3F4F6] dark:bg-[#0D2112] border-black/6 dark:border-emerald-900/80 hover:border-black/15 shadow-xs'
            }`}
          >
            {/* Subtle ambient spotlight inside active dark card */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#0AA725]/20 blur-2xl transition-opacity duration-500 ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Top Icon Badge + Verified Pill */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all duration-400 ${
                  isActive
                    ? 'bg-white/10 border-white/15 text-[#C9E828] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'bg-white dark:bg-[#132B19] border-gray-200/80 dark:border-emerald-800 text-[#142314] dark:text-emerald-200 shadow-xs'
                }`}
              >
                <Icon className="h-5 w-5 stroke-[1.9]" />
              </div>

              <AnimatePresence initial={false}>
                {isActive && (
                  <motion.div
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6 }}
                    transition={{ duration: 0.25, delay: 0.06 }}
                    className="flex items-center gap-2 shrink-0"
                  >
                    <div className="flex text-[#FACC15]">
                      {Array.from({ length: Math.max(1, Math.min(5, rev.rating || 5)) }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="rounded-full bg-[#0AA725]/20 border border-[#0AA725]/45 px-2.5 py-0.5 text-[10px] font-bold text-[#86EFAC] whitespace-nowrap">
                      {rev.verified ? 'Verified Buyer' : 'Customer'}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Content Area */}
            <div className="relative z-10 mt-auto pt-4 flex flex-col items-start">
              {!isActive && (
                <div className="mb-1.5 flex text-[#F5B400]">
                  {Array.from({ length: Math.max(1, Math.min(5, rev.rating || 5)) }).map((_, i) => (
                    <Star key={i} className="h-3 w-3 fill-current" />
                  ))}
                </div>
              )}

              <h3
                className={`font-extrabold tracking-tight leading-snug transition-colors duration-300 ${
                  isActive
                    ? 'text-[18px] text-white'
                    : 'text-[14.5px] text-[#142314] dark:text-white line-clamp-2'
                }`}
              >
                {rev.userName}
              </h3>

              <AnimatePresence mode="wait" initial={false}>
                {isActive ? (
                  <motion.div
                    key={`expanded-${rev.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="mt-1.5 w-full"
                  >
                    <p className="text-[13px] leading-relaxed text-white/75 line-clamp-3">
                      &ldquo;{rev.comment}&rdquo;
                    </p>

                    {rev.productTitle && (
                      <p className="mt-2 text-[11px] font-semibold text-[#86EFAC] truncate">
                        Product: {rev.productTitle}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewProduct?.(rev);
                      }}
                      className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-white text-[#0B0C0E] px-4 py-1.5 text-[12px] font-bold shadow-sm hover:bg-[#C9E828] hover:text-[#022C0D] transition-colors cursor-pointer"
                    >
                      <span>View Product</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </motion.div>
                ) : (
                  <p className="mt-1 text-[11px] font-medium text-gray-500 dark:text-emerald-200/65 truncate w-full">
                    {rev.productTitle || 'Verified Buyer'}
                  </p>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
    </div>
  );
};
