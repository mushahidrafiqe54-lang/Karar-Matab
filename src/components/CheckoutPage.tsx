import React, { useState } from 'react';
import {
  ArrowLeft,
  UserCheck,
  ShieldCheck,
  Truck,
  RotateCcw,
  Check,
  CheckCircle2,
  Banknote,
  Smartphone,
  CreditCard,
  ChevronRight,
  MessageCircle,
  PackageCheck,
  Plus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CartEntry, OrderRecord } from './CartDrawer';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import {
  CouponRecord,
  SavedAddress,
  StoreSettings,
  UserSession,
} from '../types/store';
import { formatCurrency } from '../i18n/translations';
import { ThermalReceiptPrinter } from './ThermalReceiptPrinter';
import { PaymentMethodModal, PaymentMethodId } from './PaymentMethodModal';
import { PaymentCardBrandBadge } from './PaymentBrandIcons';
import { PeelCodeSticker } from './PeelCodeSticker';

interface CheckoutPageProps {
  items: CartEntry[];
  appliedPromo: string | null;
  session?: UserSession | null;
  savedAddresses?: SavedAddress[];
  settings?: StoreSettings;
  coupons?: CouponRecord[];
  onApplyPromo: (code: string | null) => void;
  onAddSampleItem: () => void;
  onOrderCreated: (order: OrderRecord) => void;
  onClearCart: () => void;
  onBackHome: () => void;
  onOpenTrackModal: (trackingId?: string) => void;
}

