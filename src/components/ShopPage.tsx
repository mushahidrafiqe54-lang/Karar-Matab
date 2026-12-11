import React, { useState, useMemo } from 'react';
import {
  Search,
  Sparkles,
  Mic,
  MicOff,
  SlidersHorizontal,
  Star,
  ShoppingCart,
  Bookmark,
  ArrowLeft,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { StoreProduct, StoreSettings, LanguageCode } from '../types/store';
import { formatCurrency, TRANSLATIONS } from '../i18n/translations';
import { HEALTH_CATEGORIES } from '../data/catalog';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import { AddToBagMorphButton } from './AddToBagFly';

interface ShopPageProps {
  products: StoreProduct[];
  initialQuery?: string;
  initialCategory?: string;
  settings: StoreSettings;
  lang: LanguageCode;
  savedIds: string[];
  onBackHome: () => void;
  onQuickView: (product: StoreProduct) => void;
  onAddToCart: (product: StoreProduct, openCart?: boolean) => void;
  onToggleSave: (product: StoreProduct) => void;
}

type SortOption = 'popular' | 'price-asc' | 'price-desc' | 'newest' | 'rating';

export const ShopPage: React.FC<ShopPageProps> = ({
  products,
  initialQuery = '',
  initialCategory = 'all',
  settings,
  lang,
  savedIds,
  onBackHome,
  onQuickView,
  onAddToCart,
  onToggleSave,
}) => {
  const t = TRANSLATIONS[lang];
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedColor, setSelectedColor] = useState('all');
  const [availability, setAvailability] = useState<'all' | 'in-stock' | 'low-stock'>('all');
  const [minRating, setMinRating] = useState(0);
  const [maxPrice, setMaxPrice] = useState(4000);
  const [sortBy, setSortBy] = useState<SortOption>('popular');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiMatchedIds, setAiMatchedIds] = useState<string[] | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiSuggestedTerms, setAiSuggestedTerms] = useState<string[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand).filter(Boolean))),
    [products]
  );
  const sizes = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.sizes || []))),
    [products]
  );
  const colors = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.colors || []))),
    [products]
  );

  const runAiSearch = async (searchText: string) => {
    const clean = searchText.trim();
    if (!clean) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data.error || 'AI search unavailable.');
        setAiMatchedIds(null);
      } else {
        setAiMatchedIds(Array.isArray(data.matchedIds) ? data.matchedIds : []);
        setAiSummary(data.summary || null);
        setAiSuggestedTerms(Array.isArray(data.suggestedTerms) ? data.suggestedTerms : []);
      }
    } catch {
      setAiError('Could not reach AI search server.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setAiError('Voice search requires a browser with Web Speech API support.');
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    recognition.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
    recognition.interimResults = false;
    setListening(true);
    setAiError(null);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuery(transcript);
        setAiMatchedIds(null);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (aiMatchedIds && aiMatchedIds.length > 0 && !aiMatchedIds.includes(p.id)) {
        return false;
      }
      if (!aiMatchedIds && q) {
        const hay = `${p.title} ${p.category} ${p.subcategory} ${p.brand} ${p.sku} ${p.description} ${p.ingredients}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) return false;
      if (selectedSize !== 'all' && !p.sizes.includes(selectedSize)) return false;
      if (selectedColor !== 'all' && !p.colors.includes(selectedColor)) return false;
      if (availability === 'in-stock' && p.stock <= 0) return false;
      if (availability === 'low-stock' && (p.stock <= 0 || p.stock > p.lowStockThreshold)) return false;
      if (p.rating < minRating) return false;
      if (p.price > maxPrice) return false;
      return true;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } else {
      list = [...list].sort((a, b) => b.reviews - a.reviews);
    }
    return list;
  }, [
    products,
    query,
    aiMatchedIds,
    selectedCategory,
    selectedBrand,
    selectedSize,
    selectedColor,
    availability,
    minRating,
    maxPrice,
    sortBy,
  ]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedSize('all');
    setSelectedColor('all');
    setAvailability('all');
    setMinRating(0);
    setMaxPrice(4000);
    setAiMatchedIds(null);
    setAiSummary(null);
    setAiError(null);
  };

  return (
    <div className="bg-white dark:bg-[#0B160D] pb-14 transition-colors">
      {/* Breadcrumb Bar */}
      <div className="border-b border-gray-200 dark:border-[#1E3522] bg-[#F7FAF7] dark:bg-[#0F1F12] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-4 text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 font-bold text-[#023F12] dark:text-[#86EFAC] hover:text-[#0AA725]"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.backToHome}
          </button>
          <span className="font-semibold text-gray-500 dark:text-gray-400">
            Home / <strong className="text-[#023F12] dark:text-[#FACC15]">{t.shopAll}</strong>
          </span>
        </div>
      </div>

      {/* Smart Search + AI + Voice Bar */}
      <div className="border-b border-[#DCE5DD] dark:border-[#1E3522] bg-[#F2FBF0] dark:bg-[#112415] px-4 py-6">
        <div className="mx-auto max-w-[1160px]">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold text-[#023F12] dark:text-white">
                {t.shopAll}
              </h1>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                Filter by category, brand, price, rating, variant, availability, or ask Gemini AI in English or Urdu.
              </p>
            </div>
            <div className="flex flex-1 max-w-[620px] items-center gap-2">
              <div className="flex flex-1 items-center rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 shadow-xs">
                <Search className="h-4 w-4 text-gray-400 mr-2 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (aiMatchedIds) setAiMatchedIds(null);
                  }}
                  placeholder={t.searchPlaceholder}
                  className="w-full bg-transparent text-sm text-[#142314] dark:text-white placeholder-gray-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setAiMatchedIds(null);
                      setAiSummary(null);
                    }}
                    className="mr-1.5 text-gray-400 hover:text-gray-700"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  title={t.voiceSearch}
                  className={`rounded-lg p-1.5 transition-colors ${
                    listening
                      ? 'bg-red-100 text-red-600 animate-pulse'
                      : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                disabled={aiLoading || !query.trim()}
                onClick={() => runAiSearch(query)}
                className="btn-sheen inline-flex items-center gap-1.5 rounded-xl bg-[#024414] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#065d1c] disabled:opacity-50 shrink-0"
              >
                <Sparkles className="h-4 w-4 text-[#FACC15]" />
                {aiLoading ? 'Thinking...' : t.aiSearch}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {aiSummary && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                className="mt-4 rounded-xl border border-[#CBE7C8] dark:border-[#2C5833] bg-white dark:bg-[#0B160D] p-3.5 text-xs"
              >
                <div className="flex items-start gap-2">
                  <Sparkles className="h-4 w-4 text-[#0AA725] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#024414] dark:text-[#86EFAC]">AI Hikmat Recommendation</p>
                    <p className="mt-0.5 text-gray-700 dark:text-gray-300">{aiSummary}</p>
                    {aiSuggestedTerms.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {aiSuggestedTerms.map((term) => (
                          <motion.button
                            key={term}
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => {
                              setQuery(term);
                              setAiMatchedIds(null);
                            }}
                            className="rounded-full border border-gray-200 dark:border-[#2B4B30] px-2.5 py-0.5 text-[11px] font-semibold text-[#024414] dark:text-[#86EFAC] hover:bg-[#EFF9EE]"
                          >
                            {term}
                          </motion.button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {aiError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
              >
                {aiError}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Filters + Product Grid */}
      <div className="mx-auto max-w-[1160px] px-4 pt-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Filter Sidebar */}
          <aside className="lg:col-span-3 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#101E13] p-4 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#1E3522] pb-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#142314] dark:text-white">
                <SlidersHorizontal className="h-4 w-4 text-[#024414] dark:text-[#FACC15]" />
                Filters
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-[#0AA725] hover:underline"
              >
                Reset All
              </button>
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1.5">
                Category
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-semibold text-[#142314] dark:text-white"
              >
                <option value="all">All Health Categories</option>
                {HEALTH_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.filterKey}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Brand */}
            <div>
              <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1.5">
                Brand
              </label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-semibold text-[#142314] dark:text-white"
              >
                <option value="all">All Brands</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Max Price */}
            <div>
              <div className="flex justify-between text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1">
                <span>Max Price</span>
                <span className="text-[#024414] dark:text-[#FACC15] tabular-nums">
                  {formatCurrency(maxPrice, settings.currency)}
                </span>
              </div>
              <input
                type="range"
                min={500}
                max={4000}
                step={100}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#024414]"
              />
            </div>

            {/* Rating */}
            <div>
              <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1.5">
                Minimum Rating
              </label>
              <div className="flex gap-1.5">
                {[0, 4, 4.5, 4.8].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMinRating(r)}
                    className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold transition-colors ${
                      minRating === r
                        ? 'bg-[#024414] text-white'
                        : 'border border-gray-200 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {r === 0 ? 'All' : `${r}★`}
                  </button>
                ))}
              </div>
            </div>

            {/* Size & Variant Color */}
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1">
                  Pack Size
                </label>
                <select
                  value={selectedSize}
                  onChange={(e) => setSelectedSize(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-semibold text-[#142314] dark:text-white"
                >
                  <option value="all">Any Pack Size</option>
                  {sizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1">
                  Jar / Variant Style
                </label>
                <select
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-semibold text-[#142314] dark:text-white"
                >
                  <option value="all">Any Variant</option>
                  {colors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Availability */}
            <div>
              <label className="block text-xs font-extrabold text-[#142314] dark:text-gray-200 mb-1.5">
                Availability
              </label>
              <select
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as 'all' | 'in-stock' | 'low-stock')
                }
                className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-semibold text-[#142314] dark:text-white"
              >
                <option value="all">All Availability</option>
                <option value="in-stock">In Stock Only</option>
                <option value="low-stock">Low Stock Alerts</option>
              </select>
            </div>
          </aside>

          {/* Right Product Results */}
          <div className="lg:col-span-9">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Showing <strong className="text-[#142314] dark:text-white tabular-nums">{filteredProducts.length}</strong> herbal products
              </p>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-gray-600 dark:text-gray-300">Sort by:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-1.5 text-xs font-bold text-[#142314] dark:text-white"
                >
                  <option value="popular">Popularity</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="rating">Highest Rating</option>
                  <option value="newest">Newest Arrivals</option>
                </select>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#F9FCF8] dark:bg-[#101E13] p-10 text-center">
                <p className="text-base font-extrabold text-[#023F12] dark:text-white">
                  No matching remedies found
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Try widening your filters or use AI Search for symptom-based Unani matching.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg bg-[#024414] px-4 py-2 text-xs font-bold text-white"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((prod, idx) => {
                  const isSaved = savedIds.includes(prod.id);
                  return (
                    <motion.div
                      key={prod.id}
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileHover={{ y: -4 }}
                      transition={{
                        duration: 0.32,
                        delay: Math.min(idx * 0.035, 0.25),
                        ease: EASE_OUT_EXPO,
                      }}
                      className="group flex flex-col justify-between rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-3.5 shadow-xs hover:border-[#0AA725] hover:shadow-md transition-all"
                    >
                      <div>
                        <div className="relative">
                          {prod.stock <= prod.lowStockThreshold && prod.stock > 0 && (
                            <span className="absolute left-2 top-2 z-10 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              Low Stock ({prod.stock})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleSave(prod)}
                            aria-label="Save to wishlist"
                            className={`absolute right-2 top-2 z-10 rounded-full p-1.5 transition-colors ${
                              isSaved
                                ? 'bg-[#EFF9EE] text-[#024414]'
                                : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickView(prod)}
                            className="flex h-36 w-full items-center justify-center rounded-xl bg-white p-2 overflow-hidden"
                          >
                            <img
                              src={prod.image}
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                            />
                          </button>
                        </div>
                        <p className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-[#0AA725]">
                          {prod.brand}
                        </p>
                        <button
                          type="button"
                          onClick={() => onQuickView(prod)}
                          className="mt-0.5 text-left text-sm font-extrabold text-[#142314] dark:text-white hover:text-[#024414] dark:hover:text-[#FACC15]"
                        >
                          {prod.title}
                        </button>
                        <p className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-gray-300">
                          {prod.shortDescription || prod.description}
                        </p>
                        <div className="mt-2 flex items-center gap-1">
                          <div className="flex">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-3 w-3 ${
                                  prod.reviews > 0 && i < Math.round(prod.rating)
                                    ? 'fill-current text-[#F5B400]'
                                    : 'text-gray-300 dark:text-emerald-800'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                            {prod.reviews > 0 ? `${prod.rating.toFixed(1)} (${prod.reviews})` : 'No reviews yet'}
                          </span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="text-base font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                            {formatCurrency(prod.price, settings.currency)}
                          </span>
                          {prod.originalPrice && (
                            <span className="text-xs text-gray-400 line-through tabular-nums">
                              {formatCurrency(prod.originalPrice, settings.currency)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex gap-2">
                        <AddToBagMorphButton
                          label={t.addToCart}
                          productImage={prod.image}
                          productTitle={prod.title}
                          onAdd={() => onAddToCart(prod, false)}
                          icon={<ShoppingCart className="h-3.5 w-3.5" />}
                          className="btn-sheen flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#033F12] px-3 py-2 text-xs font-bold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                        />
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => onAddToCart(prod, true)}
                          className="btn-sheen rounded-lg bg-[#FCE014] px-3 py-2 text-xs font-extrabold text-[#142314] hover:bg-[#f0d30e] transition-colors"
                        >
                          {t.buyNow}
                        </motion.button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
