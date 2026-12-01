import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  PackageCheck,
  Check,
  Star,
  ShoppingBag,
  ShieldCheck,
  Truck,
  CheckCircle2,
  Bookmark,
  Plus,
  Minus,
  Zap,
  PlayCircle,
  RotateCcw,
  MessageSquarePlus,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ALL_PRODUCTS, BasketItem, ProductItem } from '../data/catalog';
import { OrderRecord } from './CartDrawer';
import { StoreProduct, StoreSettings, CustomerReview } from '../types/store';
import { formatCurrency } from '../i18n/translations';

interface TrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: OrderRecord[];
  initialTrackingId?: string | null;
}

export const TrackPackageModal: React.FC<TrackModalProps> = ({
  isOpen,
  onClose,
  orders,
  initialTrackingId,
}) => {
  const [query, setQuery] = useState('KM-10428');
  const [searchedId, setSearchedId] = useState('KM-10428');
  const [remoteOrder, setRemoteOrder] = useState<OrderRecord | null>(null);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const localMatched = searchedId
    ? orders.find((o) => o.trackingId.toLowerCase() === searchedId.trim().toLowerCase())
    : undefined;
  const matchedOrder = remoteOrder || localMatched || null;

  const handleTrackSearch = async (targetId: string) => {
    const clean = targetId.trim().replace(/^#/, '').toUpperCase();
    setSearchedId(clean);
    setLookupMsg(null);
    if (!clean) {
      setRemoteOrder(null);
      setLookupMsg('Please enter a Tracking ID (e.g. KM-10428).');
      return;
    }

    setIsSearching(true);
    try {
      const resp = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`, {
        cache: 'no-store',
      });
      if (resp.ok) {
        const data = await resp.json();
        setRemoteOrder(data);
        setLookupMsg(null);
      } else {
        setRemoteOrder(null);
        const hasLocal = orders.some((o) => o.trackingId.toUpperCase() === clean);
        if (!hasLocal) {
          setLookupMsg(`No matching order found for "${clean}".`);
        }
      }
    } catch {
      const hasLocal = orders.some((o) => o.trackingId.toUpperCase() === clean);
      if (!hasLocal) {
        setLookupMsg('Unable to check order status right now. Please try again.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const initialId = initialTrackingId || orders[0]?.trackingId || 'KM-10428';
    setQuery(initialId);
    handleTrackSearch(initialId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTrackingId]);

  const stepDetails = [
    { label: 'Order Confirmed', note: 'Order received & verified by Karar Matab' },
    { label: 'Herbal Lab Packed', note: 'Fresh remedies packed & sealed for dispatch' },
    { label: 'In Transit', note: 'Dispatched via Karar Express COD courier' },
    { label: 'Delivered', note: 'Package delivered to shipping address' },
  ];
  const activeStep = matchedOrder
    ? Math.max(0, Math.min(stepDetails.length - 1, Number(matchedOrder.statusStep ?? 0)))
    : -1;
  const orderItems = Array.isArray(matchedOrder?.items) ? matchedOrder.items : [];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#0D2112] shadow-2xl overflow-hidden border border-transparent dark:border-emerald-900"
          >
            <div className="flex items-center justify-between bg-[#023F12] px-5 py-3.5 text-white shrink-0">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-[#FCE014]" />
                <h3 className="text-base font-bold">Track My Package</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  handleTrackSearch(query);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuery(val);
                    if (!val.trim()) {
                      setRemoteOrder(null);
                      setSearchedId('');
                      setLookupMsg(null);
                    }
                  }}
                  placeholder="Enter Tracking ID (e.g. KM-10428)"
                  className="flex-1 rounded-md border border-gray-300 dark:border-emerald-800 dark:bg-[#06140A] dark:text-white px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="rounded-md bg-[#0AA725] px-4 py-2 text-sm font-bold text-white hover:bg-[#098d20] disabled:opacity-60 cursor-pointer"
                >
                  {isSearching ? 'Tracking...' : 'Track'}
                </button>
              </form>

              {orders.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs text-gray-500 dark:text-emerald-200/70">
                  <span>Recent:</span>
                  {orders.map((o) => (
                    <button
                      key={o.trackingId}
                      type="button"
                      onClick={() => {
                        setQuery(o.trackingId);
                        handleTrackSearch(o.trackingId);
                      }}
                      className="font-semibold text-[#023F12] dark:text-[#86EFAC] underline"
                    >
                      {o.trackingId}
                    </button>
                  ))}
                </div>
              )}

              {lookupMsg && (
                <p className="mt-2 text-xs font-semibold text-amber-600">{lookupMsg}</p>
              )}

              <div className="mt-5 rounded-lg border border-gray-200 dark:border-emerald-900 bg-[#F9FBF9] dark:bg-[#06140A] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-500 dark:text-emerald-200/70">Tracking Number</span>
                  <span className="font-bold text-[#023F12] dark:text-[#FACC15] tabular-nums">
                    {matchedOrder ? matchedOrder.trackingId : searchedId || '—'}
                  </span>
                </div>
                {matchedOrder && (
                  <>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-gray-500 dark:text-emerald-200/70">Customer</span>
                      <span className="font-semibold text-gray-800 dark:text-white">{matchedOrder.customerName}</span>
                    </div>
                    {matchedOrder.createdAt && (
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-gray-500 dark:text-emerald-200/70">Order Date</span>
                        <span className="font-semibold text-gray-800 dark:text-emerald-100">{matchedOrder.createdAt}</span>
                      </div>
                    )}
                    {matchedOrder.address && (
                      <div className="mt-1.5 flex items-start justify-between gap-4 text-xs">
                        <span className="font-semibold text-gray-500 dark:text-emerald-200/70 shrink-0">Delivery To</span>
                        <span className="font-semibold text-gray-800 dark:text-emerald-100 text-right">{matchedOrder.address}</span>
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-gray-500 dark:text-emerald-200/70">Status</span>
                      <span className="font-bold text-[#0AA725]">{stepDetails[activeStep]?.label}</span>
                    </div>
                  </>
                )}
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-500 dark:text-emerald-200/70">Courier</span>
                  <span className="font-semibold text-gray-800 dark:text-emerald-100">Karar Express COD</span>
                </div>

                {/* Full Tracking Timeline History */}
                <div className="mt-4 border-t border-gray-200 dark:border-emerald-900 pt-3 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-emerald-200/70">
                    Order History & Timeline
                  </p>
                  {stepDetails.map((step, idx) => {
                    const done = activeStep >= 0 && idx <= activeStep;
                    const isCurrent = activeStep >= 0 && idx === activeStep;
                    return (
                      <div key={step.label} className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            done
                              ? 'bg-[#0AA725] text-white'
                              : 'border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-gray-400'
                          }`}
                        >
                          {done ? <Check className="h-3 w-3" /> : idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs ${
                                done ? 'font-bold text-[#023F12] dark:text-[#86EFAC]' : 'text-gray-400'
                              }`}
                            >
                              {step.label}
                            </span>
                            <span
                              className={`text-[10px] font-semibold ${
                                isCurrent
                                  ? 'text-[#0AA725]'
                                  : done
                                  ? 'text-gray-500 dark:text-emerald-200/70'
                                  : 'text-gray-400'
                              }`}
                            >
                              {isCurrent ? 'Current' : done ? 'Completed' : 'Pending'}
                            </span>
                          </div>
                          {done && (
                            <p className="text-[11px] text-gray-500 dark:text-emerald-200/70">
                              {step.note}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Ordered Items History */}
                {matchedOrder && orderItems.length > 0 && (
                  <div className="mt-4 border-t border-gray-200 dark:border-emerald-900 pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-emerald-200/70 mb-2">
                      Ordered Items ({orderItems.length})
                    </p>
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {orderItems.map((item, idx) => (
                        <div
                          key={`${item.id || item.title}-${idx}`}
                          className="flex items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {item.image && (
                              <img
                                src={item.image}
                                alt={item.title}
                                className="h-8 w-8 rounded object-cover border border-gray-200 dark:border-emerald-800 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-gray-800 dark:text-white truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-gray-500 dark:text-emerald-200/70">
                                Qty: {item.quantity || 1}
                                {item.packSize ? ` · ${item.packSize}` : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-bold text-[#023F12] dark:text-[#FACC15] tabular-nums shrink-0">
                            Rs. {(Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-gray-200 dark:border-emerald-900 pt-2 text-xs">
                      <span className="font-bold text-gray-700 dark:text-emerald-100">Order Total</span>
                      <span className="text-sm font-extrabold text-[#023F12] dark:text-[#FACC15] tabular-nums">
                        Rs. {Number(matchedOrder.total || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface BasketBuilderModalProps {
  basket: BasketItem | null;
  onClose: () => void;
  onAddBasket: (basketTitle: string, price: number, image: string) => void;
}

export const BasketBuilderModal: React.FC<BasketBuilderModalProps> = ({
  basket,
  onClose,
  onAddBasket,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    basket?.defaultItems || ['best-1', 'best-2', 'best-6']
  );

  React.useEffect(() => {
    if (basket) {
      setSelectedIds(basket.defaultItems);
    }
  }, [basket]);

  const selectableProducts = ALL_PRODUCTS.slice(0, 9);

  const toggleProduct = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < 3) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const rawTotal = selectedIds.reduce((sum, id) => {
    const p = ALL_PRODUCTS.find((item) => item.id === id);
    return sum + (p ? p.price : 0);
  }, 0);
  const discountedTotal = Math.round(rawTotal * 0.8);

  return (
    <AnimatePresence>
      {basket && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-2xl rounded-xl bg-white shadow-2xl overflow-hidden"
          >
        <div className="flex items-center justify-between bg-[#023F12] px-5 py-3.5 text-white">
          <div>
            <h3 className="text-base font-bold">{basket.title}</h3>
            <p className="text-xs text-[#BCEAA8]">Pick any 3 remedies to save 20%</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-white/10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {selectableProducts.map((prod) => {
              const isSelected = selectedIds.includes(prod.id);
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => toggleProduct(prod.id)}
                  className={`flex flex-col items-center rounded-lg border p-2.5 text-center transition-all ${
                    isSelected
                      ? 'border-[#0AA725] bg-[#F2FBF0] ring-1 ring-[#0AA725]'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <img
                    src={prod.image}
                    alt={prod.title}
                    referrerPolicy="no-referrer"
                    className="h-14 w-full object-contain"
                  />
                  <span className="mt-1.5 line-clamp-2 text-xs font-semibold text-gray-800">
                    {prod.title}
                  </span>
                  <span className="mt-1 text-xs font-bold text-[#023F12] tabular-nums">
                    Rs. {prod.price.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-[#FEF4D2] px-5 py-3.5">
          <div className="text-xs">
            <span className="font-semibold text-gray-700">
              Selected: {selectedIds.length}/3 items
            </span>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-base font-extrabold text-[#023F12] tabular-nums">
                Rs. {(selectedIds.length === 3 ? discountedTotal : rawTotal).toLocaleString()}
              </span>
              {selectedIds.length === 3 && (
                <span className="text-xs text-gray-500 line-through tabular-nums">
                  Rs. {rawTotal.toLocaleString()}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={selectedIds.length !== 3}
            onClick={() => {
              const chosenNames = selectedIds
                .map((id) => ALL_PRODUCTS.find((p) => p.id === id)?.title)
                .filter(Boolean)
                .join(' + ');
              onAddBasket(`${basket.title}: ${chosenNames}`, discountedTotal, basket.image);
              onClose();
            }}
            className="rounded-md bg-[#034312] px-5 py-2 text-sm font-bold text-white hover:bg-[#055b1a] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add 3-Item Basket (20% Off)
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

type AnyProduct = ProductItem | StoreProduct;

function asStoreFields(p: AnyProduct): Partial<StoreProduct> {
  return p as Partial<StoreProduct>;
}

interface ProductQuickViewProps {
  product: AnyProduct | null;
  allProducts?: StoreProduct[];
  recentlyViewedProducts?: AnyProduct[];
  reviews?: CustomerReview[];
  settings?: StoreSettings;
  savedIds: string[];
  onClose: () => void;
  onSelectProduct: (product: AnyProduct) => void;
  onToggleSave: (product: AnyProduct) => void;
  onAddToCart: (
    item: {
      id: string;
      title: string;
      price: number;
      image: string;
      packSize?: string;
      variant?: string;
    },
    openCart?: boolean,
    quantity?: number
  ) => void;
  onBuyNow?: () => void;
  onReviewAdded?: (review: CustomerReview) => void;
}

const CATEGORY_TAG_MAP: Record<string, string> = {
  herbs: 'PILES & GUT CARE · DIGESTIVE PACKS',
  joint: 'JOINT & PAIN RELIEF · UNANI FORMULAS',
  vitality: "MEN'S VITALITY · HERBAL TONICS",
  immunity: 'IMMUNITY & STAMINA · DAILY WELLNESS',
  oils: 'HERBAL OILS · COLD-PRESSED CARE',
};

export const ProductQuickViewModal: React.FC<ProductQuickViewProps> = ({
  product,
  allProducts,
  recentlyViewedProducts = [],
  reviews = [],
  settings,
  savedIds,
  onClose,
  onSelectProduct,
  onToggleSave,
  onAddToCart,
  onBuyNow,
  onReviewAdded,
}) => {
  const currency = settings?.currency || 'PKR';
  const freeThreshold = settings?.freeShippingThreshold ?? 2000;

  const extra = product ? asStoreFields(product) : {};
  const availableSizes =
    extra.sizes && extra.sizes.length > 0
      ? extra.sizes
      : ['Regular Family Bundle', 'Large Value Bundle'];
  const availableColors =
    extra.colors && extra.colors.length > 0
      ? extra.colors
      : ['Natural Botanical', 'Classical Glass Jar'];

  const [activeThumbIdx, setActiveThumbIdx] = useState(0);
  const [packSize, setPackSize] = useState<string>(availableSizes[0]);
  const [variant, setVariant] = useState<string>(availableColors[0]);
  const [qty, setQty] = useState(1);
  const [detailTab, setDetailTab] = useState<'overview' | 'specs' | 'delivery' | 'reviews'>('overview');
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revStatus, setRevStatus] = useState<string | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (product) {
      const f = asStoreFields(product);
      setActiveThumbIdx(0);
      setPackSize(f.sizes && f.sizes.length > 0 ? f.sizes[0] : 'Regular Family Bundle');
      setVariant(f.colors && f.colors.length > 0 ? f.colors[0] : 'Natural Botanical');
      setQty(1);
      setDetailTab('overview');
      setRevStatus(null);
      modalCardRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [product]);

  if (!product) {
    return <AnimatePresence>{null}</AnimatePresence>;
  }

  const catalogPool: AnyProduct[] =
    allProducts && allProducts.length > 0 ? allProducts : ALL_PRODUCTS;

  const sameCategory = catalogPool.filter(
    (p) => p.id !== product.id && p.category === product.category
  );
  const otherProducts = catalogPool.filter(
    (p) => p.id !== product.id && p.category !== product.category
  );
  const relatedProducts = [...sameCategory, ...otherProducts].slice(0, 4);

  const gallery =
    extra.gallery && extra.gallery.length > 0
      ? extra.gallery
      : [
          product.image,
          product.image === '/assets/extracted/super_1.png'
            ? '/assets/extracted/best_1.png'
            : '/assets/extracted/super_1.png',
          product.image === '/assets/extracted/best_2.png'
            ? '/assets/extracted/super_2.png'
            : '/assets/extracted/best_2.png',
        ];

  const isLargePack =
    packSize.toLowerCase().includes('large') || packSize.toLowerCase().includes('family');
  const unitPrice =
    isLargePack && packSize !== availableSizes[0]
      ? Math.round(product.price * 1.45)
      : product.price;
  const baseOriginal = product.originalPrice || Math.round(product.price * 1.35);
  const unitOriginal =
    isLargePack && packSize !== availableSizes[0]
      ? Math.round(baseOriginal * 1.45)
      : baseOriginal;
  const discountPct = Math.max(
    10,
    Math.round(((unitOriginal - unitPrice) / Math.max(1, unitOriginal)) * 100)
  );
  const isSaved = savedIds.includes(product.id);
  const categoryLine =
    CATEGORY_TAG_MAP[product.category] || '100% PURE UNANI · CLASSICAL FORMULATION';

  const stockCount = typeof extra.stock === 'number' ? extra.stock : 22;
  const lowThresh = typeof extra.lowStockThreshold === 'number' ? extra.lowStockThreshold : 8;
  const outOfStock = stockCount <= 0;
  const lowStock = stockCount > 0 && stockCount <= lowThresh;

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const specifications =
    extra.specifications && extra.specifications.length > 0
      ? extra.specifications
      : [
          `Key Ingredients: ${product.ingredients}`,
          'Formulation Type: 100% Pure Unani Herbal Care',
          'Quality Assurance: Batch-tested & Factory Sealed',
          'Zero synthetic steroids, artificial colors, or harsh preservatives',
        ];

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revName.trim() || !revComment.trim()) return;
    setRevSubmitting(true);
    setRevStatus(null);
    try {
      const resp = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          userName: revName.trim(),
          rating: revRating,
          comment: revComment.trim(),
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        onReviewAdded?.({ ...data, productTitle: product.title });
        setRevName('');
        setRevComment('');
        setRevRating(5);
        setRevStatus('Thank you! Your verified review has been published.');
      } else {
        setRevStatus(data.error || 'Could not publish review.');
      }
    } catch {
      setRevStatus('Network error while submitting review.');
    } finally {
      setRevSubmitting(false);
    }
  };

  const recentStrip = recentlyViewedProducts.filter((r) => r.id !== product.id).slice(0, 4);

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
        >
          <motion.div
            ref={modalCardRef}
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative my-auto max-h-[92vh] w-full max-w-[940px] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D2112] p-5 sm:p-7 shadow-2xl border border-transparent dark:border-emerald-900"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3.5 top-3.5 rounded-full p-1.5 text-gray-500 dark:text-emerald-200 hover:bg-gray-100 dark:hover:bg-emerald-900 hover:text-gray-800 transition-colors"
              aria-label="Close product details"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Left Column: Main Product Image + Thumbnails + Purity Badges */}
              <div className="md:col-span-5 flex flex-col">
                <div className="relative flex min-h-[250px] sm:min-h-[300px] items-center justify-center rounded-2xl border border-gray-200 dark:border-emerald-900 bg-white p-6 overflow-hidden">
                  <span className="absolute right-3 top-3 rounded-full bg-[#024414] px-3 py-1 text-[11px] font-extrabold text-[#FACC15] tabular-nums shadow-xs">
                    -{discountPct}% OFF
                  </span>
                  {extra.videoUrl && (
                    <a
                      href={extra.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#142314]/85 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#024414]"
                    >
                      <PlayCircle className="h-3.5 w-3.5 text-[#FACC15]" />
                      Preparation Video
                    </a>
                  )}
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={gallery[activeThumbIdx]}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.2 }}
                      src={gallery[activeThumbIdx]}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[210px] sm:max-h-[240px] w-full object-contain"
                    />
                  </AnimatePresence>
                </div>

                {/* Gallery Thumbnails */}
                <div className="mt-3 flex items-center gap-2.5 overflow-x-auto">
                  {gallery.map((thumb, idx) => (
                    <button
                      key={`${thumb}-${idx}`}
                      type="button"
                      onClick={() => setActiveThumbIdx(idx)}
                      className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 bg-white p-1.5 transition-all ${
                        activeThumbIdx === idx
                          ? 'border-[#024414] ring-1 ring-[#024414]/25'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <img
                        src={thumb}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                  ))}
                </div>

                {/* Bottom Trust Badges */}
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-2 rounded-xl border border-[#E5DEC0] bg-[#FCF7E8] px-3 py-2 text-[11px] font-bold text-[#142314]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#024414]" />
                    <span>100% Pure Unani Herbs</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-[#C6E4C3] bg-[#EFF9EE] px-3 py-2 text-[11px] font-bold text-[#142314]">
                    <Truck className="h-4 w-4 shrink-0 text-[#024414]" />
                    <span>Free Delivery &gt; {formatCurrency(freeThreshold, currency)}</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Full Product Information & Purchase Controls */}
              <div className="md:col-span-7 flex flex-col justify-between">
                <div>
                  {/* Category Tag & SKU */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#024414] dark:text-[#86EFAC]">
                      {categoryLine}
                    </span>
                    <span className="font-mono text-[11px] text-gray-500 dark:text-emerald-200/70">
                      SKU: {extra.sku || `KM-${product.id.toUpperCase()}`}
                    </span>
                  </div>

                  {/* Product Title */}
                  <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#142314] dark:text-white leading-tight">
                    {product.title}
                  </h2>

                  {/* Brand */}
                  <p className="mt-1 text-xs text-gray-500 dark:text-emerald-200/75">
                    Brand:{' '}
                    <strong className="text-[#142314] dark:text-white">
                      {extra.brand || 'Karar Matab Classical'}
                    </strong>
                    {extra.barcode && (
                      <span className="ml-3 font-mono text-[10px]">
                        · Barcode: {extra.barcode}
                      </span>
                    )}
                  </p>

                  {/* Rating & Stock */}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <div className="flex text-[#F5B400]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="font-bold text-[#142314] dark:text-white tabular-nums">
                      {product.rating}
                    </span>
                    <span className="text-gray-500 dark:text-emerald-200/70 tabular-nums">
                      ({product.reviews} reviews)
                    </span>
                    <span className="text-gray-300">·</span>
                    <span
                      className={`font-bold ${
                        outOfStock
                          ? 'text-red-600'
                          : lowStock
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#026E1A] dark:text-[#86EFAC]'
                      }`}
                    >
                      {outOfStock
                        ? 'Out of Stock'
                        : lowStock
                        ? `Low Stock (${stockCount} Left)`
                        : `In Stock (${stockCount} Ready to Dispatch)`}
                    </span>
                  </div>

                  {/* Price Row */}
                  <div className="mt-3 flex flex-wrap items-baseline gap-2.5 border-y border-gray-200 dark:border-emerald-900 py-3">
                    <span className="text-2xl sm:text-[28px] font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                      {formatCurrency(unitPrice, currency)}
                    </span>
                    <span className="text-sm text-gray-400 line-through tabular-nums">
                      {formatCurrency(unitOriginal, currency)}
                    </span>
                    <span className="text-xs font-extrabold text-red-600 dark:text-red-400 tabular-nums">
                      Save {discountPct}%
                    </span>
                  </div>

                  {/* Detail Tabs */}
                  <div className="mt-3 flex flex-wrap gap-1.5 border-b border-gray-100 dark:border-emerald-900 pb-2">
                    {[
                      { id: 'overview', label: 'Overview' },
                      { id: 'specs', label: 'Specs & Herbs' },
                      { id: 'delivery', label: 'Delivery & Returns' },
                      { id: 'reviews', label: `Reviews (${productReviews.length})` },
                    ].map((tb) => (
                      <button
                        key={tb.id}
                        type="button"
                        onClick={() => setDetailTab(tb.id as typeof detailTab)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          detailTab === tb.id
                            ? 'bg-[#024414] text-white'
                            : 'bg-gray-100 dark:bg-[#06140A] text-gray-600 dark:text-emerald-200 hover:bg-gray-200'
                        }`}
                      >
                        {tb.label}
                      </button>
                    ))}
                  </div>

                  {detailTab === 'overview' && (
                    <>
                      <p className="mt-3 text-xs sm:text-[13px] leading-relaxed text-gray-600 dark:text-emerald-100/80">
                        {product.description}
                      </p>

                      {/* Pack Size */}
                      <div className="mt-4">
                        <p className="text-xs text-gray-600 dark:text-emerald-200/80">
                          Pack / Size:{' '}
                          <strong className="text-[#142314] dark:text-white">{packSize}</strong>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {availableSizes.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setPackSize(opt)}
                              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                                packSize === opt
                                  ? 'bg-[#024414] text-white shadow-xs'
                                  : 'border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] text-[#142314] dark:text-emerald-100 hover:border-[#024414]'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Variant / Jar Style */}
                      <div className="mt-3.5">
                        <p className="text-xs text-gray-600 dark:text-emerald-200/80">
                          Variant / Jar Style:{' '}
                          <strong className="text-[#142314] dark:text-white">{variant}</strong>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {availableColors.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setVariant(opt)}
                              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                                variant === opt
                                  ? 'border border-[#024414] bg-[#EFF9EE] text-[#024414]'
                                  : 'border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] text-gray-700 dark:text-emerald-100 hover:border-[#024414]'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Key Herbal Benefits */}
                      <div className="mt-4">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-emerald-200/70">
                          KEY HERBAL BENEFITS
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs text-gray-700 dark:text-emerald-100">
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0AA725]" />
                            <span>Prepared with {product.ingredients}</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0AA725]" />
                            <span>100% pure Unani botanicals with zero synthetic fillers</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0AA725]" />
                            <span>Authentic Karar Matab recipe · Sealed for freshness</span>
                          </li>
                        </ul>
                      </div>
                    </>
                  )}

                  {detailTab === 'specs' && (
                    <div className="mt-3 space-y-2 rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] dark:bg-[#06140A] p-3.5 text-xs">
                      <p className="font-extrabold text-[#024414] dark:text-[#86EFAC]">
                        Product Specifications &amp; Botanical Profile
                      </p>
                      <ul className="space-y-1.5 text-gray-700 dark:text-emerald-100">
                        {specifications.map((spec, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#0AA725] mt-0.5" />
                            <span>{spec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detailTab === 'delivery' && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] dark:bg-[#06140A] p-3.5 text-xs text-gray-700 dark:text-emerald-100">
                      <div className="flex items-start gap-2">
                        <Truck className="h-4 w-4 shrink-0 text-[#0AA725] mt-0.5" />
                        <p>
                          <strong>Fast Nationwide Delivery:</strong> Standard dispatch takes 2–4 working days across Pakistan. Free delivery automatically applies above{' '}
                          {formatCurrency(freeThreshold, currency)}.
                        </p>
                      </div>
                      <div className="flex items-start gap-2">
                        <RotateCcw className="h-4 w-4 shrink-0 text-[#0AA725] mt-0.5" />
                        <p>
                          <strong>7-Day Purity &amp; Return Guarantee:</strong> Unopened sealed jars or damaged parcels qualify for a 7-day free exchange or replacement.
                        </p>
                      </div>
                    </div>
                  )}

                  {detailTab === 'reviews' && (
                    <div className="mt-3 space-y-3">
                      <div className="max-h-36 overflow-y-auto space-y-2">
                        {productReviews.length === 0 ? (
                          <p className="text-xs text-gray-500">
                            No customer reviews yet for this product. Be the first to review below!
                          </p>
                        ) : (
                          productReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-lg border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] dark:bg-[#06140A] p-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[#142314] dark:text-white">
                                  {rev.userName}
                                </span>
                                <span className="text-[10px] text-gray-500">{rev.createdAt}</span>
                              </div>
                              <div className="mt-0.5 flex text-[#F5B400]">
                                {Array.from({ length: rev.rating }).map((_, i) => (
                                  <Star key={i} className="h-3 w-3 fill-current" />
                                ))}
                              </div>
                              <p className="mt-1 text-gray-700 dark:text-emerald-100/85">
                                {rev.comment}
                              </p>
                            </div>
                          ))
                        )}
                      </div>

                      <form
                        onSubmit={handleReviewSubmit}
                        className="rounded-xl border border-gray-200 dark:border-emerald-900 bg-gray-50 dark:bg-[#06140A] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-[#024414] dark:text-[#86EFAC]">
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>Write a Customer Review</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={revName}
                            onChange={(e) => setRevName(e.target.value)}
                            placeholder="Your name"
                            className="rounded border border-gray-300 dark:border-emerald-800 dark:bg-[#0D2112] dark:text-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={revRating}
                            onChange={(e) => setRevRating(Number(e.target.value))}
                            className="rounded border border-gray-300 dark:border-emerald-800 dark:bg-[#0D2112] dark:text-white px-2.5 py-1.5 text-xs"
                          >
                            <option value={5}>5 Stars — Excellent</option>
                            <option value={4}>4 Stars — Very Good</option>
                            <option value={3}>3 Stars — Good</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          required
                          value={revComment}
                          onChange={(e) => setRevComment(e.target.value)}
                          placeholder="Share your experience with this Unani remedy..."
                          className="w-full rounded border border-gray-300 dark:border-emerald-800 dark:bg-[#0D2112] dark:text-white px-2.5 py-1.5 text-xs"
                        />
                        {revStatus && (
                          <p className="text-[11px] font-semibold text-[#0AA725]">{revStatus}</p>
                        )}
                        <button
                          type="submit"
                          disabled={revSubmitting}
                          className="rounded-md bg-[#024414] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#055a1c] disabled:opacity-60"
                        >
                          {revSubmitting ? 'Submitting...' : 'Post Review'}
                        </button>
                      </form>
                    </div>
                  )}
                </div>

                {/* Bottom Stepper + Add to Bag + Buy Now + Bookmark */}
                <div className="mt-5 flex flex-wrap items-center gap-2.5 pt-2">
                  <div className="flex h-11 items-center rounded-xl border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-1">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-700 dark:text-emerald-100 hover:bg-gray-100 dark:hover:bg-emerald-900"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-extrabold text-[#142314] dark:text-white tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => q + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-700 dark:text-emerald-100 hover:bg-gray-100 dark:hover:bg-emerald-900"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <motion.button
                    type="button"
                    disabled={outOfStock}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      onAddToCart(
                        {
                          id: `${product.id}-${packSize}-${variant}`,
                          title: product.title,
                          price: unitPrice,
                          image: product.image,
                          packSize,
                          variant,
                        },
                        true,
                        qty
                      );
                      onClose();
                    }}
                    className="btn-sheen flex h-11 flex-1 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[#024414] px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:bg-[#055a1c] transition-colors disabled:opacity-50"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span className="tabular-nums">
                      Add to Bag — {formatCurrency(unitPrice * qty, currency)}
                    </span>
                  </motion.button>

                  {onBuyNow && (
                    <motion.button
                      type="button"
                      disabled={outOfStock}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        onAddToCart(
                          {
                            id: `${product.id}-${packSize}-${variant}`,
                            title: product.title,
                            price: unitPrice,
                            image: product.image,
                            packSize,
                            variant,
                          },
                          false,
                          qty
                        );
                        onClose();
                        onBuyNow();
                      }}
                      className="btn-sheen flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FCE014] px-4 text-xs sm:text-sm font-extrabold text-[#142314] shadow-sm hover:bg-[#f0d30e] transition-colors disabled:opacity-50"
                    >
                      <Zap className="h-4 w-4" />
                      Buy Now
                    </motion.button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleSave(product)}
                    aria-label={isSaved ? 'Remove from saved' : 'Save item'}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      isSaved
                        ? 'border-[#024414] bg-[#EFF9EE] text-[#024414]'
                        : 'border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] text-gray-700 dark:text-emerald-100 hover:border-[#024414]'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
            </div>

            {/* Related Herbal Product Images Strip Below the Form */}
            <div className="mt-6 border-t border-gray-200 dark:border-emerald-900 pt-5">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <h3 className="text-sm font-extrabold text-[#142314] dark:text-white">
                  More Pure Herbal Remedies
                </h3>
                <span className="text-[11px] font-semibold text-gray-500 dark:text-emerald-200/70">
                  Click any image to view details
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {relatedProducts.map((rel) => (
                  <div
                    key={rel.id}
                    className="group flex flex-col justify-between rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#FAFAFA] dark:bg-[#06140A] p-2.5 hover:border-[#024414] hover:bg-white dark:hover:bg-[#0B2212] hover:shadow-md transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(rel)}
                      className="text-left"
                    >
                      <div className="flex h-24 w-full items-center justify-center rounded-lg bg-white p-2 overflow-hidden border border-gray-100">
                        <img
                          src={rel.image}
                          alt={rel.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-2 line-clamp-1 text-xs font-extrabold text-[#142314] dark:text-white group-hover:text-[#024414] dark:group-hover:text-[#FACC15]">
                        {rel.title}
                      </p>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(rel.price, currency)}
                        </span>
                        {rel.originalPrice && (
                          <span className="text-[10px] text-gray-400 line-through tabular-nums">
                            {formatCurrency(rel.originalPrice, currency)}
                          </span>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddToCart(
                          {
                            id: `${rel.id}-Regular Family Bundle-Natural Botanical`,
                            title: rel.title,
                            price: rel.price,
                            image: rel.image,
                            packSize: 'Regular Family Bundle',
                            variant: 'Natural Botanical',
                          },
                          false,
                          1
                        )
                      }
                      className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-[#EFF9EE] py-1.5 text-[11px] font-bold text-[#024414] hover:bg-[#024414] hover:text-white transition-colors"
                    >
                      <Plus className="h-3 w-3" />
                      Add to Bag
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {recentStrip.length > 0 && (
              <div className="mt-5 border-t border-gray-200 dark:border-emerald-900 pt-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 dark:text-emerald-200/75 mb-2.5">
                  Recently Viewed Remedies
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {recentStrip.map((rv) => (
                    <button
                      key={`rv-${rv.id}`}
                      type="button"
                      onClick={() => onSelectProduct(rv)}
                      className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#06140A] p-2 text-left hover:border-[#0AA725]"
                    >
                      <img
                        src={rv.image}
                        alt={rv.title}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 object-contain rounded bg-white"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold text-[#142314] dark:text-white">
                          {rv.title}
                        </p>
                        <p className="text-[10px] font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(rv.price, currency)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface InfoModalProps {
  topic: { title: string; body: string } | null;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ topic, onClose }) => {
  if (!topic) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between bg-[#023F12] px-5 py-3.5 text-white">
          <h3 className="text-base font-bold">{topic.title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-white/10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 text-sm leading-relaxed text-gray-700">
          <p>{topic.body}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 w-full rounded-md bg-[#023F12] px-4 py-2 text-xs font-bold text-white hover:bg-[#055719]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
