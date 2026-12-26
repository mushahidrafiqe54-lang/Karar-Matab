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
  Video,
  Film,
  RefreshCw,
  Star,
  Eye,
  EyeOff,
  ShieldCheck,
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
  StoreVideo,
  CustomerReview,
} from '../types/store';
import { OrderRecord } from './CartDrawer';
import { formatCurrency } from '../i18n/translations';
import { extractVideoUrlInput, resolveClientVideoSource } from '../utils/videoUrl';

interface AdminDashboardProps {
  session: UserSession | null;
  products: StoreProduct[];
  sections: HomepageSectionConfig[];
  settings: StoreSettings;
  videos: StoreVideo[];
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
  videos,
  onAdminAuthenticated,
  onRefreshStorefront,
  onLogout,
  onBackHome,
}) => {
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'reviews' | 'videos' | 'sections' | 'settings'>('overview');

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
  const [customers, setCustomers] = useState<
    Array<{
      id: string;
      name: string;
      email: string;
      phone: string;
      orderCount: number;
      totalSpent: number;
      lastOrderAt: string;
      createdAt: string;
    }>
  >([]);
  const [customersOrdersError, setCustomersOrdersError] = useState<string | null>(null);
  const [customersOrdersCount, setCustomersOrdersCount] = useState<number | null>(null);
  const [refreshingCustomers, setRefreshingCustomers] = useState(false);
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
  const [uploadingImage, setUploadingImage] = useState(false);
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
  const [videoForm, setVideoForm] = useState({
    title: '',
    caption: '',
    videoUrl: '',
    thumbnailUrl: '',
    productId: '',
  });
  const [savingVideo, setSavingVideo] = useState(false);
  const [videoNotice, setVideoNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [emailStatus, setEmailStatus] = useState<{
    resendConfigured: boolean;
    hasVerifiedDomainFrom: boolean;
    emailFromDomain: string | null;
    smtpConfigured: boolean;
    canSendToAnyRecipient: boolean;
    sandboxOnly: boolean;
  } | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [adminReviews, setAdminReviews] = useState<CustomerReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [reviewActionId, setReviewActionId] = useState<number | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<number | null>(null);
  const [reviewNotice, setReviewNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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
    setLoadingReviews(true);
    try {
      const [resp, emailResp, custResp, revResp] = await Promise.all([
        fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch('/api/admin/email-status', {
          headers: { Authorization: `Bearer ${session.token}` },
        }).catch(() => null),
        fetch('/api/admin/customers', {
          headers: { Authorization: `Bearer ${session.token}` },
        }).catch(() => null),
        fetch('/api/admin/reviews', {
          headers: { Authorization: `Bearer ${session.token}` },
        }).catch(() => null),
      ]);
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
      if (emailResp && emailResp.ok) {
        const eData = await emailResp.json().catch(() => null);
        if (eData) setEmailStatus(eData);
      }
      if (custResp && custResp.ok) {
        const cData = await custResp.json().catch(() => null);
        if (cData && Array.isArray(cData.customers)) setCustomers(cData.customers);
        setCustomersOrdersError(cData?.ordersError ? String(cData.ordersError) : null);
        setCustomersOrdersCount(typeof cData?.ordersCount === 'number' ? cData.ordersCount : null);
      }
      if (revResp && revResp.ok) {
        const rData = await revResp.json().catch(() => null);
        if (rData && Array.isArray(rData.reviews)) {
          setAdminReviews(rData.reviews);
        }
      }
    } catch {
      // ignore transient network check
    } finally {
      setLoadingReviews(false);
    }
  }, [session?.token, session?.role]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const handleRefreshCustomers = async () => {
    if (refreshingCustomers) return;
    setRefreshingCustomers(true);
    try {
      await loadAdminOverview();
    } finally {
      setRefreshingCustomers(false);
    }
  };

  const handleToggleReviewVisibility = async (rev: CustomerReview) => {
    if (!session?.token || reviewActionId !== null) return;
    const nextHidden = !Boolean(rev.isHidden);
    setReviewActionId(rev.id);
    setReviewNotice(null);
    try {
      const resp = await fetch(`/api/admin/reviews/${rev.id}/visibility`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ isHidden: nextHidden }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setReviewNotice({ type: 'error', text: data.error || 'Could not update review visibility.' });
        return;
      }
      setAdminReviews((prev) =>
        prev.map((item) => (item.id === rev.id ? { ...item, isHidden: nextHidden } : item))
      );
      setReviewNotice({
        type: 'success',
        text: nextHidden
          ? `Review by "${rev.userName}" is now hidden from the website.`
          : `Review by "${rev.userName}" is now visible on the website.`,
      });
      await onRefreshStorefront();
    } catch {
      setReviewNotice({ type: 'error', text: 'Network error while updating review visibility.' });
    } finally {
      setReviewActionId(null);
    }
  };

  const handleToggleReviewVerified = async (rev: CustomerReview) => {
    if (!session?.token || reviewActionId !== null) return;
    const nextVerified = !Boolean(rev.verified);
    setReviewActionId(rev.id);
    setReviewNotice(null);
    try {
      const resp = await fetch(`/api/admin/reviews/${rev.id}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ verified: nextVerified }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setReviewNotice({ type: 'error', text: data.error || 'Could not update review badge.' });
        return;
      }
      setAdminReviews((prev) =>
        prev.map((item) => (item.id === rev.id ? { ...item, verified: nextVerified } : item))
      );
      setReviewNotice({
        type: 'success',
        text: nextVerified
          ? `Marked "${rev.userName}" as Verified Buyer.`
          : `Updated "${rev.userName}" badge to Customer.`,
      });
      await onRefreshStorefront();
    } catch {
      setReviewNotice({ type: 'error', text: 'Network error while updating review badge.' });
    } finally {
      setReviewActionId(null);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    if (!session?.token || reviewActionId !== null) return;
    setReviewActionId(reviewId);
    setReviewNotice(null);
    try {
      const resp = await fetch(`/api/admin/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setReviewNotice({ type: 'error', text: data.error || 'Could not delete review.' });
        return;
      }
      setAdminReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setConfirmDeleteReviewId(null);
      setReviewNotice({ type: 'success', text: 'Review permanently deleted from database & website.' });
      await onRefreshStorefront();
    } catch {
      setReviewNotice({ type: 'error', text: 'Network error while deleting review.' });
    } finally {
      setReviewActionId(null);
    }
  };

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

  const uploadAdminImageFile = async (
    file: File,
    onSuccess: (url: string) => void,
    onError: (msg: string) => void
  ) => {
    if (!session?.token) {
      onError('Admin session expired. Please sign out and sign in again.');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type.toLowerCase())) {
      onError('Only PNG, JPG, WebP, or GIF image files are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onError('Image size must be 5 MB or less.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Could not read file.'));
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/admin/upload-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ dataUrl, fileName: file.name }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.url) {
        onError(data.error || 'Could not upload image.');
        return;
      }
      onSuccess(String(data.url));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const flowPoints = useMemo(() => {
    if (orders.length === 0) {
      return [
        { label: 'No Orders Yet', amount: 0 },
        { label: 'Today', amount: 0 },
      ];
    }
    const byDay = new Map<string, number>();
    const chronological = [...orders].reverse();
    for (const o of chronological) {
      const rawDate = String(o.createdAt || '').split('T')[0] || 'Order';
      byDay.set(rawDate, (byDay.get(rawDate) || 0) + Number(o.total || 0));
    }
    const entries = Array.from(byDay.entries()).map(([label, amount]) => ({
      label,
      amount: Math.round(amount),
    }));
    if (entries.length === 1) {
      return [{ label: 'Opening Balance', amount: 0 }, entries[0]];
    }
    return entries.slice(-12);
  }, [orders]);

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
                  { id: 'reviews' as const, label: `Reviews (${adminReviews.length})`, icon: Star },
                  { id: 'videos' as const, label: `Videos (${videos.length})`, icon: Video },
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

                <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h4 className="text-sm font-extrabold text-[#142314] dark:text-white">
                      Registered Customers ({customers.length || metrics.customersCount})
                    </h4>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-gray-500">
                        Newsletter: {metrics.newsletterCount}
                      </span>
                      <button
                        type="button"
                        onClick={handleRefreshCustomers}
                        disabled={refreshingCustomers}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] px-3 py-1.5 text-xs font-extrabold text-[#142314] dark:text-white hover:border-[#024414]/40 cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${refreshingCustomers ? 'animate-spin' : ''}`} />
                        {refreshingCustomers ? 'Refreshing...' : 'Refresh'}
                      </button>
                    </div>
                  </div>
                  {customersOrdersError && (
                    <p className="mb-3 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      Could not load order totals: {customersOrdersError}
                    </p>
                  )}
                  {!customersOrdersError && customersOrdersCount === 0 && customers.length > 0 && (
                    <p className="mb-3 text-xs text-gray-500">
                      No orders have been placed in the database yet, so order counts and spend are Rs. 0.
                    </p>
                  )}
                  {customers.length === 0 ? (
                    <p className="text-xs text-gray-500">
                      No customer records loaded yet. Ensure SUPABASE_SERVICE_ROLE_KEY is valid or customers have registered.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-[#1E3522] text-gray-500">
                            <th className="py-2 pr-3 font-bold">Customer</th>
                            <th className="py-2 pr-3 font-bold">Contact</th>
                            <th className="py-2 pr-3 font-bold">Orders</th>
                            <th className="py-2 pr-3 font-bold">Total Spent</th>
                            <th className="py-2 font-bold">Joined</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-[#1E3522]">
                          {customers.slice(0, 50).map((c) => (
                            <tr key={c.id}>
                              <td className="py-2 pr-3 font-bold text-[#142314] dark:text-white">
                                {c.name}
                              </td>
                              <td className="py-2 pr-3 text-gray-600 dark:text-gray-300">
                                {c.email}
                                {c.phone ? ` · ${c.phone}` : ''}
                              </td>
                              <td className="py-2 pr-3 tabular-nums">{c.orderCount}</td>
                              <td className="py-2 pr-3 font-bold text-[#024414] dark:text-[#FACC15] tabular-nums">
                                {formatCurrency(c.totalSpent, settings.currency)}
                              </td>
                              <td className="py-2 text-gray-500">{c.createdAt || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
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
                        <span>{uploadingImage ? '⏳ Uploading to Storage...' : '📷 Upload Image File'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          disabled={uploadingImage}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setProductFormNotice(null);
                            uploadAdminImageFile(
                              file,
                              (uploadedUrl) => {
                                setProdForm((prev) => ({ ...prev, image: uploadedUrl }));
                                setProductFormNotice({
                                  type: 'success',
                                  text: 'Image uploaded securely to storage!',
                                });
                              },
                              (msg) => {
                                setProductFormNotice({ type: 'error', text: msg });
                              }
                            );
                            e.target.value = '';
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

            {tab === 'videos' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Admin-Only Video Upload / Add Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!session?.token || savingVideo) return;
                    setVideoNotice(null);
                    const normalizedUrl = extractVideoUrlInput(videoForm.videoUrl);
                    if (!videoForm.title.trim() || !normalizedUrl) {
                      setVideoNotice({
                        type: 'error',
                        text: 'Please provide both a video title and a valid video link or uploaded file.',
                      });
                      return;
                    }
                    setSavingVideo(true);
                    try {
                      const resp = await fetch('/api/admin/videos', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${session.token}`,
                        },
                        body: JSON.stringify({
                          ...videoForm,
                          videoUrl: normalizedUrl,
                        }),
                      });
                      const data = await resp.json().catch(() => ({}));
                      if (!resp.ok) {
                        setVideoNotice({
                          type: 'error',
                          text: data.error || 'Could not publish video.',
                        });
                      } else {
                        setVideoForm({
                          title: '',
                          caption: '',
                          videoUrl: '',
                          thumbnailUrl: '',
                          productId: '',
                        });
                        await onRefreshStorefront();
                        setVideoNotice({
                          type: 'success',
                          text: 'Video published! It is now live in the Storefront Video Showcase.',
                        });
                        setSaveBanner({
                          type: 'success',
                          text: 'Video published to storefront!',
                        });
                      }
                    } catch {
                      setVideoNotice({
                        type: 'error',
                        text: 'Network error while uploading video.',
                      });
                    } finally {
                      setSavingVideo(false);
                    }
                  }}
                  className="lg:col-span-5 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#142314] dark:text-white">
                      <Video className="h-4 w-4 text-[#0AA725]" />
                      Add Storefront Video (Admin Only)
                    </h2>
                    <span className="rounded-full bg-[#EFF9EE] dark:bg-emerald-950/70 px-2.5 py-0.5 text-[10px] font-bold text-[#024414] dark:text-[#86EFAC]">
                      Admin Protected
                    </span>
                  </div>

                  {videoNotice && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        videoNotice.type === 'error'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-emerald-200 bg-[#EFF9EE] text-[#024414]'
                      }`}
                    >
                      {videoNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1">
                      Video Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={videoForm.title}
                      onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
                      placeholder="e.g. How Pure Himalayan Shilajit is Purified"
                      className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1">
                      Upload Video File (MP4 / WebM / MOV, max 18MB) or Paste Any Video Link *
                    </label>
                    <div className="flex flex-col gap-2">
                      <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#0AA725]/60 bg-[#F7FBF6] dark:bg-[#0B160D] px-3 py-2.5 text-xs font-bold text-[#024414] dark:text-[#86EFAC] hover:bg-[#EFF9EE] transition-colors cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {videoForm.videoUrl.startsWith('data:video/')
                            ? 'Video File Attached (Ready to Publish)'
                            : 'Choose Video From Computer / Mobile'}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,video/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 18 * 1024 * 1024) {
                              setVideoNotice({
                                type: 'error',
                                text: 'Video file is too large (max 18MB). Use a shorter clip or paste a video link.',
                              });
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setVideoForm((prev) => ({
                                  ...prev,
                                  videoUrl: reader.result as string,
                                  title: prev.title || file.name.replace(/\.[^.]+$/, ''),
                                }));
                                setVideoNotice(null);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      <input
                        type="text"
                        required
                        value={
                          videoForm.videoUrl.startsWith('data:video/')
                            ? '[Uploaded Video File Attached]'
                            : videoForm.videoUrl
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          const cleaned = raw.includes('<') ? extractVideoUrlInput(raw) : raw;
                          setVideoForm({ ...videoForm, videoUrl: cleaned || raw });
                        }}
                        placeholder="YouTube, TikTok, Instagram Reel, Facebook, Vimeo, Google Drive, or MP4 URL..."
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                      />
                      <p className="text-[10.5px] text-gray-500 dark:text-gray-400">
                        {videoForm.videoUrl.trim() && !videoForm.videoUrl.startsWith('data:video/')
                          ? `Detected source: ${resolveClientVideoSource(videoForm.videoUrl).platform}`
                          : 'Supports YouTube, Shorts, TikTok, Instagram Reels, Facebook, Vimeo, Google Drive, Dropbox, Dailymotion, Loom, Streamable, or direct MP4/WebM links.'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1">
                      Description / Caption
                    </label>
                    <textarea
                      rows={2}
                      value={videoForm.caption}
                      onChange={(e) => setVideoForm({ ...videoForm, caption: e.target.value })}
                      placeholder="Short note about dosage, herbal benefits, or preparation..."
                      className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1">
                        Link Product (Optional)
                      </label>
                      <select
                        value={videoForm.productId}
                        onChange={(e) => setVideoForm({ ...videoForm, productId: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-2.5 py-2 text-xs text-[#142314] dark:text-white"
                      >
                        <option value="">No linked product</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1">
                        Thumbnail URL or Upload (Optional)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={videoForm.thumbnailUrl}
                          onChange={(e) =>
                            setVideoForm({ ...videoForm, thumbnailUrl: e.target.value })
                          }
                          placeholder="https://... or /assets/..."
                          className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                        />
                        <label className="shrink-0 rounded-lg border border-[#0AA725]/50 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-2 text-[11px] font-bold text-[#023F12] dark:text-[#86EFAC] cursor-pointer hover:bg-emerald-100">
                          📷
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            disabled={uploadingImage}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              uploadAdminImageFile(
                                file,
                                (url) => setVideoForm((prev) => ({ ...prev, thumbnailUrl: url })),
                                (msg) => setVideoNotice({ type: 'error', text: msg })
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingVideo}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#024414] hover:bg-[#035a1b] py-2.5 text-xs font-extrabold text-white shadow disabled:opacity-60 cursor-pointer"
                  >
                    {savingVideo ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Publishing Video...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Publish Video to Storefront</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Published Videos List */}
                <div className="lg:col-span-7 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                      Published Storefront Videos ({videos.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => onBackHome()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0AA725] hover:underline cursor-pointer"
                    >
                      <span>View on Storefront</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>

                  {videos.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-200 dark:border-[#2B4B30] p-8 text-center">
                      <Film className="mx-auto h-8 w-8 text-gray-400 mb-2" />
                      <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                        No videos added yet
                      </p>
                      <p className="mt-1 text-[11px] text-gray-400">
                        Upload a video file or paste any video link (YouTube, TikTok, Instagram, Facebook, Drive, MP4) on the left to show it in your website&apos;s Video Showcase.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                      {videos.map((v) => {
                        const resolvedMeta = resolveClientVideoSource(v.videoUrl);
                        const previewThumb = v.thumbnailUrl || resolvedMeta.autoThumbnailUrl;
                        return (
                        <div
                          key={v.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFBF9] dark:bg-[#0B160D] p-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black text-white">
                              {resolvedMeta.kind === 'video' && resolvedMeta.streamUrl ? (
                                <video
                                  src={resolvedMeta.streamUrl}
                                  poster={previewThumb}
                                  muted
                                  preload="metadata"
                                  className="h-full w-full object-cover"
                                />
                              ) : previewThumb ? (
                                <img
                                  src={previewThumb}
                                  alt={v.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Film className="h-6 w-6 text-emerald-300" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <h3 className="text-xs font-extrabold text-[#142314] dark:text-white truncate">
                                {v.title}
                              </h3>
                              {v.caption && (
                                <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400 line-clamp-1">
                                  {v.caption}
                                </p>
                              )}
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                                <span className="rounded bg-gray-100 dark:bg-emerald-950/60 px-2 py-0.5 font-bold text-gray-700 dark:text-emerald-200">
                                  {resolvedMeta.platform}
                                </span>
                                {v.productTitle && (
                                  <span className="rounded bg-[#EFF9EE] px-2 py-0.5 font-bold text-[#024414]">
                                    Product: {v.productTitle}
                                  </span>
                                )}
                                <span className="text-gray-400 truncate max-w-[200px]">
                                  {v.videoUrl.startsWith('/assets/uploads/')
                                    ? 'Uploaded Video File'
                                    : v.videoUrl.startsWith('data:video/')
                                    ? 'Embedded Video'
                                    : v.videoUrl}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              if (!session?.token) return;
                              try {
                                const resp = await fetch(`/api/admin/videos/${encodeURIComponent(v.id)}`, {
                                  method: 'DELETE',
                                  headers: { Authorization: `Bearer ${session.token}` },
                                });
                                if (resp.ok) {
                                  await onRefreshStorefront();
                                  setVideoNotice({
                                    type: 'success',
                                    text: `Removed "${v.title}" from storefront.`,
                                  });
                                } else {
                                  const errData = await resp.json().catch(() => ({}));
                                  setVideoNotice({
                                    type: 'error',
                                    text: errData.error || 'Failed to delete video.',
                                  });
                                }
                              } catch {
                                setVideoNotice({
                                  type: 'error',
                                  text: 'Network error while deleting video.',
                                });
                              }
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer self-end sm:self-center"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'reviews' && (() => {
              const hiddenCount = adminReviews.filter((r) => Boolean(r.isHidden)).length;
              const visibleCount = adminReviews.length - hiddenCount;
              const filteredReviews = adminReviews.filter((r) => {
                if (reviewFilter === 'visible') return !r.isHidden;
                if (reviewFilter === 'hidden') return Boolean(r.isHidden);
                return true;
              });

              return (
                <div className="space-y-5">
                  {/* Top Header Card */}
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#142314] dark:text-white">
                          <Star className="h-4 w-4 text-[#F59E0B] fill-[#F59E0B]" />
                          Customer Reviews Moderation
                        </h2>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          Hide/show reviews on the storefront or permanently remove reviews from the database.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl border border-gray-200 dark:border-[#1E3522] bg-gray-50 dark:bg-[#0B160D] p-1 text-[11px] font-bold">
                          {(
                            [
                              { id: 'all', label: `All (${adminReviews.length})` },
                              { id: 'visible', label: `Visible (${visibleCount})` },
                              { id: 'hidden', label: `Hidden (${hiddenCount})` },
                            ] as const
                          ).map((pill) => (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setReviewFilter(pill.id)}
                              className={`rounded-lg px-3 py-1 transition-colors cursor-pointer ${
                                reviewFilter === pill.id
                                  ? 'bg-[#024414] text-white'
                                  : 'text-gray-600 dark:text-gray-300 hover:text-[#142314]'
                              }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={loadAdminOverview}
                          disabled={loadingReviews}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-1.5 text-xs font-bold text-[#024414] dark:text-emerald-300 hover:border-[#0AA725] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loadingReviews ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>
                    </div>

                    {reviewNotice && (
                      <div
                        className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                          reviewNotice.type === 'error'
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-emerald-200 bg-[#EFF9EE] text-[#024414]'
                        }`}
                      >
                        {reviewNotice.text}
                      </div>
                    )}
                  </div>

                  {/* Reviews List */}
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5">
                    {loadingReviews && adminReviews.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0AA725]" />
                        Loading customer reviews...
                      </div>
                    ) : filteredReviews.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-200 dark:border-[#2B4B30] py-12 text-center text-xs text-gray-500 dark:text-gray-400">
                        {reviewFilter === 'all'
                          ? 'No customer reviews found yet.'
                          : `No ${reviewFilter} reviews found.`}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredReviews.map((rev) => {
                          const matchedProd = products.find((p) => p.id === rev.productId);
                          const isBusy = reviewActionId === rev.id;
                          const stars = Math.max(1, Math.min(5, Math.round(rev.rating || 5)));

                          return (
                            <div
                              key={rev.id}
                              className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center transition-colors ${
                                rev.isHidden
                                  ? 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/15'
                                  : 'border-gray-200 dark:border-[#1E3522] bg-[#FAFBF9] dark:bg-[#0B160D]'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-extrabold text-[#142314] dark:text-white">
                                    {rev.userName}
                                  </span>

                                  <div className="flex items-center gap-0.5 text-[#F59E0B]">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <Star
                                        key={i}
                                        className={`h-3.5 w-3.5 ${
                                          i < stars ? 'fill-current' : 'text-gray-300 dark:text-emerald-900'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      rev.verified
                                        ? 'bg-emerald-100 text-[#024414] dark:bg-emerald-950/70 dark:text-emerald-300'
                                        : 'bg-gray-100 text-gray-600 dark:bg-emerald-950/40 dark:text-gray-300'
                                    }`}
                                  >
                                    {rev.verified ? 'Verified' : 'Customer'}
                                  </span>

                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      rev.isHidden
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                    }`}
                                  >
                                    {rev.isHidden ? 'Hidden' : 'Visible'}
                                  </span>

                                  {rev.createdAt && (
                                    <span className="text-[11px] text-gray-400">
                                      • {rev.createdAt}
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-200">
                                  &ldquo;{rev.comment}&rdquo;
                                </p>

                                <div className="flex items-center gap-2 pt-0.5">
                                  {matchedProd?.image && (
                                    <img
                                      src={matchedProd.image}
                                      alt={matchedProd.title}
                                      className="h-6 w-6 rounded object-contain bg-white border border-gray-200"
                                    />
                                  )}
                                  <span className="text-[11px] font-semibold text-[#0E6F4E] dark:text-emerald-300">
                                    Product: {rev.productTitle || matchedProd?.title || rev.productId}
                                  </span>
                                </div>
                              </div>

                              {/* Actions: Hide/Show, Verify/Unverify, Delete */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleReviewVisibility(rev)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                    rev.isHidden
                                      ? 'border-emerald-200 bg-[#EFF9EE] text-[#024414] hover:bg-emerald-100'
                                      : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  }`}
                                >
                                  {rev.isHidden ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>Show</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      <span>Hide</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleReviewVerified(rev)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-[#2B4B30] bg-white dark:bg-[#101E13] px-3 py-1.5 text-[11px] font-bold text-gray-700 dark:text-emerald-200 hover:border-[#0AA725] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#0AA725]" />
                                  <span>{rev.verified ? 'Unverify' : 'Verify'}</span>
                                </button>

                                {confirmDeleteReviewId === rev.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteReview(rev.id)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      {isBusy ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-3 w-3" />
                                      )}
                                      <span>Confirm Delete</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setConfirmDeleteReviewId(null)}
                                      className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteReviewId(rev.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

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

                {/* Email Delivery (Resend / Gmail SMTP) Diagnostics & Test Send */}
                <div className="lg:col-span-12 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#142314] dark:text-white">
                        <Mail className="h-4 w-4 text-[#0AA725]" />
                        Customer Email Delivery (Send to Any Email Address)
                      </h2>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        Automatically sends order confirmations, status updates, and tracking receipts to any customer email.
                      </p>
                    </div>
                    {emailStatus && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                          emailStatus.canSendToAnyRecipient
                            ? 'bg-emerald-100 text-[#024414] dark:bg-emerald-950/70 dark:text-[#86EFAC]'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {emailStatus.canSendToAnyRecipient
                          ? 'Ready for Any Recipient Email'
                          : emailStatus.sandboxOnly
                          ? 'Resend Sandbox Only (Owner Email)'
                          : 'Email Credentials Needed'}
                      </span>
                    )}
                  </div>

                  {emailStatus && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFBF9] dark:bg-[#0B160D] p-3">
                        <p className="text-[11px] font-bold text-gray-500">Resend API Key</p>
                        <p className="mt-1 font-extrabold text-[#142314] dark:text-white">
                          {emailStatus.resendConfigured ? 'Configured' : 'Not Configured'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFBF9] dark:bg-[#0B160D] p-3">
                        <p className="text-[11px] font-bold text-gray-500">Verified Resend Domain</p>
                        <p className="mt-1 font-extrabold text-[#142314] dark:text-white">
                          {emailStatus.hasVerifiedDomainFrom && emailStatus.emailFromDomain
                            ? emailStatus.emailFromDomain
                            : 'Using Sandbox (onboarding@resend.dev)'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFBF9] dark:bg-[#0B160D] p-3">
                        <p className="text-[11px] font-bold text-gray-500">Gmail SMTP Fallback</p>
                        <p className="mt-1 font-extrabold text-[#142314] dark:text-white">
                          {emailStatus.smtpConfigured ? 'Configured' : 'Not Configured'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-emerald-200/80 dark:border-[#1E3522] bg-[#F7FBF6] dark:bg-[#0B160D] p-3.5 text-xs text-[#142314] dark:text-gray-200 space-y-1.5">
                    <p className="font-extrabold text-[#024414] dark:text-[#86EFAC]">
                      How to send emails to any customer email address:
                    </p>
                    <p>
                      Open AI Studio <strong>Settings → Secrets</strong> (never paste keys in chat) and configure either:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-[11.5px] text-gray-600 dark:text-gray-300">
                      <li>
                        <strong>Resend (Custom Domain):</strong> Add <code className="font-bold">RESEND_API_KEY</code> and set{' '}
                        <code className="font-bold">EMAIL_FROM</code> to an address on your verified domain in{' '}
                        <code className="font-bold">resend.com/domains</code> (e.g.{' '}
                        <code className="font-bold">Karar Matab &lt;orders@yourdomain.com&gt;</code>). Without a verified domain, Resend only sends to your own Resend account email.
                      </li>
                      <li>
                        <strong>Gmail SMTP (No custom domain needed):</strong> Add <code className="font-bold">SMTP_USER</code> (your Gmail) and{' '}
                        <code className="font-bold">SMTP_PASS</code> (a 16-character Google App Password) to email any customer directly.
                      </li>
                    </ul>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!session?.token || testingEmail) return;
                      const cleanTo = testEmailTo.trim();
                      if (!cleanTo) return;
                      setTestingEmail(true);
                      setTestEmailResult(null);
                      try {
                        const resp = await fetch('/api/admin/test-email', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${session.token}`,
                          },
                          body: JSON.stringify({ to: cleanTo }),
                        });
                        const data = await resp.json().catch(() => ({}));
                        if (data.status) setEmailStatus(data.status);
                        if (resp.ok && data.sent) {
                          setTestEmailResult({
                            type: 'success',
                            text: `Test email delivered to ${data.to} via ${data.provider}${data.emailId ? ` (ID: ${data.emailId})` : ''}!`,
                          });
                        } else {
                          setTestEmailResult({
                            type: 'error',
                            text: data.error || 'Could not send test email.',
                          });
                        }
                      } catch {
                        setTestEmailResult({
                          type: 'error',
                          text: 'Network error while sending test email.',
                        });
                      } finally {
                        setTestingEmail(false);
                      }
                    }}
                    className="flex flex-col sm:flex-row gap-2.5 pt-1"
                  >
                    <input
                      type="email"
                      required
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      placeholder="Enter any recipient email to test (e.g. customer@gmail.com)"
                      className="flex-1 rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3.5 py-2 text-xs text-[#142314] dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={testingEmail}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#024414] hover:bg-[#035a1b] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {testingEmail ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Sending Test...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="h-3.5 w-3.5" />
                          <span>Send Test Email</span>
                        </>
                      )}
                    </button>
                  </form>

                  {testEmailResult && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                        testEmailResult.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                          : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                      }`}
                    >
                      {testEmailResult.text}
                    </div>
                  )}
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
