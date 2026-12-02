import React, { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Truck,
  CheckCircle2,
  ShoppingBag,
  Bookmark,
  Tag,
  MessageCircle,
  PackageCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ProductItem } from '../data/catalog';
import { CouponRecord, StoreProduct, StoreSettings } from '../types/store';
import { formatCurrency } from '../i18n/translations';

export interface CartEntry {
  id: string;
  title: string;
  price: number;
  image: string;
  quantity: number;
  packSize?: string;
  variant?: string;
}

export interface OrderRecord {
  trackingId: string;
  customerName: string;
  email?: string;
  phone: string;
  address: string;
  total: number;
  items: CartEntry[];
  createdAt: string;
  statusStep: number;
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartEntry[];
  savedItems: (ProductItem | StoreProduct)[];
  orders: OrderRecord[];
  appliedPromo: string | null;
  settings?: StoreSettings;
  coupons?: CouponRecord[];
  sessionToken?: string;
  onApplyPromo: (code: string | null) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onOrderCreated: (order: OrderRecord) => void;
  onToggleSave: (product: ProductItem | StoreProduct) => void;
  onSaveCartItem: (item: CartEntry) => void;
  onMoveSavedToBag: (product: ProductItem | StoreProduct) => void;
  onOpenTrackOrder: () => void;
  onProceedToCheckout: () => void;
}

