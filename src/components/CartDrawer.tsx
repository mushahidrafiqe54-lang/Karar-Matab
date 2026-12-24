import React, { useEffect, useState } from 'react';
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
  ArrowLeft,
  Lock,
  CreditCard,
  ShieldCheck,
  Loader2,
  Check,
  Wifi,
  Mail,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ProductItem } from '../data/catalog';
import {
  CouponRecord,
  SavedAddress,
  StoreProduct,
  StoreSettings,
  UserSession,
} from '../types/store';
import { formatCurrency } from '../i18n/translations';
import { ThermalReceiptPrinter } from './ThermalReceiptPrinter';
import { PeelCodeSticker } from './PeelCodeSticker';
import { PaymentMethodId } from './PaymentMethodModal';
import { PaymentCardBrandBadge, UblBankBrandIcon } from './PaymentBrandIcons';

export interface CartEntry {
  id: string;
  productId?: string;
  title: string;
  price: number;
  image: string;
  quantity: number;
  packSize?: string;
  variant?: string;
  bundleItemIds?: string[];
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
  paymentMethod?: string;
  paymentStatus?: string;
  shippingMethod?: string;
  subtotal?: number;
  shippingFee?: number;
  taxAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  emailSent?: boolean;
  emailError?: string | null;
  emailDraft?: { gmailUrl?: string; mailtoUrl?: string } | null;
}

interface CartDrawerProps {
  isOpen: boolean;
  initialView?: 'bag' | 'saved' | 'orders' | 'checkout';
  onClose: () => void;
  items: CartEntry[];
  savedItems: (ProductItem | StoreProduct)[];
  orders: OrderRecord[];
  appliedPromo: string | null;
  settings?: StoreSettings;
  coupons?: CouponRecord[];
  sessionToken?: string;
  session?: UserSession | null;
  savedAddresses?: SavedAddress[];
  onApplyPromo: (code: string | null) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onOrderCreated: (order: OrderRecord) => void;
  onToggleSave: (product: ProductItem | StoreProduct) => void;
  onSaveCartItem: (item: CartEntry) => void;
  onMoveSavedToBag: (product: ProductItem | StoreProduct) => void;
  onOpenTrackOrder: (trackingId?: string) => void;
  onProceedToCheckout: () => void;
  onReorder?: (order: OrderRecord) => void;
  onBrowseShop?: () => void;
}

const DEFAULT_COUPONS: CouponRecord[] = [
  { code: 'HIKMAT10', type: 'percent', value: 10, active: true },
  { code: 'KARAR20', type: 'percent', value: 20, active: true },
  { code: 'KARAR200', type: 'flat', value: 200, active: true },
  { code: 'FREESHIP', type: 'freeship', value: 200, active: true },
];

const CARD_VISUALS: {
  id: PaymentMethodId;
  title: string;
  cardTitle: string;
  tag: string;
  gradient: string;
  swatchGradient: string;
  subtitle: (phone: string, cardNumber: string, cardExpiry: string) => string;
}[] = [
  {
    id: 'jazzcash',
    title: 'JazzCash Card',
    cardTitle: 'JazzCash Pay',
    tag: 'JAZZCASH',
    gradient: 'linear-gradient(135deg, #4C0D14 0%, #B91C1C 52%, #F59E0B 100%)',
    swatchGradient: 'linear-gradient(135deg, #991B1B, #F59E0B)',
    subtitle: (phone) => (phone.trim() ? `Account ${phone}` : '+92 300 0485271 · Wallet'),
  },
  {
    id: 'easypaisa',
    title: 'Easypaisa Card',
    cardTitle: 'Easypaisa Pay',
    tag: 'EASYPAISA',
    gradient: 'linear-gradient(135deg, #043927 0%, #059669 55%, #34D399 100%)',
    swatchGradient: 'linear-gradient(135deg, #065F46, #34D399)',
    subtitle: (phone) => (phone.trim() ? `Account ${phone}` : '+92 300 0485271 · Wallet'),
  },
  {
    id: 'ibft',
    title: 'Bank Card (All Banks · IBFT)',
    cardTitle: 'Meezan Bank',
    tag: 'BANK IBFT',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #334155 52%, #94A3B8 100%)',
    swatchGradient: 'linear-gradient(135deg, #1E293B, #64748B)',
    subtitle: () => 'Select any bank card below',
  },
  {
    id: 'card',
    title: 'Debit / Credit Card',
    cardTitle: 'Karar Pay',
    tag: 'CARD',
    gradient: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 52%, #818CF8 100%)',
    swatchGradient: 'linear-gradient(135deg, #312E81, #818CF8)',
    subtitle: (_phone, cardNumber, cardExpiry) => {
      const digits = cardNumber.replace(/\D/g, '');
      const last4 = digits.length >= 4 ? digits.slice(-4) : '••••';
      return `•••• ${last4}${cardExpiry ? ` · ${cardExpiry}` : ''}`;
    },
  },
  {
    id: 'cod',
    title: 'Cash on Delivery',
    cardTitle: 'Karar Express COD',
    tag: 'COD',
    gradient: 'linear-gradient(135deg, #451A03 0%, #B45309 52%, #FBBF24 100%)',
    swatchGradient: 'linear-gradient(135deg, #78350F, #F59E0B)',
    subtitle: () => 'Pay cash at your doorstep',
  },
];

interface BankCardOption {
  id: string;
  name: string;
  shortName: string;
  code: string;
  tag: string;
  gradient: string;
  accentBg: string;
  transferNote: string;
  logoUrl?: string;
  brandIcon?: 'ubl';
}

