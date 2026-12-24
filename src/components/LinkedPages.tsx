import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Star,
  ShoppingCart,
  CheckCircle2,
  Check,
  BookOpen,
  Stethoscope,
  Sparkles,
  Bookmark,
} from 'lucide-react';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import {
  ALL_PRODUCTS,
  BESTSELLERS,
  BUNDLE_DEALS,
  SUPER_DEALS,
  BUY_5_ITEMS,
  BUY_AGAIN_ITEMS,
  CUSTOM_BASKETS,
  HEALTH_CATEGORIES,
  ProductItem,
} from '../data/catalog';
import { CategoryIcon } from './CategoryIcons';

import { StoreProduct, StoreSettings } from '../types/store';
import { formatCurrency } from '../i18n/translations';
import { FormspreeContactForm, FORMSPREE_ENDPOINT } from './FormspreeContactForm';

export type PageRoute =
  | { type: 'home' }
  | { type: 'checkout' }
  | { type: 'shop'; query?: string; categoryFilter?: string }
  | { type: 'account' }
  | { type: 'admin' }
  | { type: 'category'; categoryId: string }
  | { type: 'nav'; pageId: 'herbal-remedies' | 'jari-bootiyan' | 'custom-baskets' | 'combo-deals' | 'hakeem-consult' | 'blog' }
  | { type: 'info'; pageId: 'about' | 'contact' | 'faqs' | 'returns' | 'women' }
  | { type: 'search'; query: string };

interface LinkedPageViewProps {
  route: Exclude<
    PageRoute,
    { type: 'home' } | { type: 'checkout' } | { type: 'shop' } | { type: 'account' } | { type: 'admin' }
  >;
  products?: StoreProduct[];
  settings?: StoreSettings;
  savedIds?: string[];
  onNavigate: (route: PageRoute) => void;
  onAddToCart: (
    item: { id: string; title: string; price: number; image: string; bundleItemIds?: string[] },
    openCart?: boolean
  ) => void;
  onQuickView: (product: ProductItem | StoreProduct) => void;
  onToggleSave?: (product: ProductItem | StoreProduct) => void;
}

const CATEGORY_META: Record<
  string,
  {
    subtitle: string;
    benefits: string[];
    filterKeys: string[];
  }
> = {
  'cat-plan': {
    subtitle: 'Gentle Unani botanical formulas for piles relief, gut regularity, bloating, and digestive comfort.',
    benefits: ['Relieves acidity, gas, and heaviness after meals', 'Supports smooth digestion and colon comfort', '100% pure crude herbs with zero harsh laxatives'],
    filterKeys: ['herbs'],
  },
  'cat-joint': {
    subtitle: 'Warming Unani oils, capsules, and topical creams crafted for knee comfort, back stiffness, and joint mobility.',
    benefits: ['Reduces morning stiffness and joint discomfort', 'Supports cartilage nourishment and flexibility', 'Dual internal capsule + external balm options'],
    filterKeys: ['joint'],
  },
  'cat-mens': {
    subtitle: "Traditional Unani majoon and restorative vitality blends for stamina, strength, and daily energy.",
    benefits: ['Boosts physical endurance and natural stamina', 'Prepared with Ashwagandha, Safed Musli, and Saffron', 'Zero synthetic steroids or chemical stimulants'],
    filterKeys: ['vitality'],
  },
  'cat-immunity': {
    subtitle: 'Seasonal protection and respiratory wellness crafted with Joshanda extracts, raw Sidr honey, and Black Seed.',
    benefits: ['Fortifies seasonal immunity and throat comfort', 'Supports daily energy and antioxidant defense', 'Safe for adults and family wellness routines'],
    filterKeys: ['immunity'],
  },
  'cat-hair': {
    subtitle: 'Sun-dried, unbleached Jari Bootiyan (crude herbs, roots, seeds, and botanicals) sourced directly from herbal farms.',
    benefits: ['Whole and finely milled raw Unani botanicals', 'Triple-cleaned and shade-dried to preserve volatile oils', 'Ideal for hair oils, decoctions, and home Hikmat'],
    filterKeys: ['herbs', 'oils'],
  },
  'cat-oils': {
    subtitle: 'Cold-pressed Unani herbal oils and concentrated botanical drops for nourishment, skin, and vitality.',
    benefits: ['First-press extraction with zero mineral oil dilution', 'Rich in Kalonji, Almond, Olive, and Herbal infusions', 'Tamper-evident amber glass packaging'],
    filterKeys: ['oils', 'joint'],
  },
};