const DEFAULT_COUPONS: CouponRecord[] = [
  { code: 'HIKMAT10', type: 'percent', value: 10, active: true },
  { code: 'KARAR200', type: 'flat', value: 200, active: true },
  { code: 'FREESHIP', type: 'freeship', value: 200, active: true },
];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  savedItems,
  orders,
  appliedPromo,
  settings,
  coupons,
  sessionToken,
  onApplyPromo,
  onUpdateQty,
  onRemove,
  onClear,
  onOrderCreated,
  onToggleSave,
  onSaveCartItem,
  onMoveSavedToBag,
  onOpenTrackOrder,
  onProceedToCheckout,
}) => {
  const [activeTab, setActiveTab] = useState<'bag' | 'saved' | 'orders'>('bag');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [whatsappConfirmed, setWhatsappConfirmed] = useState(false);

  const currency = settings?.currency || 'PKR';
  const freeDeliveryThreshold = settings?.freeShippingThreshold ?? 2000;
  const standardFee = settings?.standardShippingFee ?? 200;
  const taxRate = settings?.taxRate ?? 0;

  const activeCoupons = coupons && coupons.length > 0 ? coupons : DEFAULT_COUPONS;
  const promoRule = appliedPromo
    ? activeCoupons.find((c) => c.code.toUpperCase() === appliedPromo.toUpperCase()) || null
    : null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const promoDiscount =
    promoRule?.type === 'percent'
      ? Math.round((subtotal * promoRule.value) / 100)
      : promoRule?.type === 'flat'
      ? Math.min(subtotal, promoRule.value)
      : 0;
  const deliveryFee =
    subtotal === 0 || subtotal >= freeDeliveryThreshold || promoRule?.type === 'freeship'
      ? 0
      : standardFee;
  const taxableBase = Math.max(0, subtotal - promoDiscount);
  const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100) : 0;
  const total = Math.max(0, taxableBase + taxAmount + deliveryFee);
  const remainingForFree = Math.max(0, freeDeliveryThreshold - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / Math.max(1, freeDeliveryThreshold)) * 100));

  const bagCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const applyPromoCode = async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code) return;
    const localMatch = activeCoupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (localMatch) {
      onApplyPromo(code);
      setPromoInput(code);
      setPromoError(null);
      return;
    }
    try {
      const resp = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (resp.ok) {
        onApplyPromo(code);
        setPromoInput(code);
        setPromoError(null);
      } else {
        setPromoError('Invalid code. Try HIKMAT10, KARAR200, or FREESHIP.');
      }
    } catch {
      setPromoError('Invalid code. Try HIKMAT10, KARAR200, or FREESHIP.');
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !address.trim()) return;

    let createdOrder: OrderRecord | null = null;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName: name.trim(),
          phone: phone.trim(),
          shippingAddress: address.trim(),
          billingAddress: address.trim(),
          shippingMethod: 'standard',
          paymentMethod: 'cod',
          subtotal,
          shippingFee: deliveryFee,
          taxAmount,
          discountAmount: promoDiscount,
          couponCode: appliedPromo || '',
          total,
          items,
        }),
      });
      if (resp.ok) {
        createdOrder = await resp.json();
      }
    } catch {
      // fallback to local order record below
    }

    const newOrder: OrderRecord = createdOrder || {
      trackingId: `KM-${Math.floor(10000 + Math.random() * 89999)}`,
      customerName: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      total,
      items: [...items],
      createdAt: new Date().toLocaleDateString('en-PK', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      statusStep: 1,
    };

    onOrderCreated(newOrder);
    setPlacedOrder(newOrder);
    onClear();
    setCheckoutOpen(false);
    onApplyPromo(null);
    setPromoInput('');
    setName('');
    setPhone('');
    setAddress('');
  };

  const whatsappSummary = encodeURIComponent(
    `Assalam-o-Alaikum Karar Matab!\nI would like to order:\n${items
      .map((i) => `• ${i.title} (${i.packSize || 'Standard'}) x${i.quantity} — ${formatCurrency(i.price * i.quantity, currency)}`)
      .join('\n')}\nTotal Payable: ${formatCurrency(total, currency)} (COD)`
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPlacedOrder(null);
              setWhatsappConfirmed(false);
              onClose();
            }
          }}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 330, damping: 32 }}
            className="flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl"
            role="dialog"
            aria-label="Karar Matab Store Drawer"
          >
            {/* Dark Green Header + 3 Tabs */}
            <div className="bg-[#023F12] px-4 pt-3.5 pb-3 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-[#FACC15]" />
                  <h2 className="text-[17px] font-extrabold tracking-tight">Karar Matab Store</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlacedOrder(null);
                    setWhatsappConfirmed(false);
                    onClose();
                  }}
                  className="rounded-md p-1 text-white/85 hover:bg-white/10 hover:text-white transition-colors"
                  aria-label="Close store drawer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Tab Switcher */}
              <div className="mt-3 grid grid-cols-3 rounded-xl bg-[#01280A] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('bag');
                    setPlacedOrder(null);
                  }}
                  className={`rounded-lg py-2 transition-all ${
                    activeTab === 'bag'
                      ? 'bg-[#D9B65B] text-[#142314] font-extrabold shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  Bag ({bagCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('saved')}
                  className={`rounded-lg py-2 transition-all ${
                    activeTab === 'saved'
                      ? 'bg-[#D9B65B] text-[#142314] font-extrabold shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  Saved ({savedItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`rounded-lg py-2 transition-all ${
                    activeTab === 'orders'
                      ? 'bg-[#D9B65B] text-[#142314] font-extrabold shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  Orders ({orders.length})
                </button>
              </div>
            </div>

            {/* Free Delivery Progress Strip */}
            {activeTab === 'bag' && (
              <div className="border-b border-[#EAE0B8] bg-[#FCF7E8] px-4 py-2.5 text-xs text-[#142314]">
                <div className="flex items-center gap-2 font-medium">
                  <Truck className="h-4 w-4 shrink-0 text-[#024414]" />
                  {deliveryFee === 0 && subtotal > 0 ? (
                    <span className="font-semibold text-[#024414]">
                      You unlocked FREE Delivery Over {formatCurrency(freeDeliveryThreshold, currency)}!
                    </span>
                  ) : (
                    <span>
                      Add <strong className="tabular-nums">{formatCurrency(remainingForFree, currency)}</strong> more for Free Delivery Over {formatCurrency(freeDeliveryThreshold, currency)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#DCE5DD]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-[#024414]"
                  />
                </div>
              </div>
            )}

            {/* Main Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 bg-[#FAFAFA]">
              {activeTab === 'saved' ? (
                savedItems.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                    <Bookmark className="h-11 w-11 text-gray-300" />
                    <p className="mt-3 text-sm font-bold text-gray-700">No saved remedies yet</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Click the bookmark icon on any product card to save it for later.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {savedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-xs"
                      >
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 shrink-0 rounded-lg border border-gray-100 bg-white object-contain p-1"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[#142314]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs font-extrabold text-[#024414] tabular-nums">
                            Rs. {item.price.toLocaleString()}
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onMoveSavedToBag(item);
                                setActiveTab('bag');
                              }}
                              className="rounded-md bg-[#023F12] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#055819]"
                            >
                              Move to Bag
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleSave(item)}
                              className="text-[11px] font-semibold text-gray-500 hover:text-red-600"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : activeTab === 'orders' ? (
                orders.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                    <PackageCheck className="h-11 w-11 text-gray-300" />
                    <p className="mt-3 text-sm font-bold text-gray-700">No orders placed yet</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((ord) => (
                      <div
                        key={ord.trackingId}
                        className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#023F12] tabular-nums">
                            {ord.trackingId}
                          </span>
                          <span className="rounded-full bg-[#EFF9EE] px-2.5 py-0.5 text-[10px] font-bold text-[#024414]">
                            {ord.statusStep >= 2 ? 'In Transit' : 'Confirmed'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-gray-800">
                          {ord.customerName} · {ord.createdAt}
                        </p>
                        <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2">
                          <span className="text-xs font-extrabold text-[#142314] tabular-nums">
                            Rs. {ord.total.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenTrackOrder();
                            }}
                            className="text-xs font-bold text-[#0AA725] hover:underline"
                          >
                            Track Package →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : placedOrder ? (
                <div className="rounded-xl border border-[#BCEAA8] bg-[#F2FBF0] p-5 text-center">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-[#0AA725]" />
                  <h3 className="mt-3 text-lg font-bold text-[#023F12]">Order Confirmed</h3>
                  <p className="mt-1 text-sm text-gray-700">
                    Thank you, {placedOrder.customerName}. Your Cash on Delivery order is being prepared.
                  </p>
                  <div className="mt-4 rounded-lg bg-white p-3 text-left text-xs border border-gray-200">
                    <div className="flex justify-between py-1">
                      <span className="text-gray-500">Tracking ID</span>
                      <span className="font-bold text-[#023F12] tabular-nums">
                        {placedOrder.trackingId}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-gray-500">Payment</span>
                      <span className="font-semibold">Cash On Delivery</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-gray-500">Total Payable</span>
                      <span className="font-bold text-[#023F12] tabular-nums">
                        Rs. {placedOrder.total.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedOrder(null);
                      onClose();
                    }}
                    className="mt-4 w-full rounded-xl bg-[#023F12] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#05571a]"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <ShoppingBag className="h-12 w-12 text-gray-300" />
                  <p className="mt-3 text-sm font-semibold text-gray-700">Your bag is empty</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Click any herbal product image to view details and add it to your bag.
                  </p>
                </div>
              ) : checkoutOpen ? (
                <form
                  onSubmit={handleCheckoutSubmit}
                  className="rounded-xl border border-gray-200 bg-white p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#023F12]">Cash on Delivery Details</h3>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(false)}
                      className="text-xs font-semibold text-[#0AA725] hover:underline"
                    >
                      Back to Bag
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Muhammad Ali"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700">Delivery Address</label>
                    <textarea
                      required
                      rows={3}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House, Street, Sector/Area, City"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div className="rounded-lg bg-[#FEF4D2] p-3 text-xs text-[#142314]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="tabular-nums font-semibold">Rs. {subtotal.toLocaleString()}</span>
                    </div>
                    {promoDiscount > 0 && (
                      <div className="mt-1 flex justify-between text-[#024414]">
                        <span>Promo Discount</span>
                        <span className="tabular-nums font-semibold">
                          -Rs. {promoDiscount.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="mt-1 flex justify-between">
                      <span>Delivery</span>
                      <span className="tabular-nums font-semibold">
                        {deliveryFee === 0 ? 'FREE' : `Rs. ${deliveryFee}`}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-[#E6D69E] pt-2 text-sm font-bold text-[#023F12]">
                      <span>Total (COD)</span>
                      <span className="tabular-nums">Rs. {total.toLocaleString()}</span>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn-sheen w-full rounded-xl bg-[#023F12] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#05571a] transition-colors"
                  >
                    Confirm Cash on Delivery Order
                  </button>
                </form>
              ) : (
                <div className="space-y-3.5">
                  {/* Bag Line Items */}
                  <AnimatePresence initial={false}>
                    {items.map((item) => (
                      <motion.div
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 40 }}
                        transition={{ duration: 0.22 }}
                        className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-2xs"
                      >
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-[#F9FBF9] p-1">
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-extrabold text-[#142314]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-[#0AA725]">
                            Pack: {item.packSize || 'Regular Family Bundle'} ·{' '}
                            {item.variant || 'Natural Botanical'}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-[13px] font-extrabold text-[#142314] tabular-nums">
                              Rs. {item.price.toLocaleString()}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:bg-gray-100 active:scale-95 transition"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center text-xs font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:bg-gray-100 active:scale-95 transition"
                                aria-label="Increase quantity"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onSaveCartItem(item)}
                                className="ml-1 rounded p-1 text-gray-400 hover:bg-[#F2FBF0] hover:text-[#024414] transition-colors"
                                aria-label="Save for later"
                                title="Save for later"
                              >
                                <Bookmark className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemove(item.id)}
                                className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                aria-label="Remove item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {/* Promo Code Card */}
                  <div className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#142314]">
                      <Tag className="h-3.5 w-3.5 text-[#024414]" />
                      <span>Apply Promo Code</span>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        applyPromoCode(promoInput);
                      }}
                      className="mt-2.5 flex gap-2"
                    >
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="ENTER CODE (E.G. HIKMAT10)"
                        className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-xs uppercase tracking-wide text-gray-800 placeholder-gray-400 focus:border-[#024414] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#023F12] px-4 py-2 text-xs font-bold text-white hover:bg-[#055819] transition-colors"
                      >
                        Apply
                      </button>
                    </form>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {activeCoupons.filter((c) => c.active).map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => applyPromoCode(c.code)}
                          className={`rounded-md border px-2.5 py-1 text-[10px] font-bold tracking-wide transition-colors ${
                            appliedPromo === c.code
                              ? 'border-[#024414] bg-[#EFF9EE] text-[#024414]'
                              : 'border-gray-200 bg-white text-gray-600 hover:border-[#024414] hover:text-[#024414]'
                          }`}
                        >
                          {c.code}
                        </button>
                      ))}
                    </div>
                    {promoError && <p className="mt-1.5 text-[11px] font-semibold text-red-600">{promoError}</p>}
                    {appliedPromo && promoRule && (
                      <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#024414]">
                        <span>
                          Applied: {promoRule.code} (
                          {promoRule.type === 'percent'
                            ? `${promoRule.value}% Off`
                            : promoRule.type === 'flat'
                            ? `${formatCurrency(promoRule.value, currency)} Off`
                            : 'Free Shipping'}
                          )
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyPromo(null);
                            setPromoInput('');
                          }}
                          className="text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  {whatsappConfirmed && (
                    <div className="rounded-xl border border-[#22C55E] bg-[#EFFDF4] p-3 text-xs text-[#142314]">
                      <p className="font-bold text-[#024414]">WhatsApp Order Prepared!</p>
                      <p className="mt-1 text-gray-600">
                        Click below to send your pre-filled order directly to our Hakeem WhatsApp desk:
                      </p>
                      <a
                        href={`https://wa.me/923000485271?text=${whatsappSummary}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#16A34A]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Open WhatsApp Chat
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bag Summary Footer */}
            {activeTab === 'bag' && items.length > 0 && !checkoutOpen && !placedOrder && (
              <div className="border-t border-gray-200 bg-white px-4 py-3.5">
                <div className="flex justify-between text-xs text-gray-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-semibold text-[#142314]">
                    {formatCurrency(subtotal, currency)}
                  </span>
                </div>
                {promoDiscount > 0 && (
                  <div className="mt-1 flex justify-between text-xs text-[#0AA725] font-semibold">
                    <span>Promo ({appliedPromo})</span>
                    <span className="tabular-nums">-{formatCurrency(promoDiscount, currency)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="mt-1 flex justify-between text-xs text-gray-600">
                    <span>Tax ({taxRate}%)</span>
                    <span className="tabular-nums font-semibold text-[#142314]">
                      {formatCurrency(taxAmount, currency)}
                    </span>
                  </div>
                )}
                <div className="mt-1 flex justify-between text-xs text-gray-600">
                  <span>Delivery Charges</span>
                  <span className="tabular-nums font-semibold text-[#142314]">
                    {deliveryFee === 0 ? 'FREE' : formatCurrency(deliveryFee, currency)}
                  </span>
                </div>
                <div className="mt-2.5 flex justify-between border-t border-gray-200 pt-2.5 text-[15px] font-extrabold text-[#142314]">
                  <span>Total Payable</span>
                  <span className="tabular-nums">{formatCurrency(total, currency)}</span>
                </div>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onProceedToCheckout();
                    }}
                    className="btn-sheen w-full rounded-xl bg-[#023F12] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#06591b] active:scale-[0.99] transition-all"
                  >
                    Proceed to Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => setWhatsappConfirmed(true)}
                    className="btn-sheen flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#16A34A] active:scale-[0.99] transition-all"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Order &amp; Send on WhatsApp
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