const PAKISTAN_BANK_CARDS: BankCardOption[] = [
  {
    id: 'meezan',
    name: 'Meezan Bank Ltd',
    shortName: 'Meezan Bank',
    code: 'MEZN',
    tag: 'MEEZAN IBFT',
    gradient: 'linear-gradient(135deg, #3B0764 0%, #5B217D 52%, #15803D 100%)',
    accentBg: '#5B217D',
    transferNote: 'Meezan Bank Ltd · Karar Matab · IBAN PK12MEZN00020101',
  },
  {
    id: 'hbl',
    name: 'Habib Bank (HBL)',
    shortName: 'HBL Bank',
    code: 'HBL',
    tag: 'HBL IBFT',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #008269 58%, #34D399 100%)',
    accentBg: '#008269',
    transferNote: 'HBL · Karar Matab Official · IBFT / Raast Transfer',
    logoUrl: '/assets/aistudio/image_33266868.png',
  },
  {
    id: 'ubl',
    name: 'United Bank (UBL)',
    shortName: 'UBL Bank',
    code: 'UBL',
    tag: 'UBL IBFT',
    gradient: 'linear-gradient(135deg, #0B3A75 0%, #007DC3 55%, #38BDF8 100%)',
    accentBg: '#007DC3',
    transferNote: 'UBL · Karar Matab Official · IBFT / Raast Transfer',
    brandIcon: 'ubl',
  },
  {
    id: 'mcb',
    name: 'MCB Bank',
    shortName: 'MCB Bank',
    code: 'MCB',
    tag: 'MCB IBFT',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #0F4C5C 55%, #22C55E 100%)',
    accentBg: '#0F4C5C',
    transferNote: 'MCB Bank · Karar Matab Official · IBFT / Raast Transfer',
  },
  {
    id: 'abl',
    name: 'Allied Bank (ABL)',
    shortName: 'Allied Bank',
    code: 'ABL',
    tag: 'ABL IBFT',
    gradient: 'linear-gradient(135deg, #172554 0%, #1E40AF 58%, #F59E0B 100%)',
    accentBg: '#1E40AF',
    transferNote: 'Allied Bank · Karar Matab Official · IBFT / Raast Transfer',
  },
  {
    id: 'alfalah',
    name: 'Bank Alfalah',
    shortName: 'Bank Alfalah',
    code: 'BAFL',
    tag: 'ALFALAH IBFT',
    gradient: 'linear-gradient(135deg, #450A0A 0%, #B91C1C 58%, #F87171 100%)',
    accentBg: '#B91C1C',
    transferNote: 'Bank Alfalah · Karar Matab Official · IBFT / Raast Transfer',
  },
  {
    id: 'faysal',
    name: 'Faysal Bank',
    shortName: 'Faysal Bank',
    code: 'FABL',
    tag: 'FAYSAL IBFT',
    gradient: 'linear-gradient(135deg, #083344 0%, #0E7490 58%, #2DD4BF 100%)',
    accentBg: '#0E7490',
    transferNote: 'Faysal Bank · Karar Matab Official · IBFT / Raast Transfer',
  },
  {
    id: 'askari',
    name: 'Askari Bank',
    shortName: 'Askari Bank',
    code: 'AKBL',
    tag: 'ASKARI IBFT',
    gradient: 'linear-gradient(135deg, #111827 0%, #374151 55%, #0EA5E9 100%)',
    accentBg: '#1F2937',
    transferNote: 'Askari Bank · Karar Matab Official · IBFT / Raast Transfer',
  },
];

const MORPH_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

function formatCardDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
}

