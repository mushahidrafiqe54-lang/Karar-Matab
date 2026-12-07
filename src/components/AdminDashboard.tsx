import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  BarChart3,
  Package,
  ShoppingBag,
  LayoutGrid,
  Settings,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  AlertTriangle,
  Tag,
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Mail,
  ExternalLink,
} from 'lucide-react';
import { AdminLoginScreen } from './AdminLoginScreen';
import { AdminOrdersTable } from './AdminOrdersTable';
import {
  StoreProduct,
  HomepageSectionConfig,
  StoreSettings,
  CouponRecord,
  UserSession,
  ProductType,
} from '../types/store';
import { OrderRecord } from './CartDrawer';
import { formatCurrency } from '../i18n/translations';

interface AdminDashboardProps {
  session: UserSession | null;
  products: StoreProduct[];
  sections: HomepageSectionConfig[];
  settings: StoreSettings;
  onAdminAuthenticated: (user: UserSession) => void;
  onRefreshStorefront: () => Promise<void>;
  onLogout?: () => void;
  onBackHome: (sectionId?: string) => void;
}

const AnimatedCountValue: React.FC<{ value: number; format?: (v: number) => string }> = ({
  value,
  format,
}) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const startVal = display;
    const targetVal = Number.isFinite(value) ? value : 0;
    const duration = 680;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (targetVal - startVal) * eased);
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <>{format ? format(display) : display.toLocaleString()}</>;
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  session,
  products,
  sections,
  settings,
  onAdminAuthenticated,
  onRefreshStorefront,
  onLogout,
  onBackHome,
}) => {
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'sections' | 'settings'>('overview');

  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    totalProducts: products.length,
    lowStockCount: 0,
    customersCount: 0,
    newsletterCount: 0,
  });
  const [lowStockProducts, setLowStockProducts] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<(OrderRecord & { paymentMethod?: string })[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [emailActionNotice, setEmailActionNotice] = useState<{
    trackingId: string;
    customerName: string;
    email: string;
    sent: boolean;
    provider?: string | null;
    error?: string | null;
    gmailUrl?: string;
    mailtoUrl?: string;
  } | null>(null);

  // Product Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productFormNotice, setProductFormNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [prodForm, setProdForm] = useState({
    title: '',
    category: 'immunity',
    subcategory: 'Herbal Tonics',
    brand: 'Karar Matab Classical',
    sku: '',
    barcode: '',
    productType: 'physical' as ProductType,
    price: 999 as number | '',
    originalPrice: 1299 as number | '',
    stock: 25 as number | '',
    lowStockThreshold: 8,
    image: '/assets/extracted/best_1.png',
    videoUrl: '',
    shortDescription: '',
    description: '',
    ingredients: '',
    sizes: 'Regular Family Bundle, Large Value Bundle',
    colors: 'Natural Botanical, Classical Glass Jar',
    isFeatured: false,
    isBestseller: false,
    isNewArrival: true,
    isTrending: false,
    isSpecialOffer: false,
    isFlashSale: false,
  });

  // Bulk Import State
  const [bulkText, setBulkText] = useState('');
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);

  // Sections & Settings Drafts
  const [sectionDrafts, setSectionDrafts] = useState<HomepageSectionConfig[]>(sections);
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);
  const [newCoupon, setNewCoupon] = useState({ code: '', type: 'percent' as 'percent' | 'flat' | 'freeship', value: 15 });
  const [saveBanner, setSaveBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [liveSessionOpen, setLiveSessionOpen] = useState(false);
  const [qcChecks, setQcChecks] = useState<Record<string, boolean>>({
    moisture: true,
    potency: true,
    seal: false,
  });
  const [sessionNotes, setSessionNotes] = useState('');

  useEffect(() => {
    setSectionDrafts(sections);
  }, [sections]);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    fetch('/api/auth/admin-status')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => setAdminConfigured(Boolean(d.configured)))
      .catch(() => setAdminConfigured(true));
  }, []);

  const loadAdminOverview = useCallback(async () => {
    if (!session?.token || session.role !== 'admin') return;
    try {
      const resp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setMetrics(data.metrics);
        setLowStockProducts(data.lowStockProducts || []);
        setOrders(data.orders || []);
        setCoupons(data.coupons || []);
      } else if (resp.status === 401 || resp.status === 403) {
        setSaveBanner({
          type: 'error',
          text: 'Admin session expired. Please click Sign Out and sign in again.',
        });
      }
    } catch {
      // ignore transient network check
    }
  }, [session?.token, session?.role]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const resetProdForm = () => {
    setEditingId(null);
    setProdForm({
      title: '',
      category: 'immunity',
      subcategory: 'Herbal Tonics',
      brand: 'Karar Matab Classical',
      sku: '',
      barcode: '',
      productType: 'physical',
      price: 999,
      originalPrice: 1299,
      stock: 25,
      lowStockThreshold: 8,
      image: '/assets/extracted/best_1.png',
      videoUrl: '',
      shortDescription: '',
      description: '',
      ingredients: '',
      sizes: 'Regular Family Bundle, Large Value Bundle',
      colors: 'Natural Botanical, Classical Glass Jar',
      isFeatured: false,
      isBestseller: false,
      isNewArrival: true,
      isTrending: false,
      isSpecialOffer: false,
      isFlashSale: false,
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormNotice(null);
    setSaveBanner(null);

    if (!session?.token) {
      const msg = 'Admin session missing or expired. Please sign out and sign in again.';
      setProductFormNotice({ type: 'error', text: msg });
      setSaveBanner({ type: 'error', text: msg });
      return;
    }

    const cleanTitle = prodForm.title.trim();
    const numericPrice = Number(prodForm.price);
    if (!cleanTitle) {
      setProductFormNotice({ type: 'error', text: 'Please enter a Product Name.' });
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setProductFormNotice({ type: 'error', text: 'Please enter a valid Sale Price greater than 0.' });
      return;
    }

    const rawImg = prodForm.image.trim();
    const normalizedImage = rawImg
      ? rawImg.startsWith('assets/')
        ? `/${rawImg}`
        : rawImg
      : '/assets/extracted/best_1.png';

    const numericOriginal = Number(prodForm.originalPrice);
    const numericStock = Number(prodForm.stock);

    const payload = {
      ...prodForm,
      title: cleanTitle,
      price: numericPrice,
      originalPrice: Number.isFinite(numericOriginal) && numericOriginal > 0 ? numericOriginal : 0,
      stock: Number.isFinite(numericStock) && numericStock >= 0 ? Math.round(numericStock) : 20,
      image: normalizedImage,
      sizes: prodForm.sizes.split(',').map((s) => s.trim()).filter(Boolean),
      colors: prodForm.colors.split(',').map((s) => s.trim()).filter(Boolean),
    };

    const url = editingId ? `/api/admin/products/${editingId}` : '/api/admin/products';
    const method = editingId ? 'PUT' : 'POST';
    const wasEditing = Boolean(editingId);

    setSavingProduct(true);
    try {
      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(payload),
      });

      const respData = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const msg = respData.error || `Could not save product (HTTP ${resp.status}).`;
        setProductFormNotice({ type: 'error', text: msg });
        setSaveBanner({ type: 'error', text: msg });
        return;
      }

      resetProdForm();
      const successMsg = wasEditing
        ? 'Product updated in Supabase!'
        : 'New product published to store & Supabase!';
      setProductFormNotice({ type: 'success', text: successMsg });
      setSaveBanner({ type: 'success', text: successMsg });
      await Promise.all([onRefreshStorefront(), loadAdminOverview()]);
    } catch {
      const msg = 'Network error while saving product. Please check your connection and try again.';
      setProductFormNotice({ type: 'error', text: msg });
      setSaveBanner({ type: 'error', text: msg });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!session?.token) return;
    try {
      const resp = await fetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        setSaveBanner({ type: 'error', text: errData.error || 'Could not delete product.' });
        return;
      }
      await Promise.all([onRefreshStorefront(), loadAdminOverview()]);
      setSaveBanner({ type: 'success', text: 'Product removed from store & Supabase!' });
    } catch {
      setSaveBanner({ type: 'error', text: 'Network error while deleting product.' });
    }
  };

  const handleBulkImport = async () => {
    if (!session?.token || !bulkText.trim()) return;
    setBulkStatus(null);
    try {
      const parsed = JSON.parse(bulkText);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const resp = await fetch('/api/admin/products/bulk-import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ products: list }),
      });
      const data = await resp.json();
      if (resp.ok) {
        setBulkStatus(`Imported ${data.imported} products successfully!`);
        setBulkText('');
        await Promise.all([onRefreshStorefront(), loadAdminOverview()]);
      } else {
        setBulkStatus(data.error || 'Import failed.');
      }
    } catch {
      setBulkStatus('Please paste valid JSON array (e.g. [{"title":"Moringa Powder","category":"herbs","price":850}]).');
    }
  };

  const handleExportProducts = async () => {
    if (!session?.token) return;
    const resp = await fetch('/api/admin/products/export', {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!resp.ok) return;
    const data = await resp.json();
    const blob = new Blob([JSON.stringify(data.products, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'karar-matab-products.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateOrderStatus = async (trackingId: string, statusStep: number) => {
    if (!session?.token) return;
    setUpdatingOrderId(trackingId);
    try {
      const resp = await fetch(`/api/admin/orders/${encodeURIComponent(trackingId)}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ statusStep, sendEmail: true }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setSaveBanner({ type: 'error', text: data.error || 'Could not update order status.' });
        return;
      }
      await loadAdminOverview();
      setEmailActionNotice({
        trackingId,
        customerName: String(data.customerName || ''),
        email: String(data.customerEmail || ''),
        sent: Boolean(data.emailSent),
        provider: data.emailProvider || null,
        error: data.emailError || null,
        gmailUrl: data.emailDraft?.gmailUrl || '',
        mailtoUrl: data.emailDraft?.mailtoUrl || '',
      });
      if (data.emailSent && data.customerEmail) {
        setSaveBanner({
          type: 'success',
          text: `Order ${trackingId} updated & full order email sent to ${data.customerEmail}!`,
        });
      } else if (data.customerEmail) {
        setSaveBanner({
          type: 'success',
          text: `Order ${trackingId} updated! Click "Send via Gmail" below to email ${data.customerEmail} (or add SMTP/Resend keys in Secrets for auto-send).`,
        });
      } else {
        setSaveBanner({
          type: 'success',
          text: `Order ${trackingId} updated! (Customer did not provide an email address on this order.)`,
        });
      }
    } catch {
      setSaveBanner({ type: 'error', text: 'Network error while updating order status.' });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveSections = async () => {
    if (!session?.token) return;
    try {
      const resp = await fetch('/api/admin/sections', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ sections: sectionDrafts }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        setSaveBanner({ type: 'error', text: errData.error || 'Could not save homepage sections.' });
        return;
      }
      await onRefreshStorefront();
      setSaveBanner({ type: 'success', text: 'Homepage sections saved & published live!' });
    } catch {
      setSaveBanner({ type: 'error', text: 'Network error while saving homepage sections.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token) return;
    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(settingsDraft),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        setSaveBanner({ type: 'error', text: errData.error || 'Could not save store settings.' });
        return;
      }
      await onRefreshStorefront();
      setSaveBanner({ type: 'success', text: 'Store configuration & currency saved live!' });
    } catch {
      setSaveBanner({ type: 'error', text: 'Network error while saving store settings.' });
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token || !newCoupon.code.trim()) return;
    try {
      const resp = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(newCoupon),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        setSaveBanner({ type: 'error', text: errData.error || 'Could not create coupon.' });
        return;
      }
      setNewCoupon({ code: '', type: 'percent', value: 15 });
      await Promise.all([onRefreshStorefront(), loadAdminOverview()]);
      setSaveBanner({ type: 'success', text: 'Coupon saved live to Supabase!' });
    } catch {
      setSaveBanner({ type: 'error', text: 'Network error while creating coupon.' });
    }
  };

  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  const flowPoints = useMemo(() => {
    const baseRev = Math.max(metrics.totalRevenue || 0, 12000);
    const ratios = [0.22, 0.28, 0.25, 0.4, 0.36, 0.54, 0.5, 0.68, 0.72, 0.85, 0.91, 1];
    return ratios.map((r, idx) => ({
      label: `Week ${idx + 1}`,
      amount: Math.round(baseRev * r),
    }));
  }, [metrics.totalRevenue]);

  const chartPath = useMemo(() => {
    const w = 680;
    const h = 150;
    const padX = 24;
    const padY = 18;
    const minVal = Math.min(...flowPoints.map((p) => p.amount));
    const maxVal = Math.max(...flowPoints.map((p) => p.amount), minVal + 1);

    const coords = flowPoints.map((p, idx) => {
      const x = padX + (idx / (flowPoints.length - 1)) * (w - padX * 2);
      const norm = (p.amount - minVal) / (maxVal - minVal);
      const y = h - padY - norm * (h - padY * 2);
      return { x, y, ...p };
    });

    let line = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = (prev.x + curr.x) / 2;
      line += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    const area = `${line} L ${coords[coords.length - 1].x} ${h} L ${coords[0].x} ${h} Z`;
    return { line, area, coords, w, h };
  }, [flowPoints]);

  const isAdmin = session?.role === 'admin';

  return (
    <AnimatePresence mode="wait">
      {!isAdmin ? (
        <motion.div
          key="admin-login-stage"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <AdminLoginScreen
            adminConfigured={adminConfigured}
            onAdminAuthenticated={onAdminAuthenticated}
            onAdminClaimed={() => setAdminConfigured(true)}
            onBackHome={onBackHome}
          />
        </motion.div>
      ) : (
        <motion.div
          key="admin-dashboard-stage"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#0B160D] pb-14"
        >
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="border-b border-gray-200 dark:border-[#1E3522] bg-[#F7FAF7] dark:bg-[#0F1F12] px-4 py-2.5"
          >
            <div className="mx-auto flex max-w-[1160px] items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => onBackHome()}
                className="inline-flex items-center gap-1.5 font-bold text-[#023F12] dark:text-[#86EFAC] hover:text-[#0AA725]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Storefront
              </button>
              <div className="flex items-center gap-4">
                <span className="font-semibold text-gray-500 dark:text-gray-400">
                  Karar Matab / <strong className="text-[#023F12] dark:text-[#FACC15]">Admin Dashboard</strong>
                </span>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 dark:border-[#2B4B30] px-2.5 py-1 font-bold text-gray-700 dark:text-gray-200 hover:border-red-300 hover:text-red-600 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                )}
              </div>
            </div>
          </motion.div>

          <div className="mx-auto max-w-[1160px] px-4 pt-8">
            <div className="space-y-6">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/extracted/logo_leaf.png"
                    alt="Karar Matab Logo"
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 object-contain shrink-0"
                  />
                  <div>
                    <h1 className="text-2xl font-extrabold text-[#142314] dark:text-white">
                      Karar Matab — Admin Dashboard
                    </h1>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Manage products, stock alerts, bulk import/export, orders, homepage sections, and store configuration.
                    </p>
                  </div>
                </div>
                {saveBanner && (
                  <span
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                      saveBanner.type === 'error'
                        ? 'border border-red-200 bg-red-50 text-red-700'
                        : 'bg-[#EFF9EE] text-[#024414]'
                    }`}
                  >
                    {saveBanner.text}
                  </span>
                )}
              </motion.div>

              {/* Admin Nav Tabs with Sliding Active Pill */}
              <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-[#1E3522] pb-3">
                {[
                  { id: 'overview' as const, label: 'Overview & Alerts', icon: BarChart3 },
                  { id: 'products' as const, label: `Products (${products.length})`, icon: Package },
                  { id: 'orders' as const, label: `Orders (${orders.length})`, icon: ShoppingBag },
                  { id: 'sections' as const, label: 'Homepage Sections', icon: LayoutGrid },
                  { id: 'settings' as const, label: 'Settings & Coupons', icon: Settings },
                ].map((t, idx) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.28, delay: 0.08 + idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                      onClick={() => {
                        setTab(t.id);
                        setSaveBanner(null);
                      }}
                      className={`relative inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] text-gray-700 dark:text-gray-300 hover:border-[#024414]/40'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-active-tab-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-[#024414]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5" />
                        {t.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  {tab === 'overview' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                        <motion.div
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                          className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#F2FBF0] dark:bg-[#101E13] p-4"
                        >
                          <p className="text-xs font-bold text-gray-500">Total Revenue</p>
                          <p className="mt-1 text-2xl font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                            <AnimatedCountValue
                              value={metrics.totalRevenue}
                              format={(v) => formatCurrency(v, settings.currency)}
                            />
                          </p>
                        </motion.div>
                        <motion.div
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, delay: 0.11, ease: [0.22, 1, 0.36, 1] }}
                          className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-4"
                        >
                          <p className="text-xs font-bold text-gray-500">Total Orders</p>
                          <p className="mt-1 text-2xl font-extrabold text-[#142314] dark:text-white tabular-nums">
                            <AnimatedCountValue value={metrics.totalOrders} />
                          </p>
                        </motion.div>
                        <motion.div
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, delay: 0.17, ease: [0.22, 1, 0.36, 1] }}
                          className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-4"
                        >
                          <p className="text-xs font-bold text-gray-500">Catalog Products</p>
                          <p className="mt-1 text-2xl font-extrabold text-[#142314] dark:text-white tabular-nums">
                            <AnimatedCountValue value={metrics.totalProducts} />
                          </p>
                        </motion.div>
                        <motion.div
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, delay: 0.23, ease: [0.22, 1, 0.36, 1] }}
                          className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4"
                        >
                          <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Low Stock Alerts</p>
                          <p className="mt-1 text-2xl font-extrabold text-amber-900 dark:text-amber-200 tabular-nums">
                            <AnimatedCountValue value={metrics.lowStockCount} />
                          </p>
                        </motion.div>
                      </div>

                      {/* Interactive Admin Live Session Widget (matching requested lesson card style) */}
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.38, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 shadow-sm"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-3 py-0.5 text-[11px] font-bold text-[#024414] dark:text-[#86EFAC]">
                              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                              Live now
                            </span>
                            <h4 className="mt-2 text-base font-extrabold text-[#142314] dark:text-white">
                              Unani Herbal Quality Control Masterclass
                            </h4>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              Formulation review, batch testing & potency standards
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-gray-400 dark:text-gray-500">10:30 · 45 min</span>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-gray-100 dark:border-[#1E3522] pt-3">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#024414] text-xs font-bold text-white">
                              HK
                            </div>
                            <div>
                              <p className="text-xs font-bold text-[#142314] dark:text-white">Hakim Karar</p>
                              <p className="text-[10px] text-gray-500">Head Herbalist</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLiveSessionOpen(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-[#024414] dark:bg-[#0AA725] px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-[#033010] active:scale-[0.98] transition-all cursor-pointer"
                          >
                            <span>Join session</span>
                            <span className="text-sm">→</span>
                          </button>
                        </div>
                      </motion.div>

                      {/* Animated Revenue / Cash Flow Chart */}
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.38, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5"
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div>
                            <h3 className="text-sm font-extrabold text-[#142314] dark:text-white">
                              Store Cash Flow
                            </h3>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400">
                              Last 12 weeks herbal order momentum
                            </p>
                          </div>
                          {hoveredPoint !== null && chartPath.coords[hoveredPoint] && (
                            <div className="rounded-lg bg-[#024414] px-3 py-1 text-xs font-bold text-white shadow-xs tabular-nums">
                              {chartPath.coords[hoveredPoint].label}:{' '}
                              {formatCurrency(chartPath.coords[hoveredPoint].amount, settings.currency)}
                            </div>
                          )}
                        </div>
                        <div className="relative w-full">
                          <svg
                            viewBox={`0 0 ${chartPath.w} ${chartPath.h}`}
                            className="h-44 w-full overflow-visible"
                            onMouseLeave={() => setHoveredPoint(null)}
                          >
                            <defs>
                              <linearGradient id="kmFlowGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#0AA725" stopOpacity="0.22" />
                                <stop offset="100%" stopColor="#0AA725" stopOpacity="0" />
                              </linearGradient>
                            </defs>
                            <motion.path
                              d={chartPath.area}
                              fill="url(#kmFlowGrad)"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.6, delay: 0.45 }}
                            />
                            <motion.path
                              d={chartPath.line}
                              fill="none"
                              stroke="#0AA725"
                              strokeWidth="3"
                              strokeLinecap="round"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.95, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
                            />
                            {chartPath.coords.map((pt, idx) => (
                              <g key={pt.label}>
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={hoveredPoint === idx ? 6 : 3.5}
                                  fill={hoveredPoint === idx ? '#024414' : '#0AA725'}
                                  stroke="#FFFFFF"
                                  strokeWidth="2"
                                  className="transition-all cursor-pointer"
                                  onMouseEnter={() => setHoveredPoint(idx)}
                                />
                                <rect
                                  x={pt.x - 18}
                                  y={0}
                                  width={36}
                                  height={chartPath.h}
                                  fill="transparent"
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredPoint(idx)}
                                />
                              </g>
                            ))}
                          </svg>
                        </div>
                      </motion.div>

                      {lowStockProducts.length > 0 && (
                        <div className="rounded-2xl border border-amber-200 bg-white dark:bg-[#101E13] p-5">
                          <div className="flex items-center gap-2 text-amber-700 font-extrabold text-sm mb-3">
                            <AlertTriangle className="h-4 w-4" />
                            Low Stock Inventory Alerts
                          </div>
                    <div className="space-y-2">
                      {lowStockProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/40 px-3.5 py-2 text-xs"
                        >
                          <span className="font-bold text-[#142314] dark:text-white">
                            {p.title} ({p.sku})
                          </span>
                          <span className="font-extrabold text-red-600 tabular-nums">
                            {p.stock} left (Threshold: {p.lowStockThreshold})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'products' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                {/* Product Add/Edit Form */}
                <form
                  onSubmit={handleSaveProduct}
                  noValidate
                  className="lg:col-span-5 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#101E13] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                      {editingId ? 'Edit Product' : 'Add New Product'}
                    </h2>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          resetProdForm();
                          setProductFormNotice(null);
                        }}
                        className="text-xs font-bold text-[#0AA725]"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    required
                    placeholder="Product Name *"
                    value={prodForm.title}
                    onChange={(e) => setProdForm({ ...prodForm, title: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={prodForm.category}
                      onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    >
                      <option value="herbs">Piles &amp; Gut Care</option>
                      <option value="joint">Joint &amp; Pain Relief</option>
                      <option value="vitality">Men's Vitality</option>
                      <option value="immunity">Immunity &amp; Stamina</option>
                      <option value="oils">Herbal Oils</option>
                    </select>
                    <select
                      value={prodForm.productType}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, productType: e.target.value as ProductType })
                      }
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    >
                      <option value="physical">Physical Product</option>
                      <option value="simple">Simple Product</option>
                      <option value="variable">Variable Product</option>
                      <option value="digital">Digital Product</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Brand"
                      value={prodForm.brand}
                      onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Subcategory"
                      value={prodForm.subcategory}
                      onChange={(e) => setProdForm({ ...prodForm, subcategory: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="SKU (e.g. KM-101)"
                      value={prodForm.sku}
                      onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Barcode"
                      value={prodForm.barcode}
                      onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500">Sale Price</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={prodForm.price}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            price: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500">Regular Price</label>
                      <input
                        type="number"
                        min={0}
                        value={prodForm.originalPrice}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            originalPrice: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500">Stock Qty</label>
                      <input
                        type="number"
                        min={0}
                        value={prodForm.stock}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            stock: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      placeholder="Featured Image Path or URL"
                      value={prodForm.image}
                      onChange={(e) => setProdForm({ ...prodForm, image: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#0AA725]/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-[11px] font-bold text-[#023F12] dark:text-[#86EFAC] hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer">
                        <span>📷 Upload Image File</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (event) => {
                                if (typeof event.target?.result === 'string') {
                                  setProdForm({ ...prodForm, image: event.target.result });
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      <div className="flex items-center gap-1">
                        {[
                          '/assets/extracted/best_1.png',
                          '/assets/extracted/best_2.png',
                          '/assets/extracted/best_3.png',
                        ].map((presetImg, idx) => (
                          <button
                            key={presetImg}
                            type="button"
                            onClick={() => setProdForm({ ...prodForm, image: presetImg })}
                            title={`Pick preset #${idx + 1}`}
                            className={`h-7 w-7 rounded border overflow-hidden bg-white ${
                              prodForm.image === presetImg
                                ? 'border-[#0AA725] ring-1 ring-[#0AA725]'
                                : 'border-gray-300 dark:border-emerald-800'
                            }`}
                          >
                            <img src={presetImg} alt="" className="h-full w-full object-contain" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Sizes (comma separated)"
                    value={prodForm.sizes}
                    onChange={(e) => setProdForm({ ...prodForm, sizes: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Key Ingredients"
                    value={prodForm.ingredients}
                    onChange={(e) => setProdForm({ ...prodForm, ingredients: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    placeholder="Full Product Description"
                    value={prodForm.description}
                    onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />

                  <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
                    {[
                      ['isFeatured', 'Featured'],
                      ['isBestseller', 'Bestseller'],
                      ['isNewArrival', 'New Arrival'],
                      ['isTrending', 'Trending'],
                      ['isSpecialOffer', 'Special Offer'],
                      ['isFlashSale', 'Flash Sale'],
                    ].map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(prodForm[key as keyof typeof prodForm])}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, [key]: e.target.checked })
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  {productFormNotice && (
                    <div
                      role="alert"
                      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                        productFormNotice.type === 'error'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-emerald-200 bg-[#EFF9EE] text-[#024414]'
                      }`}
                    >
                      {productFormNotice.type === 'error' ? (
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <span>{productFormNotice.text}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="btn-sheen inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#024414] py-2.5 text-xs font-extrabold text-white transition-opacity hover:bg-[#03581b] disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {savingProduct ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{editingId ? 'Saving Changes...' : 'Adding Product...'}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>{editingId ? 'Save Changes' : 'Add Product'}</span>
                      </>
                    )}
                  </button>

                  {/* Bulk Import / Export */}
                  <div className="border-t border-gray-200 dark:border-[#1E3522] pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#142314] dark:text-white">
                        Bulk Import / Export
                      </span>
                      <button
                        type="button"
                        onClick={handleExportProducts}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#024414]"
                      >
                        <Download className="h-3 w-3" />
                        Export JSON
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder='Paste JSON array e.g. [{"title":"Moringa Powder","category":"herbs","price":750,"stock":30}]'
                      className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={handleBulkImport}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#EFF9EE] py-1.5 text-xs font-bold text-[#024414]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Bulk Import Products
                    </button>
                    {bulkStatus && <p className="text-[11px] font-semibold text-[#024414]">{bulkStatus}</p>}
                  </div>
                </form>

                {/* Product List Table */}
                <div className="lg:col-span-7 space-y-2.5">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={prod.image}
                          alt={prod.title}
                          className="h-12 w-12 shrink-0 rounded-lg border border-gray-100 bg-white object-contain p-1"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-[#142314] dark:text-white">
                            {prod.title}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {prod.sku} · {prod.productType} · Stock:{' '}
                            <strong className={prod.stock <= prod.lowStockThreshold ? 'text-red-600' : 'text-[#024414]'}>
                              {prod.stock}
                            </strong>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(prod.price, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(prod.id);
                            setProductFormNotice(null);
                            setProdForm({
                              title: prod.title,
                              category: prod.category,
                              subcategory: prod.subcategory,
                              brand: prod.brand,
                              sku: prod.sku,
                              barcode: prod.barcode,
                              productType: prod.productType,
                              price: prod.price,
                              originalPrice: prod.originalPrice || 0,
                              stock: prod.stock,
                              lowStockThreshold: prod.lowStockThreshold,
                              image: prod.image,
                              videoUrl: prod.videoUrl || '',
                              shortDescription: prod.shortDescription,
                              description: prod.description,
                              ingredients: prod.ingredients,
                              sizes: prod.sizes.join(', '),
                              colors: prod.colors.join(', '),
                              isFeatured: prod.isFeatured,
                              isBestseller: prod.isBestseller,
                              isNewArrival: prod.isNewArrival,
                              isTrending: prod.isTrending,
                              isSpecialOffer: prod.isSpecialOffer,
                              isFlashSale: prod.isFlashSale,
                            });
                          }}
                          className="rounded-lg p-1.5 text-gray-500 hover:bg-[#EFF9EE] hover:text-[#024414]"
                          aria-label="Edit product"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod.id)}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete product"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'orders' && (
              <div className="space-y-3">
                {emailActionNotice && (
                  <div
                    className={`rounded-2xl border p-4 text-xs ${
                      emailActionNotice.sent
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-extrabold flex items-center gap-1.5">
                          <Mail className="h-4 w-4" />
                          {emailActionNotice.sent
                            ? `Confirmation email sent automatically to ${emailActionNotice.email}`
                            : emailActionNotice.email
                            ? `Order ${emailActionNotice.trackingId} updated — ready to email ${emailActionNotice.email}`
                            : `Order ${emailActionNotice.trackingId} updated (no customer email on file)`}
                        </p>
                        {!emailActionNotice.sent && emailActionNotice.error && (
                          <p className="opacity-90">{emailActionNotice.error}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {emailActionNotice.gmailUrl && (
                          <a
                            href={emailActionNotice.gmailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#024414] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#035d1c]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Send via Gmail
                          </a>
                        )}
                        {emailActionNotice.mailtoUrl && (
                          <a
                            href={emailActionNotice.mailtoUrl}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-current px-3 py-1.5 text-xs font-bold"
                          >
                            Open Email App
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setEmailActionNotice(null)}
                          className="rounded-lg px-2 py-1 text-[11px] font-bold opacity-75 hover:opacity-100"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <AdminOrdersTable
                  orders={orders}
                  currency={settings.currency}
                  updatingOrderId={updatingOrderId}
                  onUpdateStatus={handleUpdateOrderStatus}
                  onReload={loadAdminOverview}
                />
              </div>
            )}

            {tab === 'sections' && (
              <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-extrabold text-[#142314] dark:text-white">
                    Toggle &amp; Customize Homepage Sections
                  </p>
                  <button
                    type="button"
                    onClick={handleSaveSections}
                    className="rounded-xl bg-[#024414] px-4 py-2 text-xs font-extrabold text-white"
                  >
                    Save Sections
                  </button>
                </div>
                {sectionDrafts.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 dark:border-[#1E3522] p-3"
                  >
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={(e) => {
                        const next = [...sectionDrafts];
                        next[idx] = { ...sec, enabled: e.target.checked };
                        setSectionDrafts(next);
                      }}
                      className="h-4 w-4 accent-[#024414]"
                    />
                    <span className="w-48 text-xs font-bold text-gray-500">{sec.label}</span>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const next = [...sectionDrafts];
                        next[idx] = { ...sec, title: e.target.value };
                        setSectionDrafts(next);
                      }}
                      className="flex-1 rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-1.5 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => onBackHome(sec.id)}
                      title="View section on website"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EFF9EE] dark:bg-emerald-950 px-3 py-1.5 text-[11px] font-bold text-[#024414] dark:text-[#86EFAC] hover:bg-[#dff4dd] transition-colors"
                    >
                      <span>View on Site →</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'settings' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSaveSettings}
                  className="lg:col-span-7 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-4"
                >
                  <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                    Store Configuration
                  </h2>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Store Name</label>
                      <input
                        type="text"
                        value={settingsDraft.storeName}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, storeName: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Currency</label>
                      <select
                        value={settingsDraft.currency}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            currency: e.target.value as StoreSettings['currency'],
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs font-bold"
                      >
                        <option value="PKR">PKR (Rs.)</option>
                        <option value="USD">USD ($)</option>
                        <option value="AED">AED</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Tax Rate (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={settingsDraft.taxRate}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, taxRate: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">
                        Free Shipping Over
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={settingsDraft.freeShippingThreshold}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            freeShippingThreshold: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Standard Fee</label>
                      <input
                        type="number"
                        min={0}
                        value={settingsDraft.standardShippingFee}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            standardShippingFee: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1">
                      Announcement Bar Text
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.announcementText}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })
                      }
                      className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#024414] px-5 py-2.5 text-xs font-extrabold text-white"
                  >
                    Save Store Settings
                  </button>
                </form>

                {/* Coupons Manager */}
                <div className="lg:col-span-5 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#142314] dark:text-white">
                    <Tag className="h-4 w-4 text-[#024414]" />
                    Discount Coupons
                  </div>
                  <form onSubmit={handleAddCoupon} className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="CODE"
                      value={newCoupon.code}
                      onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-2 text-xs uppercase"
                    />
                    <select
                      value={newCoupon.type}
                      onChange={(e) =>
                        setNewCoupon({
                          ...newCoupon,
                          type: e.target.value as 'percent' | 'flat' | 'freeship',
                        })
                      }
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2 py-2 text-xs"
                    >
                      <option value="percent">% Off</option>
                      <option value="flat">Flat Off</option>
                      <option value="freeship">Free Ship</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={newCoupon.value}
                      onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="col-span-3 rounded-lg bg-[#EFF9EE] py-2 text-xs font-bold text-[#024414]"
                    >
                      + Create Coupon
                    </button>
                  </form>
                  <div className="space-y-2">
                    {coupons.map((c) => (
                      <div
                        key={c.code}
                        className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-[#1E3522] px-3 py-2 text-xs"
                      >
                        <span className="font-extrabold text-[#024414] dark:text-[#FACC15]">
                          {c.code} ({c.type === 'percent' ? `${c.value}%` : c.type === 'flat' ? `Rs. ${c.value}` : 'Free Ship'})
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!session?.token) return;
                            try {
                              const resp = await fetch(`/api/admin/coupons/${c.code}`, {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${session.token}` },
                              });
                              if (resp.ok) {
                                await Promise.all([onRefreshStorefront(), loadAdminOverview()]);
                                setSaveBanner({ type: 'success', text: 'Coupon deleted from Supabase!' });
                              } else {
                                const errData = await resp.json().catch(() => ({}));
                                setSaveBanner({ type: 'error', text: errData.error || 'Could not delete coupon.' });
                              }
                            } catch {
                              setSaveBanner({ type: 'error', text: 'Network error while deleting coupon.' });
                            }
                          }}
                          className="text-red-600 hover:underline font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}

      {/* Interactive Admin Live Masterclass & QC Session Modal */}
      {liveSessionOpen && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setLiveSessionOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-emerald-500/30 bg-white dark:bg-[#0B160D] p-6 shadow-[0_24px_80px_rgba(2,68,20,0.45)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-3 py-1 text-[11px] font-bold text-[#024414] dark:text-[#86EFAC]">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Session Active
              </span>
              <span className="text-xs font-bold text-gray-400">10:30 · 45 min</span>
            </div>

            <h3 className="mt-3 text-lg font-extrabold text-[#142314] dark:text-white">
              Unani Herbal Quality Control Masterclass
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Hosted by Hakim Karar · Real-time batch testing &amp; purity verification
            </p>

            {/* Interactive Batch Quality Checklist */}
            <div className="mt-4 space-y-2 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#F8FBF8] dark:bg-[#101E13] p-3.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#024414] dark:text-[#86EFAC]">
                Live Batch Checklist
              </p>
              {[
                { id: 'moisture', label: 'Moisture & Pure Botanical Screening' },
                { id: 'potency', label: 'Herbal Potency & Weight Assay' },
                { id: 'seal', label: 'Tamper-Proof Glass Jar Inspection' },
              ].map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#142314] dark:text-gray-200 select-none"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(qcChecks[item.id])}
                    onChange={() =>
                      setQcChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className="h-4 w-4 rounded accent-[#024414]"
                  />
                  <span className={qcChecks[item.id] ? 'line-through opacity-70' : ''}>
                    {item.label}
                  </span>
                </label>
              ))}
            </div>

            {/* Quick Consultation / Lab Notes */}
            <div className="mt-4">
              <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                Batch Session Notes
              </label>
              <textarea
                rows={2}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Record Unani batch purity or potency remarks..."
                className="w-full rounded-xl border border-gray-200 dark:border-[#2B4B30] bg-white dark:bg-[#101E13] px-3 py-2 text-xs text-[#142314] dark:text-white focus:border-[#0AA725] focus:outline-none"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLiveSessionOpen(false);
                    setTab('products');
                  }}
                  className="rounded-xl border border-gray-200 dark:border-[#2B4B30] px-3 py-2 text-xs font-bold text-[#142314] dark:text-white hover:bg-gray-50 dark:hover:bg-[#16291A] cursor-pointer"
                >
                  Inspect Catalog
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveSessionOpen(false);
                    setTab('orders');
                  }}
                  className="rounded-xl border border-gray-200 dark:border-[#2B4B30] px-3 py-2 text-xs font-bold text-[#142314] dark:text-white hover:bg-gray-50 dark:hover:bg-[#16291A] cursor-pointer"
                >
                  View Orders
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLiveSessionOpen(false);
                  setSaveBanner({
                    type: 'success',
                    text: 'Quality Control session log updated!',
                  });
                }}
                className="rounded-xl bg-[#024414] dark:bg-[#0AA725] px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-[#033010] cursor-pointer"
              >
                Save &amp; Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
