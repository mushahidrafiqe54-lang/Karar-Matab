import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Star,
  ShieldCheck,
  Sparkles,
  Award,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  X,
  Loader2,
} from 'lucide-react';
import type { CustomerReview, StoreProduct } from '../types/store';

interface AnimatedReviewsAccordionProps {
  reviews: CustomerReview[];
  title?: React.ReactNode;
  products?: StoreProduct[];
  defaultUserName?: string;
  sessionToken?: string;
  onViewProduct?: (review: CustomerReview) => void;
  onReviewAdded?: (review: CustomerReview) => void;
}

const BADGE_ICONS = [Award, Sparkles, ShieldCheck];

export const AnimatedReviewsAccordion: React.FC<AnimatedReviewsAccordionProps> = ({
  reviews,
  title = 'Verified Customer Reviews',
  products = [],
  defaultUserName = '',
  sessionToken,
  onViewProduct,
  onReviewAdded,
}) => {
  const [visibleCount, setVisibleCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth >= 1024) return 3;
    if (window.innerWidth >= 640) return 2;
    return 1;
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Write a Review modal state
  const [writeOpen, setWriteOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [revName, setRevName] = useState(defaultUserName);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revStatus, setRevStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  useEffect(() => {
    if (defaultUserName && !revName) {
      setRevName(defaultUserName);
    }
  }, [defaultUserName, revName]);

  useEffect(() => {
    const updateVisibleCount = () => {
      if (window.innerWidth >= 1024) setVisibleCount(3);
      else if (window.innerWidth >= 640) setVisibleCount(2);
      else setVisibleCount(1);
    };
    updateVisibleCount();
    window.addEventListener('resize', updateVisibleCount);
    return () => window.removeEventListener('resize', updateVisibleCount);
  }, []);

  const maxIndex = Math.max(0, reviews.length - visibleCount);
  const safeIndex = Math.min(activeIndex, maxIndex);

  useEffect(() => {
    if (activeIndex > maxIndex) {
      setActiveIndex(maxIndex);
    }
  }, [activeIndex, maxIndex]);

  useEffect(() => {
    if (maxIndex <= 0 || isPaused || writeOpen) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, 6000);
    return () => window.clearInterval(timer);
  }, [maxIndex, isPaused, writeOpen]);

  const handlePrev = () => {
    if (maxIndex <= 0) return;
    setActiveIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  const handleNext = () => {
    if (maxIndex <= 0) return;
    setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const openWriteModal = () => {
    setRevStatus(null);
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
    if (defaultUserName && !revName.trim()) {
      setRevName(defaultUserName);
    }
    setWriteOpen(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProductId = selectedProductId || products[0]?.id || '';
    if (!targetProductId) {
      setRevStatus({ type: 'err', text: 'Please select a product to review.' });
      return;
    }
    if (revName.trim().length < 2) {
      setRevStatus({ type: 'err', text: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (revComment.trim().length < 4) {
      setRevStatus({ type: 'err', text: 'Please write a short review (at least 4 characters).' });
      return;
    }

    setRevSubmitting(true);
    setRevStatus(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const resp = await fetch('/api/reviews', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          productId: targetProductId,
          userName: revName.trim(),
          rating: revRating,
          comment: revComment.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) {
        const matchedProd = products.find((p) => p.id === targetProductId);
        onReviewAdded?.({
          ...data,
          productTitle: matchedProd?.title || data.productTitle,
        });
        setRevComment('');
        setRevRating(5);
        setActiveIndex(0);
        setRevStatus({ type: 'ok', text: 'Thank you! Your review has been published.' });
        window.setTimeout(() => {
          setWriteOpen(false);
          setRevStatus(null);
        }, 1100);
      } else {
        setRevStatus({ type: 'err', text: data.error || 'Could not publish review.' });
      }
    } catch {
      setRevStatus({ type: 'err', text: 'Network error while submitting review.' });
    } finally {
      setRevSubmitting(false);
    }
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Top Row: Section Heading + Slider Controls + Write a Review Button */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] sm:text-[21px] font-extrabold tracking-tight text-[#142314] dark:text-white">
          {title}
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={maxIndex === 0}
            aria-label="Previous reviews"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-[#142314] dark:text-emerald-100 shadow-2xs hover:border-[#024916] hover:text-[#024916] dark:hover:border-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={maxIndex === 0}
            aria-label="Next reviews"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-[#142314] dark:text-emerald-100 shadow-2xs hover:border-[#024916] hover:text-[#024916] dark:hover:border-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={openWriteModal}
            className="ml-1 inline-flex items-center gap-2 rounded-lg bg-[#024916] hover:bg-[#023F12] px-4 py-2 text-[12.5px] font-bold text-white shadow-xs transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>Write a Review</span>
          </button>
        </div>
      </div>

      {/* Reviews Slider Track */}
      {reviews.length === 0 ? (
        <div className="rounded-2xl border border-gray-200/85 dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-6 sm:p-8 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDF7EE] dark:bg-emerald-950/70 border border-[#D4EBD7] dark:border-emerald-800 text-[#1D6A2E] dark:text-emerald-300">
            <Award className="h-5 w-5" />
          </div>
          <h3 className="text-[15.5px] font-extrabold text-[#111827] dark:text-white">
            No Customer Reviews Yet
          </h3>
          <p className="mt-1 text-[13px] text-gray-500 dark:text-emerald-100/70">
            Have you tried our pure Unani remedies? Share your experience with fellow customers.
          </p>
          <button
            type="button"
            onClick={openWriteModal}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#024916] hover:bg-[#023F12] px-4 py-2 text-[12.5px] font-bold text-white transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>Write a Review</span>
          </button>
        </div>
      ) : (
        <>
          <div
            className="-mx-2 overflow-hidden"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = touchStartX.current - endX;
              touchStartX.current = null;
              if (Math.abs(diff) > 40) {
                if (diff > 0) handleNext();
                else handlePrev();
              }
            }}
          >
            <div
              className="flex items-stretch transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateX(-${(safeIndex * 100) / visibleCount}%)`,
              }}
            >
              {reviews.map((rev, idx) => {
                const Icon = BADGE_ICONS[idx % BADGE_ICONS.length];
                const ratingCount = Math.max(1, Math.min(5, Math.round(rev.rating || 5)));

                return (
                  <div
                    key={rev.id}
                    className="shrink-0 px-2"
                    style={{ flex: `0 0 ${100 / visibleCount}%` }}
                  >
                    <article className="flex h-full min-h-[218px] flex-col justify-between rounded-2xl border border-gray-200/85 dark:border-emerald-900/80 bg-white dark:bg-[#0D2112] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
                      <div>
                        {/* Card Top Row: Icon Badge + Stars + Verified Badge */}
                        <div className="mb-3.5 flex items-center justify-between gap-2">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4EBD7] dark:border-emerald-800 bg-[#EDF7EE] dark:bg-emerald-950/70 text-[#1D6A2E] dark:text-emerald-300">
                            <Icon className="h-4 w-4 stroke-[1.9]" />
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-0.5 text-[#F59E0B]">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`h-3.5 w-3.5 ${
                                    i < ratingCount
                                      ? 'fill-current text-[#F59E0B]'
                                      : 'text-gray-300 dark:text-emerald-800'
                                  }`}
                                />
                              ))}
                            </div>

                            <span className="rounded-full border border-[#B7DFBE] dark:border-emerald-700 bg-[#F2FBF3] dark:bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D6A2E] dark:text-emerald-300 whitespace-nowrap">
                              {rev.verified ? 'Verified' : 'Customer'}
                            </span>
                          </div>
                        </div>

                        {/* Reviewer Name */}
                        <h3 className="text-[15.5px] font-extrabold leading-snug text-[#111827] dark:text-white">
                          {rev.userName}
                        </h3>

                        {/* Quote */}
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563] dark:text-emerald-100/75 line-clamp-3">
                          &ldquo;{rev.comment}&rdquo;
                        </p>

                        {/* Product Name */}
                        {rev.productTitle && (
                          <p className="mt-2.5 truncate text-[12px] font-semibold text-[#0E6F4E] dark:text-emerald-300">
                            Product: {rev.productTitle}
                          </p>
                        )}
                      </div>

                      {/* View Product Button */}
                      <div className="mt-4 pt-1">
                        <button
                          type="button"
                          onClick={() => onViewProduct?.(rev)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#024916] hover:bg-[#023F12] px-4 py-2 text-[12px] font-bold text-white transition-colors cursor-pointer"
                        >
                          <span>View Product</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Slider Pagination Dots */}
          {maxIndex > 0 && (
            <div className="mt-5 flex items-center justify-center gap-1.5" aria-label="Review slide pagination">
              {Array.from({ length: maxIndex + 1 }).map((_, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Go to review slide ${idx + 1}`}
                    aria-current={active ? 'true' : undefined}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      active
                        ? 'w-6 bg-[#023F12] dark:bg-emerald-400'
                        : 'w-1.5 bg-gray-300 dark:bg-emerald-800 hover:bg-gray-400'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Write a Review Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {writeOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => {
                  if (e.target === e.currentTarget && !revSubmitting) {
                    setWriteOpen(false);
                  }
                }}
                className="fixed inset-0 z-[1050] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D2112] shadow-2xl"
                >
                  <div className="flex items-center justify-between bg-[#023F12] px-5 py-3.5 text-white">
                    <div className="flex items-center gap-2">
                      <MessageSquarePlus className="h-4.5 w-4.5 text-[#FCE014]" />
                      <h3 className="text-[15px] font-bold">Write a Review</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => !revSubmitting && setWriteOpen(false)}
                      aria-label="Close"
                      className="rounded-lg p-1 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>

                  <form onSubmit={handleReviewSubmit} className="space-y-4 p-5">
                    {products.length > 0 && (
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#142314] dark:text-emerald-100">
                          Select Product
                        </label>
                        <select
                          value={selectedProductId}
                          onChange={(e) => setSelectedProductId(e.target.value)}
                          className="w-full rounded-xl border border-gray-200 dark:border-emerald-800 bg-gray-50 dark:bg-[#081A0D] px-3 py-2.5 text-xs font-medium text-[#142314] dark:text-white outline-none focus:border-[#024916]"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#142314] dark:text-emerald-100">
                        Rating
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRevRating(star)}
                            aria-label={`Rate ${star} stars`}
                            className="p-0.5 cursor-pointer"
                          >
                            <Star
                              className={`h-6 w-6 transition-colors ${
                                star <= revRating
                                  ? 'fill-[#F59E0B] text-[#F59E0B]'
                                  : 'text-gray-300 dark:text-emerald-800'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#142314] dark:text-emerald-100">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={revName}
                        onChange={(e) => setRevName(e.target.value)}
                        placeholder="e.g. Ayesha Siddiqa (Karachi)"
                        className="w-full rounded-xl border border-gray-200 dark:border-emerald-800 bg-gray-50 dark:bg-[#081A0D] px-3 py-2.5 text-xs text-[#142314] dark:text-white outline-none focus:border-[#024916]"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#142314] dark:text-emerald-100">
                        Your Review
                      </label>
                      <textarea
                        required
                        rows={3}
                        minLength={4}
                        maxLength={1500}
                        value={revComment}
                        onChange={(e) => setRevComment(e.target.value)}
                        placeholder="Share your honest experience with this remedy..."
                        className="w-full resize-none rounded-xl border border-gray-200 dark:border-emerald-800 bg-gray-50 dark:bg-[#081A0D] px-3 py-2.5 text-xs text-[#142314] dark:text-white outline-none focus:border-[#024916]"
                      />
                    </div>

                    {revStatus && (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                          revStatus.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900'
                        }`}
                      >
                        {revStatus.text}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={revSubmitting}
                        onClick={() => setWriteOpen(false)}
                        className="rounded-lg border border-gray-200 dark:border-emerald-800 px-4 py-2 text-xs font-bold text-gray-600 dark:text-emerald-200 hover:bg-gray-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={revSubmitting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#024916] hover:bg-[#023F12] px-4 py-2 text-xs font-bold text-white disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {revSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>{revSubmitting ? 'Submitting...' : 'Submit Review'}</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
