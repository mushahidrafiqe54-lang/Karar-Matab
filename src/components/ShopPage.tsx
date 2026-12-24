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
  LayoutGrid,
  List,
  Scale,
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
  const catalogMaxPrice = useMemo(() => {
    const highest = products.reduce((max, p) => Math.max(max, Number(p.price) || 0), 4000);
    return Math.ceil(highest / 500) * 500;
  }, [products]);
  const [maxPrice, setMaxPrice] = useState(catalogMaxPrice);
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) return [...prev.slice(1), productId];
      return [...prev, productId];
    });
  };
  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is StoreProduct => Boolean(p)),
    [compareIds, products]
  );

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
    setMaxPrice(catalogMaxPrice);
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
                max={catalogMaxPrice}
                step={100}
                value={Math.min(maxPrice, catalogMaxPrice)}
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
                <div className="inline-flex rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#024414] text-white'
                        : 'text-gray-500 hover:text-[#142314] dark:text-gray-400'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[#024414] text-white'
                        : 'text-gray-500 hover:text-[#142314] dark:text-gray-400'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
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
              <div
                className={
                  viewMode === 'list'
                    ? 'flex flex-col gap-3'
                    : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
                }
              >
                {filteredProducts.map((prod, idx) => {
                  const isSaved = savedIds.includes(prod.id);
                  const isCompared = compareIds.includes(prod.id);
                  const outOfStock = prod.stock <= 0;
                  return (
                    <motion.div
                      key={prod.id}
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: 0.32,
                        delay: Math.min(idx * 0.035, 0.25),
                        ease: EASE_OUT_EXPO,
                      }}
                      className={`rounded-2xl bg-white dark:bg-[#101E13] p-3.5 ${
                        viewMode === 'list'
                          ? 'flex flex-col sm:flex-row sm:items-center gap-4'
                          : 'flex flex-col justify-between'
                      }`}
                    >
                      <div className={viewMode === 'list' ? 'flex flex-1 flex-col sm:flex-row sm:items-center gap-4 min-w-0' : ''}>
                        <div className={`relative ${viewMode === 'list' ? 'sm:w-36 shrink-0' : ''}`}>
                          <div className="absolute left-2 top-2 z-10 flex flex-col gap-1">
                            {outOfStock ? (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                                Out of Stock
                              </span>
                            ) : (
                              prod.stock <= prod.lowStockThreshold && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  Low Stock ({prod.stock})
                                </span>
                              )
                            )}
                          </div>
                          <div className="absolute right-2 top-2 z-10 flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleSave(prod)}
                              aria-label="Save to wishlist"
                              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                                isSaved
                                  ? 'bg-[#EFF9EE] text-[#024414]'
                                  : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                              }`}
                            >
                              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare(prod.id)}
                              aria-label="Compare product"
                              title={isCompared ? 'Remove from compare' : 'Add to compare'}
                              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                                isCompared
                                  ? 'bg-[#024414] text-[#FACC15]'
                                  : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                              }`}
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onQuickView(prod)}
                            className={`flex w-full items-center justify-center rounded-xl bg-white p-2 overflow-hidden ${
                              viewMode === 'list' ? 'h-28' : 'h-36'
                            }`}
                          >
                            <img
                              src={prod.image}
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain"
                            />
                          </button>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="mt-2.5 sm:mt-0 text-[10px] font-bold uppercase tracking-wider text-[#0AA725]">
                            {prod.brand}
                          </p>
                          <button
                            type="button"
                            onClick={() => onQuickView(prod)}
                            className="mt-0.5 text-left text-sm font-extrabold text-[#142314] dark:text-white"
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
                            {prod.originalPrice && prod.originalPrice > prod.price && (
                              <span className="text-xs text-gray-400 line-through tabular-nums">
                                {formatCurrency(prod.originalPrice, settings.currency)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className={`flex gap-2 ${viewMode === 'list' ? 'sm:flex-col sm:w-36 shrink-0' : 'mt-3'}`}>
                        {outOfStock ? (
                          <button
                            type="button"
                            disabled
                            className="flex-1 rounded-lg bg-gray-200 dark:bg-emerald-950 px-3 py-2 text-xs font-bold text-gray-500 cursor-not-allowed"
                          >
                            Out of Stock
                          </button>
                        ) : (
                          <>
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
                              className="btn-sheen rounded-lg bg-[#FCE014] px-3 py-2 text-xs font-extrabold text-[#142314] hover:bg-[#f0d30e] transition-colors cursor-pointer"
                            >
                              {t.buyNow}
                            </motion.button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Compare Tray */}
      <AnimatePresence>
        {compareProducts.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 w-[min(94vw,680px)] rounded-2xl border border-[#0AA725]/50 bg-[#023F12] px-4 py-3 text-white shadow-2xl flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Scale className="h-4 w-4 text-[#FACC15] shrink-0" />
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {compareProducts.map((cp) => (
                  <span
                    key={cp.id}
                    className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap"
                  >
                    <span className="max-w-[100px] truncate">{cp.title}</span>
                    <button
                      type="button"
                      onClick={() => toggleCompare(cp.id)}
                      aria-label={`Remove ${cp.title} from compare`}
                      className="text-white/75 hover:text-[#FACC15] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-[11px] font-semibold text-white/75 hover:text-white cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="rounded-lg bg-[#FCE014] px-3.5 py-1.5 text-xs font-extrabold text-[#142314] hover:bg-[#f0d30e] cursor-pointer"
              >
                Compare ({compareProducts.length})
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side-by-Side Compare Modal */}
      <AnimatePresence>
        {compareOpen && compareProducts.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setCompareOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-[880px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D2112] p-5 shadow-2xl border border-gray-200 dark:border-emerald-900"
            >
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-emerald-900 pb-3 mb-4">
                <h3 className="text-lg font-extrabold text-[#023F12] dark:text-white flex items-center gap-2">
                  <Scale className="h-5 w-5 text-[#0AA725]" />
                  Compare Herbal Remedies
                </h3>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-emerald-900 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {compareProducts.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex flex-col justify-between rounded-xl border border-gray-200 dark:border-emerald-800 bg-[#F9FCF8] dark:bg-[#06140A] p-3.5"
                  >
                    <div>
                      <div className="flex h-28 items-center justify-center rounded-lg bg-white p-2">
                        <img
                          src={cp.image}
                          alt={cp.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <h4 className="mt-2.5 text-sm font-extrabold text-[#142314] dark:text-white">
                        {cp.title}
                      </h4>
                      <p className="mt-1 text-base font-black text-[#024414] dark:text-[#FACC15] tabular-nums">
                        {formatCurrency(cp.price, settings.currency)}
                      </p>
                      <dl className="mt-3 space-y-1.5 text-xs border-t border-gray-200 dark:border-emerald-900 pt-2.5">
                        <div className="flex justify-between gap-2">
                          <dt className="text-gray-500">Brand</dt>
                          <dd className="font-bold text-[#142314] dark:text-white text-right">{cp.brand}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-gray-500">Rating</dt>
                          <dd className="font-bold text-[#142314] dark:text-white">
                            {cp.reviews > 0 ? `${cp.rating.toFixed(1)}★ (${cp.reviews})` : 'New'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-gray-500">Stock</dt>
                          <dd className={`font-bold ${cp.stock > 0 ? 'text-[#0AA725]' : 'text-red-600'}`}>
                            {cp.stock > 0 ? `${cp.stock} in stock` : 'Out of Stock'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-gray-500">Packs</dt>
                          <dd className="font-semibold text-[#142314] dark:text-emerald-100 text-right">
                            {cp.sizes?.join(', ') || 'Standard'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-gray-500">Ingredients</dt>
                          <dd className="font-semibold text-[#142314] dark:text-emerald-100 mt-0.5 line-clamp-2">
                            {cp.ingredients}
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <div className="mt-3 flex gap-1.5">
                      <button
                        type="button"
                        disabled={cp.stock <= 0}
                        onClick={() => {
                          onAddToCart(cp, false);
                          setCompareOpen(false);
                        }}
                        className="flex-1 rounded-lg bg-[#033F12] py-2 text-xs font-bold text-white hover:bg-[#055819] disabled:opacity-50 cursor-pointer"
                      >
                        Add to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(cp.id)}
                        className="rounded-lg border border-gray-300 dark:border-emerald-800 px-2.5 py-2 text-xs font-bold text-gray-600 dark:text-emerald-200 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
