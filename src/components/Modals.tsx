import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  PackageCheck,
  Package,
  Home,
  Store,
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
  MessageSquare,
  Send,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ALL_PRODUCTS, BasketItem, ProductItem } from '../data/catalog';
import { OrderRecord } from './CartDrawer';
import { StoreProduct, StoreSettings, CustomerReview } from '../types/store';
import { formatCurrency } from '../i18n/translations';
import { KraftBagVisual, AddToBagMorphButton } from './AddToBagFly';
import { PeelCodeSticker } from './PeelCodeSticker';
import { UniversalVideoPlayer } from './VideoShowcaseSection';

interface TrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: OrderRecord[];
  initialTrackingId?: string | null;
  isAdmin?: boolean;
  authToken?: string;
  adminToken?: string;
  onOrderStatusUpdated?: (trackingId: string, statusStep: number) => void;
}

interface EmailDraftPayload {
  to: string;
  subject: string;
  text: string;
  gmailUrl: string;
  mailtoUrl: string;
}

export const TrackPackageModal: React.FC<TrackModalProps> = ({
  isOpen,
  onClose,
  orders,
  initialTrackingId,
  isAdmin = false,
  authToken,
  adminToken,
  onOrderStatusUpdated,
}) => {
  const [query, setQuery] = useState('');
  const [verifier, setVerifier] = useState('');
  const [searchedId, setSearchedId] = useState('');
  const [remoteOrder, setRemoteOrder] = useState<OrderRecord | null>(null);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [updatingStep, setUpdatingStep] = useState<number | null>(null);
  const [adminStepStatus, setAdminStepStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const canControlSteps = Boolean(isAdmin && adminToken);

  // Direct 1-click Message / Email state
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    type: 'success' | 'fallback' | 'error';
    text: string;
    draft?: EmailDraftPayload | null;
  } | null>(null);

  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [selectedTrackSlot, setSelectedTrackSlot] = useState<number | null>(null);

  const normalizeBaseId = (id: string) =>
    id.trim().replace(/^#/, '').toUpperCase().replace(/-[123]$/, '');

  const parseTrackSuffixStep = (id: string): number | null => {
    const match = id.trim().toUpperCase().match(/-([123])$/);
    return match ? Number(match[1]) : null;
  };

  const localMatched = searchedId
    ? orders.find(
        (o) => normalizeBaseId(o.trackingId) === normalizeBaseId(searchedId)
      )
    : undefined;
  const matchedOrder = remoteOrder || localMatched || null;

  const getThreeTrackNumbers = (trackingId: string) => {
    const base = normalizeBaseId(trackingId);
    return [
      { code: `${base}-1`, step: 1, label: 'Packed' },
      { code: `${base}-2`, step: 2, label: 'On the way' },
      { code: `${base}-3`, step: 3, label: 'Home' },
    ];
  };

  const handleTrackSearch = async (targetId: string, verifierOverride?: string) => {
    const clean = targetId.trim().replace(/^#/, '').toUpperCase();
    const base = normalizeBaseId(clean);
    const suffixStep = parseTrackSuffixStep(clean);
    const matchingLocal = orders.find((o) => normalizeBaseId(o.trackingId) === base);
    const effectiveVerifier = (
      verifierOverride !== undefined
        ? verifierOverride
        : verifier.trim() || matchingLocal?.phone || matchingLocal?.email || ''
    ).trim();

    setSearchedId(clean);
    setLookupMsg(null);
    setEmailStatus(null);
    setAdminStepStatus(null);
    setPreviewStep(suffixStep);
    setSelectedTrackSlot(suffixStep);

    if (!base) {
      setRemoteOrder(null);
      setLookupMsg('Please enter your Tracking ID (e.g. KM-8F3A19C04B2D7E11).');
      return;
    }

    if (!authToken && !effectiveVerifier) {
      setRemoteOrder(null);
      if (!matchingLocal) {
        setLookupMsg('Please also enter the phone number or email used on this order to verify your identity.');
      }
      return;
    }

    setIsSearching(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const resp = await fetch('/api/orders/track', {
        method: 'POST',
        cache: 'no-store',
        headers,
        body: JSON.stringify({ trackingId: base, verifier: effectiveVerifier }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setRemoteOrder(data);
        setLookupMsg(null);
      } else {
        const errData = await resp.json().catch(() => ({}));
        setRemoteOrder(null);
        const hasLocal = orders.some((o) => normalizeBaseId(o.trackingId) === base);
        if (!hasLocal) {
          setLookupMsg(
            errData.error || `No matching verified order found for "${clean}".`
          );
        }
      }
    } catch {
      const hasLocal = orders.some((o) => normalizeBaseId(o.trackingId) === base);
      if (!hasLocal) {
        setLookupMsg('Unable to check order status right now. Please try again.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setEmailStatus(null);
      setAdminStepStatus(null);
      setUpdatingStep(null);
      setPreviewStep(null);
      setSelectedTrackSlot(null);
      return;
    }
    const initialId = initialTrackingId || orders[0]?.trackingId || '';
    if (initialId) {
      const matched = orders.find(
        (o) => normalizeBaseId(o.trackingId) === normalizeBaseId(initialId)
      );
      const initVerifier = matched?.phone || matched?.email || '';
      setQuery(initialId);
      setVerifier(initVerifier);
      handleTrackSearch(initialId, initVerifier);
    } else {
      setQuery('');
      setVerifier('');
      setSearchedId('');
      setRemoteOrder(null);
      setLookupMsg(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTrackingId]);

  const stepDetails = [
    {
      short: 'Ordered',
      label: 'Order Confirmed',
      headline: 'Order Confirmed',
      courierNote: 'Order verified at Karar Matab',
      pillText: 'Confirmed',
    },
    {
      short: 'Packed',
      label: 'Herbal Lab Packed',
      headline: 'Packing your order',
      courierNote: 'Packing your herbal remedies',
      pillText: 'Packed at Lab',
    },
    {
      short: 'On the way',
      label: 'In Transit',
      headline: 'On the way to you',
      courierNote: 'On my way, see you soon',
      pillText: 'Out for delivery',
    },
    {
      short: 'Delivered',
      label: 'Delivered',
      headline: 'Delivered',
      courierNote: matchedOrder?.address
        ? `Delivered · ${matchedOrder.address.split(',')[0]}`
        : 'Left at your door',
      pillText: 'Delivered',
    },
  ];

  const liveStep = matchedOrder
    ? Math.max(0, Math.min(stepDetails.length - 1, Number(matchedOrder.statusStep ?? 0)))
    : -1;
  const activeStep =
    matchedOrder && previewStep !== null
      ? Math.max(0, Math.min(stepDetails.length - 1, previewStep))
      : liveStep;
  const orderItems = Array.isArray(matchedOrder?.items) ? matchedOrder.items : [];
  const totalQty = orderItems.reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0);
  const threeTracks = matchedOrder ? getThreeTrackNumbers(matchedOrder.trackingId) : [];

  // Map waypoints in percentages matching the SVG path coordinates (viewBox 360x160)
  const routeWaypoints = [
    { left: '15%', top: '76%', pathLength: 0.08 },
    { left: '41%', top: '45%', pathLength: 0.36 },
    { left: '63%', top: '52%', pathLength: 0.74 },
    { left: '85%', top: '26%', pathLength: 1 },
  ];
  const currentWaypoint = routeWaypoints[Math.max(0, activeStep)] || routeWaypoints[0];

  const handleSelectTrackNumber = async (trackCode: string, targetStep: number) => {
    setQuery(trackCode);
    setSearchedId(trackCode);
    setSelectedTrackSlot(targetStep);
    setPreviewStep(targetStep);
    if (canControlSteps && adminToken && matchedOrder && targetStep !== liveStep) {
      await handleAdminStepChange(targetStep);
    }
  };

  const handleAdminStepChange = async (targetStep: number) => {
    if (!canControlSteps || !adminToken || !matchedOrder || updatingStep !== null) return;
    const clamped = Math.max(0, Math.min(stepDetails.length - 1, targetStep));
    if (clamped === activeStep) return;

    setUpdatingStep(clamped);
    setAdminStepStatus(null);
    try {
      const resp = await fetch(
        `/api/admin/orders/${encodeURIComponent(matchedOrder.trackingId)}/status`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ statusStep: clamped, sendEmail: false }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAdminStepStatus({
          type: 'error',
          text: data.error || 'Only Admin can update order progress.',
        });
        return;
      }
      setRemoteOrder({ ...matchedOrder, statusStep: clamped });
      setPreviewStep(clamped);
      onOrderStatusUpdated?.(matchedOrder.trackingId, clamped);
      setAdminStepStatus({
        type: 'success',
        text: `Stage updated to "${stepDetails[clamped]?.short}"`,
      });
    } catch {
      setAdminStepStatus({
        type: 'error',
        text: 'Network error while updating stage.',
      });
    } finally {
      setUpdatingStep(null);
    }
  };

  const handleSendOrderMessage = async () => {
    if (!matchedOrder || sendingEmail) return;
    const customerEmail = (
      matchedOrder.email ||
      (verifier.includes('@') ? verifier.trim() : '')
    ).trim();
    const customerPhone = (
      matchedOrder.phone ||
      (!verifier.includes('@') ? verifier.trim() : '')
    ).trim();
    const cleanMsg = `Assalam-o-Alaikum Karar Matab, please share a delivery update & receipt copy for Order ${matchedOrder.trackingId}.`;

    setSendingEmail(true);
    setEmailStatus(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const resp = await fetch('/api/orders/track/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          trackingId: matchedOrder.trackingId,
          senderName: matchedOrder.customerName,
          senderEmail: customerEmail,
          senderPhone: customerPhone,
          message: cleanMsg,
          sendReceipt: true,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setEmailStatus({
          type: 'error',
          text: data.error || 'Could not send email right now. Please try again.',
        });
        return;
      }

      if (data.sent) {
        setEmailStatus({
          type: 'success',
          text: customerEmail
            ? `Order message & receipt sent via email (${customerEmail}).`
            : 'Order message & receipt sent directly via email!',
        });
      } else {
        setEmailStatus({
          type: 'fallback',
          text: data.error || 'Unable to send directly. Send instantly via Gmail:',
          draft: data.emailDraft || null,
        });
      }
    } catch {
      setEmailStatus({
        type: 'error',
        text: 'Network error while sending email. Please try again.',
      });
    } finally {
      setSendingEmail(false);
    }
  };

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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[470px] max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-[#0D2112] shadow-2xl overflow-hidden border border-gray-200 dark:border-emerald-900"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between bg-[#023F12] px-5 py-3 text-white shrink-0">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-[#FCE014]" />
                <h3 className="text-sm sm:text-base font-bold">Track My Package</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* Tracking ID Lookup Bar */}
              <div>
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleTrackSearch(query);
                  }}
                  className="space-y-2"
                >
                  <div className="flex gap-2">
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
                      placeholder="Enter Tracking ID (e.g. KM-8F3A19C04B2D7E11)"
                      className="flex-1 rounded-xl border border-gray-300 dark:border-emerald-800 dark:bg-[#06140A] dark:text-white px-3.5 py-2 text-xs sm:text-sm focus:border-[#0AA725] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isSearching}
                      className="rounded-xl bg-[#0AA725] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#098d20] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isSearching ? 'Tracking...' : 'Track'}
                    </button>
                  </div>
                  {!canControlSteps && (
                    <input
                      type="text"
                      value={verifier}
                      onChange={(e) => setVerifier(e.target.value)}
                      placeholder={
                        authToken
                          ? 'Checkout phone or email (only needed for guest orders)'
                          : 'Phone number or email used at checkout (required)'
                      }
                      className="w-full rounded-xl border border-gray-300 dark:border-emerald-800 dark:bg-[#06140A] dark:text-white px-3.5 py-2 text-xs focus:border-[#0AA725] focus:outline-none"
                    />
                  )}
                </form>

                {orders.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-emerald-200/70">
                    <span>Recent:</span>
                    {orders.slice(0, 3).map((o) => (
                      <button
                        key={o.trackingId}
                        type="button"
                        onClick={() => {
                          const v = o.phone || o.email || '';
                          setQuery(o.trackingId);
                          setVerifier(v);
                          handleTrackSearch(o.trackingId, v);
                        }}
                        className={`rounded-full px-2 py-0.5 font-semibold transition-colors cursor-pointer ${
                          matchedOrder &&
                          normalizeBaseId(matchedOrder.trackingId) === normalizeBaseId(o.trackingId)
                            ? 'bg-[#EFF9EE] text-[#023F12] ring-1 ring-[#0AA725]/40 dark:bg-emerald-900 dark:text-[#86EFAC]'
                            : 'text-[#023F12] dark:text-[#86EFAC] hover:underline'
                        }`}
                      >
                        {o.trackingId}
                      </button>
                    ))}
                  </div>
                )}

                {/* 3 Track Numbers Linked to This Order */}
                {matchedOrder && threeTracks.length === 3 && (
                  <div className="mt-2.5 rounded-xl border border-gray-200/90 dark:border-emerald-900 bg-[#F8FAF7] dark:bg-[#06140A] p-2">
                    <div className="mb-1.5 flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-emerald-200/70">
                      <span>Order Track Numbers (3)</span>
                      <span className="text-[#023F12] dark:text-[#86EFAC]">
                        Click Track 3 to Deliver Home
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {threeTracks.map((tr) => {
                        const isSelected =
                          selectedTrackSlot === tr.step ||
                          (selectedTrackSlot === null && activeStep === tr.step);
                        const isHomeSlot = tr.step === 3;
                        return (
                          <button
                            key={tr.code}
                            type="button"
                            onClick={() => handleSelectTrackNumber(tr.code, tr.step)}
                            className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition-all cursor-pointer ${
                              isSelected
                                ? isHomeSlot
                                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] shadow-xs dark:bg-blue-950/60 dark:text-blue-200'
                                  : 'border-[#0AA725] bg-[#EFF9EE] text-[#023F12] shadow-xs dark:bg-emerald-900/70 dark:text-[#86EFAC]'
                                : 'border-gray-200 dark:border-emerald-800/80 bg-white dark:bg-[#0D2112] text-gray-700 dark:text-emerald-100 hover:border-[#2563EB]/50'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold tabular-nums">
                              {isHomeSlot && <Home className="h-3 w-3 shrink-0 text-[#2563EB]" />}
                              <span>{tr.code}</span>
                            </span>
                            <span className="text-[9.5px] font-semibold opacity-75">
                              {tr.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {lookupMsg && (
                  <p className="mt-2 text-xs font-semibold text-amber-600">{lookupMsg}</p>
                )}
              </div>

              {/* Animated Delivery Tracking Card (Video Style) */}
              {matchedOrder ? (
                <div className="rounded-2xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#081A0D] p-4 shadow-sm">
                  {/* Top Row: Store / Items / Time */}
                  <div className="flex items-center justify-between gap-2 text-xs text-gray-500 dark:text-emerald-200/75">
                    <span className="font-medium truncate">
                      Karar Matab · {totalQty || 1} {(totalQty || 1) === 1 ? 'item' : 'items'} ·{' '}
                      <strong className="text-[#111827] dark:text-white tabular-nums">
                        {matchedOrder.trackingId}
                      </strong>
                    </span>
                    <span className="shrink-0 rounded-full bg-gray-100 dark:bg-emerald-950 px-2.5 py-0.5 text-[11px] font-bold text-gray-700 dark:text-emerald-200 tabular-nums">
                      {matchedOrder.createdAt || 'Live'}
                    </span>
                  </div>

                  {/* Bold Status Headline */}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <motion.div
                      key={`headline-${matchedOrder.trackingId}-${activeStep}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="flex items-center gap-2"
                    >
                      {activeStep === 3 && (
                        <Check className="h-6 w-6 text-[#2563EB] stroke-[3]" />
                      )}
                      <h4 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight text-[#111827] dark:text-white leading-tight">
                        {stepDetails[activeStep]?.headline || 'Order Confirmed'}
                      </h4>
                    </motion.div>

                    {canControlSteps && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#EFF9EE] dark:bg-emerald-950 border border-[#CBE7C8] dark:border-emerald-800 px-2.5 py-1 text-[10px] font-bold text-[#023F12] dark:text-[#86EFAC]">
                        <ShieldCheck className="h-3 w-3 text-[#0AA725]" />
                        Admin
                      </span>
                    )}
                  </div>

                  {/* Animated City Route Street Map */}
                  <div className="relative mt-3.5 h-[168px] w-full overflow-hidden rounded-2xl border border-gray-200/80 dark:border-emerald-900/80 bg-[#F3F5F8] dark:bg-[#06140A]">
                    <svg
                      viewBox="0 0 360 160"
                      className="absolute inset-0 h-full w-full"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      {/* Clean street blocks */}
                      <rect x="14" y="14" width="66" height="40" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />
                      <rect x="96" y="14" width="112" height="42" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />
                      <rect x="242" y="64" width="102" height="44" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />
                      <rect x="14" y="88" width="114" height="56" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />
                      <rect x="164" y="114" width="90" height="32" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />
                      <rect x="272" y="120" width="72" height="26" rx="6" className="fill-[#E7ECF2] dark:fill-emerald-950/70" />

                      {/* White road avenues */}
                      <path
                        d="M0 72 H360 M0 102 H360 M54 0 V160 M148 0 V160 M228 0 V160 M306 0 V160"
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="6"
                        fill="none"
                        className="dark:opacity-20"
                      />

                      {/* Dashed full future route */}
                      <path
                        d="M 54 124 L 54 72 L 148 72 L 148 102 L 228 102 L 228 42 L 306 42"
                        fill="none"
                        stroke="#CBD5E1"
                        strokeWidth="3.5"
                        strokeDasharray="5 5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* Animated royal-blue progress path */}
                      <motion.path
                        key={`route-${matchedOrder.trackingId}`}
                        d="M 54 124 L 54 72 L 148 72 L 148 102 L 228 102 L 228 42 L 306 42"
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: currentWaypoint.pathLength }}
                        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </svg>

                    {/* Subtle Street Labels */}
                    <span className="pointer-events-none absolute left-[28%] top-[48%] text-[8.5px] font-semibold text-gray-400">
                      Main Blvd
                    </span>
                    <span className="pointer-events-none absolute left-[46%] top-[67%] text-[8.5px] font-semibold text-gray-400">
                      Gulberg Rd
                    </span>

                    {/* Origin Store Pin */}
                    <div
                      style={{ left: '15%', top: '77.5%' }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg bg-[#14171A] text-white shadow-md ring-2 ring-white"
                    >
                      <Store className="h-3.5 w-3.5" />
                    </div>

                    {/* Destination Home Pin */}
                    <motion.div
                      animate={
                        activeStep === 3
                          ? { scale: [1, 1.18, 1.05] }
                          : { scale: 1 }
                      }
                      transition={{ duration: 0.45, delay: activeStep === 3 ? 0.65 : 0 }}
                      style={{ left: '85%', top: '26%' }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full shadow-md ring-2 ring-white transition-colors duration-300 ${
                        activeStep === 3
                          ? 'bg-[#2563EB] text-white ring-4 ring-[#2563EB]/25'
                          : 'bg-white text-gray-700'
                      }`}
                    >
                      <Home className="h-4 w-4" />
                    </motion.div>

                    {/* Animated Moving Courier Van Badge (Drives all the way into Home on step 3) */}
                    <motion.div
                      initial={false}
                      animate={{
                        left: currentWaypoint.left,
                        top: currentWaypoint.top,
                        opacity: activeStep === 3 ? 0 : 1,
                        scale: activeStep === 3 ? 0.55 : 1,
                      }}
                      transition={{
                        left: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
                        top: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
                        opacity: { duration: 0.28, delay: activeStep === 3 ? 0.7 : 0 },
                        scale: { duration: 0.28, delay: activeStep === 3 ? 0.7 : 0 },
                      }}
                      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
                    >
                      {activeStep < 3 && (
                        <span className="absolute -inset-1.5 rounded-full bg-[#2563EB]/25 animate-ping" />
                      )}
                      <div className="relative flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg ring-2 ring-white">
                        <Truck className="h-3.5 w-3.5" />
                      </div>
                    </motion.div>

                    {/* Floating Status Pill Tooltip */}
                    <motion.div
                      key={`pill-${activeStep}`}
                      initial={{ opacity: 0, scale: 0.9, y: 4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.15 }}
                      style={{
                        left: activeStep === 3 ? '72%' : currentWaypoint.left,
                        top: activeStep === 3 ? '46%' : '18%',
                      }}
                      className="absolute -translate-x-1/2 rounded-full bg-[#14171A] px-2.5 py-1 text-[10px] font-bold text-white shadow-md whitespace-nowrap"
                    >
                      {stepDetails[activeStep]?.pillText}
                    </motion.div>
                  </div>

                  {/* Horizontal 4-Step Animated Stepper with Gliding Truck */}
                  <div className="relative mt-6 pt-5 px-2">
                    {/* Gliding Truck Sitting Above Progress Line */}
                    <div className="pointer-events-none absolute left-7 right-7 top-0 h-5">
                      <motion.div
                        initial={{ left: '0%' }}
                        animate={{ left: `${(Math.max(0, activeStep) / 3) * 100}%` }}
                        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute top-0 -translate-x-1/2"
                      >
                        <motion.span
                          animate={activeStep < 3 ? { y: [0, -1.5, 0, -1, 0] } : { y: 0 }}
                          transition={{ duration: 0.48, repeat: activeStep < 3 ? Infinity : 0, ease: 'easeInOut' }}
                          className="inline-flex items-center justify-center rounded-md bg-[#111827] dark:bg-[#023F12] px-1.5 py-0.5 text-white shadow-sm"
                        >
                          <Truck className="h-3.5 w-3.5" />
                        </motion.span>
                      </motion.div>
                    </div>

                    {/* Track Line */}
                    <div className="absolute left-7 right-7 top-9 h-[2.5px] bg-gray-200 dark:bg-emerald-950 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: '0%' }}
                        animate={{ width: `${(Math.max(0, activeStep) / 3) * 100}%` }}
                        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full bg-[#2563EB] rounded-full"
                      />
                    </div>

                    <div className="relative grid grid-cols-4 gap-1">
                      {stepDetails.map((step, idx) => {
                        const done = idx <= activeStep;
                        const isCurrent = idx === activeStep;
                        const IconComp =
                          idx === 0
                            ? PackageCheck
                            : idx === 1
                            ? Package
                            : idx === 2
                            ? Truck
                            : Home;

                        const nodeContent = (
                          <>
                            <motion.div
                              initial={{ scale: 0.85 }}
                              animate={{ scale: isCurrent ? 1.08 : 1 }}
                              whileHover={canControlSteps ? { scale: 1.12 } : undefined}
                              whileTap={canControlSteps ? { scale: 0.94 } : undefined}
                              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border transition-colors duration-300 ${
                                done
                                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                  : canControlSteps
                                  ? 'border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-gray-400 group-hover:border-[#2563EB]/60 group-hover:text-[#2563EB]'
                                  : 'border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-gray-400'
                              } ${isCurrent ? 'ring-4 ring-[#2563EB]/20' : ''}`}
                            >
                              <IconComp className="h-4 w-4" />
                            </motion.div>
                            <span
                              className={`mt-1.5 text-[11px] font-bold transition-colors ${
                                done
                                  ? 'text-[#111827] dark:text-white'
                                  : canControlSteps
                                  ? 'text-gray-400 dark:text-emerald-200/40 group-hover:text-[#2563EB]'
                                  : 'text-gray-400 dark:text-emerald-200/40'
                              }`}
                            >
                              {step.short}
                            </span>
                            <span className="text-[9.5px] font-medium text-gray-400 tabular-nums">
                              {updatingStep === idx
                                ? 'Saving...'
                                : isCurrent
                                ? 'Current'
                                : done
                                ? 'Done'
                                : 'Pending'}
                            </span>
                          </>
                        );

                        if (!canControlSteps) {
                          return (
                            <div
                              key={step.short}
                              className="flex flex-col items-center text-center select-none cursor-default"
                            >
                              {nodeContent}
                            </div>
                          );
                        }

                        return (
                          <button
                            key={step.short}
                            type="button"
                            disabled={updatingStep !== null}
                            onClick={() => handleAdminStepChange(idx)}
                            className="group flex flex-col items-center text-center focus:outline-none cursor-pointer disabled:opacity-70"
                            aria-label={`Set stage to ${step.label}`}
                          >
                            {nodeContent}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Admin-Only Forward / Backward Step Controls */}
                  {canControlSteps && (
                    <div className="mt-3.5 rounded-xl border border-[#CBE7C8] dark:border-emerald-800 bg-[#F6FCF5] dark:bg-[#06140A] px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={activeStep <= 0 || updatingStep !== null}
                          onClick={() => handleAdminStepChange(activeStep - 1)}
                          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-2.5 py-1 text-[11px] font-bold text-gray-700 dark:text-emerald-100 hover:bg-gray-50 dark:hover:bg-emerald-950 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          <span>Back</span>
                        </button>

                        <span className="text-[11px] font-bold text-[#023F12] dark:text-[#86EFAC] text-center">
                          {updatingStep !== null
                            ? 'Updating...'
                            : `Step ${activeStep + 1} / 4 · ${stepDetails[activeStep]?.short}`}
                        </span>

                        <button
                          type="button"
                          disabled={activeStep >= stepDetails.length - 1 || updatingStep !== null}
                          onClick={() => handleAdminStepChange(activeStep + 1)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {adminStepStatus && (
                        <p
                          className={`mt-1.5 text-center text-[10.5px] font-semibold ${
                            adminStepStatus.type === 'error'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-[#0AA725] dark:text-[#86EFAC]'
                          }`}
                        >
                          {adminStepStatus.text}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Bottom Courier + Customer + Message Pill Row */}
                  <div className="mt-4 flex items-center justify-between gap-2.5 border-t border-gray-100 dark:border-emerald-900 pt-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-emerald-950 text-xs font-extrabold text-[#14171A] dark:text-[#86EFAC]">
                        KM
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111827] dark:text-white truncate">
                          Karar Express{' '}
                          <span className="font-normal text-gray-400">/ {matchedOrder.customerName}</span>
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-emerald-200/75 truncate">
                          {stepDetails[activeStep]?.courierNote}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={sendingEmail}
                      onClick={handleSendOrderMessage}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white shadow-sm transition-all active:scale-95 disabled:opacity-70 cursor-pointer ${
                        emailStatus?.type === 'success'
                          ? 'bg-[#0AA725] hover:bg-[#098d20]'
                          : 'bg-[#14171A] hover:bg-black'
                      }`}
                    >
                      {sendingEmail ? (
                        <>
                          <Send className="h-3.5 w-3.5 animate-pulse" />
                          <span>Sending...</span>
                        </>
                      ) : emailStatus?.type === 'success' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Sent</span>
                        </>
                      ) : (
                        <>
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Message</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Compact Inline Email Send Feedback (No Composer Form Box) */}
                  <AnimatePresence>
                    {emailStatus && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                          emailStatus.type === 'success'
                            ? 'bg-[#EFF9EE] text-[#023F12] border border-[#CBE7C8] dark:bg-emerald-950/70 dark:text-[#86EFAC] dark:border-emerald-800'
                            : emailStatus.type === 'fallback'
                            ? 'bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        <span className="min-w-0 flex-1">{emailStatus.text}</span>
                        {emailStatus.draft && (
                          <a
                            href={emailStatus.draft.gmailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#023F12] px-2.5 py-1 font-bold text-white hover:bg-[#05571a]"
                          >
                            Send via Gmail →
                          </a>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Order Items & Total Summary Strip */}
                  {orderItems.length > 0 && (
                    <div className="mt-3.5 rounded-xl bg-[#F9FBF9] dark:bg-[#06140A] border border-gray-200/80 dark:border-emerald-900 p-3">
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-emerald-200/70 mb-2">
                        <span>Ordered Items ({orderItems.length})</span>
                        <span className="text-[#023F12] dark:text-[#FACC15] tabular-nums">
                          Total: Rs. {Number(matchedOrder.total || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                        {orderItems.map((item, idx) => (
                          <div
                            key={`${item.id || item.title}-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-gray-700 dark:text-emerald-100 truncate">
                              {item.quantity || 1}x {item.title}
                            </span>
                            <span className="font-bold text-[#023F12] dark:text-[#FACC15] tabular-nums shrink-0">
                              Rs. {(Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Peel-Off Sticker Showing Last Track Number When Order Is Tracked */}
                  <PeelCodeSticker
                    lastTrackNumber={
                      threeTracks[2]?.code ||
                      `${matchedOrder.trackingId.replace(/-[123]$/, '')}-3`
                    }
                  />
                </div>
              ) : (
                <div className="rounded-2xl border border-gray-200 dark:border-emerald-900 bg-[#F9FBF9] dark:bg-[#06140A] p-6 text-center text-xs text-gray-500">
                  Enter your Tracking ID above to view live delivery progress.
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface BasketBuilderModalProps {
  basket: BasketItem | null;
  products?: StoreProduct[];
  onClose: () => void;
  onAddBasket: (basketTitle: string, price: number, image: string, bundleItemIds: string[]) => void;
}

export const BasketBuilderModal: React.FC<BasketBuilderModalProps> = ({
  basket,
  products,
  onClose,
  onAddBasket,
}) => {
  const catalog = products && products.length > 0 ? products : ALL_PRODUCTS;
  const [selectedIds, setSelectedIds] = useState<string[]>(
    basket?.defaultItems || catalog.slice(0, 3).map((p) => p.id)
  );

  React.useEffect(() => {
    if (basket) {
      const validDefaults = basket.defaultItems.filter((id) => catalog.some((p) => p.id === id));
      setSelectedIds(validDefaults.length > 0 ? validDefaults : catalog.slice(0, 3).map((p) => p.id));
    }
  }, [basket, catalog]);

  const selectableProducts = catalog.slice(0, 9);

  const toggleProduct = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < 3) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const rawTotal = selectedIds.reduce((sum, id) => {
    const p = catalog.find((item) => item.id === id);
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
                .map((id) => catalog.find((p) => p.id === id)?.title)
                .filter(Boolean)
                .join(' + ');
              onAddBasket(`${basket.title}: ${chosenNames}`, discountedTotal, basket.image, selectedIds);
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
  cartCount?: number;
  onOpenCart?: () => void;
  onClose: () => void;
  onSelectProduct: (product: AnyProduct) => void;
  onToggleSave: (product: AnyProduct) => void;
  onAddToCart: (
    item: {
      id: string;
      productId?: string;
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
  cartCount = 0,
  onOpenCart,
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
  const [bagDropKey, setBagDropKey] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  const [showInlineVideo, setShowInlineVideo] = useState(false);
  const addedTimerRef = useRef<number | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (product) {
      const f = asStoreFields(product);
      setActiveThumbIdx(0);
      setPackSize(f.sizes && f.sizes.length > 0 ? f.sizes[0] : 'Regular Family Bundle');
      setVariant(f.colors && f.colors.length > 0 ? f.colors[0] : 'Natural Botanical');
      setQty(1);
      setDetailTab('overview');
      setRevStatus(null);
      setBagDropKey(0);
      setJustAdded(false);
      setShowInlineVideo(false);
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
            className="relative my-auto max-h-[92vh] w-full max-w-[980px] overflow-y-auto rounded-[28px] bg-white dark:bg-[#0D2112] p-5 sm:p-7 shadow-2xl border border-transparent dark:border-emerald-900"
          >
            <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-gray-100 dark:border-emerald-900/70">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-emerald-200/70">
                <span>Karar Matab</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[10.5px]">{extra.sku || `KM-${product.id.toUpperCase()}`}</span>
              </div>
              <div className="flex items-center gap-2">
                {onOpenCart && (
                  <motion.button
                    key={`bag-pill-${cartCount}`}
                    type="button"
                    initial={{ scale: 0.92 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                    onClick={() => {
                      onClose();
                      onOpenCart();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-emerald-800 bg-[#F7F6F0] dark:bg-[#081A0D] px-2.5 py-1 text-[11px] font-extrabold text-[#142314] dark:text-white hover:border-[#0AA725] transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 text-[#024414] dark:text-[#4ADE80]" />
                    <span className="uppercase tracking-wide">Bag</span>
                    <span className="tabular-nums text-[#024414] dark:text-[#FACC15]">{cartCount}</span>
                  </motion.button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full p-1.5 text-gray-500 dark:text-emerald-200 hover:bg-gray-100 dark:hover:bg-emerald-900 hover:text-gray-800 transition-colors cursor-pointer"
                  aria-label="Close product details"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              {/* Left Column: Split Product Display Tray + Interactive Kraft Paper Bag */}
              <div className="md:col-span-6 flex flex-col">
                <div className="relative flex min-h-[250px] sm:min-h-[290px] items-stretch gap-3 overflow-visible">
                  {/* Left Product Display Tray */}
                  <div className="relative flex flex-1 items-center justify-center rounded-2xl border border-gray-200/80 dark:border-emerald-900 bg-[#F6F5EF] dark:bg-[#081A0D] p-5 overflow-hidden">
                    {!showInlineVideo && (
                      <span className="absolute left-3 top-3 z-10 rounded-full bg-[#024414] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#FACC15] tabular-nums shadow-xs">
                        -{discountPct}% OFF
                      </span>
                    )}
                    {extra.videoUrl && (
                      <button
                        type="button"
                        onClick={() => setShowInlineVideo((prev) => !prev)}
                        className="absolute left-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-full bg-[#142314]/90 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#024414] shadow cursor-pointer"
                      >
                        <PlayCircle className="h-3.5 w-3.5 text-[#FACC15]" />
                        {showInlineVideo ? 'Back to Photo' : 'Watch Video'}
                      </button>
                    )}

                    {showInlineVideo && extra.videoUrl ? (
                      <div className="absolute inset-0 z-10 bg-black">
                        <UniversalVideoPlayer
                          videoUrl={extra.videoUrl}
                          title={product.title}
                          posterUrl={gallery[0]}
                          compact
                        />
                      </div>
                    ) : (
                      /* Resting Product (fades cleanly back onto tray right after drop) */
                      <AnimatePresence mode="wait">
                        <motion.img
                          key={`${gallery[activeThumbIdx]}-${bagDropKey}`}
                          initial={
                            bagDropKey > 0
                              ? { opacity: 0, scale: 0.82 }
                              : { opacity: 0, scale: 0.96 }
                          }
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{
                            delay: bagDropKey > 0 ? 0.48 : 0,
                            duration: 0.28,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          src={gallery[activeThumbIdx]}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          className="max-h-[210px] sm:max-h-[245px] w-full object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.08)]"
                        />
                      </AnimatePresence>
                    )}
                  </div>

                  {/* Right Kraft Paper Bag Stage */}
                  <div className="flex w-[112px] sm:w-[132px] shrink-0 items-end justify-center pb-1">
                    <KraftBagVisual
                      dropKey={bagDropKey}
                      droppingImage={gallery[activeThumbIdx]}
                      className="h-[195px] sm:h-[225px] w-full"
                    />
                  </div>

                  {/* Parabolic Flying Product Clone + Burst Arcs when Add to Bag is clicked */}
                  <AnimatePresence>
                    {bagDropKey > 0 && (
                      <React.Fragment key={`fly-clone-${bagDropKey}`}>
                        {/* Speed burst arcs */}
                        <motion.svg
                          viewBox="0 0 120 80"
                          initial={{ opacity: 0.95, scale: 0.55 }}
                          animate={{ opacity: 0, scale: 1.25 }}
                          transition={{ duration: 0.38, ease: 'easeOut' }}
                          aria-hidden="true"
                          className="pointer-events-none absolute left-[24%] top-[34%] z-30 h-20 w-28 -translate-x-1/2 -translate-y-1/2"
                        >
                          <path
                            d="M22 58 Q12 30 34 18"
                            fill="none"
                            stroke="#8A7B6A"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeOpacity="0.65"
                          />
                          <path
                            d="M96 58 Q108 30 84 18"
                            fill="none"
                            stroke="#0AA725"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeOpacity="0.7"
                          />
                        </motion.svg>

                        {/* Parabolic leaping product flying straight into Kraft Bag */}
                        <motion.img
                          src={gallery[activeThumbIdx]}
                          alt=""
                          referrerPolicy="no-referrer"
                          initial={{
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotate: 0,
                            opacity: 1,
                          }}
                          animate={{
                            x: [0, 88, 178],
                            y: [0, -86, -24],
                            scale: [1, 0.78, 0.42],
                            rotate: [0, -10, 14],
                            opacity: [1, 1, 0],
                          }}
                          transition={{
                            duration: 0.5,
                            times: [0, 0.48, 1],
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="pointer-events-none absolute left-[22%] top-[30%] z-30 h-24 w-24 object-contain drop-shadow-lg"
                        />
                      </React.Fragment>
                    )}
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
              <div className="md:col-span-6 flex flex-col justify-between">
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
                    <div className="flex">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            product.reviews > 0 && i < Math.round(product.rating)
                              ? 'fill-current text-[#F5B400]'
                              : 'text-gray-300 dark:text-emerald-800'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-bold text-[#142314] dark:text-white tabular-nums">
                      {product.reviews > 0 ? product.rating.toFixed(1) : 'New'}
                    </span>
                    <span className="text-gray-500 dark:text-emerald-200/70 tabular-nums">
                      ({product.reviews} {product.reviews === 1 ? 'review' : 'reviews'})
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
                  <div className="mt-3 flex flex-nowrap overflow-x-auto gap-1.5 border-b border-gray-100 dark:border-emerald-900 pb-2">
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
                        className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                          productId: product.id,
                          title: product.title,
                          price: unitPrice,
                          image: product.image,
                          packSize,
                          variant,
                        },
                        false,
                        qty
                      );
                      setBagDropKey((k) => k + 1);
                      setJustAdded(true);
                      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
                      addedTimerRef.current = window.setTimeout(() => setJustAdded(false), 1600);
                    }}
                    className={`btn-sheen relative overflow-hidden flex h-11 flex-1 min-w-[160px] items-center justify-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm transition-colors disabled:opacity-50 cursor-pointer ${
                      justAdded
                        ? 'bg-[#111517] hover:bg-[#111517]'
                        : 'bg-[#024414] hover:bg-[#055a1c]'
                    }`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {justAdded ? (
                        <motion.span
                          key="qv-added"
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -14 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="inline-flex items-center gap-2"
                        >
                          <Check className="h-4 w-4 text-[#4ADE80] stroke-[3]" />
                          <span>Added</span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key="qv-add"
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -14 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="inline-flex items-center gap-2"
                        >
                          <ShoppingBag className="h-4 w-4 shrink-0" />
                          <span className="tabular-nums">
                            Add to Bag — {formatCurrency(unitPrice * qty, currency)}
                          </span>
                        </motion.span>
                      )}
                    </AnimatePresence>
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
                            productId: product.id,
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
                    <AddToBagMorphButton
                      label="Add to Bag"
                      productImage={rel.image}
                      productTitle={rel.title}
                      onAdd={() =>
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
                      icon={<Plus className="h-3 w-3" />}
                      className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-[#EFF9EE] py-1.5 text-[11px] font-bold text-[#024414] hover:bg-[#024414] hover:text-white transition-colors cursor-pointer"
                    />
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