const AnimatedPriceText: React.FC<{ value: string; className?: string }> = ({
  value,
  className = '',
}) => (
  <span className={`relative inline-flex overflow-hidden align-baseline ${className}`}>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={value}
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -12, opacity: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="inline-block tabular-nums"
      >
        {value}
      </motion.span>
    </AnimatePresence>
  </span>
);

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  initialView = 'bag',
  onClose,
  items,
  savedItems,
  orders,
  appliedPromo,
  settings,
  coupons,
  sessionToken,
  session,
  savedAddresses = [],
  onApplyPromo,
  onUpdateQty,
  onRemove,
  onClear,
  onOrderCreated,
  onToggleSave,
  onSaveCartItem,
  onMoveSavedToBag,
  onOpenTrackOrder,
  onReorder,
  onBrowseShop,
}) => {
  const [activeTab, setActiveTab] = useState<'bag' | 'saved' | 'orders'>('bag');
  const [viewMode, setViewMode] = useState<'bag' | 'checkout'>('bag');
  const [promoOpen, setPromoOpen] = useState(false);

  // Payment & delivery state
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('jazzcash');
  const [selectedBankId, setSelectedBankId] = useState<string>('meezan');
  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [name, setName] = useState(session?.name || defaultAddr?.fullName || '');
  const [email, setEmail] = useState(session?.email || '');
  const [phone, setPhone] = useState(session?.phone || defaultAddr?.phone || '');
  const [address, setAddress] = useState(defaultAddr?.addressLine1 || '');
  const [city, setCity] = useState(defaultAddr?.city || 'Lahore');
  const [tidRef, setTidRef] = useState('');
  const [saveCard, setSaveCard] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [whatsappConfirmed, setWhatsappConfirmed] = useState(false);

  // Sync open viewMode + prefill user info when opened
  useEffect(() => {
    if (isOpen) {
      if (initialView === 'checkout') {
        setViewMode('checkout');
        setActiveTab('bag');
      } else {
        setViewMode('bag');
        setActiveTab(initialView);
      }
      setFormError(null);
      if (session?.name && !name) setName(session.name);
      if (session?.email && !email) setEmail(session.email);
      if (session?.phone && !phone) setPhone(session.phone);
      if (defaultAddr?.addressLine1 && !address) setAddress(defaultAddr.addressLine1);
      if (defaultAddr?.city && !city) setCity(defaultAddr.city);
    }
  }, [isOpen, initialView]);

  const currency = settings?.currency || 'PKR';
  const freeDeliveryThreshold = settings?.freeShippingThreshold ?? 2000;
  const standardFee = settings?.standardShippingFee ?? 200;
  const expressFee = settings?.expressShippingFee ?? 350;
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
    subtotal === 0
      ? 0
      : shippingMethod === 'express'
      ? expressFee
      : subtotal >= freeDeliveryThreshold || promoRule?.type === 'freeship'
      ? 0
      : standardFee;
  const taxableBase = Math.max(0, subtotal - promoDiscount);
  const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100) : 0;
  const total = Math.max(0, taxableBase + taxAmount + deliveryFee);
  const remainingForFree = Math.max(0, freeDeliveryThreshold - subtotal);
  const progressPct = Math.min(
    100,
    Math.round((subtotal / Math.max(1, freeDeliveryThreshold)) * 100)
  );

  const bagCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const handleCloseDrawer = () => {
    setPlacedOrder(null);
    setWhatsappConfirmed(false);
    setFormError(null);
    onClose();
  };

  const applyPromoCode = async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code) return;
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
        const errData = await resp.json().catch(() => ({}));
        setPromoError(errData.error || 'Invalid or expired coupon code.');
      }
    } catch {
      const localMatch = activeCoupons.find(
        (c) => c.code.toUpperCase() === code && c.active
      );
      if (localMatch) {
        onApplyPromo(code);
        setPromoInput(code);
        setPromoError(null);
      } else {
        setPromoError('Could not validate coupon code. Please try again.');
      }
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();
    const cleanCity = city.trim() || 'Lahore';

    if (!cleanName) {
      setFormError(
        paymentMethod === 'card'
          ? 'Please enter the name on card.'
          : 'Please enter your full name.'
      );
      return;
    }
    if (paymentMethod === 'card') {
      if (
        cardNumber.replace(/\D/g, '').length < 12 ||
        cardExpiry.replace(/\D/g, '').length < 4 ||
        cardCvc.trim().length < 3
      ) {
        setFormError('Please enter valid card number, expiry, and security code.');
        return;
      }
    }
    if (!cleanPhone) {
      setFormError('Please enter your phone / WhatsApp number for delivery.');
      return;
    }
    if (!cleanAddress) {
      setFormError('Please enter your street delivery address.');
      return;
    }

    if (submitting) return;
    setFormError(null);
    setSubmitting(true);

    const fullShippingAddress = cleanCity
      ? `${cleanAddress}, ${cleanCity}`
      : cleanAddress;

    let createdOrder: OrderRecord | null = null;
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `km_${crypto.randomUUID().replace(/-/g, '')}`
          : `km_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      };
      const authToken = sessionToken || session?.token;
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName: cleanName,
          email: email.trim() || session?.email || '',
          phone: cleanPhone,
          shippingAddress: fullShippingAddress,
          billingAddress: fullShippingAddress,
          shippingMethod,
          paymentMethod,
          couponCode: appliedPromo || '',
          items,
        }),
      });
      const respData = await resp.json().catch(() => ({}));
      if (!resp.ok || !respData?.trackingId) {
        setSubmitting(false);
        setFormError(respData.error || 'Could not place your order. Please verify your cart and details.');
        return;
      }
      createdOrder = respData as OrderRecord;
    } catch {
      setSubmitting(false);
      setFormError('Network error while submitting your order. Please try again.');
      return;
    }

    const paymentLabelMap: Record<PaymentMethodId, string> = {
      card: `Card •••• ${cardNumber.replace(/\D/g, '').slice(-4) || '••••'}`,
      cod: 'Cash on Delivery',
      jazzcash: 'JazzCash Wallet',
      easypaisa: 'Easypaisa Wallet',
      ibft: 'Meezan IBFT Transfer',
    };

    const newOrder: OrderRecord = {
      ...createdOrder,
      items: createdOrder.items?.length ? createdOrder.items : [...items],
      paymentMethod: createdOrder.paymentMethod || paymentLabelMap[paymentMethod],
      subtotal: createdOrder.subtotal ?? subtotal,
      shippingFee: createdOrder.shippingFee ?? deliveryFee,
      discountAmount: createdOrder.discountAmount ?? promoDiscount,
    };

    setSubmitting(false);
    onOrderCreated(newOrder);
    setPlacedOrder(newOrder);
    onClear();
    onApplyPromo(null);
    setPromoInput('');
  };

  const whatsappSummary = encodeURIComponent(
    `Assalam-o-Alaikum Karar Matab!\nI would like to order:\n${items
      .map(
        (i) =>
          `• ${i.title} (${i.packSize || 'Standard'}) x${i.quantity} — ${formatCurrency(
            i.price * i.quantity,
            currency
          )}`
      )
      .join('\n')}\nTotal Payable: ${formatCurrency(total, currency)} (COD)`
  );

  const paymentMethodTabs: { id: PaymentMethodId; label: string }[] = [
    { id: 'jazzcash', label: 'JazzCash' },
    { id: 'easypaisa', label: 'Easypaisa' },
    { id: 'ibft', label: 'Bank IBFT' },
    { id: 'card', label: 'Card' },
    { id: 'cod', label: 'Cash on Delivery' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseDrawer();
          }}
          className={`fixed inset-0 z-50 flex bg-black/25 backdrop-blur-[9px] ${
            viewMode === 'checkout'
              ? 'items-center justify-center p-2.5 sm:p-6'
              : 'items-stretch justify-end p-2.5 sm:p-4'
          }`}
        >
          {viewMode === 'bag' ? (
            /* ================= STATE A: FLOATING "YOUR BAG" SLIDE-OVER CARD ================= */
            <motion.div
              key="bag-drawer-panel"
              layoutId="karar-bag-checkout-surface"
              initial={{ x: 64, opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 64, opacity: 0 }}
              transition={MORPH_SPRING}
              role="dialog"
              aria-label="Your shopping bag"
              className="flex h-full w-full max-w-[432px] flex-col overflow-hidden rounded-[26px] border border-black/8 bg-white shadow-[0_24px_70px_rgba(0,0,0,0.22)]"
            >
              {/* Clean Minimal White Header */}
              <div className="border-b border-gray-100 px-5 pt-4 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-[19px] font-extrabold tracking-tight text-[#142314]">
                      Your bag
                    </h2>
                    <span className="text-xs font-medium text-gray-500 tabular-nums">
                      {bagCount} {bagCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseDrawer}
                    aria-label="Close your bag"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-[#142314] transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Compact Subtle Pill Switcher (Bag / Saved / Orders) */}
                <div className="mt-2.5 flex items-center gap-1.5">
                  {[
                    { id: 'bag', label: `Bag (${bagCount})` },
                    { id: 'saved', label: `Saved (${savedItems.length})` },
                    { id: 'orders', label: `Orders (${orders.length})` },
                  ].map((tb) => {
                    const active = activeTab === tb.id;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tb.id as 'bag' | 'saved' | 'orders');
                          setPlacedOrder(null);
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#023F12] text-white'
                            : 'bg-[#F5F4F0] text-gray-600 hover:bg-gray-200/70'
                        }`}
                      >
                        {tb.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subtle Free Delivery Progress Bar */}
              {activeTab === 'bag' && items.length > 0 && !placedOrder && (
                <div className="border-b border-emerald-100/80 bg-[#F4FAF3] px-5 py-2 text-[11px] text-[#142314]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#024414]">
                      <Truck className="h-3.5 w-3.5 text-[#0AA725]" />
                      {deliveryFee === 0
                        ? `Free delivery unlocked (> ${formatCurrency(
                            freeDeliveryThreshold,
                            currency
                          )})`
                        : `Add ${formatCurrency(remainingForFree, currency)} for free delivery`}
                    </span>
                    <span className="font-bold text-[#024414] tabular-nums">
                      {progressPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-emerald-100">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bg-[#023F12]"
                    />
                  </div>
                </div>
              )}

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto px-4 py-4 bg-[#FAF9F6]">
                {activeTab === 'saved' ? (
                  savedItems.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                      <Bookmark className="h-10 w-10 text-gray-300" />
                      <p className="mt-3 text-sm font-bold text-gray-700">
                        No saved remedies yet
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Bookmark any product card to save it here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {savedItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-2xl border border-gray-200/80 bg-white p-3 shadow-2xs"
                        >
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-14 w-14 shrink-0 rounded-xl border border-gray-100 bg-[#F7F6F2] object-contain p-1"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#142314]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs font-extrabold text-[#024414] tabular-nums">
                              {formatCurrency(item.price, currency)}
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onMoveSavedToBag(item);
                                  setActiveTab('bag');
                                }}
                                className="rounded-lg bg-[#023F12] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#055819]"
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
                      <PackageCheck className="h-10 w-10 text-gray-300" />
                      <p className="mt-3 text-sm font-bold text-gray-700">
                        No orders placed yet
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {orders.map((ord) => (
                        <div
                          key={ord.trackingId}
                          className="rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-2xs"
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
                          <div className="mt-2 flex flex-wrap gap-1">
                            {[1, 2, 3].map((slot) => {
                              const code = `${ord.trackingId.replace(/-[123]$/, '')}-${slot}`;
                              return (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenTrackOrder(code);
                                  }}
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition-colors cursor-pointer ${
                                    slot === 3
                                      ? 'border-[#2563EB]/30 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#2563EB] hover:text-white'
                                      : 'border-gray-200 bg-gray-50 text-[#023F12] hover:bg-[#EFF9EE]'
                                  }`}
                                >
                                  {code}
                                  {slot === 3 ? ' · Home' : ''}
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2">
                            <span className="text-xs font-extrabold text-[#142314] tabular-nums">
                              {formatCurrency(ord.total, currency)}
                            </span>
                            <div className="flex items-center gap-2">
                              {onReorder && Array.isArray(ord.items) && ord.items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onReorder(ord);
                                    setActiveTab('bag');
                                  }}
                                  className="rounded-md border border-[#023F12]/25 bg-[#F2FBF0] px-2 py-0.5 text-[10.5px] font-bold text-[#023F12] hover:bg-[#023F12] hover:text-white transition-colors cursor-pointer"
                                >
                                  Reorder
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenTrackOrder(ord.trackingId);
                                }}
                                className="text-xs font-bold text-[#0AA725] hover:underline"
                              >
                                Track Package →
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : placedOrder ? (
                  <div className="rounded-2xl border border-[#BCEAA8] bg-[#F2FBF0] p-4 text-center">
                    <CheckCircle2 className="mx-auto h-9 w-9 text-[#0AA725]" />
                    <h3 className="mt-2 text-base font-bold text-[#023F12]">
                      Order Confirmed
                    </h3>
                    <p className="mt-1 text-xs text-gray-700">
                      Thank you, <strong>{placedOrder.customerName}</strong>.
                    </p>
                    <div className="mt-3">
                      <ThermalReceiptPrinter
                        order={placedOrder}
                        currency={currency}
                        paymentLabel={placedOrder.paymentMethod || 'Cash on Delivery'}
                        compact
                      />
                    </div>
                    <PeelCodeSticker
                      code="KARAR20"
                      stickerLabel="Peel for 20% off"
                      ticketSubtitle="20% off your next order"
                      noBorderTop
                    />
                    <button
                      type="button"
                      onClick={handleCloseDrawer}
                      className="mt-4 w-full rounded-xl bg-[#023F12] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#05571a]"
                    >
                      Continue Shopping
                    </button>
                  </div>
                ) : items.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-gray-200/70 shadow-2xs">
                      <ShoppingBag className="h-6 w-6 text-gray-400" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-gray-800">
                      Your bag is empty
                    </p>
                    <p className="mt-1 max-w-[230px] text-xs text-gray-500">
                      Add any Karar Matab herbal remedy to preview it here.
                    </p>
                    {onBrowseShop && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onBrowseShop();
                        }}
                        className="mt-4 rounded-xl bg-[#023F12] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                      >
                        Browse Remedies
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {items.map((item) => (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 36 }}
                          transition={{ duration: 0.22 }}
                          className="rounded-2xl border border-gray-200/80 bg-white p-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)]"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-[#F7F6F2] p-1">
                              <img
                                src={item.image}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="truncate text-[13.5px] font-bold text-[#142314]">
                                  {item.title}
                                </p>
                                <span className="shrink-0 text-[13.5px] font-extrabold text-[#142314] tabular-nums">
                                  {formatCurrency(item.price * item.quantity, currency)}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-gray-500">
                                {item.packSize || 'Regular Bundle'} · {item.quantity} ×{' '}
                                {formatCurrency(item.price, currency)}
                              </p>

                              <div className="mt-2 flex items-center justify-between">
                                <div className="inline-flex items-center rounded-lg border border-gray-200 bg-[#FAF9F6] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQty(item.id, -1)}
                                    aria-label="Decrease quantity"
                                    className="flex h-6 w-6 items-center justify-center rounded-md text-gray-600 hover:bg-white hover:text-[#142314] cursor-pointer"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="w-6 text-center text-xs font-bold tabular-nums text-[#142314]">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQty(item.id, 1)}
                                    aria-label="Increase quantity"
                                    className="flex h-6 w-6 items-center justify-center rounded-md text-gray-600 hover:bg-white hover:text-[#142314] cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onSaveCartItem(item)}
                                    aria-label="Save for later"
                                    title="Save for later"
                                    className="rounded-lg p-1.5 text-gray-400 hover:bg-[#EFF9EE] hover:text-[#024414] transition-colors cursor-pointer"
                                  >
                                    <Bookmark className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRemove(item.id)}
                                    aria-label="Remove item"
                                    className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>

                    {/* Compact Expandable Promo Row */}
                    <div className="rounded-2xl border border-gray-200/80 bg-white px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => setPromoOpen((p) => !p)}
                        className="flex w-full items-center justify-between text-xs font-bold text-[#142314] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="h-3.5 w-3.5 text-[#024414]" />
                          <span>
                            {appliedPromo ? `Promo applied: ${appliedPromo}` : 'Have a promo code?'}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#0AA725]">
                          {promoOpen ? 'Hide' : appliedPromo ? 'Change' : 'Apply'}
                        </span>
                      </button>

                      {promoOpen && (
                        <div className="mt-2.5 pt-2.5 border-t border-gray-100">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              applyPromoCode(promoInput);
                            }}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              value={promoInput}
                              onChange={(e) => setPromoInput(e.target.value)}
                              placeholder="KARAR20"
                              className="flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs uppercase text-[#142314] focus:border-[#023F12] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-[#023F12] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#055819]"
                            >
                              Apply
                            </button>
                          </form>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {activeCoupons
                              .filter((c) => c.active)
                              .map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => applyPromoCode(c.code)}
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                    appliedPromo === c.code
                                      ? 'border-[#024414] bg-[#EFF9EE] text-[#024414]'
                                      : 'border-gray-200 bg-white text-gray-600 hover:border-[#024414]'
                                  }`}
                                >
                                  {c.code}
                                </button>
                              ))}
                          </div>
                          {promoError && (
                            <p className="mt-1 text-[11px] font-semibold text-red-600">
                              {promoError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {whatsappConfirmed && (
                      <div className="rounded-2xl border border-[#22C55E] bg-[#EFFDF4] p-3 text-xs text-[#142314]">
                        <p className="font-bold text-[#024414]">WhatsApp Order Prepared!</p>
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

              {/* Clean Sticky Footer ("Subtotal" + "Shipping and taxes calculated at checkout" + "Checkout") */}
              {activeTab === 'bag' && items.length > 0 && !placedOrder && (
                <div className="border-t border-gray-100 bg-white px-5 pt-3.5 pb-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[14px] font-semibold text-gray-700">Subtotal</span>
                    <AnimatedPriceText
                      value={formatCurrency(Math.max(0, subtotal - promoDiscount), currency)}
                      className="text-[18px] font-extrabold text-[#142314]"
                    />
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-gray-400">
                    Shipping and taxes calculated at checkout
                  </p>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => {
                      setFormError(null);
                      setViewMode('checkout');
                    }}
                    className="btn-sheen mt-3.5 flex h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-[#045218] to-[#023F12] text-[15px] font-bold text-white shadow-[0_10px_24px_rgba(2,63,18,0.28)] hover:brightness-105 transition-all cursor-pointer"
                  >
                    Checkout
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => setWhatsappConfirmed(true)}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 py-1 text-[11.5px] font-semibold text-gray-500 hover:text-[#024414] transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>Or send quick order via WhatsApp</span>
                  </button>
                </div>
              )}
            </motion.div>
          ) : (
            /* ================= STATE B: CENTERED MORPHED "PAYMENT + ORDER SUMMARY" CARD ================= */
            <motion.div
              key="checkout-morphed-card"
              layoutId="karar-bag-checkout-surface"
              transition={MORPH_SPRING}
              role="dialog"
              aria-label="Karar Matab Secure Checkout"
              className="flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[28px] border border-black/8 bg-white shadow-[0_32px_85px_rgba(0,0,0,0.25)]"
            >
              {/* Top Checkout Header: "< Back to cart" | "Karar Matab" | "Secure checkout" */}
              <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 sm:px-7 py-3.5 bg-white">
                <button
                  type="button"
                  onClick={() => {
                    if (placedOrder) {
                      setPlacedOrder(null);
                    }
                    setFormError(null);
                    setViewMode('bag');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-bold text-[#142314] hover:border-[#023F12] hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to cart</span>
                </button>

                <div className="flex items-center gap-2">
                  <img
                    src="/assets/extracted/karar_logo.svg"
                    alt=""
                    className="h-6 w-6 rounded-full object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  <span className="text-[17px] font-extrabold tracking-tight text-[#023F12]">
                    Karar Matab
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                    <Lock className="h-3.5 w-3.5 text-gray-400" />
                    <span>Secure checkout</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCloseDrawer}
                    aria-label="Close checkout"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-[#142314] transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Checkout Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-8">
                {placedOrder ? (
                  <div className="mx-auto max-w-[780px] rounded-2xl border border-[#BCEAA8] bg-[#F6FCF5] p-5 sm:p-7">
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-center">
                      <div className="md:col-span-7 text-center">
                        <CheckCircle2 className="mx-auto h-11 w-11 text-[#0AA725]" />
                        <h2 className="mt-2.5 text-xl font-extrabold text-[#023F12]">
                          Order Confirmed!
                        </h2>
                        <p className="mt-1 text-xs text-gray-600">
                          Shukriya, <strong>{placedOrder.customerName}</strong>! Tracking ID{' '}
                          <strong className="text-[#023F12]">{placedOrder.trackingId}</strong> is
                          ready.
                        </p>

                        {placedOrder.email && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px]">
                            {placedOrder.emailSent ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-[#024414]">
                                <Mail className="h-3.5 w-3.5 text-[#0AA725]" />
                                Receipt emailed to {placedOrder.email}
                              </span>
                            ) : placedOrder.emailDraft?.gmailUrl ? (
                              <a
                                href={placedOrder.emailDraft.gmailUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-3 py-1 font-bold text-[#024414] hover:bg-emerald-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Email receipt copy ({placedOrder.email})
                              </a>
                            ) : null}
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              const tid = placedOrder.trackingId;
                              handleCloseDrawer();
                              onOpenTrackOrder(tid);
                            }}
                            className="btn-sheen inline-flex items-center gap-1.5 rounded-xl bg-[#023F12] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#05571a]"
                          >
                            <PackageCheck className="h-4 w-4 text-[#FACC15]" />
                            Track Package Status
                          </button>
                          <button
                            type="button"
                            onClick={handleCloseDrawer}
                            className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-bold text-[#142314] hover:border-[#023F12]"
                          >
                            Continue Shopping
                          </button>
                        </div>

                        <PeelCodeSticker
                          code="KARAR20"
                          stickerLabel="Peel for 20% off"
                          ticketSubtitle="20% off your next order"
                          noBorderTop
                        />
                      </div>

                      <div className="md:col-span-5 flex justify-center rounded-2xl bg-[#09180D] px-4 py-6 shadow-lg">
                        <ThermalReceiptPrinter
                          order={placedOrder}
                          currency={currency}
                          paymentLabel={placedOrder.paymentMethod || 'Cash on Delivery'}
                          autoPrint
                        />
                      </div>
                    </div>
                  </div>
                ) : items.length === 0 ? (
                  <div className="py-12 text-center">
                    <ShoppingBag className="mx-auto h-10 w-10 text-gray-300" />
                    <p className="mt-3 text-sm font-bold text-gray-700">Your bag is empty</p>
                    <button
                      type="button"
                      onClick={() => setViewMode('bag')}
                      className="mt-4 rounded-xl bg-[#023F12] px-5 py-2.5 text-xs font-bold text-white"
                    >
                      Back to cart
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleCheckoutSubmit}
                    className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start"
                  >
                    {/* LEFT COLUMN: Payment & Delivery Fields */}
                    <div className="lg:col-span-6 space-y-4">
                      <div>
                        <h1 className="text-[22px] font-extrabold tracking-tight text-[#142314]">
                          Payment
                        </h1>
                        <p className="mt-0.5 text-xs text-gray-500">
                          All transactions are secure and encrypted.
                        </p>
                      </div>

                      {/* Payment Method Selector Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {paymentMethodTabs.map((pm) => {
                          const active = paymentMethod === pm.id;
                          return (
                            <button
                              key={pm.id}
                              type="button"
                              onClick={() => {
                                setPaymentMethod(pm.id);
                                setFormError(null);
                              }}
                              className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                                active
                                  ? 'border-[#023F12] bg-[#023F12] text-white shadow-2xs'
                                  : 'border-gray-200 bg-white text-gray-600 hover:border-[#023F12]/50'
                              }`}
                            >
                              {pm.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Clean Stacked Payment Box (Exact aesthetic from video) */}
                      <motion.div
                        key={paymentMethod}
                        initial={{ opacity: 0.65, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.03)] divide-y divide-gray-200/80"
                      >
                        {paymentMethod === 'card' ? (
                          <>
                            <div className="px-4 py-2.5">
                              <label className="block text-[10.5px] font-medium text-gray-400">
                                Card number
                              </label>
                              <div className="mt-0.5 flex items-center justify-between gap-2">
                                <input
                                  type="text"
                                  value={cardNumber}
                                  onChange={(e) => setCardNumber(formatCardDisplay(e.target.value))}
                                  placeholder="Enter 16-digit card number"
                                  className="w-full bg-transparent text-[14px] font-medium tracking-wide text-[#142314] placeholder-gray-300 focus:outline-none tabular-nums"
                                />
                                <span className="flex h-6 w-9 shrink-0 items-center justify-center rounded border border-gray-200 bg-[#FAF9F6] text-gray-500">
                                  <CreditCard className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 divide-x divide-gray-200/80">
                              <div className="px-4 py-2.5">
                                <label className="block text-[10.5px] font-medium text-gray-400">
                                  Expiry
                                </label>
                                <input
                                  type="text"
                                  value={cardExpiry}
                                  onChange={(e) => setCardExpiry(formatExpiryDisplay(e.target.value))}
                                  placeholder="08 / 29"
                                  className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none tabular-nums"
                                />
                              </div>
                              <div className="px-4 py-2.5">
                                <label className="block text-[10.5px] font-medium text-gray-400">
                                  Security code
                                </label>
                                <input
                                  type="password"
                                  maxLength={4}
                                  value={cardCvc}
                                  onChange={(e) =>
                                    setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                                  }
                                  placeholder="382"
                                  className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none tabular-nums"
                                />
                              </div>
                            </div>

                            <div className="px-4 py-2.5">
                              <label className="block text-[10.5px] font-medium text-gray-400">
                                Name on card
                              </label>
                              <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Muhammad Ali"
                                className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none"
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="px-4 py-2.5">
                              <label className="block text-[10.5px] font-medium text-gray-400">
                                {paymentMethod === 'cod'
                                  ? 'Full name (Cash on Delivery)'
                                  : `${paymentMethodTabs.find((t) => t.id === paymentMethod)?.label} account holder`}
                              </label>
                              <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Muhammad Ali"
                                className="mt-0.5 w-full bg-transparent text-[14px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none"
                              />
                            </div>

                            {paymentMethod !== 'cod' && (
                              <div className="px-4 py-2.5 bg-[#FAFDF9]">
                                <p className="text-[11px] font-semibold text-[#024414]">
                                  {paymentMethod === 'ibft'
                                    ? (PAKISTAN_BANK_CARDS.find((b) => b.id === selectedBankId) || PAKISTAN_BANK_CARDS[0]).transferNote
                                    : 'Send to Karar Matab Account: +92 300 0485271'}
                                </p>
                                <input
                                  type="text"
                                  value={tidRef}
                                  onChange={(e) => setTidRef(e.target.value)}
                                  placeholder="TID / Reference (optional)"
                                  className="mt-1 w-full bg-transparent text-xs font-medium text-[#142314] placeholder-gray-400 focus:outline-none"
                                />
                              </div>
                            )}
                          </>
                        )}
                      </motion.div>

                      {/* Compact Stacked Shipping Details Box */}
                      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.03)] divide-y divide-gray-200/80">
                        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-200/80">
                          <div className="px-4 py-2">
                            <label className="block text-[10.5px] font-medium text-gray-400">
                              Phone / WhatsApp
                            </label>
                            <input
                              type="tel"
                              required
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="03XX-XXXXXXX"
                              className="mt-0.5 w-full bg-transparent text-[13px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none tabular-nums"
                            />
                          </div>
                          <div className="px-4 py-2">
                            <label className="block text-[10.5px] font-medium text-gray-400">
                              City
                            </label>
                            <input
                              type="text"
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="Lahore"
                              className="mt-0.5 w-full bg-transparent text-[13px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="px-4 py-2">
                          <label className="block text-[10.5px] font-medium text-gray-400">
                            Delivery address
                          </label>
                          <input
                            type="text"
                            required
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="House, Street, Sector / Town"
                            className="mt-0.5 w-full bg-transparent text-[13px] font-medium text-[#142314] placeholder-gray-300 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Smooth Pill Toggle ("Save card for faster checkout") */}
                      <button
                        type="button"
                        onClick={() => setSaveCard((s) => !s)}
                        className="flex items-center gap-2.5 text-left cursor-pointer select-none"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            saveCard ? 'bg-[#023F12]' : 'bg-gray-300'
                          }`}
                        >
                          <motion.span
                            layout
                            transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs ${
                              saveCard ? 'translate-x-[18px]' : 'translate-x-[3px]'
                            }`}
                          />
                        </span>
                        <span className="text-xs font-medium text-gray-600">
                          Save details for faster checkout
                        </span>
                      </button>

                      {formError && (
                        <p className="text-xs font-bold text-red-600">{formError}</p>
                      )}

                      {/* Primary Pay CTA Button */}
                      <motion.button
                        type="submit"
                        disabled={submitting}
                        whileTap={{ scale: 0.985 }}
                        className="btn-sheen flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#045218] to-[#023F12] text-[15px] font-bold text-white shadow-[0_12px_28px_rgba(2,63,18,0.28)] hover:brightness-105 transition-all disabled:opacity-60 cursor-pointer"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Processing...</span>
                          </>
                        ) : (
                          <span>
                            {paymentMethod === 'cod'
                              ? `Confirm Order · ${formatCurrency(total, currency)}`
                              : `Pay ${formatCurrency(total, currency)}`}
                          </span>
                        )}
                      </motion.button>
                    </div>

                    {/* RIGHT COLUMN: Live-Switching JazzCash, Easypaisa, Bank & Card Showcase */}
                    <div className="lg:col-span-6">
                      {(() => {
                        const activeCard =
                          CARD_VISUALS.find((c) => c.id === paymentMethod) || CARD_VISUALS[0];
                        const activeBank =
                          PAKISTAN_BANK_CARDS.find((b) => b.id === selectedBankId) || PAKISTAN_BANK_CARDS[0];
                        const previewKey =
                          paymentMethod === 'ibft' ? `ibft-${activeBank.id}` : activeCard.id;
                        const previewGradient =
                          paymentMethod === 'ibft' ? activeBank.gradient : activeCard.gradient;
                        const previewTitle =
                          paymentMethod === 'ibft' ? activeBank.shortName : activeCard.cardTitle;
                        const previewSubtitle =
                          paymentMethod === 'ibft'
                            ? `${activeBank.name} · IBFT / Raast`
                            : activeCard.subtitle(phone, cardNumber, cardExpiry);
                        const previewTag =
                          paymentMethod === 'ibft' ? activeBank.tag : activeCard.tag;

                        return (
                          <div className="rounded-[24px] border border-white/10 bg-[#121418] p-5 text-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
                            {/* Header Row: Payment Method + Animated Total */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-bold tracking-tight text-white/95">
                                Payment card
                              </span>
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-[11px] font-medium text-white/50">Total</span>
                                <AnimatedPriceText
                                  value={formatCurrency(total, currency)}
                                  className="text-[16px] font-extrabold text-white"
                                />
                              </div>
                            </div>

                            {/* 3D Flipping Holographic Payment Card Preview */}
                            <div className="my-4" style={{ perspective: '900px' }}>
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={previewKey}
                                  initial={{ opacity: 0, rotateY: -22, scale: 0.94 }}
                                  animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                                  exit={{ opacity: 0, rotateY: 22, scale: 0.94 }}
                                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                                  style={{
                                    background: previewGradient,
                                    transformStyle: 'preserve-3d',
                                  }}
                                  className="relative mx-auto aspect-[1.72/1] w-full max-w-[330px] overflow-hidden rounded-2xl border border-white/20 p-4 shadow-[0_18px_38px_rgba(0,0,0,0.48)] flex flex-col justify-between"
                                >
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/20 blur-2xl"
                                  />

                                  <div className="relative z-10 flex items-center justify-between">
                                    <span className="text-xs font-extrabold tracking-wide text-white drop-shadow-xs">
                                      {previewTitle}
                                    </span>
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-white/75">
                                      Karar Matab
                                    </span>
                                  </div>

                                  <div className="relative z-10 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <div className="h-6 w-8 rounded-md border border-white/35 bg-gradient-to-br from-white/30 to-white/10 shadow-inner" />
                                      <Wifi className="h-4 w-4 rotate-90 text-white/80" />
                                    </div>
                                    {paymentMethod === 'ibft' && activeBank.brandIcon === 'ubl' ? (
                                      <UblBankBrandIcon className="h-11 w-[84px] shrink-0 overflow-hidden rounded-xl shadow-[0_6px_16px_rgba(0,0,0,0.35)] ring-1 ring-white/40" />
                                    ) : paymentMethod === 'ibft' && activeBank.logoUrl ? (
                                      <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-white px-2.5 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.35)] ring-1 ring-white/50">
                                        <img
                                          src={activeBank.logoUrl}
                                          alt={activeBank.shortName}
                                          referrerPolicy="no-referrer"
                                          className="h-5 w-auto max-w-[82px] object-contain"
                                        />
                                      </span>
                                    ) : paymentMethod === 'ibft' && activeBank.id !== 'meezan' ? (
                                      <span
                                        style={{ backgroundColor: activeBank.accentBg }}
                                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/35 text-[11px] font-black tracking-tight text-white shadow-[0_6px_16px_rgba(0,0,0,0.35)]"
                                      >
                                        {activeBank.code}
                                      </span>
                                    ) : (
                                      <PaymentCardBrandBadge
                                        method={activeCard.id}
                                        className="h-11 w-11 shrink-0"
                                      />
                                    )}
                                  </div>

                                  <div className="relative z-10 flex items-end justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="truncate text-[11.5px] font-bold text-white/95">
                                        {name.trim() || 'Valued Customer'}
                                      </p>
                                      <p className="text-[10px] font-medium text-white/75 tabular-nums truncate">
                                        {previewSubtitle}
                                      </p>
                                    </div>
                                    <span className="shrink-0 text-[10.5px] font-black tracking-[0.12em] text-white/95">
                                      {previewTag}
                                    </span>
                                  </div>
                                </motion.div>
                              </AnimatePresence>
                            </div>

                            {/* Interactive Selectable Card Options (JazzCash / Easypaisa / Bank / Card / COD) */}
                            <div className="space-y-1.5">
                              {CARD_VISUALS.map((cardOpt) => {
                                const isSelected = cardOpt.id === paymentMethod;
                                const isBankRow = cardOpt.id === 'ibft';
                                return (
                                  <div key={cardOpt.id} className="space-y-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPaymentMethod(cardOpt.id);
                                        setFormError(null);
                                      }}
                                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-white/12 ring-1 ring-white/25'
                                          : 'hover:bg-white/6'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {isBankRow && isSelected && activeBank.brandIcon === 'ubl' ? (
                                          <UblBankBrandIcon className="h-6 w-11 shrink-0 overflow-hidden rounded-md shadow-xs ring-1 ring-white/30" />
                                        ) : isBankRow && isSelected && activeBank.logoUrl ? (
                                          <span className="flex h-6 w-9 shrink-0 items-center justify-center rounded-md bg-white px-1 py-0.5 shadow-xs">
                                            <img
                                              src={activeBank.logoUrl}
                                              alt={activeBank.shortName}
                                              referrerPolicy="no-referrer"
                                              className="h-3.5 w-auto object-contain"
                                            />
                                          </span>
                                        ) : (
                                          <PaymentCardBrandBadge
                                            method={cardOpt.id}
                                            className={isBankRow ? 'h-6 w-6 shrink-0 mx-0.5' : 'h-6 w-7 shrink-0 rounded-md p-0.5'}
                                          />
                                        )}
                                        <div className="min-w-0">
                                          <p className="truncate text-xs font-bold text-white leading-tight">
                                            {isBankRow && isSelected
                                              ? `Bank Card · ${activeBank.shortName}`
                                              : cardOpt.title}
                                          </p>
                                          <p className="truncate text-[10px] text-white/55">
                                            {isBankRow
                                              ? `${PAKISTAN_BANK_CARDS.length} banks available · Tap to choose`
                                              : cardOpt.subtitle(phone, cardNumber, cardExpiry)}
                                          </p>
                                        </div>
                                      </div>

                                      <span
                                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-all ${
                                          isSelected
                                            ? 'bg-white text-[#121418]'
                                            : 'border border-white/25 bg-transparent'
                                        }`}
                                      >
                                        {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                                      </span>
                                    </button>

                                    {/* Expandable Grid of ALL Bank Cards directly underneath Bank Card */}
                                    <AnimatePresence initial={false}>
                                      {isBankRow && isSelected && (
                                        <motion.div
                                          key="all-bank-cards"
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: 'auto' }}
                                          exit={{ opacity: 0, height: 0 }}
                                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                                          className="overflow-hidden"
                                        >
                                          <div className="grid grid-cols-2 gap-2 pt-1 pb-1.5">
                                            {PAKISTAN_BANK_CARDS.map((bank) => {
                                              const bankActive = selectedBankId === bank.id;
                                              return (
                                                <button
                                                  key={bank.id}
                                                  type="button"
                                                  onClick={() => {
                                                    setSelectedBankId(bank.id);
                                                    setPaymentMethod('ibft');
                                                    setFormError(null);
                                                  }}
                                                  style={{ background: bank.gradient }}
                                                  className={`group relative overflow-hidden rounded-xl p-2.5 text-left border transition-all cursor-pointer ${
                                                    bankActive
                                                      ? 'border-[#4ADE80] ring-2 ring-[#4ADE80]/45 shadow-lg scale-[1.01]'
                                                      : 'border-white/15 opacity-90 hover:opacity-100 hover:border-white/40'
                                                  }`}
                                                >
                                                  <div className="flex items-center justify-between gap-1">
                                                    <span className="truncate text-[10.5px] font-extrabold text-white">
                                                      {bank.shortName}
                                                    </span>
                                                    <span
                                                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                                                        bankActive
                                                          ? 'bg-[#4ADE80] text-[#052E16]'
                                                          : 'border border-white/40'
                                                      }`}
                                                    >
                                                      {bankActive && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                                                    </span>
                                                  </div>
                                                  <div className="mt-2.5 flex items-end justify-between gap-1">
                                                    <div className="h-3.5 w-5 rounded-[3px] border border-white/40 bg-white/20" />
                                                    {bank.brandIcon === 'ubl' ? (
                                                      <UblBankBrandIcon className="h-[22px] w-11 shrink-0 overflow-hidden rounded-md shadow-xs ring-1 ring-white/35" />
                                                    ) : bank.logoUrl ? (
                                                      <span className="flex h-5 items-center justify-center rounded-md bg-white/95 px-1.5 py-0.5 shadow-xs">
                                                        <img
                                                          src={bank.logoUrl}
                                                          alt={bank.shortName}
                                                          referrerPolicy="no-referrer"
                                                          className="h-3 w-auto object-contain"
                                                        />
                                                      </span>
                                                    ) : (
                                                      <span className="text-[9.5px] font-black tracking-wider text-white/90">
                                                        {bank.code}
                                                      </span>
                                                    )}
                                                  </div>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Compact Order Items, Shipping & Promo Strip */}
                            <div className="mt-4 rounded-2xl border border-white/10 bg-white/6 p-3.5 space-y-2.5 text-xs">
                              <div className="flex items-center justify-between text-[11px] text-white/70">
                                <span className="truncate font-semibold text-white/90">
                                  {bagCount} {bagCount === 1 ? 'item' : 'items'} · {items[0]?.title}
                                  {items.length > 1 ? ` +${items.length - 1} more` : ''}
                                </span>
                                <span className="shrink-0 font-bold text-white tabular-nums">
                                  {formatCurrency(subtotal, currency)}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setShippingMethod('standard')}
                                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold transition-all cursor-pointer ${
                                    shippingMethod === 'standard'
                                      ? 'border-[#4ADE80]/60 bg-white/12 text-white'
                                      : 'border-white/10 bg-transparent text-white/60 hover:bg-white/6'
                                  }`}
                                >
                                  <span>Standard</span>
                                  <span className="tabular-nums">
                                    {subtotal >= freeDeliveryThreshold || promoRule?.type === 'freeship'
                                      ? 'FREE'
                                      : formatCurrency(standardFee, currency)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShippingMethod('express')}
                                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold transition-all cursor-pointer ${
                                    shippingMethod === 'express'
                                      ? 'border-[#4ADE80]/60 bg-white/12 text-white'
                                      : 'border-white/10 bg-transparent text-white/60 hover:bg-white/6'
                                  }`}
                                >
                                  <span>Express</span>
                                  <span className="tabular-nums">
                                    {formatCurrency(expressFee, currency)}
                                  </span>
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={promoInput}
                                  onChange={(e) => setPromoInput(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      applyPromoCode(promoInput);
                                    }
                                  }}
                                  placeholder="Promo code (e.g. KARAR20)"
                                  className="flex-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] uppercase text-white placeholder-white/40 focus:border-[#4ADE80] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => applyPromoCode(promoInput)}
                                  className="rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#121418] hover:bg-white/90 cursor-pointer"
                                >
                                  Apply
                                </button>
                              </div>
                              {promoError && (
                                <p className="text-[10.5px] font-semibold text-red-400">
                                  {promoError}
                                </p>
                              )}
                              {promoDiscount > 0 && appliedPromo && (
                                <div className="flex items-center justify-between text-[11px] font-semibold text-[#4ADE80]">
                                  <span>Discount ({appliedPromo})</span>
                                  <span className="tabular-nums">
                                    -{formatCurrency(promoDiscount, currency)}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