const BLOG_ARTICLES = [
  {
    id: 'blog-1',
    title: 'Understanding Your Mizaj in Classical Tibb-e-Unani',
    date: 'Nov 24, 2026',
    readTime: '4 min read',
    summary:
      'Learn how hot, cold, dry, and moist temperaments guide personalized herbal choices for digestion, sleep, and immunity.',
    content:
      'In classical Unani medicine, every individual has a unique Mizaj (temperament). Balancing diet and seasonal Jari Bootiyan according to your Mizaj prevents recurring digestive sluggishness and seasonal fatigue. Warming herbs like ginger, cinnamon, and saffron support cold temperaments, while cooling botanicals such as Gaozaban, Unab, and Rose water soothe excess heat.',
  },
  {
    id: 'blog-2',
    title: 'Why Raw Sidr Honey & Kalonji Belong in Every Home',
    date: 'Nov 18, 2026',
    readTime: '3 min read',
    summary:
      'How combining raw unfiltered honey with black seed and mulethi supports respiratory and gut health year-round.',
    content:
      'Raw Sidr honey acts as a natural carrier (Badraka) in Unani formulations, helping botanical compounds absorb smoothly. Half a teaspoon of herbal majoon or pure Sidr honey in lukewarm water each morning supports throat soothing, healthy gut flora, and steady natural energy.',
  },
  {
    id: 'blog-3',
    title: 'Natural Joint & Knee Care Without Harsh Painkillers',
    date: 'Nov 10, 2026',
    readTime: '5 min read',
    summary:
      'Combining Suranjan Shirin, Shallaki, and warm herbal oil massage for long-term joint flexibility.',
    content:
      'Long-term joint care in Hikmat pairs gentle anti-inflammatory herbs like Suranjan and Shallaki with regular warm topical massage using wintergreen, clove, and black seed oils to improve local circulation and comfort.',
  },
];

const ProductGridCard: React.FC<{
  product: ProductItem | StoreProduct;
  currency?: StoreSettings['currency'];
  isSaved?: boolean;
  onToggleSave?: (product: ProductItem | StoreProduct) => void;
  onAddToCart: (item: { id: string; title: string; price: number; image: string }, openCart?: boolean) => void;
  onQuickView: (product: ProductItem | StoreProduct) => void;
}> = ({ product, currency = 'PKR', isSaved = false, onToggleSave, onAddToCart, onQuickView }) => {
  const stockCount = 'stock' in product ? product.stock : 20;
  const lowThresh = 'lowStockThreshold' in product ? product.lowStockThreshold : 5;
  const outOfStock = stockCount <= 0;
  const brandLabel = 'brand' in product ? product.brand : 'Karar Matab';

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
      className="flex flex-col justify-between rounded-xl bg-white dark:bg-[#0D2112] p-3"
    >
      <div>
        <div className="relative">
          <div className="absolute left-2 top-2 z-10 flex flex-col gap-1">
            {outOfStock ? (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                Out of Stock
              </span>
            ) : (
              stockCount <= lowThresh && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                  Low Stock
                </span>
              )
            )}
          </div>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(product)}
              aria-label="Save to wishlist"
              className={`absolute right-2 top-2 z-10 rounded-full p-1.5 transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-[#EFF9EE] text-[#024414]'
                  : 'bg-white/90 text-gray-400 hover:text-[#024414]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onQuickView(product)}
            className="flex h-32 w-full items-center justify-center rounded-lg bg-white p-2 overflow-hidden"
          >
            <img
              src={product.image}
              alt={product.title}
              referrerPolicy="no-referrer"
              className="max-h-full w-full object-contain"
            />
          </button>
        </div>
        <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[#0AA725]">
          {brandLabel}
        </p>
        <button
          type="button"
          onClick={() => onQuickView(product)}
          className="mt-0.5 text-left text-sm font-bold text-[#142314] dark:text-white"
        >
          {product.title}
        </button>
        <p className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-emerald-100/75">{product.description}</p>
        <div className="mt-2 flex items-center gap-1">
          <div className="flex">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className={`h-3 w-3 ${
                  product.reviews > 0 && i < Math.round(product.rating)
                    ? 'fill-current text-[#F5B400]'
                    : 'text-gray-300 dark:text-emerald-800'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-semibold text-gray-600 dark:text-emerald-100/80 tabular-nums">
            {product.reviews > 0 ? `${product.rating.toFixed(1)} (${product.reviews})` : 'No reviews yet'}
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-base font-extrabold text-[#023F12] dark:text-[#FACC15] tabular-nums">
            {formatCurrency(product.price, currency)}
          </span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className="text-xs text-gray-400 line-through tabular-nums">
              {formatCurrency(product.originalPrice, currency)}
            </span>
          )}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        {outOfStock ? (
          <button
            type="button"
            disabled
            className="flex-1 rounded-md bg-gray-200 px-3 py-2 text-xs font-bold text-gray-500 cursor-not-allowed"
          >
            Out of Stock
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onAddToCart(product, false)}
              className="btn-sheen flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#033F12] px-3 py-2 text-xs font-bold text-white hover:bg-[#055819] active:scale-[0.97] transition-all cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Add to Cart
            </button>
            <button
              type="button"
              onClick={() => onAddToCart(product, true)}
              className="btn-sheen rounded-md bg-[#FCE014] px-3 py-2 text-xs font-extrabold text-[#142314] hover:bg-[#f0d30e] active:scale-[0.97] transition-all cursor-pointer"
            >
              Buy Now
            </button>
          </>
        )}
      </div>
    </motion.div>
  );
};