const DEFAULT_COUPONS: CouponRecord[] = [
  { code: 'HIKMAT10', type: 'percent', value: 10, active: true },
  { code: 'KARAR20', type: 'percent', value: 20, active: true },
  { code: 'KARAR200', type: 'flat', value: 200, active: true },
  { code: 'FREESHIP', type: 'freeship', value: 200, active: true },
];

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  items,
  appliedPromo,
  session,
  savedAddresses = [],
  settings,
  coupons,
  onApplyPromo,
  onAddSampleItem,
  onOrderCreated,
  onClearCart,
  onBackHome,
  onOpenTrackModal,
}) => {
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState(defaultAddr?.email || session?.email || '');
  const [phone, setPhone] = useState(defaultAddr?.phone || session?.phone || '');
  const [fullName, setFullName] = useState(defaultAddr?.fullName || session?.name || '');
  const [address1, setAddress1] = useState(defaultAddr?.addressLine1 || '');
  const [address2, setAddress2] = useState(defaultAddr?.addressLine2 || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [province, setProvince] = useState(defaultAddr?.province || 'Punjab');
  const [zip, setZip] = useState(defaultAddr?.postalCode || '');
  const [country, setCountry] = useState(defaultAddr?.country || 'Pakistan');

  const [sameBilling, setSameBilling] = useState(true);
  const [billingName, setBillingName] = useState('');
  const [billingAddress1, setBillingAddress1] = useState('');
  const [billingCity, setBillingCity] = useState('');

  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('jazzcash');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [tidRef, setTidRef] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [sendWhatsappImmediately, setSendWhatsappImmediately] = useState(true);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState(appliedPromo || '');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const currency = settings?.currency || 'PKR';
  const freeThreshold = settings?.freeShippingThreshold ?? 2000;
  const stdFee = settings?.standardShippingFee ?? 200;
  const expFee = settings?.expressShippingFee ?? 350;
  const taxRate = settings?.taxRate ?? 0;

  const activeCoupons = coupons && coupons.length > 0 ? coupons : DEFAULT_COUPONS;
  const rule = appliedPromo
    ? activeCoupons.find((c) => c.code.toUpperCase() === appliedPromo.toUpperCase()) || null
    : null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const promoDiscount =
    rule?.type === 'percent'
      ? Math.round((subtotal * rule.value) / 100)
      : rule?.type === 'flat'
      ? Math.min(subtotal, rule.value)
      : 0;

  const isStandardFree = subtotal >= freeThreshold || rule?.type === 'freeship';
  const shippingFee =
    items.length === 0
      ? 0
      : shippingMethod === 'express'
      ? expFee
      : isStandardFree
      ? 0
      : stdFee;

  const taxableBase = Math.max(0, subtotal - promoDiscount);
  const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100) : 0;
  const total = Math.max(0, taxableBase + taxAmount + shippingFee);

  const applySavedAddress = (addr: SavedAddress) => {
    setFullName(addr.fullName);
    setPhone(addr.phone);
    if (addr.email) setEmail(addr.email);
    setAddress1(addr.addressLine1);
    setAddress2(addr.addressLine2 || '');
    setCity(addr.city);
    setProvince(addr.province || 'Punjab');
    setZip(addr.postalCode || '');
    setCountry(addr.country || 'Pakistan');
  };

  const handlePlaceOrder = async (methodOverride?: PaymentMethodId) => {
    if (submittingOrder) return;
    const activeMethod = methodOverride || paymentMethod;
    const cleanName = fullName.trim();
    const cleanPhone = (phone.trim() || paymentPhone.trim());
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const cleanEmail = email.trim();
    const cleanAddr1 = address1.trim();

    if (cleanName.length < 2) {
      setPaymentModalOpen(false);
      setPaymentError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setPaymentModalOpen(false);
      setPaymentError('Please enter a valid phone number (7 to 15 digits).');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setPaymentModalOpen(false);
      setPaymentError('Please enter a valid email address.');
      return;
    }
    if (cleanAddr1.length < 4) {
      setPaymentModalOpen(false);
      setPaymentError('Please enter your complete street delivery address.');
      return;
    }

    setPaymentError(null);
    setSubmittingOrder(true);
    const shippingFull = `${cleanAddr1}${address2 ? `, ${address2.trim()}` : ''}, ${city.trim() || 'Lahore'}, ${province}`;
    const billingFull = sameBilling
      ? shippingFull
      : `${billingName.trim() || cleanName}, ${billingAddress1.trim()}, ${billingCity.trim() || city.trim()}`;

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
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          shippingAddress: shippingFull,
          billingAddress: billingFull,
          shippingMethod,
          paymentMethod: activeMethod,
          couponCode: appliedPromo || '',
          items,
        }),
      });
      const respData = await resp.json().catch(() => ({}));
      if (!resp.ok || !respData?.trackingId) {
        setPaymentModalOpen(false);
        setSubmittingOrder(false);
        setPaymentError(respData.error || 'Could not place your order. Please verify your cart and details.');
        return;
      }
      createdOrder = respData as OrderRecord;
    } catch {
      setPaymentModalOpen(false);
      setSubmittingOrder(false);
      setPaymentError('Network error while submitting your order. Please try again.');
      return;
    }

    const newOrder: OrderRecord = {
      ...createdOrder,
      items: createdOrder.items?.length ? createdOrder.items : [...items],
      paymentMethod: createdOrder.paymentMethod || activeMethod,
      subtotal: createdOrder.subtotal ?? subtotal,
      shippingFee: createdOrder.shippingFee ?? shippingFee,
      discountAmount: createdOrder.discountAmount ?? promoDiscount,
    };

    setPaymentModalOpen(false);
    onOrderCreated(newOrder);
    setPlacedOrder(newOrder);
    onClearCart();
    onApplyPromo(null);
    setSubmittingOrder(false);
  };

  if (placedOrder) {
    const paymentTextMap: Record<PaymentMethodId, string> = {
      cod: 'Cash on Delivery',
      jazzcash: 'Paid via JazzCash',
      easypaisa: 'Paid via Easypaisa',
      ibft: 'Paid via Bank Transfer',
      card: 'Paid by card',
    };
    const resolvedMethodKey = String(placedOrder.paymentMethod || paymentMethod).toLowerCase() as PaymentMethodId;
    const receiptPaymentLabel = paymentTextMap[resolvedMethodKey] || placedOrder.paymentMethod || 'Cash on Delivery';

    return (
      <div className="bg-white pb-14">
        <div className="border-b border-gray-200 bg-[#F7FAF7] px-4 py-2.5">
          <div className="mx-auto flex max-w-[1040px] items-center justify-between text-xs">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 font-bold text-[#023F12] hover:text-[#0AA725]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </button>
            <span className="font-semibold text-gray-500">
              Home / <strong className="text-[#023F12]">Order Confirmed</strong>
            </span>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[960px] px-4 pt-8 sm:pt-10"
        >
          <div className="grid grid-cols-1 gap-7 md:grid-cols-12 items-center">
            {/* Left Confirmation Summary Card */}
            <div className="md:col-span-7 rounded-2xl border border-[#CBE7C8] bg-[#F6FCF5] p-6 sm:p-8 text-center shadow-sm">
              <CheckCircle2 className="mx-auto h-14 w-14 text-[#0AA725]" />
              <h1 className="mt-3 text-2xl font-extrabold text-[#142314]">
                Order Confirmed!
              </h1>
              <p className="mt-1.5 text-sm text-gray-600">
                JazakAllah, <strong>{placedOrder.customerName}</strong>. Your Karar Matab herbal package is scheduled for dispatch.
              </p>
              <div className="mt-5 rounded-xl border border-gray-200 bg-white p-4 text-left text-xs space-y-2">
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Tracking Numbers (3)</span>
                    <span className="font-extrabold text-[#024414] tabular-nums">
                      {placedOrder.trackingId}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {[1, 2, 3].map((slot) => {
                      const code = `${placedOrder.trackingId.replace(/-[123]$/, '')}-${slot}`;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onOpenTrackModal(code)}
                          className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold tabular-nums transition-colors cursor-pointer ${
                            slot === 3
                              ? 'border-[#2563EB]/30 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#2563EB] hover:text-white'
                              : 'border-[#CBE7C8] bg-[#EFF9EE] text-[#024414] hover:bg-[#024414] hover:text-white'
                          }`}
                        >
                          {code}
                          {slot === 3 ? ' · Home' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Customer Name</span>
                  <span className="font-bold text-gray-900">
                    {placedOrder.customerName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Phone Number</span>
                  <span className="font-bold text-gray-900 tabular-nums">
                    {placedOrder.phone}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Delivery To</span>
                  <span className="font-semibold text-gray-800 text-right max-w-[260px]">
                    {placedOrder.address}
                  </span>
                </div>
                <div className="flex justify-between border-t border-gray-100 pt-2">
                  <span className="font-bold text-gray-700">Total Price</span>
                  <span className="text-sm font-extrabold text-[#024414] tabular-nums">
                    {formatCurrency(placedOrder.total, currency)}
                  </span>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenTrackModal(placedOrder.trackingId)}
                  className="btn-sheen inline-flex items-center gap-1.5 rounded-xl bg-[#024414] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#055a1c]"
                >
                  <PackageCheck className="h-4 w-4 text-[#FACC15]" />
                  Track Package Status
                </button>
                <button
                  type="button"
                  onClick={onBackHome}
                  className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-xs font-bold text-[#142314] hover:border-[#024414]"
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

            {/* Right Animated Thermal Receipt Printer */}
            <div className="md:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-[#09180D] px-5 py-8 shadow-lg">
              <ThermalReceiptPrinter
                order={placedOrder}
                currency={currency}
                paymentLabel={receiptPaymentLabel}
                autoPrint
              />
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="bg-white pb-14">
      {/* Breadcrumb Bar */}
      <div className="border-b border-gray-200 bg-[#F7FAF7] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-4 text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 font-bold text-[#023F12] hover:text-[#0AA725]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
          <span className="font-semibold text-gray-500">
            Home / <strong className="text-[#023F12]">Checkout</strong>
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-[1160px] px-4 pt-7">
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
          {/* Left Column: Checkout Form & Stepper */}
          <div className={step === 2 ? 'lg:col-span-8' : 'lg:col-span-7'}>
            {/* Title + Guest / Registered Checkout Pill */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#142314]">
                  Checkout
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE7C8] bg-[#EFF9EE] px-3 py-1 text-xs font-bold text-[#024414]">
                  <UserCheck className="h-3.5 w-3.5" />
                  {session
                    ? `Signed In: ${session.name}`
                    : 'Guest Checkout (No Account Needed)'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenTrackModal()}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-[#024414] hover:border-[#024414] hover:bg-[#F7FAF7] transition-colors"
              >
                <PackageCheck className="h-3.5 w-3.5 text-[#0AA725]" />
                Track Order ID
              </button>
            </div>

            {/* 3-Step Indicator: 1 Shipping — 2 Payment — 3 Review */}
            <div className="mt-5 flex items-center gap-2.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center gap-2 shrink-0"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    step >= 1
                      ? 'bg-[#024414] text-white'
                      : 'border border-gray-300 text-gray-500'
                  }`}
                >
                  {step > 1 ? <Check className="h-3.5 w-3.5" /> : '1'}
                </span>
                <span className={step === 1 ? 'text-[#024414]' : 'text-gray-700'}>
                  Shipping
                </span>
              </button>

              <span className="h-[1px] flex-1 bg-gray-200" />

              <button
                type="button"
                onClick={() => {
                  if (fullName.trim() && phone.trim() && address1.trim() && city.trim()) {
                    if (!paymentPhone && phone) setPaymentPhone(phone);
                    setStep(2);
                  }
                }}
                className="flex items-center gap-2 shrink-0"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    step >= 2
                      ? 'bg-[#024414] text-white'
                      : 'border border-gray-300 bg-white text-gray-500'
                  }`}
                >
                  {step > 2 ? <Check className="h-3.5 w-3.5" /> : '2'}
                </span>
                <span className={step === 2 ? 'text-[#024414]' : 'text-gray-500'}>
                  Payment
                </span>
              </button>

              <span className="h-[1px] flex-1 bg-gray-200" />

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    step === 3
                      ? 'bg-[#024414] text-white'
                      : 'border border-gray-300 bg-white text-gray-500'
                  }`}
                >
                  3
                </span>
                <span className={step === 3 ? 'text-[#024414]' : 'text-gray-500'}>
                  Review
                </span>
              </div>
            </div>

            {step === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!paymentPhone && phone) setPaymentPhone(phone);
                  setStep(2);
                }}
                className="mt-6"
              >
                {savedAddresses.length > 0 && (
                  <div className="mb-5 rounded-xl border border-[#CBE7C8] bg-[#F6FCF5] p-3.5">
                    <p className="text-xs font-extrabold text-[#024414] mb-2">
                      Saved Delivery Addresses ({savedAddresses.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => applySavedAddress(addr)}
                          className="rounded-lg border border-[#0AA725]/40 bg-white px-3 py-1.5 text-left text-xs hover:border-[#024414] hover:bg-[#EFF9EE] transition-colors"
                        >
                          <span className="font-extrabold text-[#024414]">{addr.label}: </span>
                          <span className="text-gray-700">
                            {addr.addressLine1}, {addr.city}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Contact Information */}
                <h2 className="text-sm font-extrabold text-[#142314] mb-2.5">
                  Contact Information
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                    <label className="block text-[11px] font-semibold text-gray-600">
                      Email address (for order confirmation email)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="youremail@example.com"
                      className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                    <label className="block text-[11px] font-semibold text-gray-600">
                      Mobile / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Shipping Address */}
                <h2 className="mt-6 text-sm font-extrabold text-[#142314] mb-2.5">
                  Shipping Address
                </h2>
                <div className="space-y-3">
                  <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                    <label className="block text-[11px] font-semibold text-gray-600">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Muhammad Ahmed"
                      className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                    />
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                    <label className="block text-[11px] font-semibold text-gray-600">
                      Address Line 1 *
                    </label>
                    <input
                      type="text"
                      required
                      value={address1}
                      onChange={(e) => setAddress1(e.target.value)}
                      placeholder="House number and street name"
                      className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                    />
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                    <label className="block text-[11px] font-semibold text-gray-600">
                      Address Line 2 (Optional)
                    </label>
                    <input
                      type="text"
                      value={address2}
                      onChange={(e) => setAddress2(e.target.value)}
                      placeholder="Apartment, sector, landmark, etc."
                      className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                      <label className="block text-[11px] font-semibold text-gray-600">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Islamabad, Lahore..."
                        className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                      />
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                      <label className="block text-[11px] font-semibold text-gray-600">
                        State / Province
                      </label>
                      <select
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        className="mt-0.5 w-full bg-transparent text-sm font-semibold text-[#142314] focus:outline-none"
                      >
                        <option value="Punjab">Punjab</option>
                        <option value="Sindh">Sindh</option>
                        <option value="Islamabad Capital Territory">Islamabad Capital Territory</option>
                        <option value="Khyber Pakhtunkhwa">Khyber Pakhtunkhwa</option>
                        <option value="Balochistan">Balochistan</option>
                        <option value="Azad Kashmir">Azad Kashmir</option>
                        <option value="Gilgit-Baltistan">Gilgit-Baltistan</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                      <label className="block text-[11px] font-semibold text-gray-600">
                        ZIP / Postal Code
                      </label>
                      <input
                        type="text"
                        value={zip}
                        onChange={(e) => setZip(e.target.value)}
                        placeholder="e.g. 44000"
                        className="mt-0.5 w-full bg-transparent text-sm text-[#142314] placeholder-gray-400 focus:outline-none"
                      />
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 focus-within:border-[#024414] transition-colors">
                      <label className="block text-[11px] font-semibold text-gray-600">
                        Country
                      </label>
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="mt-0.5 w-full bg-transparent text-sm font-semibold text-[#142314] focus:outline-none"
                      >
                        <option value="Pakistan">Pakistan</option>
                        <option value="United Arab Emirates">United Arab Emirates</option>
                        <option value="Saudi Arabia">Saudi Arabia</option>
                        <option value="United Kingdom">United Kingdom</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Billing Address Toggle */}
                <div className="mt-5 rounded-xl border border-gray-200 bg-[#F9FCF8] p-3.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#142314]">
                    <input
                      type="checkbox"
                      checked={sameBilling}
                      onChange={(e) => setSameBilling(e.target.checked)}
                      className="h-4 w-4 accent-[#024414]"
                    />
                    <span>Billing address is the same as shipping address</span>
                  </label>

                  {!sameBilling && (
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={billingName}
                        onChange={(e) => setBillingName(e.target.value)}
                        placeholder="Billing Full Name *"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-[#024414] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={billingAddress1}
                        onChange={(e) => setBillingAddress1(e.target.value)}
                        placeholder="Billing Street Address *"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-[#024414] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={billingCity}
                        onChange={(e) => setBillingCity(e.target.value)}
                        placeholder="Billing City *"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-[#024414] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Shipping Method */}
                <h2 className="mt-6 text-sm font-extrabold text-[#142314] mb-2.5">
                  Shipping Method
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setShippingMethod('standard')}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-all ${
                      shippingMethod === 'standard'
                        ? 'border-[#024414] bg-[#EFF9EE]/50 ring-1 ring-[#024414]'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <span className="text-xs font-extrabold text-[#142314]">
                      Standard Courier (2–4 Days)
                    </span>
                    <span className="text-xs font-extrabold text-[#024414] tabular-nums shrink-0">
                      {isStandardFree ? 'FREE' : formatCurrency(stdFee, currency)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShippingMethod('express')}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-all ${
                      shippingMethod === 'express'
                        ? 'border-[#024414] bg-[#EFF9EE]/50 ring-1 ring-[#024414]'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <span className="text-xs font-extrabold text-[#142314]">
                      Express Next-Day Dispatch
                    </span>
                    <span className="text-xs font-extrabold text-[#142314] tabular-nums shrink-0">
                      {formatCurrency(expFee, currency)}
                    </span>
                  </button>
                </div>

                <button
                  type="submit"
                  className="btn-sheen mt-6 w-full rounded-xl bg-[#024414] px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#055a1c] transition-colors"
                >
                  Continue to Payment →
                </button>
              </form>
            )}

            {step === 2 && (() => {
              const paymentOptions: {
                id: Exclude<PaymentMethodId, 'cod'>;
                title: string;
                subtitle: string;
                badge: string;
                pillLabel: string;
                icon: 'phone' | 'bank' | 'card';
              }[] = [
                {
                  id: 'jazzcash',
                  title: 'JazzCash',
                  subtitle: 'Instant Wallet (+92 300 1234567)',
                  badge: 'JC',
                  pillLabel: 'JazzCash',
                  icon: 'phone',
                },
                {
                  id: 'easypaisa',
                  title: 'Easypaisa',
                  subtitle: 'Instant Wallet (+92 300 1234567)',
                  badge: 'EP',
                  pillLabel: 'Easypaisa',
                  icon: 'phone',
                },
                {
                  id: 'ibft',
                  title: 'Bank Transfer (IBFT)',
                  subtitle: 'Meezan Bank · Karar Matab',
                  badge: 'IBFT',
                  pillLabel: 'IBFT',
                  icon: 'bank',
                },
                {
                  id: 'card',
                  title: 'Debit / Credit Card',
                  subtitle: 'Visa · Mastercard · PayPak',
                  badge: 'CARD',
                  pillLabel: 'VISA',
                  icon: 'card',
                },
              ];

              const validatePayment = () => {
                if (paymentMethod === 'cod') {
                  setPaymentError(null);
                  return true;
                }
                if (!fullName.trim()) {
                  setPaymentError('Please enter your full name.');
                  return false;
                }
                if (!paymentPhone.trim()) {
                  setPaymentError('Please enter your mobile / account number.');
                  return false;
                }
                if (paymentMethod === 'card') {
                  if (!cardNumber.trim() || !cardExpiry.trim() || !cardCvc.trim()) {
                    setPaymentError('Please enter your card number, expiry date, and CVC.');
                    return false;
                  }
                }
                setPaymentError(null);
                return true;
              };

              const numberFieldLabel =
                paymentMethod === 'jazzcash'
                  ? 'YOUR JAZZCASH MOBILE NUMBER *'
                  : paymentMethod === 'easypaisa'
                  ? 'YOUR EASYPAISA MOBILE NUMBER *'
                  : paymentMethod === 'ibft'
                  ? 'YOUR MOBILE / BANK ACCOUNT NUMBER *'
                  : 'YOUR MOBILE / WHATSAPP NUMBER *';

              return (
                <div className="mt-6">
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-start">
                    {/* Left Payment Options List */}
                    <div className="md:col-span-6 space-y-3">
                      <p className="text-xs leading-relaxed text-gray-600">
                        Choose how you want to pay online, add your number on the card, and send your order immediately.
                      </p>

                      <div className="space-y-2.5">
                        {paymentOptions.map((opt) => {
                          const active = paymentMethod === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPaymentMethod(opt.id);
                                setPaymentError(null);
                              }}
                              className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all ${
                                active
                                  ? 'border-[#024414] bg-[#E8F4E9] shadow-xs'
                                  : 'border-gray-200 bg-white hover:border-[#024414]/40'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {opt.id === 'jazzcash' || opt.id === 'easypaisa' || opt.id === 'ibft' || opt.id === 'card' ? (
                                  <PaymentCardBrandBadge
                                    method={opt.id}
                                    className="h-9 w-9 shrink-0 rounded-xl"
                                  />
                                ) : (
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                                      active
                                        ? 'bg-[#024414] text-[#FACC15]'
                                        : 'bg-[#EFF6EF] text-[#024414]'
                                    }`}
                                  >
                                    {opt.icon === 'bank' && <Banknote className="h-4 w-4" />}
                                    {opt.icon === 'card' && <CreditCard className="h-4 w-4" />}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="text-sm font-extrabold text-[#024414] leading-tight">
                                    {opt.title}
                                  </p>
                                  <p className="mt-0.5 truncate text-[11px] text-gray-500">
                                    {opt.subtitle}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#024414]">
                                  {opt.badge}
                                </span>
                                <ChevronRight className="h-4 w-4 text-gray-400" />
                              </div>
                            </button>
                          );
                        })}

                        {/* Optional Cash on Delivery selector */}
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod('cod');
                            setPaymentError(null);
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                            paymentMethod === 'cod'
                              ? 'border-[#024414] bg-[#E8F4E9] shadow-xs'
                              : 'border-gray-200 bg-white hover:border-[#024414]/40'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <PaymentCardBrandBadge
                              method="cod"
                              className="h-8 w-8 shrink-0 rounded-xl p-1"
                            />
                            <div>
                              <p className="text-xs font-extrabold text-[#024414]">
                                Cash on Delivery (COD)
                              </p>
                              <p className="text-[11px] text-gray-500">
                                Pay in cash when your rider delivers
                              </p>
                            </div>
                          </div>
                          <span className="rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#024414]">
                            COD
                          </span>
                        </button>
                      </div>

                      {/* WhatsApp checkbox */}
                      <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-gray-700 select-none">
                        <input
                          type="checkbox"
                          checked={sendWhatsappImmediately}
                          onChange={(e) => setSendWhatsappImmediately(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#14AE3E]"
                        />
                        <span>Send confirmation &amp; number on WhatsApp immediately</span>
                      </label>

                      {paymentError && (
                        <p className="text-xs font-bold text-red-600">{paymentError}</p>
                      )}

                      {/* Bottom Proceed Payment + Security */}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="rounded-full border border-gray-300 bg-white px-4 py-2.5 text-xs font-bold text-[#142314] hover:border-[#024414]"
                        >
                          ← Back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (validatePayment()) setStep(3);
                          }}
                          className="rounded-full border border-[#024414]/40 bg-[#E8F4E9] px-5 py-2.5 text-xs font-extrabold text-[#024414] hover:bg-[#024414] hover:text-white transition-colors"
                        >
                          Proceed Payment
                        </button>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                          <ShieldCheck className="h-4 w-4 text-[#024414]" />
                          100% Secure Unani Checkout
                        </span>
                      </div>
                    </div>

                    {/* Right Dark-Green Interactive Payment Card */}
                    <div className="md:col-span-6">
                      <motion.div
                        key={paymentMethod}
                        initial={{ opacity: 0.9, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22 }}
                        className="flex overflow-hidden rounded-2xl bg-[#044717] text-white shadow-xl"
                      >
                        <div className="flex-1 p-5 sm:p-6">
                          {/* Top Pill Tabs */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {paymentOptions.map((pill) => {
                                const isActive = paymentMethod === pill.id;
                                return (
                                  <button
                                    key={pill.id}
                                    type="button"
                                    onClick={() => {
                                      setPaymentMethod(pill.id);
                                      setPaymentError(null);
                                    }}
                                    className={`rounded px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                                      isActive
                                        ? 'bg-[#D9B65B] text-[#142314]'
                                        : 'bg-[#EFF9EE] text-[#024414] hover:bg-white'
                                    }`}
                                  >
                                    {pill.pillLabel}
                                  </button>
                                );
                              })}
                            </div>

                            {(paymentMethod === 'jazzcash' || paymentMethod === 'easypaisa' || paymentMethod === 'card' || paymentMethod === 'cod') && (
                              <PaymentCardBrandBadge
                                method={paymentMethod}
                                className="h-9 w-9 shrink-0"
                              />
                            )}
                            {paymentMethod === 'ibft' && (
                              <div className="flex items-center gap-2">
                                <PaymentCardBrandBadge
                                  method="ibft"
                                  className="h-8 w-8 shrink-0"
                                />
                                <span className="text-xs font-bold text-[#D9B65B]">
                                  Meezan Bank Ltd
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Destination Info */}
                          {paymentMethod !== 'ibft' && (
                            <p className="mt-2 text-xs font-bold text-[#D9B65B]">
                              {paymentMethod === 'cod'
                                ? 'Cash on Delivery: Pay at your doorstep'
                                : 'Send to: +92 300 1234567'}
                            </p>
                          )}

                          {/* Card Inputs */}
                          <div className="mt-5 space-y-4">
                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                YOUR FULL NAME *
                              </label>
                              <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. Muhammad Ahmed"
                                className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                {numberFieldLabel}
                              </label>
                              <input
                                type="text"
                                value={paymentPhone}
                                onChange={(e) => setPaymentPhone(e.target.value)}
                                placeholder="3019249721"
                                className="mt-1 w-full border-b border-[#D9B65B]/70 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none tabular-nums"
                              />
                            </div>

                            {paymentMethod === 'card' ? (
                              <>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                    CARD NUMBER *
                                  </label>
                                  <input
                                    type="text"
                                    value={cardNumber}
                                    onChange={(e) => setCardNumber(e.target.value)}
                                    placeholder="4532 •••• •••• 1234"
                                    className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none tabular-nums"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                      EXPIRE DATE *
                                    </label>
                                    <input
                                      type="text"
                                      value={cardExpiry}
                                      onChange={(e) => setCardExpiry(e.target.value)}
                                      placeholder="MM/YY"
                                      className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                      CVC *
                                    </label>
                                    <input
                                      type="password"
                                      maxLength={4}
                                      value={cardCvc}
                                      onChange={(e) => setCardCvc(e.target.value)}
                                      placeholder="•••"
                                      className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none tabular-nums"
                                    />
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                    TID / REFERENCE (OPTIONAL)
                                  </label>
                                  <input
                                    type="text"
                                    value={tidRef}
                                    onChange={(e) => setTidRef(e.target.value)}
                                    placeholder="e.g. 1315642"
                                    className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8CE09A]">
                                    CITY
                                  </label>
                                  <input
                                    type="text"
                                    value={city}
                                    onChange={(e) => setCity(e.target.value)}
                                    placeholder="Lahore"
                                    className="mt-1 w-full border-b border-white/30 bg-transparent pb-1.5 text-sm font-bold text-white placeholder-white/45 focus:border-[#D9B65B] focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={submittingOrder}
                              onClick={() => {
                                if (validatePayment()) {
                                  setPaymentModalOpen(true);
                                }
                              }}
                              className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#14AE3E] px-4 py-3 text-center text-xs sm:text-[13px] font-extrabold text-white shadow-md hover:bg-[#119936] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
                            >
                              <MessageCircle className="h-4 w-4 shrink-0" />
                              <span>
                                {submittingOrder
                                  ? 'Placing Order...'
                                  : `Add Number & Pay Now (${formatCurrency(total, currency)})`}
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Right Card Chip Decorative Strip */}
                        <div className="hidden sm:flex w-11 shrink-0 items-center justify-center border-l border-white/10 bg-[#033B13]">
                          <div className="flex h-7 w-6 items-center justify-center rounded border border-[#D9B65B]/55">
                            <div className="h-4 w-3 border-x border-[#D9B65B]/45" />
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {step === 3 && (
              <div className="mt-6 space-y-4">
                <h2 className="text-sm font-extrabold text-[#142314]">
                  Review Your Order Details
                </h2>
                <div className="rounded-xl border border-gray-200 bg-[#F9FCF8] p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Customer</span>
                    <span className="font-bold text-[#142314]">{fullName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Phone / WhatsApp</span>
                    <span className="font-bold text-[#142314]">{paymentPhone || phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Address</span>
                    <span className="font-semibold text-[#142314] text-right max-w-[260px]">
                      {address1}, {city}, {province}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Courier</span>
                    <span className="font-bold text-[#024414]">
                      {shippingMethod === 'express'
                        ? 'Express Next-Day Dispatch'
                        : 'Standard Courier (2–4 Days)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Payment</span>
                    <span className="font-bold text-[#024414]">
                      {paymentMethod === 'jazzcash'
                        ? 'JazzCash Instant Wallet'
                        : paymentMethod === 'easypaisa'
                        ? 'Easypaisa Instant Wallet'
                        : paymentMethod === 'ibft'
                        ? 'Bank Transfer (IBFT - Meezan Bank)'
                        : paymentMethod === 'card'
                        ? `Debit / Credit Card (${cardNumber.slice(-4) || '••••'})`
                        : 'Cash on Delivery'}
                    </span>
                  </div>
                  {tidRef && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">TID / Reference</span>
                      <span className="font-bold text-[#142314] tabular-nums">{tidRef}</span>
                    </div>
                  )}
                </div>

                {paymentError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                    {paymentError}
                  </p>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl border border-gray-300 bg-white px-5 py-3 text-xs font-bold text-[#142314] hover:border-[#024414]"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    disabled={submittingOrder}
                    onClick={() => setPaymentModalOpen(true)}
                    className="btn-sheen flex-1 rounded-xl bg-[#024414] px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#055a1c] disabled:opacity-60 cursor-pointer"
                  >
                    {submittingOrder
                      ? 'Confirming Order...'
                      : `Pay & Confirm Order — ${formatCurrency(total, currency)}`}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Order Summary Card */}
          <div className={step === 2 ? 'lg:col-span-4' : 'lg:col-span-5'}>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 shadow-xs lg:sticky lg:top-6">
              <h2 className="text-lg font-extrabold text-[#142314] mb-4">Order Summary</h2>

              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-[#F9FBF9] p-4 text-center">
                  <p className="text-xs font-semibold text-gray-600">
                    Your bag is currently empty.
                  </p>
                  <button
                    type="button"
                    onClick={onAddSampleItem}
                    className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-[#024414] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#055a1c]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Family Wellness Bundle (Rs. 1,999)
                  </button>
                </div>
              ) : (
                <div className="space-y-3 border-b border-gray-100 pb-4">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-[#F9FBF9] p-1">
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-extrabold text-[#142314]">
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-gray-500">
                          {item.packSize || 'Regular Family Bundle'} ·{' '}
                          {item.variant || 'Natural Botanical'}
                        </p>
                        <p className="text-[11px] font-semibold text-gray-500 tabular-nums">
                          Qty: {item.quantity}
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-[#142314] tabular-nums shrink-0">
                        Rs. {(item.price * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Totals Breakdown */}
              <div className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#142314] tabular-nums">
                    {formatCurrency(subtotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>
                    Shipping ({shippingMethod === 'express' ? 'Express' : 'Standard'})
                  </span>
                  <span className="font-bold text-[#142314] tabular-nums">
                    {shippingFee === 0 ? 'FREE' : formatCurrency(shippingFee, currency)}
                  </span>
                </div>
                {taxAmount > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Tax ({taxRate}%)</span>
                    <span className="font-bold text-[#142314] tabular-nums">
                      {formatCurrency(taxAmount, currency)}
                    </span>
                  </div>
                )}
                {promoDiscount > 0 && appliedPromo && (
                  <div className="flex justify-between font-bold text-[#026E1A]">
                    <span>Discount ({appliedPromo})</span>
                    <span className="tabular-nums">-{formatCurrency(promoDiscount, currency)}</span>
                  </div>
                )}
              </div>

              {/* Quick Promo Code Entry if not yet applied */}
              {!appliedPromo && items.length > 0 && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPromoError(null);
                    const code = promoCodeInput.trim().toUpperCase();
                    if (!code) return;
                    try {
                      const resp = await fetch('/api/coupons/validate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ code }),
                      });
                      if (resp.ok) {
                        onApplyPromo(code);
                      } else {
                        const errData = await resp.json().catch(() => ({}));
                        setPromoError(errData.error || 'Invalid or expired coupon code');
                      }
                    } catch {
                      const localRule = activeCoupons.find(
                        (c) => c.code.toUpperCase() === code && c.active
                      );
                      if (localRule) {
                        onApplyPromo(code);
                      } else {
                        setPromoError('Could not validate coupon');
                      }
                    }
                  }}
                  className="mt-3 space-y-1.5"
                >
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value)}
                      placeholder="Promo code (e.g. KARAR200)"
                      className="flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs uppercase focus:border-[#024414] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#EFF9EE] px-3 py-1.5 text-xs font-bold text-[#024414] hover:bg-[#dcefd9]"
                    >
                      Apply
                    </button>
                  </div>
                  {promoError && <p className="text-[11px] font-semibold text-red-600">{promoError}</p>}
                </form>
              )}

              {/* Grand Total */}
              <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-4">
                <span className="text-base font-extrabold text-[#142314]">Total</span>
                <span className="text-xl font-extrabold text-[#024414] tabular-nums">
                  {formatCurrency(total, currency)}
                </span>
              </div>

              {/* Bottom Trust Icons */}
              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-gray-100 pt-4 text-center text-[11px] font-medium text-gray-600">
                <div className="flex flex-col items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-[#024414]" />
                  <span>Secure Checkout</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Truck className="h-4 w-4 text-[#024414]" />
                  <span>Free Shipping</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <RotateCcw className="h-4 w-4 text-[#024414]" />
                  <span>Easy Returns</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PaymentMethodModal
        isOpen={paymentModalOpen}
        total={total}
        currency={currency}
        selectedMethod={paymentMethod}
        customerName={fullName}
        paymentPhone={paymentPhone || phone}
        cardNumber={cardNumber}
        cardExpiry={cardExpiry}
        onSelectMethod={(next) => {
          setPaymentMethod(next);
          setPaymentError(null);
        }}
        onClose={() => setPaymentModalOpen(false)}
        onConfirmComplete={(finalMethod) => handlePlaceOrder(finalMethod)}
      />
    </div>
  );
};