export const LinkedPageView: React.FC<LinkedPageViewProps> = ({
  route,
  products,
  settings,
  savedIds = [],
  onNavigate,
  onAddToCart,
  onQuickView,
  onToggleSave,
}) => {
  const catalogList: (ProductItem | StoreProduct)[] = products && products.length > 0 ? products : ALL_PRODUCTS;
  const currency = settings?.currency || 'PKR';
  const [pageSort, setPageSort] = useState<'popular' | 'price-asc' | 'price-desc' | 'rating'>('popular');
  const sortList = <T extends ProductItem | StoreProduct>(items: T[]): T[] => {
    if (pageSort === 'price-asc') return [...items].sort((a, b) => a.price - b.price);
    if (pageSort === 'price-desc') return [...items].sort((a, b) => b.price - a.price);
    if (pageSort === 'rating') return [...items].sort((a, b) => b.rating - a.rating);
    return [...items].sort((a, b) => b.reviews - a.reviews);
  };
  const [consultForm, setConsultForm] = useState({
    name: '',
    phone: '',
    concern: 'Piles & Gut Care',
    symptoms: '',
  });
  const [consultSubmitted, setConsultSubmitted] = useState<string | null>(null);
  const [consultSubmitting, setConsultSubmitting] = useState(false);
  const [consultError, setConsultError] = useState<string | null>(null);
  const [selectedBasketItems, setSelectedBasketItems] = useState<string[]>(() =>
    catalogList.slice(0, 3).map((p) => p.id)
  );
  const [expandedBlogId, setExpandedBlogId] = useState<string>(BLOG_ARTICLES[0].id);

  const BackBar = ({ breadcrumb }: { breadcrumb: string }) => (
    <div className="border-b border-gray-200 dark:border-emerald-900 bg-[#F7FAF7] dark:bg-[#081A0D] px-4 py-2.5">
      <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-4 text-xs">
        <button
          type="button"
          onClick={() => onNavigate({ type: 'home' })}
          className="inline-flex items-center gap-1.5 font-bold text-[#023F12] dark:text-[#86EFAC] hover:text-[#0AA725]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </button>
        <span className="font-semibold text-gray-500 dark:text-emerald-200/70">
          Home / <strong className="text-[#023F12] dark:text-[#FACC15]">{breadcrumb}</strong>
        </span>
      </div>
    </div>
  );

  // 0. Search Results Dedicated Page
  if (route.type === 'search') {
    const q = route.query.trim().toLowerCase();
    const matchedProducts = q
      ? catalogList.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.ingredients.toLowerCase().includes(q)
        )
      : catalogList;

    const matchedBaskets = q
      ? CUSTOM_BASKETS.filter((b) => b.title.toLowerCase().includes(q))
      : [];

    return (
      <div className="bg-white dark:bg-[#06140A] pb-12">
        <BackBar breadcrumb={`Search: "${route.query}"`} />
        <div className="bg-[#F2FBF0] dark:bg-[#0B2212] border-b border-[#DCE5DD] dark:border-emerald-900 px-4 py-7">
          <div className="mx-auto max-w-[1040px] flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0AA725]">
                Search Results
              </span>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#023F12] dark:text-white">
                {route.query.trim()
                  ? `Results for "${route.query}"`
                  : 'All Herbal Products'}
              </h1>
              <p className="mt-1 text-sm text-gray-700 dark:text-emerald-100/80">
                Showing{' '}
                <strong className="tabular-nums">
                  {matchedProducts.length + matchedBaskets.length}
                </strong>{' '}
                matching item{matchedProducts.length + matchedBaskets.length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'shop', query: route.query })}
              className="rounded-lg bg-[#024414] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#06591b]"
            >
              Open Smart Filters &amp; AI Search →
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-[1040px] px-4 pt-8">
          {matchedProducts.length === 0 && matchedBaskets.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-[#F9FCF8] p-8 text-center">
              <p className="text-base font-bold text-[#023F12]">
                No products matched &ldquo;{route.query}&rdquo;
              </p>
              <p className="mt-1 text-xs text-gray-600">
                Try searching for &ldquo;Cough&rdquo;, &ldquo;Joint&rdquo;, &ldquo;Honey&rdquo;, &ldquo;Digestive&rdquo;, or &ldquo;Immunity&rdquo;.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {['Cough', 'Joint', 'Digestive', 'Honey', 'Immunity'].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => onNavigate({ type: 'search', query: term })}
                    className="rounded-md border border-[#0AA725] bg-white px-3 py-1.5 text-xs font-bold text-[#023F12] hover:bg-[#F2FBF0]"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {matchedProducts.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {matchedProducts.map((prod) => (
                    <ProductGridCard
                      key={prod.id}
                      product={prod}
                      onAddToCart={onAddToCart}
                      onQuickView={onQuickView}
                    />
                  ))}
                </div>
              )}

              {matchedBaskets.length > 0 && (
                <div>
                  <h2 className="mb-3 text-base font-extrabold text-[#023F12]">
                    Matching Herbal Baskets
                  </h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {matchedBaskets.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-col items-center rounded-xl border border-[#E2D9AF] bg-[#FDF5D5] p-4 text-center"
                      >
                        <img
                          src={b.image}
                          alt={b.title}
                          referrerPolicy="no-referrer"
                          className="h-20 w-auto object-contain"
                        />
                        <h3 className="mt-2 text-sm font-bold text-[#142314]">{b.title}</h3>
                        <p className="mt-1 text-base font-extrabold text-[#023F12] tabular-nums">
                          Rs. {b.price.toLocaleString()}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onAddToCart(
                              { id: b.id, title: b.title, price: b.price, image: b.image },
                              true
                            )
                          }
                          className="mt-3 w-full rounded-md bg-[#034312] px-4 py-2 text-xs font-bold text-white hover:bg-[#055b1a]"
                        >
                          Add Basket to Cart
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 1. Category Dedicated Pages
  if (route.type === 'category') {
    const category =
      HEALTH_CATEGORIES.find((c) => c.id === route.categoryId) || HEALTH_CATEGORIES[0];
    const meta = CATEGORY_META[category.id] || CATEGORY_META['cat-plan'];
    const sourceCatalog = products && products.length > 0 ? products : ALL_PRODUCTS;
    const matchingProducts = sourceCatalog.filter((p) =>
      meta.filterKeys.includes(p.category)
    );
    const displayProducts =
      matchingProducts.length > 0 ? matchingProducts : BESTSELLERS;

    return (
      <div className="bg-white pb-12">
        <BackBar breadcrumb={category.label} />
        <div className="bg-[#F2FBF0] border-b border-[#DCE5DD] px-4 py-8">
          <div className="mx-auto flex max-w-[1040px] flex-col items-center gap-6 sm:flex-row">
            <div className="shrink-0">
              <CategoryIcon id={category.id} />
            </div>
            <div className="text-center sm:text-left">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0AA725]">
                Unani Health Category
              </span>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#023F12]">
                {category.label}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-gray-700">{meta.subtitle}</p>
              <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-x-5 gap-y-1.5 text-xs font-semibold text-[#142314]">
                {meta.benefits.map((b) => (
                  <span key={b} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-[#0AA725]" />
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Switch between all 6 categories */}
        <div className="mx-auto max-w-[1040px] px-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {HEALTH_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate({ type: 'category', categoryId: c.id })}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    c.id === category.id
                      ? 'bg-[#023F12] text-white'
                      : 'border border-gray-200 bg-white text-gray-700 hover:border-[#0AA725]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={pageSort}
                onChange={(e) => setPageSort(e.target.value as typeof pageSort)}
                className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#142314]"
              >
                <option value="popular">Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
              </select>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'shop', query: '' })}
                className="rounded-lg border border-[#023F12]/25 px-2.5 py-1.5 text-xs font-bold text-[#023F12] hover:bg-[#EFF9EE] cursor-pointer whitespace-nowrap"
              >
                All Filters →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sortList(displayProducts).map((prod) => (
              <ProductGridCard
                key={prod.id}
                product={prod}
                currency={currency}
                isSaved={savedIds.includes(prod.id)}
                onToggleSave={onToggleSave}
                onAddToCart={onAddToCart}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2. Nav Bar Dedicated Pages
  if (route.type === 'nav') {
    if (route.pageId === 'herbal-remedies') {
      const remedyProducts = catalogList.filter(
        (p) => !p.id.startsWith('bundle-') && !p.id.startsWith('super-')
      );
      const displayRemedies = remedyProducts.length > 0 ? remedyProducts : catalogList;
      return (
        <div className="bg-white pb-12">
          <BackBar breadcrumb="Herbal Remedies [HOT]" />
          <div className="bg-[#0D4834] text-white px-4 py-8">
            <div className="mx-auto max-w-[1040px]">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F87171]">
                [HOT] Bestselling Unani Formulations
              </span>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">
                Herbal Remedies
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-white/85">
                Explore our complete range of classical Unani powders, syrups, capsules, and soothing balms prepared for rapid, natural relief.
              </p>
            </div>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-6 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-600">
              Showing <strong className="text-[#142314] tabular-nums">{displayRemedies.length}</strong> herbal remedies
            </span>
            <div className="flex items-center gap-2">
              <select
                value={pageSort}
                onChange={(e) => setPageSort(e.target.value as typeof pageSort)}
                className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#142314]"
              >
                <option value="popular">Popular</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
              </select>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'shop', query: '' })}
                className="rounded-lg border border-[#023F12]/25 px-2.5 py-1.5 text-xs font-bold text-[#023F12] hover:bg-[#EFF9EE] cursor-pointer"
              >
                All Filters →
              </button>
            </div>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sortList(displayRemedies).map((prod) => (
              <ProductGridCard
                key={prod.id}
                product={prod}
                currency={currency}
                isSaved={savedIds.includes(prod.id)}
                onToggleSave={onToggleSave}
                onAddToCart={onAddToCart}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      );
    }

    if (route.pageId === 'jari-bootiyan') {
      const rawHerbs = catalogList.filter((p) => p.category === 'herbs' || p.category === 'oils');
      const displayHerbs = rawHerbs.length > 0 ? rawHerbs : [...BUY_5_ITEMS, ...BUY_AGAIN_ITEMS];
      return (
        <div className="bg-white pb-12">
          <BackBar breadcrumb="Jari Bootiyan [NEW]" />
          <div className="bg-[#FEF4D2] border-b border-[#E7DAAC] px-4 py-8">
            <div className="mx-auto flex max-w-[1040px] flex-col sm:flex-row items-center gap-6">
              <CategoryIcon id="cat-hair" />
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#0D4834]">
                  [NEW] Pure Unbleached Crude Herbs
                </span>
                <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#142314]">
                  Jari Bootiyan — Pure Raw Herbs
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-gray-700">
                  Sun-dried roots, leaves, barks, and Unani botanicals harvested at peak seasonal potency—clean, pure, and ready for decoctions or custom blends.
                </p>
              </div>
            </div>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-6 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-600">
              Showing <strong className="text-[#142314] tabular-nums">{displayHerbs.length}</strong> pure herbs &amp; oils
            </span>
            <select
              value={pageSort}
              onChange={(e) => setPageSort(e.target.value as typeof pageSort)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#142314]"
            >
              <option value="popular">Popular</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {sortList(displayHerbs).map((prod) => (
              <ProductGridCard
                key={prod.id}
                product={prod}
                currency={currency}
                isSaved={savedIds.includes(prod.id)}
                onToggleSave={onToggleSave}
                onAddToCart={onAddToCart}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      );
    }

    if (route.pageId === 'custom-baskets') {
      const selectable = catalogList.slice(0, 9);
      const toggleItem = (id: string) => {
        if (selectedBasketItems.includes(id)) {
          setSelectedBasketItems(selectedBasketItems.filter((x) => x !== id));
        } else if (selectedBasketItems.length < 3) {
          setSelectedBasketItems([...selectedBasketItems, id]);
        }
      };
      const rawTotal = selectedBasketItems.reduce((sum, id) => {
        const found = catalogList.find((p) => p.id === id);
        return sum + (found ? found.price : 0);
      }, 0);
      const finalPrice = Math.round(rawTotal * 0.8);

      return (
        <div className="bg-[#F9FCF8] pb-12">
          <BackBar breadcrumb="Custom Baskets [BUILD YOURS]" />
          <div className="bg-[#BCEAA8] px-4 py-7">
            <div className="mx-auto max-w-[1040px]">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142314]">
                Custom Baskets — Pick Any 3 &amp; Save 20%
              </h1>
              <p className="mt-1.5 text-sm text-[#142314]/85">
                Select any 3 Unani remedies below or pick one of our ready-made wellness baskets.
              </p>
            </div>
          </div>

          <div className="mx-auto max-w-[1040px] px-4 pt-8 space-y-8">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {CUSTOM_BASKETS.map((b, idx) => (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  className="group flex flex-col items-center rounded-xl border border-[#E2D9AF] bg-[#FDF5D5] p-4 text-center shadow-xs hover:shadow-md transition-shadow"
                >
                  <img
                    src={b.image}
                    alt={b.title}
                    referrerPolicy="no-referrer"
                    className="h-20 w-auto object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                  <h3 className="mt-2 text-sm font-bold text-[#142314]">{b.title}</h3>
                  <p className="mt-1 text-base font-extrabold text-[#023F12] tabular-nums">
                    Rs. {b.price.toLocaleString()}
                  </p>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      onAddToCart({ id: b.id, title: b.title, price: b.price, image: b.image }, true)
                    }
                    className="btn-sheen mt-3 w-full rounded-md bg-[#034312] px-4 py-2 text-xs font-bold text-white hover:bg-[#055b1a] transition-colors"
                  >
                    Add Ready Basket
                  </motion.button>
                </motion.div>
              ))}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#023F12]">
                    Build Your Own 3-Item Basket
                  </h2>
                  <p className="text-xs text-gray-600">
                    Selected {selectedBasketItems.length} of 3 items
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="block text-xs text-gray-500 line-through tabular-nums">
                      Rs. {rawTotal.toLocaleString()}
                    </span>
                    <span className="text-lg font-extrabold text-[#023F12] tabular-nums">
                      Rs. {(selectedBasketItems.length === 3 ? finalPrice : rawTotal).toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={selectedBasketItems.length !== 3}
                    onClick={() => {
                      const names = selectedBasketItems
                        .map((id) => catalogList.find((p) => p.id === id)?.title)
                        .filter(Boolean)
                        .join(' + ');
                      onAddToCart(
                        {
                          id: `custom-page-${Date.now()}`,
                          title: `Custom 3-Item Basket: ${names}`,
                          price: finalPrice,
                          image: CUSTOM_BASKETS[0].image,
                          bundleItemIds: selectedBasketItems,
                        },
                        true
                      );
                    }}
                    className="rounded-md bg-[#0AA725] px-4 py-2 text-xs font-bold text-white hover:bg-[#098d20] disabled:opacity-50"
                  >
                    Add Custom Basket (20% OFF)
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {selectable.map((p) => {
                  const active = selectedBasketItems.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleItem(p.id)}
                      className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-all ${
                        active
                          ? 'border-[#0AA725] bg-[#F2FBF0] ring-1 ring-[#0AA725]'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <img
                        src={p.image}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-gray-900">{p.title}</p>
                        <p className="text-xs font-semibold text-[#023F12] tabular-nums">
                          Rs. {p.price.toLocaleString()}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (route.pageId === 'combo-deals') {
      const liveComboProducts = catalogList.filter(
        (p) =>
          p.id.startsWith('bundle-') ||
          p.id.startsWith('super-') ||
          (p as StoreProduct).isSpecialOffer ||
          (p as StoreProduct).isFlashSale
      );
      const displayCombos =
        liveComboProducts.length > 0
          ? liveComboProducts
          : [...BUNDLE_DEALS, ...SUPER_DEALS, ...BUY_5_ITEMS];
      return (
        <div className="bg-[#FEF4D2]/50 pb-12">
          <BackBar breadcrumb="Combo Deals [SAVE 30%]" />
          <div className="bg-[#023F12] text-white px-4 py-8">
            <div className="mx-auto max-w-[1040px]">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FCE014]">
                [SAVE 30%] Value Combos &amp; Flash Bundles
              </span>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">
                Combo Deals &amp; Super Value Packs
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-white/85">
                Save big with curated multi-jar Unani bundles, Buy 5 packs, and up to 50% OFF daily super deals.
              </p>
            </div>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-6 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-600">
              Showing <strong className="text-[#142314] tabular-nums">{displayCombos.length}</strong> value combos
            </span>
            <select
              value={pageSort}
              onChange={(e) => setPageSort(e.target.value as typeof pageSort)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#142314]"
            >
              <option value="popular">Popular</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
          <div className="mx-auto max-w-[1040px] px-4 pt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sortList(displayCombos).map((prod) => (
              <ProductGridCard
                key={prod.id}
                product={prod}
                currency={currency}
                isSaved={savedIds.includes(prod.id)}
                onToggleSave={onToggleSave}
                onAddToCart={onAddToCart}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      );
    }

    if (route.pageId === 'hakeem-consult') {
      return (
        <div className="bg-[#F8FBF8] pb-12">
          <BackBar breadcrumb="Hakeem Consult [FREE]" />
          <div className="bg-[#0D4834] text-white px-4 py-8">
            <div className="mx-auto max-w-[1040px] flex items-center gap-4">
              <Stethoscope className="h-10 w-10 text-[#86EFAC] shrink-0" />
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#86EFAC]">
                  [FREE] Certified Unani Consultation
                </span>
                <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">
                  Free Hakeem Consult
                </h1>
                <p className="mt-1 text-sm text-white/85">
                  Share your health concern for personalized Mizaj &amp; herbal formulation guidance at zero cost.
                </p>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-[700px] px-4 pt-8">
            {consultSubmitted ? (
              <div className="rounded-xl border border-[#BCEAA8] bg-white p-6 text-center shadow-sm">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#0AA725]" />
                <h2 className="mt-3 text-xl font-extrabold text-[#023F12]">
                  Consultation Request Received
                </h2>
                <p className="mt-2 text-sm text-gray-700">
                  Reference ID: <strong className="tabular-nums">{consultSubmitted}</strong>. Our senior Hakeem team will contact you within 2 hours on WhatsApp/Phone.
                </p>
                <button
                  type="button"
                  onClick={() => setConsultSubmitted(null)}
                  className="mt-5 rounded-md bg-[#023F12] px-5 py-2 text-xs font-bold text-white"
                >
                  Submit Another Query
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setConsultError(null);
                  setConsultSubmitting(true);
                  try {
                    const payload = { ...consultForm };
                    const resp = await fetch('/api/consultations', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(payload),
                    });
                    const data = await resp.json().catch(() => ({}));
                    if (!resp.ok) {
                      setConsultError(data.error || 'Could not submit consultation request.');
                      return;
                    }
                    const refId = data.referenceId || 'HKM-RECEIVED';
                    fetch(FORMSPREE_ENDPOINT, {
                      method: 'POST',
                      headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify({
                        _subject: `Free Hakeem Consultation (${refId})`,
                        referenceId: refId,
                        name: payload.name,
                        phone: payload.phone,
                        concern: payload.concern,
                        message: payload.symptoms,
                      }),
                    }).catch(() => {});
                    setConsultSubmitted(refId);
                    setConsultForm({ name: '', phone: '', concern: 'Piles & Gut Care', symptoms: '' });
                  } catch {
                    setConsultError('Network error while submitting request. Please try again.');
                  } finally {
                    setConsultSubmitting(false);
                  }
                }}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
              >
                <h2 className="text-lg font-extrabold text-[#023F12]">
                  Request Free Hakeem Callback
                </h2>
                {consultError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                    {consultError}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-gray-700">Your Name</label>
                    <input
                      type="text"
                      required
                      value={consultForm.name}
                      onChange={(e) => setConsultForm({ ...consultForm, name: e.target.value })}
                      placeholder="Full Name"
                      className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700">WhatsApp / Phone</label>
                    <input
                      type="tel"
                      required
                      value={consultForm.phone}
                      onChange={(e) => setConsultForm({ ...consultForm, phone: e.target.value })}
                      placeholder="03XX-XXXXXXX"
                      className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700">Health Category</label>
                  <select
                    value={consultForm.concern}
                    onChange={(e) => setConsultForm({ ...consultForm, concern: e.target.value })}
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                  >
                    {HEALTH_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.label}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700">
                    Describe Symptoms or Goal
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={consultForm.symptoms}
                    onChange={(e) => setConsultForm({ ...consultForm, symptoms: e.target.value })}
                    placeholder="Briefly describe your symptoms, duration, and age..."
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={consultSubmitting}
                  className="w-full rounded-md bg-[#0AA725] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#098d20] disabled:opacity-60 cursor-pointer"
                >
                  {consultSubmitting ? 'Submitting Consultation...' : 'Book Free Hakeem Consultation'}
                </button>
              </form>
            )}
          </div>
        </div>
      );
    }

    // Blog page
    return (
      <div className="bg-white pb-12">
        <BackBar breadcrumb="Blog" />
        <div className="bg-[#FEF4D2] border-b border-[#E7DAAC] px-4 py-8">
          <div className="mx-auto max-w-[1040px] flex items-center gap-3">
            <BookOpen className="h-9 w-9 text-[#023F12] shrink-0" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142314]">
                Karar Matab Hikmat Blog
              </h1>
              <p className="mt-1 text-sm text-gray-700">
                Trusted Unani wellness guides, Jari Bootiyan profiles, and seasonal care habits.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-[900px] px-4 pt-8 space-y-4">
          {BLOG_ARTICLES.map((post, idx) => {
            const isOpen = expandedBlogId === post.id;
            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs hover:border-[#0AA725]/60 hover:shadow-md transition-all"
              >
                <div className="text-xs font-semibold text-gray-500">
                  {post.date} · {post.readTime}
                </div>
                <h2 className="mt-1 text-lg font-extrabold text-[#023F12]">{post.title}</h2>
                <p className="mt-1.5 text-sm text-gray-600">{post.summary}</p>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="mt-3 overflow-hidden border-t border-gray-100 pt-3 text-sm leading-relaxed text-gray-800"
                    >
                      {post.content}
                    </motion.p>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => setExpandedBlogId(isOpen ? '' : post.id)}
                  className="mt-3 text-xs font-bold text-[#0AA725] hover:underline"
                >
                  {isOpen ? 'Show Less' : 'Read Full Article'}
                </button>
              </motion.article>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. Footer Info Pages (About Us, Contact, FAQs, Return Policy, Women Care)
  const infoMap: Record<string, { title: string; subtitle: string; points: string[] }> = {
    about: {
      title: 'About Karar Matab',
      subtitle: '100% Pure Unani Herbal Care rooted in classical Hikmat.',
      points: [
        'Every formulation is prepared from pure, sun-dried Jari Bootiyan with zero artificial fillers or synthetic steroids.',
        'Over 500+ happy patients and families served nationwide with Cash on Delivery.',
        '24/7 Hakeem patient support to help you select the right remedies for your Mizaj.',
      ],
    },
    contact: {
      title: 'Contact Us',
      subtitle: 'We are available 24/7 for order tracking and Hakeem support.',
      points: [
        'Helpline & WhatsApp: +92 300 0485271',
        'Email: care@kararmatab.pk',
        'Flagship Matab: 48-B, Gulberg III, Lahore, Pakistan',
      ],
    },
    faqs: {
      title: 'Frequently Asked Questions',
      subtitle: 'Delivery, Cash on Delivery, and herbal usage answers.',
      points: [
        'Free Delivery applies automatically on all orders over Rs. 2,000.',
        'Standard Cash on Delivery arrives within 2 to 4 working days across Pakistan.',
        'All jars and bottles arrive factory-sealed with clear dosage instructions.',
      ],
    },
    returns: {
      title: 'Return & Purity Policy',
      subtitle: 'Shop with full confidence and our 100% purity guarantee.',
      points: [
        'If any package arrives damaged or leaking, contact us within 7 days for a free instant replacement.',
        'Unopened, sealed items can be returned or exchanged within 7 days of delivery.',
      ],
    },
    women: {
      title: 'Women Care',
      subtitle: 'Natural Unani botanical formulations tailored for women’s vitality and balance.',
      points: [
        'Iron-rich herbal tonics, hormonal harmony blends, and restorative daily nutrition.',
        'Prepared with Saffron, Shatavari, Ashwagandha, and pure Sidr honey.',
      ],
    },
  };

  const pageData = infoMap[route.pageId] || infoMap.about;
  const isContactPage = route.pageId === 'contact';

  return (
    <div className="bg-white dark:bg-[#06140A] pb-12">
      <BackBar breadcrumb={pageData.title} />
      <div className="bg-[#023F12] text-white px-4 py-8">
        <div className="mx-auto max-w-[1000px]">
          <div className="flex items-center gap-2 text-[#FCE014] text-xs font-bold uppercase tracking-wider">
            <Sparkles className="h-4 w-4" />
            Karar Matab Care
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">{pageData.title}</h1>
          <p className="mt-2 text-sm text-white/85">{pageData.subtitle}</p>
        </div>
      </div>
      <div className="mx-auto max-w-[1000px] px-4 pt-8">
        <div className={isContactPage ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'space-y-3'}>
          <div className={isContactPage ? 'lg:col-span-5 space-y-3' : 'space-y-3'}>
            {pageData.points.map((pt, idx) => (
              <motion.div
                key={pt}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                whileHover={{ x: 4 }}
                transition={{ duration: 0.3, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                className="flex items-start gap-3 rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] dark:bg-[#0D2112] p-4 hover:border-[#0AA725]/60 transition-colors"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0AA725] mt-0.5" />
                <p className="text-sm text-gray-800 dark:text-emerald-100">{pt}</p>
              </motion.div>
            ))}
            <div className="pt-2">
              <motion.button
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate({ type: 'nav', pageId: 'herbal-remedies' })}
                className="btn-sheen rounded-md bg-[#023F12] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#055719] transition-colors cursor-pointer"
              >
                Browse All Herbal Remedies
              </motion.button>
            </div>
          </div>

          {isContactPage && (
            <div className="lg:col-span-7">
              <FormspreeContactForm />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
