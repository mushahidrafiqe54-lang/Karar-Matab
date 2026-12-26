import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  Search,
  ShoppingCart,
  Truck,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  ShieldCheck,
  BadgeCheck,
  Banknote,
  Headphones,
  Check,
  X,
  Sun,
  Moon,
  Languages,
  Mic,
  MicOff,
  Sparkles,
  User,
  Shield,
  Menu,
  SlidersHorizontal,
  Award,
  Instagram,
  Bookmark,
} from 'lucide-react';
import {
  NAV_ITEMS,
  HERO_SLIDES,
  HEALTH_CATEGORIES,
  BUNDLE_DEALS,
  SUPER_DEALS,
  CUSTOM_BASKETS,
  BUY_5_ITEMS,
  BUY_AGAIN_ITEMS,
  BESTSELLERS,
  UPCOMING_FORMULATIONS,
  ALL_PRODUCTS,
  ProductItem,
  BasketItem,
} from './data/catalog';
import { CartDrawer, CartEntry, OrderRecord } from './components/CartDrawer';
import {
  TrackPackageModal,
  BasketBuilderModal,
  ProductQuickViewModal,
} from './components/Modals';
import { CategoryIcon } from './components/CategoryIcons';
import { CategoryAppMorphModal } from './components/CategoryAppMorphModal';
import { LinkedPageView, PageRoute } from './components/LinkedPages';
import { CheckoutPage } from './components/CheckoutPage';
import { ShopPage } from './components/ShopPage';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import {
  StoreProduct,
  HomepageSectionConfig,
  StoreSettings,
  CouponRecord,
  CustomerReview,
  SavedAddress,
  UserSession,
  LanguageCode,
  ThemeMode,
  StoreVideo,
} from './types/store';
import { TRANSLATIONS, formatCurrency } from './i18n/translations';
import {
  EASE_OUT_EXPO,
  PageLoaderOverlay,
  SectionReveal,
  SectionHeadingAnimated,
  StaggerGrid,
  StaggerItem,
  FloatingBotanicalBackdrop,
  GlowingOrbitalRing,
  KineticScatterLine,
} from './components/MotionPrimitives';
import { FlashSaleTimer } from './components/FlashSaleTimer';
import { AddToBagMorphButton, GlobalFlyToBagOverlay } from './components/AddToBagFly';
import { WebsiteQrShare } from './components/WebsiteQrShare';
import { FooterSkywriting } from './components/FooterSkywriting';
import { SignInLogoSplash } from './components/SignInLogoSplash';
import { SignInRewardModal } from './components/ClaimRewardButton';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import { KararMatabLiveChat } from './components/KararMatabLiveChat';
import {
  VoiceGreetingHologram,
  HologramSearchOverlay,
  speakVoicePrompt,
} from './components/VoiceSearchHologram';
import {
  supabase,
  supabaseFetchStorefront,
  supabaseGetSession,
  supabaseSignOut,
  supabaseUpdatePassword,
} from './lib/supabase';
import { SignOutFlyawayModal } from './components/SignOutFlyawayModal';
import { AdminWelcomeModal } from './components/AdminWelcomeModal';
import { AnimatedReviewsAccordion } from './components/AnimatedReviewsAccordion';
import { VideoShowcaseSection } from './components/VideoShowcaseSection';
import { RemediesMarqueeSlider } from './components/RemediesMarqueeSlider';
import { applySavedMemberProfile } from './lib/memberProfile';

const DEFAULT_PRODUCTS: StoreProduct[] = ALL_PRODUCTS.map((p, idx) => ({
  id: p.id,
  title: p.title,
  subtitle: p.subtitle,
  category: p.category,
  subcategory: p.category,
  brand: 'Karar Matab Classical',
  sku: `KM-${p.id.toUpperCase()}`,
  barcode: `896400${1000 + idx}`,
  productType: 'physical',
  price: p.price,
  originalPrice: p.originalPrice,
  stock: 25,
  lowStockThreshold: 8,
  rating: p.rating,
  reviews: p.reviews,
  image: p.image,
  gallery: [p.image],
  ctaLabel: p.ctaLabel,
  description: p.description,
  shortDescription: p.description.slice(0, 110),
  ingredients: p.ingredients,
  specifications: [`Prepared with ${p.ingredients}`, '100% Pure Unani Formulation'],
  sizes: ['Regular Family Bundle', 'Large Value Bundle'],
  colors: ['Natural Botanical', 'Classical Glass Jar'],
  relatedIds: [],
  isFeatured: p.id.startsWith('best-') || p.id.startsWith('super-'),
  isBestseller: p.id.startsWith('best-'),
  isNewArrival: p.id.startsWith('buy5-') || p.id === 'super-3',
  isTrending: p.id.startsWith('best-') || p.id.startsWith('bundle-'),
  isSpecialOffer: Boolean(p.originalPrice),
  isFlashSale: p.id.startsWith('super-') || p.id === 'best-1' || p.id === 'best-4',
}));

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Karar Matab',
  currency: 'PKR',
  taxRate: 0,
  freeShippingThreshold: 2000,
  standardShippingFee: 200,
  expressShippingFee: 350,
  announcementText: 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
  flashSaleEndsAt: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
};

const DEFAULT_SECTIONS: HomepageSectionConfig[] = [
  { id: 'categories', label: 'Shop by Health Category', title: 'Shop by Health Category', enabled: true, sortOrder: 1 },
  { id: 'flash_sale', label: 'Flash Sale Countdown', title: 'Flash Sale — Limited Time Herbal Deals', enabled: true, sortOrder: 2 },
  { id: 'todays_deals', label: "Today's Deals", title: "Today's Deals", enabled: true, sortOrder: 3 },
  { id: 'featured_tabs', label: 'Featured / New / Trending / Offers', title: 'Curated Unani Collections', enabled: true, sortOrder: 4 },
  { id: 'custom_baskets', label: 'Build Your Custom Herbal Basket', title: 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%', enabled: true, sortOrder: 5 },
  { id: 'buy_packs', label: 'Buy 5 & Buy Again', title: 'Buy 5 Save More & Revive Wellness', enabled: true, sortOrder: 6 },
  { id: 'bestsellers', label: 'Bestselling Herbal Products', title: 'Bestselling Herbal Products & Flash Offers', enabled: true, sortOrder: 7 },
  { id: 'ai_recommended', label: 'AI Recommended Remedies', title: 'AI Recommended Remedies For You', enabled: true, sortOrder: 8 },
  { id: 'brands', label: 'Top Brands', title: 'Trusted Unani & Herbal Brands', enabled: true, sortOrder: 9 },
  { id: 'reviews', label: 'Customer Reviews', title: 'Verified Customer Reviews', enabled: true, sortOrder: 10 },
  { id: 'videos', label: 'Herbal Video Showcase', title: 'Karar Matab Video Showcase', enabled: true, sortOrder: 11 },
  { id: 'upcoming', label: 'Upcoming Formulations', title: 'Upcoming Herbal Formulations', enabled: true, sortOrder: 12 },
  { id: 'social', label: 'Instagram / Social Gallery', title: 'Karar Matab Community & Botanical Moments', enabled: true, sortOrder: 13 },
];

const DEFAULT_COUPONS: CouponRecord[] = [
  { code: 'HIKMAT10', type: 'percent', value: 10, active: true },
  { code: 'KARAR20', type: 'percent', value: 20, active: true },
  { code: 'KARAR200', type: 'flat', value: 200, active: true },
  { code: 'FREESHIP', type: 'freeship', value: 200, active: true },
];

function getOrCreateCartSessionKey(): string {
  if (typeof window === 'undefined') return 'guest-default-session-placeholder-key';
  const existing = window.localStorage.getItem('km_cart_session');
  if (existing && /^[A-Za-z0-9_-]{32,128}$/.test(existing)) return existing;
  const bytes = new Uint8Array(24);
  if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const fresh = `km_${hex}`;
  window.localStorage.setItem('km_cart_session', fresh);
  return fresh;
}

function routeToHash(route: PageRoute): string {
  if (route.type === 'home') return '#/';
  if (route.type === 'checkout') return '#/checkout';
  if (route.type === 'account') return '#/account';
  if (route.type === 'admin') return '#/admin';
  if (route.type === 'shop') {
    const params = new URLSearchParams();
    if (route.query) params.set('q', route.query);
    if (route.categoryFilter && route.categoryFilter !== 'all') params.set('cat', route.categoryFilter);
    const qs = params.toString();
    return qs ? `#/shop?${qs}` : '#/shop';
  }
  if (route.type === 'category') return `#/category/${route.categoryId}`;
  if (route.type === 'nav') return `#/${route.pageId}`;
  if (route.type === 'search') return `#/search?q=${encodeURIComponent(route.query)}`;
  return `#/info/${route.pageId}`;
}

function hashToRoute(hash: string): PageRoute {
  const clean = hash.replace(/^#\/?/, '');
  if (!clean) return { type: 'home' };
  if (clean === 'checkout') return { type: 'checkout' };
  if (clean === 'account') return { type: 'account' };
  if (clean === 'admin') return { type: 'admin' };
  if (clean.startsWith('shop')) {
    const qs = clean.split('?')[1] || '';
    const params = new URLSearchParams(qs);
    return {
      type: 'shop',
      query: params.get('q') || '',
      categoryFilter: params.get('cat') || 'all',
    };
  }
  if (clean.startsWith('search')) {
    const queryPart = clean.split('q=')[1] || '';
    return { type: 'search', query: decodeURIComponent(queryPart) };
  }
  if (clean.startsWith('category/')) {
    const categoryId = clean.replace('category/', '');
    if (HEALTH_CATEGORIES.some((c) => c.id === categoryId)) {
      return { type: 'category', categoryId };
    }
  }
  if (
    clean === 'herbal-remedies' ||
    clean === 'jari-bootiyan' ||
    clean === 'custom-baskets' ||
    clean === 'combo-deals' ||
    clean === 'hakeem-consult' ||
    clean === 'blog'
  ) {
    return { type: 'nav', pageId: clean };
  }
  if (clean.startsWith('info/')) {
    const pageId = clean.replace('info/', '');
    if (
      pageId === 'about' ||
      pageId === 'contact' ||
      pageId === 'faqs' ||
      pageId === 'returns' ||
      pageId === 'women'
    ) {
      return { type: 'info', pageId };
    }
  }
  return { type: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() =>
    typeof window !== 'undefined' ? hashToRoute(window.location.hash) : { type: 'home' }
  );
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const headerCartBtnRef = useRef<HTMLButtonElement | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceGreetingOpen, setVoiceGreetingOpen] = useState(false);
  const [voiceGreetingMessage, setVoiceGreetingMessage] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [hologramSearchQuery, setHologramSearchQuery] = useState<string | null>(null);
  const greetingTimerRef = useRef<number | null>(null);
  const hologramTimerRef = useRef<number | null>(null);
  const speechRecognitionRef = useRef<{ stop: () => void } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialView, setCartInitialView] = useState<'bag' | 'saved' | 'orders' | 'checkout'>('bag');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);

  // Full-stack storefront state
  const [products, setProducts] = useState<StoreProduct[]>(DEFAULT_PRODUCTS);
  const [sections, setSections] = useState<HomepageSectionConfig[]>(DEFAULT_SECTIONS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [coupons, setCoupons] = useState<CouponRecord[]>(DEFAULT_COUPONS);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [videos, setVideos] = useState<StoreVideo[]>([]);

  // Auth & User State (Bearer token held strictly in memory, never localStorage)
  const [session, setSession] = useState<UserSession | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [cartSessionKey] = useState<string>(() => getOrCreateCartSessionKey());
  const [cartHydrated, setCartHydrated] = useState(false);

  // Language & Theme Preferences
  const [lang, setLang] = useState<LanguageCode>(() => {
    if (typeof window === 'undefined') return 'en';
    return window.localStorage.getItem('km_lang') === 'ur' ? 'ur' : 'en';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('km_theme') === 'dark' ? 'dark' : 'light';
  });
  const [themeWipeFallback, setThemeWipeFallback] = useState<{
    x: number;
    y: number;
    endRadius: number;
    toTheme: ThemeMode;
  } | null>(null);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [savedProducts, setSavedProducts] = useState<(ProductItem | StoreProduct)[]>(() => {
    try {
      const raw = window.localStorage.getItem('km_saved_products_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('km_recent_viewed_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackTargetId, setTrackTargetId] = useState<string | null>(null);
  const openTrackModal = (trackingId?: string) => {
    setTrackTargetId(trackingId ? trackingId.trim().toUpperCase() : null);
    setTrackOpen(true);
  };
  const [activeBasket, setActiveBasket] = useState<BasketItem | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | StoreProduct | null>(null);
  const [openedCategoryId, setOpenedCategoryId] = useState<string | null>(null);
  const [categoriesMenuOpen, setCategoriesMenuOpen] = useState(false);
  const categoriesNavRef = useRef<HTMLElement | null>(null);
  const [notifiedIds, setNotifiedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('km_notified_ids_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSaved, setNewsletterSaved] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authConnectedBanner, setAuthConnectedBanner] = useState<{
    title: string;
    subtitle: string;
    avatarUrl?: string;
    name: string;
  } | null>(null);
  const authBannerTimerRef = useRef<number | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [signInSplashOpen, setSignInSplashOpen] = useState(false);
  const signInSplashTimerRef = useRef<number | null>(null);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signOutUserName, setSignOutUserName] = useState('User');
  const [adminWelcomeOpen, setAdminWelcomeOpen] = useState(false);
  const [adminWelcomeName, setAdminWelcomeName] = useState('Admin');
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySaving, setRecoverySaving] = useState(false);
  const qrSectionRef = useRef<HTMLDivElement | null>(null);
  const [qrForceOpenKey, setQrForceOpenKey] = useState(0);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  // Curated Homepage Collection Tabs
  const [curatedTab, setCuratedTab] = useState<'featured' | 'new' | 'trending' | 'offers'>('featured');

  // AI Recommendations State
  const [aiGoal, setAiGoal] = useState('Daily immunity, digestion & vitality');
  const [aiRecIds, setAiRecIds] = useState<string[]>([]);
  const [aiRecReason, setAiRecReason] = useState<string | null>(null);
  const [aiRecLoading, setAiRecLoading] = useState(false);
  const [aiRecError, setAiRecError] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  const fetchStorefront = useCallback(async () => {
    try {
      const resp = await fetch('/api/storefront', { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
        if (Array.isArray(data.sections) && data.sections.length > 0) {
          setSections(data.sections);
        }
        if (data.settings) {
          setSettings(data.settings);
        }
        if (Array.isArray(data.coupons)) {
          setCoupons(data.coupons);
        }
        if (Array.isArray(data.reviews)) {
          setReviews(data.reviews);
        }
        if (Array.isArray(data.videos)) {
          setVideos(data.videos);
        }
        return;
      }
    } catch {
      // Fallback to direct Supabase query below
    }

    const supaData = await supabaseFetchStorefront();
    if (supaData) {
      if (supaData.products.length > 0) setProducts(supaData.products);
      if (supaData.sections.length > 0) setSections(supaData.sections);
      if (supaData.settings) setSettings(supaData.settings);
      setCoupons(supaData.coupons);
      setReviews(supaData.reviews);
      setVideos(supaData.videos);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();

    fetch(`/api/cart/${encodeURIComponent(cartSessionKey)}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => {
        if (Array.isArray(data.items) && data.items.length > 0) {
          setCart(data.items);
        }
      })
      .catch(() => {})
      .finally(() => setCartHydrated(true));

    // Refresh storefront when user returns to browser tab
    const onFocus = () => {
      fetchStorefront();
    };
    window.addEventListener('focus', onFocus);

    // Subscribe to live Supabase database changes from Admin Dashboard
    const channel = supabase
      .channel('karar-matab-storefront-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => fetchStorefront())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'homepage_sections' }, () => fetchStorefront())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_settings' }, () => fetchStorefront())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coupons' }, () => fetchStorefront())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => fetchStorefront())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_videos' }, () => fetchStorefront())
      .subscribe();

    const { data: authSub } = supabase.auth.onAuthStateChange((event, supaSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryError(null);
        setRecoveryPassword('');
        setRecoveryOpen(true);
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && supaSession?.user && supaSession.access_token) {
        const u = supaSession.user;
        const meta = u.user_metadata || {};
        const email = String(u.email || '').trim().toLowerCase();
        const accessToken = supaSession.access_token;
        const supaAvatar = String(meta.avatar_url || meta.picture || '');
        const supaProvider = u.app_metadata?.provider === 'google' ? 'google' : 'email';
        fetch('/api/auth/supabase-exchange', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            refreshToken: supaSession.refresh_token || '',
            avatarUrl: supaAvatar,
            provider: supaProvider,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((exchanged) => {
            if (exchanged?.token) {
              setSession((prev) => {
                if (prev?.role === 'admin' && prev.email === email && prev.token?.startsWith('km.')) {
                  return prev;
                }
                return applySavedMemberProfile({
                  id: Number(exchanged.id ?? prev?.id ?? 1),
                  name: String(exchanged.name || meta.full_name || meta.name || email.split('@')[0] || 'Customer'),
                  email,
                  phone: String(exchanged.phone || meta.phone || ''),
                  role: exchanged.role === 'admin' ? 'admin' : 'customer',
                  avatarUrl: String(exchanged.avatarUrl || supaAvatar),
                  provider: exchanged.provider === 'google' || supaProvider === 'google' ? 'google' : 'email',
                  token: String(exchanged.token),
                });
              });
              return;
            }
            setSession((prev) =>
              applySavedMemberProfile({
                id: prev?.id ?? 1,
                name: String(meta.full_name || meta.name || email.split('@')[0] || 'Customer'),
                email,
                phone: String(meta.phone || ''),
                role: prev?.role === 'admin' ? 'admin' : 'customer',
                avatarUrl: supaAvatar,
                provider: supaProvider,
                token: prev?.token?.startsWith('km.') && prev.email === email ? prev.token : accessToken,
              })
            );
          })
          .catch(() => {
            setSession((prev) =>
              prev?.token?.startsWith('km.') && prev.email === email
                ? prev
                : applySavedMemberProfile({
                    id: prev?.id ?? 1,
                    name: String(meta.full_name || meta.name || email.split('@')[0] || 'Customer'),
                    email,
                    phone: String(meta.phone || ''),
                    role: 'customer',
                    avatarUrl: supaAvatar,
                    provider: supaProvider,
                    token: accessToken,
                  })
            );
          });
      }
    });

    return () => {
      window.removeEventListener('focus', onFocus);
      supabase.removeChannel(channel);
      authSub.subscription.unsubscribe();
    };
  }, [fetchStorefront, cartSessionKey]);

  useEffect(() => {
    if (!session?.token) return;
    let cancelled = false;
    fetch('/api/orders/mine', {
      headers: { Authorization: `Bearer ${session.token}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session?.token]);

  useEffect(() => {
    if (!cartHydrated) return;
    fetch(`/api/cart/${encodeURIComponent(cartSessionKey)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: cart }),
    }).catch(() => {});
  }, [cart, cartHydrated, cartSessionKey]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('km_lang', lang);
    }
  }, [lang]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('km_theme', theme);
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);

  const handleThemeToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        setTheme(nextTheme);
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };

      if (typeof doc.startViewTransition === 'function') {
        const transition = doc.startViewTransition(() => {
          document.documentElement.classList.toggle('dark', nextTheme === 'dark');
          flushSync(() => {
            setTheme(nextTheme);
          });
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 720,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {
            setTheme(nextTheme);
          });
        return;
      }

      // Fallback circular reveal for browsers without View Transitions API
      setThemeWipeFallback({ x, y, endRadius, toTheme: nextTheme });
      window.setTimeout(() => setTheme(nextTheme), 300);
      window.setTimeout(() => setThemeWipeFallback(null), 700);
    },
    [theme]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setPageLoading(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 140);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setVoiceGreetingOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (voiceGreetingOpen || hologramSearchQuery) return;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
        setVoiceNotice(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [searchOpen, voiceGreetingOpen, hologramSearchQuery]);

  useEffect(() => {
    if (!categoriesMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoriesMenuOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (categoriesNavRef.current && !categoriesNavRef.current.contains(e.target as Node)) {
        setCategoriesMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [categoriesMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const onHashChange = () => setRoute(hashToRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route.type !== 'home' || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [route.type, heroPaused]);

  const navigate = (next: PageRoute) => {
    setRoute(next);
    setCategoriesMenuOpen(false);
    setMobileMenuOpen(false);
    const nextHash = routeToHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateBackHomeWithSection = (sectionId?: string) => {
    fetchStorefront();
    navigate({ type: 'home' });
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 200);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const openQuickView = (prod: ProductItem | StoreProduct) => {
    setQuickViewProduct(prod);
    setRecentlyViewedIds((prev) => {
      const next = [prod.id, ...prev.filter((id) => id !== prod.id)].slice(0, 8);
      try {
        window.localStorage.setItem('km_recent_viewed_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    triggerVoiceGreeting(prod.title, prod.title);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const addToCart = (
    item: {
      id: string;
      productId?: string;
      title: string;
      price: number;
      image: string;
      packSize?: string;
      variant?: string;
      bundleItemIds?: string[];
    },
    openDrawer = false,
    quantity = 1
  ) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.id === item.id ? { ...c, quantity: c.quantity + quantity } : c
        );
      }
      return [...prev, { ...item, quantity }];
    });
    triggerVoiceGreeting(item.title, item.title);
    if (openDrawer) {
      setCartOpen(true);
    } else {
      showToast(`Added "${item.title}" to bag`);
    }
  };

  const toggleSaveProduct = (product: ProductItem | StoreProduct) => {
    setSavedProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      const next = exists ? prev.filter((p) => p.id !== product.id) : [product, ...prev];
      showToast(exists ? `Removed "${product.title}" from Saved` : `Saved "${product.title}" for later`);
      try {
        window.localStorage.setItem('km_saved_products_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    if (session?.token) {
      fetch(`/api/customer/wishlist/${encodeURIComponent(product.id)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      }).catch(() => {});
    }
  };

  const saveCartItem = (entry: CartEntry) => {
    const matched = products.find((p) => entry.id.startsWith(p.id));
    const productObj: ProductItem | StoreProduct = matched || {
      id: entry.id,
      title: entry.title,
      category: 'immunity',
      price: entry.price,
      rating: 0,
      reviews: 0,
      image: entry.image,
      description: 'Pure Unani formulation prepared with authentic botanicals.',
      ingredients: 'Natural Unani Herbs',
    };
    setSavedProducts((prev) => {
      const next = prev.some((p) => p.id === productObj.id) ? prev : [productObj, ...prev];
      try {
        window.localStorage.setItem('km_saved_products_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setCart((prev) => prev.filter((c) => c.id !== entry.id));
    showToast(`Moved "${entry.title}" to Saved`);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
  };

  const isAdminSearchIntent = (rawQuery: string) => {
    const q = rawQuery.trim().toLowerCase();
    return (
      q === 'admin' ||
      q === 'admin login' ||
      q === 'admin dashboard' ||
      q === 'admin portal' ||
      q === 'karar matab admin'
    );
  };

  const handleGlobalSearch = (rawQuery: string) => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) {
      navigate({ type: 'shop', query: '' });
      return;
    }
    if (isAdminSearchIntent(q) || q.includes('admin')) {
      navigate({ type: 'admin' });
      setSearchQuery('');
      return;
    }
    if (
      q.includes('account') ||
      q.includes('profile') ||
      q.includes('login') ||
      q.includes('customer') ||
      q.includes('sign in')
    ) {
      navigate({ type: 'account' });
      setSearchQuery('');
      return;
    }
    if (q.includes('cart') || q.includes('bag')) {
      setCartOpen(true);
      setSearchQuery('');
      return;
    }
    if (q.includes('checkout') || q.includes('pay') || q.includes('order') || q.includes('track')) {
      if (q.includes('track')) {
        openTrackModal();
      } else {
        navigate({ type: 'checkout' });
      }
      setSearchQuery('');
      return;
    }
    if (q.includes('contact')) {
      navigate({ type: 'info', pageId: 'contact' });
      setSearchQuery('');
      return;
    }
    if (q.includes('about')) {
      navigate({ type: 'info', pageId: 'about' });
      setSearchQuery('');
      return;
    }
    if (q.includes('faq')) {
      navigate({ type: 'info', pageId: 'faqs' });
      setSearchQuery('');
      return;
    }
    if (q.includes('return')) {
      navigate({ type: 'info', pageId: 'returns' });
      setSearchQuery('');
      return;
    }
    if (q.includes('basket') || q.includes('custom')) {
      navigate({ type: 'nav', pageId: 'custom-baskets' });
      setSearchQuery('');
      return;
    }
    if (q.includes('remedy') || q.includes('remedies') || q.includes('jari')) {
      navigate({ type: 'nav', pageId: 'herbal-remedies' });
      setSearchQuery('');
      return;
    }
    navigate({ type: 'shop', query: q });
    setSearchQuery('');
  };

  const POPULAR_SEARCHES = [
    'Pure Sidr & Herbal Majoon',
    'Digestive Plus Herbal Powder',
    'Joshanda Herbal Syrup',
    'Joint Care Herbal Capsule',
    'Immunity Booster Herbal Drink',
    'Haldi & Saffron Balm Jar',
  ];

  const openSmartSearch = () => {
    setSearchOpen(true);
    setVoiceNotice(null);
    setVoiceGreetingMessage(null);
    setVoiceGreetingOpen(true);
    speakVoicePrompt('Hello sir, I can help you Karar Matab');
    if (greetingTimerRef.current) {
      window.clearTimeout(greetingTimerRef.current);
    }
    greetingTimerRef.current = window.setTimeout(() => {
      setVoiceGreetingOpen(false);
      window.setTimeout(() => searchInputRef.current?.focus(), 80);
    }, 1850);
  };

  const triggerVoiceGreeting = (spokenText?: string, displayLabel?: string) => {
    const cleanSpoken = spokenText?.trim() || 'Hello sir, I can help you Karar Matab';
    setVoiceGreetingMessage(displayLabel?.trim() || (spokenText?.trim() ? spokenText.trim() : null));
    setVoiceGreetingOpen(true);
    speakVoicePrompt(cleanSpoken);
    if (greetingTimerRef.current) {
      window.clearTimeout(greetingTimerRef.current);
    }
    greetingTimerRef.current = window.setTimeout(() => {
      setVoiceGreetingOpen(false);
    }, 1850);
  };

  const triggerHologramSearch = (rawQuery: string, afterTransition?: () => void) => {
    const clean = rawQuery.trim();
    if (!clean) {
      handleGlobalSearch('');
      setSearchOpen(false);
      return;
    }
    setVoiceGreetingOpen(false);
    setSearchOpen(false);
    setVoiceNotice(null);
    setHologramSearchQuery(clean);
    speakVoicePrompt(`Searching for ${clean}`);
    if (hologramTimerRef.current) {
      window.clearTimeout(hologramTimerRef.current);
    }
    hologramTimerRef.current = window.setTimeout(() => {
      setHologramSearchQuery(null);
      if (afterTransition) {
        afterTransition();
      } else {
        handleGlobalSearch(clean);
      }
    }, 1300);
  };

  const startVoiceSearchHeader = () => {
    if (voiceListening && speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      setVoiceListening(false);
      return;
    }

    setVoiceNotice(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (ev?: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (ev?: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice('Microphone access blocked. Allow mic permission or type your search.');
      return;
    }

    try {
      const recognition = new SpeechRec();
      speechRecognitionRef.current = recognition;
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      setVoiceListening(true);
      recognition.onresult = (e) => {
        const transcript = e.results[0]?.[0]?.transcript?.trim() || '';
        setVoiceListening(false);
        if (transcript) {
          setSearchOpen(true);
          setSearchQuery(transcript);
          window.setTimeout(() => searchInputRef.current?.focus(), 50);
          if (isAdminSearchIntent(transcript)) {
            triggerHologramSearch(transcript, () => {
              navigate({ type: 'admin' });
              setSearchQuery('');
            });
          } else {
            const exact = products.find((p) =>
              p.title.toLowerCase().includes(transcript.toLowerCase())
            );
            triggerHologramSearch(transcript, () => {
              if (exact) {
                openQuickView(exact);
                setSearchQuery('');
              } else {
                navigate({ type: 'shop', query: transcript });
              }
            });
          }
        }
      };
      recognition.onerror = (ev) => {
        setVoiceListening(false);
        const errCode = ev?.error || '';
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed' || errCode === 'audio-capture') {
          setVoiceNotice('Microphone access blocked. Allow mic permission or type your search.');
        } else {
          setVoiceNotice('Microphone access blocked. Allow mic permission or type your search.');
        }
      };
      recognition.onend = () => {
        setVoiceListening(false);
      };
      recognition.start();
    } catch {
      setVoiceListening(false);
      setVoiceNotice('Microphone access blocked. Allow mic permission or type your search.');
    }
  };

  const fetchAiRecommendations = async (goalOverride?: string) => {
    const goalToUse = goalOverride || aiGoal;
    setAiGoal(goalToUse);
    setAiRecLoading(true);
    setAiRecError(null);
    try {
      const viewedTitles = recentlyViewedIds
        .map((id) => products.find((p) => p.id === id)?.title)
        .filter(Boolean);
      const cartTitles = cart.map((c) => c.title);
      const resp = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: goalToUse, viewedTitles, cartTitles }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiRecError(data.error || 'AI Recommendations require OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets.');
      } else {
        setAiRecIds(Array.isArray(data.recommendedIds) ? data.recommendedIds : []);
        setAiRecReason(data.reason || null);
      }
    } catch {
      setAiRecError('Unable to reach AI advisor right now.');
    } finally {
      setAiRecLoading(false);
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.ingredients.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [searchQuery, products]);

  const slide = HERO_SLIDES[heroIdx];

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    try {
      await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
    } catch {
      // ignore network error
    }
    setNewsletterSaved(true);
    setNewsletterEmail('');
    showToast('Subscribed to Karar Matab herbal updates');
  };

  const clearSignInSplashTimer = () => {
    if (signInSplashTimerRef.current !== null) {
      window.clearTimeout(signInSplashTimerRef.current);
      signInSplashTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearSignInSplashTimer();
    };
  }, []);

  const dismissSignInSplash = () => {
    clearSignInSplashTimer();
    setSignInSplashOpen(false);
  };

  const showAuthConnectedToast = (user: UserSession) => {
    if (authBannerTimerRef.current !== null) {
      window.clearTimeout(authBannerTimerRef.current);
      authBannerTimerRef.current = null;
    }
    const isGoogle = user.provider === 'google';
    setAuthConnectedBanner({
      title: isGoogle ? 'GOOGLE ACCOUNT CONNECTED' : 'ACCOUNT CONNECTED',
      subtitle: isGoogle ? `Signed in with Google as ${user.name}` : `Signed in as ${user.name}`,
      avatarUrl: user.avatarUrl,
      name: user.name,
    });
    authBannerTimerRef.current = window.setTimeout(() => {
      authBannerTimerRef.current = null;
      setAuthConnectedBanner(null);
    }, 4500);
  };

  const openSignInWithSplash = () => {
    clearSignInSplashTimer();
    setSignInSplashOpen(false);
    if (session?.token) {
      navigate({ type: session.role === 'admin' ? 'admin' : 'account' });
      return;
    }
    navigate({ type: 'account' });
  };

  const handleSignInAuthenticatedWithSplash = (user: UserSession, welcomeLabel?: string) => {
    clearSignInSplashTimer();
    setSignInSplashOpen(false);
    const enrichedUser = applySavedMemberProfile(user);
    setSession(enrichedUser);
    triggerVoiceGreeting();
    showAuthConnectedToast(enrichedUser);
    if (welcomeLabel) {
      showToast(welcomeLabel);
    }
    if (enrichedUser.role !== 'admin') {
      navigate({ type: 'account' });
    }
  };

  const handleLogout = async () => {
    clearSignInSplashTimer();
    setSignInSplashOpen(false);
    const name = session?.name || 'User';
    if (session?.token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      }).catch(() => {});
    }
    supabaseSignOut().catch(() => {});
    setSession(null);
    setOrders([]);
    setSavedAddresses([]);
    setSignOutUserName(name);
    setSignOutModalOpen(true);
  };

  const SECTION_ALIASES: Record<string, string[]> = {
    featured_tabs: ['featured_tabs', 'curated_tabs'],
    buy_packs: ['buy_packs', 'buy_5_again'],
    brands: ['brands', 'top_brands'],
    reviews: ['reviews', 'customer_reviews'],
    social: ['social', 'instagram_social'],
  };
  const findSectionConfig = (id: string) => {
    const keys = SECTION_ALIASES[id] || [id];
    return sections.find((s) => keys.includes(s.id));
  };
  const isSectionEnabled = (id: string) => {
    const found = findSectionConfig(id);
    return found ? found.enabled : true;
  };
  const getSectionTitle = (id: string, fallback: string) => {
    const found = findSectionConfig(id);
    return found?.title || fallback;
  };

  // Derive live homepage collections from DB products with graceful fallbacks
  const liveBundles = useMemo(() => {
    const matched = products.filter((p) => p.id.startsWith('bundle-'));
    return matched.length >= 3 ? matched.slice(0, 3) : BUNDLE_DEALS;
  }, [products]);

  const liveSuperDeals = useMemo(() => {
    const matched = products.filter((p) => p.id.startsWith('super-'));
    return matched.length >= 3 ? matched.slice(0, 3) : SUPER_DEALS;
  }, [products]);

  const liveBestsellers = useMemo(() => {
    const matched = products.filter((p) => p.isBestseller);
    return matched.length > 0 ? matched.slice(0, 6) : BESTSELLERS;
  }, [products]);

  const flashSaleItems = useMemo(() => {
    const matched = products.filter((p) => p.isFlashSale);
    return matched.length > 0 ? matched.slice(0, 4) : products.slice(0, 4);
  }, [products]);

  const curatedItems = useMemo(() => {
    if (curatedTab === 'featured') return products.filter((p) => p.isFeatured).slice(0, 4);
    if (curatedTab === 'new') return products.filter((p) => p.isNewArrival).slice(0, 4);
    if (curatedTab === 'trending') return products.filter((p) => p.isTrending).slice(0, 4);
    return products.filter((p) => p.isSpecialOffer).slice(0, 4);
  }, [products, curatedTab]);

  const aiDisplayProducts = useMemo(() => {
    if (aiRecIds.length > 0) {
      const matched = aiRecIds
        .map((id) => products.find((p) => p.id === id))
        .filter((x): x is StoreProduct => Boolean(x));
      if (matched.length > 0) return matched;
    }
    return products.slice(0, 4);
  }, [aiRecIds, products]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((x): x is StoreProduct => Boolean(x)),
    [recentlyViewedIds, products]
  );

  if (route.type === 'admin' && session?.role !== 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <AdminDashboard
          session={session}
          products={products}
          sections={sections}
          settings={settings}
          videos={videos}
          onAdminAuthenticated={(u) => {
            setSession(u);
            triggerVoiceGreeting();
            setAdminWelcomeName(u.name || 'Admin');
            setAdminWelcomeOpen(true);
            showToast('Admin dashboard unlocked');
          }}
          onRefreshStorefront={fetchStorefront}
          onLogout={handleLogout}
          onBackHome={() => navigate({ type: 'home' })}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
      className={`min-h-screen bg-white dark:bg-[#06140A] text-[#142314] dark:text-emerald-50 flex flex-col ${
        theme === 'dark' ? 'dark' : ''
      }`}
    >
      <PageLoaderOverlay visible={pageLoading} onSkip={() => setPageLoading(false)} />

      {/* Fallback Circular Theme Wipe Overlay (browsers without View Transitions API) */}
      <AnimatePresence>
        {themeWipeFallback && (
          <motion.div
            key="theme-wipe-fallback"
            aria-hidden="true"
            initial={{
              clipPath: `circle(0px at ${themeWipeFallback.x}px ${themeWipeFallback.y}px)`,
              opacity: 0.96,
            }}
            animate={{
              clipPath: `circle(${themeWipeFallback.endRadius}px at ${themeWipeFallback.x}px ${themeWipeFallback.y}px)`,
              opacity: [0.96, 0.96, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.68, times: [0, 0.55, 1], ease: EASE_OUT_EXPO }}
            className={`pointer-events-none fixed inset-0 z-[95] ${
              themeWipeFallback.toTheme === 'dark' ? 'bg-[#06140A]' : 'bg-white'
            }`}
          />
        )}
      </AnimatePresence>

      {/* 1. Top Announcement Bar with Live Driving Truck Track */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
        onClick={() => openTrackModal()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openTrackModal();
          }
        }}
        title="Click to track your order delivery"
        className="bg-[#023F12] text-white py-1.5 px-3 sm:px-4 text-center text-xs sm:text-[13px] font-bold tracking-[0.01em] cursor-pointer hover:bg-[#034a16] transition-colors"
      >
        <div className="mx-auto flex max-w-[1100px] items-center justify-center gap-2 sm:gap-3">
          {/* Live Driving Truck Mini-Track (Starts Immediately on Website Open) */}
          <div
            aria-hidden="true"
            className="relative flex h-6 w-[74px] sm:w-[126px] shrink-0 items-end pb-1"
          >
            {/* Track Rail */}
            <div className="relative h-[2.5px] w-full rounded-full bg-white/25 overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{
                  width: ['0%', '33.3%', '66.6%', '100%', '100%', '0%'],
                }}
                transition={{
                  duration: 6.4,
                  times: [0, 0.24, 0.5, 0.78, 0.94, 1],
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="h-full rounded-full bg-gradient-to-r from-[#4ADE80] to-[#FACC15]"
              />
            </div>

            {/* 4 Milestone Dots */}
            {[0, 33.33, 66.66, 100].map((pct, idx) => (
              <motion.span
                key={pct}
                style={{ left: `${pct}%` }}
                animate={{
                  scale: [1, 1.35, 1],
                  backgroundColor: [
                    'rgba(255,255,255,0.45)',
                    '#4ADE80',
                    '#FACC15',
                    'rgba(255,255,255,0.45)',
                  ],
                }}
                transition={{
                  duration: 6.4,
                  delay: idx * 1.45,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute bottom-[2.5px] h-1.5 w-1.5 -translate-x-1/2 rounded-full"
              />
            ))}

            {/* Driving Truck Gliding Above the Track */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-4">
              <motion.div
                initial={{ left: '0%', opacity: 0 }}
                animate={{
                  left: ['0%', '33.3%', '66.6%', '92%', '92%', '0%'],
                  opacity: [0, 1, 1, 1, 0, 0],
                }}
                transition={{
                  duration: 6.4,
                  times: [0, 0.24, 0.5, 0.78, 0.93, 1],
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute top-0 -translate-x-1/2"
              >
                <motion.span
                  animate={{ y: [0, -1.2, 0, -0.8, 0] }}
                  transition={{ duration: 0.45, repeat: Infinity, ease: 'easeInOut' }}
                  className="inline-flex items-center drop-shadow-[0_1px_4px_rgba(74,222,128,0.45)]"
                >
                  <Truck className="h-4 w-4 text-white" />
                </motion.span>
              </motion.div>
            </div>
          </div>

          <span className="truncate">{lang === 'ur' ? t.announcementPrefix : settings.announcementText}</span>
        </div>
      </motion.div>

      {/* 2. Sticky Main Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#081A0D]/95 backdrop-blur-md border-b border-gray-100 dark:border-emerald-900/70 shadow-2xs">
        <div className="mx-auto flex max-w-[1160px] flex-wrap lg:flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-2.5">
          {/* Zone 1: Mobile Menu Button + Brand Logo */}
          <div className="order-1 mr-auto lg:mr-0 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#142314] dark:text-white hover:bg-gray-100 dark:hover:bg-emerald-900 cursor-pointer"
              aria-label="Open mobile menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <motion.a
              href="#/"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              onClick={(e) => {
                e.preventDefault();
                navigate({ type: 'home' });
              }}
              className="group flex items-center gap-1.5 sm:gap-2 shrink-0"
            >
              <img
                src="/assets/extracted/logo_leaf.png"
                alt="Karar Matab Logo"
                referrerPolicy="no-referrer"
                className="h-9 w-10 sm:h-11 sm:w-12 object-contain transition-transform duration-300 group-hover:rotate-[-4deg]"
              />
              <div className="leading-[1.05] text-[#0C501B] dark:text-[#86EFAC]">
                <span className="block text-[15px] min-[375px]:text-[17px] sm:text-[20px] font-extrabold tracking-tight">Karar</span>
                <span className="block text-[15px] min-[375px]:text-[17px] sm:text-[20px] font-extrabold tracking-tight">Matab</span>
              </div>
            </motion.a>
          </div>

          {/* Zone 2: Responsive Smart Search Bar (Drops to full-width Row 2 on mobile/tablet when open; stays centered on desktop) */}
          <div
            ref={searchContainerRef}
            className={`relative flex items-center gap-2 ${
              searchOpen
                ? 'order-4 basis-full w-full pt-1.5 pb-0.5 justify-center lg:order-2 lg:basis-auto lg:w-auto lg:flex-1 lg:pt-0 lg:pb-0 lg:mx-2'
                : 'order-2 justify-end lg:flex-1 lg:justify-center lg:mx-2'
            }`}
          >
            <motion.form
              initial={false}
              animate={{
                width: searchOpen ? '100%' : 44,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!searchOpen) {
                  openSmartSearch();
                  return;
                }
                if (searchQuery.trim()) {
                  triggerHologramSearch(searchQuery);
                } else {
                  setSearchOpen(false);
                }
              }}
              className={`flex items-center rounded-full transition-colors duration-300 ${
                searchOpen
                  ? 'w-full max-w-full lg:max-w-[460px] border-[1.5px] border-[#0AA725] bg-white dark:bg-[#0D2112] p-[3px] pr-2.5 shadow-[0_6px_20px_rgba(10,167,37,0.16)]'
                  : 'h-[44px] border border-transparent bg-transparent p-0 justify-center'
              }`}
            >
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  if (!searchOpen) {
                    openSmartSearch();
                  } else if (searchQuery.trim()) {
                    triggerHologramSearch(searchQuery);
                  } else {
                    setSearchOpen(false);
                  }
                }}
                aria-label={searchOpen ? 'Submit search' : 'Open search bar'}
                aria-expanded={searchOpen}
                className="relative shrink-0 p-0.5 text-[#142314] dark:text-white hover:text-[#023F12] transition-colors cursor-pointer"
              >
                <GlowingOrbitalRing
                  tone="emerald"
                  ringPadding="p-[3px]"
                  innerClassName="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-[#0D2112] shadow-xs overflow-hidden"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {searchOpen ? (
                      <motion.img
                        key="search-open-logo"
                        src="/assets/extracted/logo_leaf.png"
                        alt="Karar Matab Logo"
                        referrerPolicy="no-referrer"
                        initial={{ opacity: 0, scale: 0.5, rotate: -24 }}
                        animate={{ opacity: 1, scale: 1, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.5, rotate: 20 }}
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="h-5 w-5 sm:h-6 sm:w-6 object-contain"
                      />
                    ) : (
                      <motion.span
                        key="search-closed-icon"
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.6 }}
                        transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                        className="inline-flex items-center justify-center"
                      >
                        <Search className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px] stroke-[2.2]" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </GlowingOrbitalRing>
              </motion.button>

              <AnimatePresence initial={false}>
                {searchOpen && (
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="flex flex-1 items-center min-w-0 overflow-hidden pl-2.5"
                  >
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      aria-label="Search herbal products"
                      className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-gray-800 dark:text-white placeholder-gray-500 dark:placeholder-emerald-200/50 focus:outline-none"
                    />
                    {searchQuery.trim() && (
                      <button
                        type="submit"
                        title="Search"
                        aria-label="Submit search"
                        className="mr-1 rounded-full p-1 text-[#023F12] dark:text-[#86EFAC] hover:bg-[#EFF9EE] dark:hover:bg-emerald-900 shrink-0 transition-colors"
                      >
                        <Search className="h-3.5 w-3.5 stroke-[2.4]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={startVoiceSearchHeader}
                      title={t.voiceSearch}
                      aria-label={t.voiceSearch}
                      className={`mr-1 rounded-full p-1 transition-colors shrink-0 ${
                        voiceListening ? 'bg-red-600 text-white' : 'text-gray-500 hover:text-[#023F12] dark:text-emerald-200'
                      }`}
                    >
                      {voiceListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigate({ type: 'shop', query: searchQuery.trim() });
                        setSearchOpen(false);
                      }}
                      title={t.aiSearch}
                      aria-label={t.aiSearch}
                      className="mr-1 rounded-full p-1 text-[#0AA725] hover:bg-[#EFF9EE] shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (searchQuery) {
                          setSearchQuery('');
                          searchInputRef.current?.focus();
                        } else {
                          setSearchOpen(false);
                        }
                      }}
                      className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-emerald-900 hover:text-gray-700 dark:hover:text-white shrink-0 transition-colors"
                      aria-label={searchQuery ? 'Clear search' : 'Close search bar'}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.form>

            <AnimatePresence>
              {searchOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="absolute left-0 right-0 mx-auto w-full lg:max-w-[460px] top-full z-40 mt-1.5 rounded-xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D2112] shadow-xl overflow-hidden max-h-[70vh] overflow-y-auto"
                >
                  {voiceNotice && (
                    <div className="flex items-center justify-between gap-2 bg-gray-100 dark:bg-emerald-950/90 px-3.5 py-2 text-[11px] font-medium text-gray-700 dark:text-emerald-200 border-b border-gray-200 dark:border-emerald-900">
                      <span>{voiceNotice}</span>
                      <button
                        type="button"
                        onClick={() => setVoiceNotice(null)}
                        aria-label="Dismiss microphone message"
                        className="text-gray-400 hover:text-gray-700 dark:hover:text-white shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {voiceListening && (
                    <div className="flex items-center gap-2 bg-[#EFF9EE] dark:bg-emerald-950 px-3.5 py-2 text-xs font-bold text-[#023F12] dark:text-[#86EFAC] border-b border-[#CBE7C8] dark:border-emerald-900">
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                      <span>Listening... Speak a herbal remedy or product name</span>
                    </div>
                  )}

                  {!searchQuery.trim() ? (
                    <div className="p-3.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400 dark:text-emerald-300/60">
                        POPULAR SEARCHES
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {POPULAR_SEARCHES.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setSearchQuery(term);
                              const matched = products.find(
                                (p) =>
                                  p.title.toLowerCase() === term.toLowerCase() ||
                                  p.title.toLowerCase().includes(term.toLowerCase())
                              );
                              triggerHologramSearch(term, () => {
                                if (matched) {
                                  openQuickView(matched);
                                } else {
                                  navigate({ type: 'shop', query: term });
                                }
                              });
                            }}
                            className="rounded-lg border border-gray-200 dark:border-emerald-800 bg-gray-50 dark:bg-[#081A0D] px-2.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-emerald-100 hover:border-[#0AA725] hover:bg-[#EFF9EE] hover:text-[#023F12] dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {searchQuery.trim().toLowerCase().includes('admin') && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHologramSearch('Admin Portal', () => {
                              navigate({ type: 'admin' });
                              setSearchQuery('');
                            });
                          }}
                          className="flex w-full items-center justify-between gap-3 bg-[#063D20] px-4 py-2.5 text-left text-xs font-extrabold text-white hover:bg-[#08512A] border-b border-[#D9AA38]/40 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#D9AA38]" />
                            <span>Karar Matab Admin Portal — Login / Dashboard</span>
                          </span>
                          <span className="text-[#D9AA38]">Open →</span>
                        </button>
                      )}
                      {searchResults.length > 0 ? (
                        <>
                          {searchResults.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => {
                                triggerHologramSearch(item.title, () => {
                                  openQuickView(item);
                                  setSearchQuery('');
                                });
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  triggerHologramSearch(item.title, () => {
                                    openQuickView(item);
                                    setSearchQuery('');
                                  });
                                }
                              }}
                              className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[#F2FBF0] dark:hover:bg-emerald-900/50 border-b border-gray-100 dark:border-emerald-900/60 transition-colors cursor-pointer"
                            >
                              <img
                                src={item.image}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="h-9 w-10 object-contain rounded bg-white shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-gray-900 dark:text-white">
                                  {item.title}
                                </p>
                                <p className="text-[11px] font-semibold text-[#023F12] dark:text-[#FACC15] tabular-nums">
                                  {formatCurrency(item.price, settings.currency)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addToCart(
                                    {
                                      id: item.id,
                                      title: item.title,
                                      price: item.price,
                                      image: item.image,
                                    },
                                    false
                                  );
                                }}
                                className="rounded-md bg-[#023F12] hover:bg-[#0AA725] px-2.5 py-1 text-[11px] font-bold text-white transition-colors shrink-0 cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const q = searchQuery.trim();
                              triggerHologramSearch(q, () => {
                                navigate({ type: 'shop', query: q });
                                setSearchQuery('');
                              });
                            }}
                            className="block w-full bg-[#F2FBF0] dark:bg-emerald-950 px-4 py-2 text-center text-xs font-bold text-[#023F12] dark:text-[#86EFAC] hover:bg-[#e3f7df] transition-colors cursor-pointer"
                          >
                            View all {searchResults.length} result{searchResults.length === 1 ? '' : 's'} on page →
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const q = searchQuery.trim();
                            triggerHologramSearch(q, () => {
                              navigate({ type: 'shop', query: q });
                              setSearchQuery('');
                            });
                          }}
                          className="block w-full px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-emerald-200 hover:bg-gray-50 transition-colors cursor-pointer"
                        >
                          Search &ldquo;{searchQuery.trim()}&rdquo; →
                        </button>
                      )}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Zone 3: Account, Install App, Theme, Cart & Track Button */}
          <div className="order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={openSignInWithSplash}
              aria-label={session ? 'Open member profile' : 'Login'}
              className={`hidden min-[380px]:inline-flex items-center justify-center gap-1.5 rounded-full px-2 sm:px-3 py-1 text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                session
                  ? 'border border-[#0AA725]/45 bg-[#EFF9EE] text-[#023F12] dark:border-emerald-700 dark:bg-emerald-950 dark:text-[#86EFAC]'
                  : 'border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] text-[#142314] dark:text-white hover:border-[#0AA725] shadow-xs py-1.5'
              }`}
            >
              {session ? (
                <>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full overflow-hidden bg-[#024414] text-[10px] font-extrabold text-[#FACC15]">
                    {session.avatarUrl ? (
                      <img
                        src={session.avatarUrl}
                        alt={session.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      session.name.charAt(0).toUpperCase()
                    )}
                  </span>
                  <span className="hidden sm:inline max-w-[82px] truncate">{session.name.split(' ')[0]}</span>
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5 text-[#0AA725] shrink-0" />
                  <span className="hidden sm:inline">Login</span>
                </>
              )}
            </motion.button>

            <PWAInstallButton className="hidden md:inline-flex" />

            <motion.button
              type="button"
              whileHover={{ scale: 1.06, rotate: 12 }}
              whileTap={{ scale: 0.92 }}
              onClick={handleThemeToggle}
              title="Toggle Light / Dark Mode"
              aria-label="Toggle Light / Dark Mode"
              className="hidden min-[420px]:inline-flex relative overflow-hidden rounded-md border border-gray-200 dark:border-emerald-800 p-1.5 text-[#142314] dark:text-[#FACC15] hover:border-[#0AA725] transition-colors cursor-pointer"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === 'light' ? (
                  <motion.span
                    key="moon-icon"
                    initial={{ opacity: 0, rotate: -45, scale: 0.6 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 45, scale: 0.6 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="inline-flex"
                  >
                    <Moon className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="sun-icon"
                    initial={{ opacity: 0, rotate: 45, scale: 0.6 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: -45, scale: 0.6 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    className="inline-flex"
                  >
                    <Sun className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setCartInitialView('saved');
                setCartOpen(true);
              }}
              title="Saved Wishlist"
              aria-label="Open saved wishlist"
              className="hidden sm:inline-flex relative items-center justify-center rounded-md border border-gray-200 dark:border-emerald-800 p-1.5 text-[#142314] dark:text-[#86EFAC] hover:border-[#0AA725] transition-colors cursor-pointer shrink-0"
            >
              <Bookmark className={`h-4 w-4 ${savedProducts.length > 0 ? 'fill-[#0AA725] text-[#0AA725]' : ''}`} />
              {savedProducts.length > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#023F12] px-1 text-[9.5px] font-extrabold text-[#FACC15] ring-2 ring-white dark:ring-[#081A0D] tabular-nums">
                  {savedProducts.length}
                </span>
              )}
            </motion.button>

            <motion.button
              ref={headerCartBtnRef}
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setCartInitialView('bag');
                setCartOpen(true);
              }}
              className="relative p-0.5 text-[#142314] dark:text-white hover:text-[#023F12] transition-colors cursor-pointer shrink-0"
              aria-label="Open shopping cart"
            >
              <GlowingOrbitalRing
                tone="emerald"
                ringPadding="p-[3px]"
                innerClassName="h-8 w-8 sm:h-9 sm:w-9 bg-white dark:bg-[#0D2112] shadow-xs"
              >
                <ShoppingCart className="h-[17px] w-[17px] sm:h-[19px] sm:w-[19px] stroke-[2.1]" />
              </GlowingOrbitalRing>
              <motion.span
                key={cartCount}
                initial={{ scale: 0.65 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                className="absolute -right-1 -top-1 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#0AA725] px-1 text-[11px] font-extrabold text-white ring-2 ring-white dark:ring-[#081A0D] tabular-nums shadow-sm"
              >
                {cartCount}
              </motion.span>
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Responsive Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] lg:hidden"
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation Menu"
              className="h-full w-[min(86vw,320px)] bg-white dark:bg-[#081A0D] p-4 sm:p-5 shadow-2xl flex flex-col justify-between overflow-y-auto"
            >
              <div>
                <div className="flex items-center justify-between border-b border-gray-200 dark:border-emerald-900 pb-3">
                  <div className="flex items-center gap-2">
                    <img
                      src="/assets/extracted/logo_leaf.png"
                      alt="Karar Matab Logo"
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 object-contain"
                    />
                    <span className="text-base font-extrabold text-[#023F12] dark:text-[#86EFAC]">
                      Karar Matab
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close mobile menu"
                    className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:text-emerald-200 dark:hover:bg-emerald-900 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Account & Quick Actions inside Mobile Drawer */}
                <div className="mt-3.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openSignInWithSplash();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#CBE7C8] dark:border-emerald-800 bg-[#F7FBF6] dark:bg-emerald-950/60 px-3 py-2.5 text-left transition-colors hover:border-[#0AA725] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full overflow-hidden bg-[#023F12] text-[#FACC15] text-xs font-extrabold shrink-0">
                        {session ? (
                          session.avatarUrl ? (
                            <img
                              src={session.avatarUrl}
                              alt={session.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            session.name.charAt(0).toUpperCase()
                          )
                        ) : (
                          <User className="h-4 w-4 text-white" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-extrabold text-[#023F12] dark:text-[#86EFAC]">
                          {session ? session.name : 'Login / Create Account'}
                        </span>
                        <span className="block truncate text-[11px] text-gray-500 dark:text-emerald-200/70">
                          {session ? 'Open Member Profile & Orders' : 'Orders, saved herbs & rewards'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-gray-400 shrink-0" />
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        openTrackModal();
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0AA725] hover:bg-[#098e20] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <Truck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t.trackPackage}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setCartInitialView('bag');
                        setCartOpen(true);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-3 py-2 text-xs font-bold text-[#142314] dark:text-emerald-100 hover:border-[#0AA725] transition-colors cursor-pointer"
                    >
                      <ShoppingCart className="h-3.5 w-3.5 text-[#0AA725] shrink-0" />
                      <span className="tabular-nums">Bag ({cartCount})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setCartInitialView('saved');
                      setCartOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-3 py-2 text-xs font-bold text-[#142314] dark:text-emerald-100 hover:border-[#0AA725] transition-colors cursor-pointer"
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${savedProducts.length > 0 ? 'fill-[#0AA725] text-[#0AA725]' : 'text-[#0AA725]'}`} />
                    <span className="tabular-nums">Saved Wishlist ({savedProducts.length})</span>
                  </button>

                  <PWAInstallButton className="w-full justify-center py-2" />
                </div>

                {/* Primary Navigation Links */}
                <div className="mt-4 space-y-1 text-sm font-bold text-[#142314] dark:text-emerald-50">
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'shop', query: '' })}
                    className="flex w-full items-center gap-2.5 rounded-lg bg-[#EFF9EE] dark:bg-emerald-900/40 px-3 py-2.5 text-left text-[#024414] dark:text-[#86EFAC] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    <span>{t.shopAll}</span>
                  </button>

                  {/* Expandable Health Categories */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setMobileCategoriesOpen((prev) => !prev)}
                      aria-expanded={mobileCategoriesOpen}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                    >
                      <span>All Health Categories</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          mobileCategoriesOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {mobileCategoriesOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden pl-2 pr-1 py-1 space-y-1"
                        >
                          {HEALTH_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => navigate({ type: 'category', categoryId: cat.id })}
                              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-gray-700 dark:text-emerald-100 hover:bg-[#F2FBF0] dark:hover:bg-emerald-900/40 cursor-pointer"
                            >
                              <img
                                src={cat.image}
                                alt={cat.label}
                                referrerPolicy="no-referrer"
                                className="h-6 w-6 rounded object-contain bg-white shrink-0"
                              />
                              <span className="truncate">{cat.label}</span>
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'herbal-remedies' })}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    <span>Herbal Remedies</span>
                    <span className="text-[10px] font-extrabold text-[#0AA725]">NEW</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'jari-bootiyan' })}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    Jari Bootiyan
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'custom-baskets' })}
                    className="block w-full rounded-lg bg-[#DCB555]/20 dark:bg-[#DCB555]/15 border border-[#DCB555]/40 px-3 py-2 text-left text-[#023F12] dark:text-[#FACC15] hover:bg-[#DCB555]/30 cursor-pointer"
                  >
                    Custom Wellness Basket
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'combo-deals' })}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    <span>Combo Deals</span>
                    <span className="text-[10px] font-extrabold text-[#EF4444]">HOT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'hakeem-consult' })}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    <span>Free Hakeem Consult</span>
                    <span className="text-[10px] font-extrabold text-[#0AA725]">FREE</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'nav', pageId: 'blog' })}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    Herbal Blog
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'info', pageId: 'contact' })}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    Contact Us
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'account' })}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    {t.account}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'admin' })}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    {t.admin}
                  </button>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-emerald-900 flex gap-2">
                <button
                  type="button"
                  onClick={() => setLang((prev) => (prev === 'en' ? 'ur' : 'en'))}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 dark:border-emerald-800 py-2 text-xs font-bold text-[#142314] dark:text-emerald-100 cursor-pointer"
                >
                  <Languages className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'اردو' : 'English'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleThemeToggle}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 dark:border-emerald-800 py-2 text-xs font-bold text-[#142314] dark:text-emerald-100 cursor-pointer"
                >
                  {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#FACC15]" />}
                  <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Secondary Navigation Bar with Mega Menu */}
      <nav
        ref={categoriesNavRef}
        aria-label="Primary Categories"
        className="bg-[#0D4834] text-white relative z-30"
      >
        <div className="mx-auto max-w-[1100px] px-3 sm:px-4">
          {/* Mobile Single-Row Scrollable Category Bar (< md) */}
          <div className="flex md:hidden items-center gap-2 text-[12.5px] font-semibold">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setCategoriesMenuOpen((prev) => !prev)}
                aria-expanded={categoriesMenuOpen}
                className="flex items-center gap-1 py-2.5 text-[#FACC15] font-bold hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Categories</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    categoriesMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <AnimatePresence>
                {categoriesMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                    className="absolute left-0 top-full z-40 mt-0.5 w-[min(calc(100vw-1.5rem),420px)] max-h-[68vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-3.5 text-left text-xs text-gray-800 dark:text-emerald-100 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-gray-100 dark:border-emerald-900 pb-2">
                      <span className="font-extrabold text-[#023F12] dark:text-[#FACC15]">
                        Unani Health Mega Menu
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate({ type: 'shop', query: '' })}
                        className="font-bold text-[#0AA725] hover:underline cursor-pointer"
                      >
                        All Filters →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-1.5">
                      {HEALTH_CATEGORIES.map((cat) => (
                        <a
                          key={cat.id}
                          href={`#/category/${cat.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate({ type: 'category', categoryId: cat.id });
                          }}
                          className="flex items-center gap-2.5 rounded-lg p-2 font-semibold hover:bg-[#F2FBF0] dark:hover:bg-emerald-900/50 hover:text-[#0D4834] dark:hover:text-[#FACC15] transition-colors"
                        >
                          <img
                            src={cat.image}
                            alt={cat.label}
                            referrerPolicy="no-referrer"
                            className="h-7 w-7 rounded object-contain bg-white shrink-0"
                          />
                          <span>{cat.label}</span>
                        </a>
                      ))}
                    </div>
                    <a
                      href="#/shop"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'shop', query: '' });
                      }}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#EFF9EE] dark:bg-emerald-950 px-4 py-2.5 text-center font-extrabold text-[#0D4834] dark:text-[#86EFAC] hover:bg-[#dff4dd] transition-colors"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#0AA725]" />
                      <span>{t.shopAll}</span>
                      <span className="text-[#0AA725] dark:text-[#FCE014]">[AI]</span>
                    </a>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <span className="h-4 w-px bg-white/25 shrink-0" aria-hidden="true" />

            <div className="flex flex-1 items-center gap-3.5 overflow-x-auto no-scrollbar py-2">
              {NAV_ITEMS.filter((item) => !item.isDropdown).map((item) => {
                const isActive = route.type === 'nav' && route.pageId === item.id;
                if (item.isHighlight) {
                  return (
                    <a
                      key={item.id}
                      href={`#/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'nav', pageId: 'custom-baskets' });
                      }}
                      className={`btn-sheen rounded-md bg-[#DCB555] px-2.5 py-1 text-[12px] text-[#111812] font-bold hover:bg-[#e5bf60] transition-colors whitespace-nowrap shrink-0 ${
                        isActive ? 'ring-2 ring-white/50' : ''
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                }
                return (
                  <a
                    key={item.id}
                    href={`#/${item.id}`}
                    data-active={isActive ? 'true' : 'false'}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({
                        type: 'nav',
                        pageId: item.id as
                          | 'herbal-remedies'
                          | 'jari-bootiyan'
                          | 'combo-deals'
                          | 'hakeem-consult'
                          | 'blog',
                      });
                    }}
                    className={`py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                      isActive ? 'text-[#FACC15]' : 'text-white/95 hover:text-[#FACC15]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.tag && (
                      <span className={`ml-1 text-[10px] font-bold ${item.tagColor}`}>
                        {item.tag}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </div>

          {/* Tablet & Desktop 2-Row Navigation (>= md) */}
          <div className="hidden md:block">
            {/* Row 1 */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 lg:gap-x-7 text-[12.5px] lg:text-[13px] font-semibold">
              {NAV_ITEMS.filter((item) => item.row === 1).map((item) => {
                if (item.isDropdown) {
                  return (
                    <div
                      key={item.id}
                      className="relative"
                      onMouseEnter={() => setCategoriesMenuOpen(true)}
                      onMouseLeave={() => setCategoriesMenuOpen(false)}
                    >
                      <button
                        type="button"
                        onClick={() => setCategoriesMenuOpen((prev) => !prev)}
                        aria-expanded={categoriesMenuOpen}
                        className="flex items-center gap-1 py-2 text-[#FACC15] font-bold hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${
                            categoriesMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <AnimatePresence>
                        {categoriesMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: -6, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -6, scale: 0.98 }}
                            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                            className="absolute left-0 top-full z-40 mt-0.5 w-[min(calc(100vw-2rem),460px)] max-h-[72vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-4 text-left text-xs text-gray-800 dark:text-emerald-100 shadow-2xl"
                          >
                            <div className="mb-2 flex items-center justify-between border-b border-gray-100 dark:border-emerald-900 pb-2">
                              <span className="font-extrabold text-[#023F12] dark:text-[#FACC15]">
                                Unani Health Mega Menu
                              </span>
                              <button
                                type="button"
                                onClick={() => navigate({ type: 'shop', query: '' })}
                                className="font-bold text-[#0AA725] hover:underline cursor-pointer"
                              >
                                All Filters →
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {HEALTH_CATEGORIES.map((cat) => (
                                <a
                                  key={cat.id}
                                  href={`#/category/${cat.id}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigate({ type: 'category', categoryId: cat.id });
                                  }}
                                  className="flex items-center gap-2.5 rounded-lg p-2 font-semibold hover:bg-[#F2FBF0] dark:hover:bg-emerald-900/50 hover:text-[#0D4834] dark:hover:text-[#FACC15] transition-colors"
                                >
                                  <img
                                    src={cat.image}
                                    alt={cat.label}
                                    referrerPolicy="no-referrer"
                                    className="h-7 w-7 rounded object-contain bg-white shrink-0"
                                  />
                                  <span>{cat.label}</span>
                                </a>
                              ))}
                            </div>
                            <a
                              href="#/shop"
                              onClick={(e) => {
                                e.preventDefault();
                                navigate({ type: 'shop', query: '' });
                              }}
                              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#EFF9EE] dark:bg-emerald-950 px-4 py-2.5 text-center font-extrabold text-[#0D4834] dark:text-[#86EFAC] hover:bg-[#dff4dd] transition-colors"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5 text-[#0AA725]" />
                              <span>{t.shopAll}</span>
                              <span className="text-[#0AA725] dark:text-[#FCE014]">[AI]</span>
                            </a>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                if (item.isHighlight) {
                  return (
                    <a
                      key={item.id}
                      href={`#/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'nav', pageId: 'custom-baskets' });
                      }}
                      className={`btn-sheen bg-[#DCB555] px-3 lg:px-4 py-2 text-[#111812] font-semibold hover:bg-[#e5bf60] transition-all duration-200 whitespace-nowrap shrink-0 ${
                        route.type === 'nav' && route.pageId === 'custom-baskets'
                          ? 'ring-2 ring-inset ring-[#111812]/30'
                          : ''
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                }

                return (
                  <a
                    key={item.id}
                    href={`#/${item.id}`}
                    data-active={route.type === 'nav' && route.pageId === item.id ? 'true' : 'false'}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({
                        type: 'nav',
                        pageId: item.id as 'herbal-remedies' | 'jari-bootiyan' | 'combo-deals',
                      });
                    }}
                    className={`nav-link-underline py-2 transition-all duration-200 hover:-translate-y-[1px] whitespace-nowrap shrink-0 ${
                      route.type === 'nav' && route.pageId === item.id
                        ? 'text-[#FACC15]'
                        : 'text-white hover:text-[#FACC15]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.tag && (
                      <span className={`ml-1.5 font-semibold ${item.tagColor}`}>
                        {item.tag}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>

            {/* Row 2 */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 pb-2 pt-0.5 text-[12.5px] lg:text-[13px] font-semibold">
              {NAV_ITEMS.filter((item) => item.row === 2).map((item) => (
                <a
                  key={item.id}
                  href={`#/${item.id}`}
                  data-active={route.type === 'nav' && route.pageId === item.id ? 'true' : 'false'}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({
                      type: 'nav',
                      pageId: item.id as 'hakeem-consult' | 'blog',
                    });
                  }}
                  className={`nav-link-underline py-1 transition-all duration-200 hover:-translate-y-[1px] whitespace-nowrap shrink-0 ${
                    route.type === 'nav' && route.pageId === item.id
                      ? 'text-[#FACC15]'
                      : 'text-white hover:text-[#FACC15]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.tag && (
                    <span className={`ml-1.5 font-semibold ${item.tagColor}`}>
                      {item.tag}
                    </span>
                  )}
                </a>
              ))}
            </div>
          </div>
        </div>
      </nav>

      <AnimatePresence mode="wait">
      {route.type === 'shop' ? (
        <motion.div
          key="shop-page"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          <ShopPage
            products={products}
            initialQuery={route.query}
            initialCategory={route.categoryFilter}
            settings={settings}
            lang={lang}
            savedIds={savedProducts.map((p) => p.id)}
            onBackHome={() => navigate({ type: 'home' })}
            onQuickView={(prod) => openQuickView(prod)}
            onAddToCart={(prod, openCart) => addToCart(prod, openCart)}
            onToggleSave={(prod) => toggleSaveProduct(prod)}
          />
        </motion.div>
      ) : route.type === 'account' ? (
        <motion.div
          key="account-page"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          <CustomerDashboard
            session={session}
            products={products}
            recentlyViewedIds={recentlyViewedIds}
            savedProducts={savedProducts.filter((p): p is StoreProduct => 'sku' in p)}
            settings={settings}
            cartCount={cartCount}
            onLoginSuccess={(u) => handleSignInAuthenticatedWithSplash(u, `Welcome back, ${u.name}!`)}
            onUpdateProfile={(updated) => setSession(updated)}
            onLogout={handleLogout}
            onBackHome={() => navigate({ type: 'home' })}
            onQuickView={(prod) => openQuickView(prod)}
            onAddToCart={(prod, openCart) => addToCart(prod, openCart)}
            onOpenCart={() => {
              setCartInitialView('bag');
              setCartOpen(true);
            }}
            onOpenTrackModal={(tid?: string) => openTrackModal(tid)}
            onNavigateShop={() => navigate({ type: 'shop', query: '' })}
            onNavigateConsult={() => navigate({ type: 'nav', pageId: 'hakeem-consult' })}
            onNavigateBaskets={() => {
              navigate({ type: 'home' });
              window.setTimeout(() => setActiveBasket(CUSTOM_BASKETS[0]), 220);
            }}
            onAddressesUpdated={(addrs) => setSavedAddresses(addrs)}
          />
        </motion.div>
      ) : route.type === 'admin' ? (
        <motion.div
          key="admin-page"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          <AdminDashboard
            session={session}
            products={products}
            sections={sections}
            settings={settings}
            videos={videos}
            onAdminAuthenticated={(u) => {
              setSession(u);
              triggerVoiceGreeting();
              setAdminWelcomeName(u.name || 'Admin');
              setAdminWelcomeOpen(true);
              showToast('Admin dashboard unlocked');
            }}
            onRefreshStorefront={fetchStorefront}
            onLogout={handleLogout}
            onBackHome={(secId) => navigateBackHomeWithSection(secId)}
          />
        </motion.div>
      ) : route.type === 'checkout' ? (
        <motion.div
          key="checkout-page"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          <CheckoutPage
            items={cart}
            appliedPromo={appliedPromo}
            session={session}
            savedAddresses={savedAddresses}
            settings={settings}
            coupons={coupons}
            onApplyPromo={setAppliedPromo}
            onAddSampleItem={() => addToCart(BUNDLE_DEALS[0], false, 1)}
            onOrderCreated={(order) => setOrders((prev) => [order, ...prev])}
            onClearCart={() => setCart([])}
            onBackHome={() => navigate({ type: 'home' })}
            onOpenTrackModal={(tid?: string) => openTrackModal(tid)}
          />
        </motion.div>
      ) : route.type !== 'home' ? (
        <motion.div
          key={routeToHash(route)}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          <LinkedPageView
            route={route}
            products={products}
            settings={settings}
            savedIds={savedProducts.map((p) => p.id)}
            onNavigate={navigate}
            onAddToCart={addToCart}
            onQuickView={(prod) => openQuickView(prod)}
            onToggleSave={toggleSaveProduct}
          />
        </motion.div>
      ) : (
        <motion.div
          key="home-page"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >

      {/* 4. Hero Banner */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse 52% 95% at 28% 50%, #0E5820 0%, #074C18 55%, #053A12 100%)',
        }}
      >
        <FloatingBotanicalBackdrop variant="hero" />

        <div className="relative mx-auto flex max-w-[1160px] flex-col md:flex-row items-center justify-between gap-4 md:gap-6 px-9 pt-5 pb-9 sm:px-14 md:py-7 min-h-[268px] lg:min-h-[290px]">
          {/* Left Arrow */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.92 }}
            onClick={() =>
              setHeroIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
            }
            aria-label="Previous hero slide"
            className="absolute left-1.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/65 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </motion.button>

          {/* Left Copy & Scalloped Discount Badge */}
          <div className="relative z-20 flex w-full md:w-[54%] lg:w-auto flex-col items-start max-w-[560px]">
            <div className="relative flex items-center gap-2.5 min-[400px]:gap-4 sm:gap-5">
              <div className="relative min-w-0">
                <AnimatePresence mode="popLayout">
                  <motion.h1
                    key={`${slide.id}-${pageLoading ? 'loading' : 'ready'}`}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    variants={{
                      hidden: {},
                      visible: {},
                      exit: {},
                    }}
                    className="text-[clamp(22px,6.2vw,42px)] md:text-[34px] lg:text-[42px] font-extrabold leading-[1.06] tracking-tight text-white pointer-events-none"
                  >
                    <KineticScatterLine
                      text={slide.titleLine1}
                      slideSeed={heroIdx + 1}
                      baseDelay={0}
                    />
                    <KineticScatterLine
                      text={slide.titleLine2}
                      slideSeed={heroIdx + 11}
                      baseDelay={0.14}
                      className={slide.line2Yellow ? 'text-[#FACC15]' : 'text-white'}
                    />
                  </motion.h1>
                </AnimatePresence>
              </div>

              {/* Scalloped Yellow Sunburst Badge — drops from top to bottom on slide change & continuously spins */}
              <AnimatePresence mode="wait">
                <motion.button
                  key={`badge-${slide.id}`}
                  type="button"
                  initial={{ y: -95, opacity: 0, scale: 0.88 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: 24, opacity: 0, scale: 0.92 }}
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 18, delay: 0.08 }}
                  onClick={() => {
                    if (slide.badgeValue === 'COD') {
                      if (cart.length > 0) {
                        navigate({ type: 'checkout' });
                        showToast(
                          `Free Cash on Delivery unlocked on orders Rs. ${settings.freeShippingThreshold.toLocaleString()}+!`
                        );
                      } else {
                        const dealsEl = document.getElementById('todays-deals');
                        if (dealsEl) {
                          dealsEl.scrollIntoView({ behavior: 'smooth' });
                        } else {
                          navigate({ type: 'shop', query: '' });
                        }
                        showToast(
                          `Shop Rs. ${settings.freeShippingThreshold.toLocaleString()}+ for Free Cash on Delivery!`
                        );
                      }
                    } else {
                      const dealsEl = document.getElementById('todays-deals');
                      if (dealsEl) {
                        dealsEl.scrollIntoView({ behavior: 'smooth' });
                      } else {
                        navigate({ type: 'shop', query: '' });
                      }
                      showToast(`Viewing ${slide.badgeTop} ${slide.badgeValue} ${slide.badgeBottom} Herbal Deals!`);
                    }
                  }}
                  aria-label={`${slide.badgeTop} ${slide.badgeValue} ${slide.badgeBottom}`}
                  className="relative flex h-16 w-16 min-[400px]:h-20 min-[400px]:w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center select-none cursor-pointer focus:outline-none"
                >
                  <motion.div
                    animate={{ scale: [1, 1.035, 1] }}
                    transition={{ delay: 0.55, duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="relative flex h-full w-full items-center justify-center"
                  >
                    <motion.svg
                      key={`starburst-${slide.id}`}
                      viewBox="0 0 100 100"
                      initial={{ rotate: 0 }}
                      animate={{ rotate: 360 }}
                      transition={{
                        delay: 0.55,
                        duration: 9,
                        repeat: Infinity,
                        ease: 'linear',
                      }}
                      className="absolute inset-0 h-full w-full drop-shadow-md will-change-transform"
                      aria-hidden="true"
                    >
                      <polygon
                        fill="#FCE014"
                        stroke="#E2B900"
                        strokeWidth="1.5"
                        points="50,2 58,10 69,5 73,16 85,15 84,27 95,31 90,42 98,50 90,58 95,69 84,73 85,85 73,84 69,95 58,90 50,98 42,90 31,95 27,84 15,85 16,73 5,69 10,58 2,50 10,42 5,31 16,27 15,15 27,16 31,5 42,10"
                      />
                    </motion.svg>
                    <div className="relative z-10 flex flex-col items-center leading-none text-[#111111]">
                      <span className="text-[8px] min-[400px]:text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                        {slide.badgeTop}
                      </span>
                      <span className="text-[17px] min-[400px]:text-[22px] sm:text-[26px] font-black tracking-tight tabular-nums">
                        {slide.badgeValue}
                      </span>
                      <span className="text-[9px] min-[400px]:text-[11px] sm:text-[12px] font-extrabold uppercase">
                        {slide.badgeBottom}
                      </span>
                    </div>
                  </motion.div>
                </motion.button>
              </AnimatePresence>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  const dealsEl = document.getElementById('todays-deals');
                  if (dealsEl) {
                    dealsEl.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    navigate({ type: 'shop', query: '' });
                  }
                }}
                className="btn-sheen rounded-lg bg-[#FACC15] px-5 py-3 text-xs sm:text-[13px] font-bold text-[#111111] shadow-sm hover:bg-[#FDE047] transition-colors whitespace-nowrap cursor-pointer"
              >
                {slide.primaryCta}
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  if (slide.secondaryAction === 'consult') {
                    navigate({ type: 'nav', pageId: 'hakeem-consult' });
                  } else {
                    setActiveBasket(CUSTOM_BASKETS[0]);
                  }
                }}
                className="btn-sheen rounded-full border border-[#E7E98A]/70 bg-[#074B18]/80 px-5 py-3 text-xs sm:text-[13px] font-semibold text-white hover:bg-[#095d1e] transition-colors whitespace-nowrap cursor-pointer"
              >
                {slide.secondaryCta}
              </motion.button>
            </div>
          </div>

          {/* Mobile & Small Tablet Responsive Product Image Showcase (< md) */}
          <div className="md:hidden relative z-10 w-full max-w-[500px] mx-auto aspect-[2/1] overflow-hidden rounded-2xl select-none pointer-events-none">
            <AnimatePresence mode="wait">
              <motion.div
                key={`mobile-${slide.id}`}
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="absolute inset-0"
              >
                <img
                  src={slide.image}
                  alt="Karar Matab Pure Herbal Jars and Remedies"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center"
                  style={{
                    maskImage:
                      'radial-gradient(ellipse 94% 92% at 50% 50%, black 66%, transparent 100%)',
                    WebkitMaskImage:
                      'radial-gradient(ellipse 94% 92% at 50% 50%, black 66%, transparent 100%)',
                  }}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Tablet & Desktop Right Product Collage (>= md) — Full-Height with Soft Blurred Left-Edge Fade */}
          <div className="hidden md:block absolute inset-y-0 right-0 w-[52%] lg:w-[58%] xl:w-[60%] max-w-[660px] pointer-events-none select-none overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, scale: 1.04, x: 16 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="absolute inset-0"
              >
                {/* Softly blurred transition underlayer on left side of product photo */}
                <img
                  src={slide.image}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center scale-[1.04]"
                  style={{
                    filter: 'blur(14px)',
                    maskImage:
                      'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 34%, transparent 60%)',
                    WebkitMaskImage:
                      'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 18%, rgba(0,0,0,0.85) 34%, transparent 60%)',
                  }}
                />

                {/* Main sharp hero photography fading smoothly into left blur & ultra-wide right edge */}
                <img
                  src={slide.image}
                  alt="Karar Matab Pure Herbal Jars and Remedies"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  style={{
                    maskImage:
                      'linear-gradient(to right, transparent 0%, transparent 12%, rgba(0,0,0,0.28) 24%, rgba(0,0,0,0.78) 36%, black 48%, black 95%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(to right, transparent 0%, transparent 12%, rgba(0,0,0,0.28) 24%, rgba(0,0,0,0.78) 36%, black 48%, black 95%, transparent 100%)',
                  }}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Arrow */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
            aria-label="Next hero slide"
            className="absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/65 transition-colors cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </motion.button>

          {/* Bottom Pagination Dots */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setHeroIdx(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === heroIdx
                    ? 'w-5 bg-[#FACC15]'
                    : 'w-2 bg-white/90 hover:bg-white'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 5. Shop by Health Category */}
      {isSectionEnabled('categories') && (
        <section className="bg-white dark:bg-[#06140A] py-5 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={lang === 'ur' ? t.shopByCategory : getSectionTitle('categories', 'Shop by Health Category')}
              lineClassName="h-[2px] w-16 sm:w-20 bg-[#276A31]"
              headingClassName="text-[19px] sm:text-[21px] font-extrabold text-[#142314] dark:text-white text-center"
            />

            <StaggerGrid
              className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6"
              stagger={0.09}
              viewportOnce={false}
              viewportAmount={0.2}
            >
              {HEALTH_CATEGORIES.map((cat) => {
                const isMorphedOpen = openedCategoryId === cat.id;
                return (
                  <StaggerItem key={cat.id} initialY={26} initialScale={0.86} duration={0.5}>
                    <motion.button
                      type="button"
                      onClick={() => setOpenedCategoryId(cat.id)}
                      whileHover={{ y: -6, scale: 1.07 }}
                      whileTap={{ scale: 0.92 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className="group flex w-full flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-[#0AA725] rounded-2xl p-1 cursor-pointer"
                    >
                      {isMorphedOpen ? (
                        <div className="h-[82px] w-[82px] rounded-full opacity-0" aria-hidden="true" />
                      ) : (
                        <motion.div
                          layoutId={`category-app-morph-${cat.id}`}
                          transition={{ type: 'spring', stiffness: 350, damping: 32, mass: 0.85 }}
                          className="rounded-full p-0.5 ring-2 ring-transparent shadow-xs transition-all duration-300 group-hover:ring-4 group-hover:ring-[#FACC15]/55 group-hover:shadow-[0_12px_28px_rgba(250,204,21,0.4)]"
                        >
                          <CategoryIcon id={cat.id} />
                        </motion.div>
                      )}
                      <span className="mt-1.5 text-[12px] font-bold text-[#142314] dark:text-emerald-100 group-hover:text-[#023F12] dark:group-hover:text-[#FACC15] transition-colors duration-200">
                        {cat.label}
                      </span>
                    </motion.button>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </div>
        </section>
      )}

      {/* 5b. Flash Sale Countdown Banner */}
      {isSectionEnabled('flash_sale') && (
        <section className="relative overflow-hidden bg-[#023F12] text-white py-5 px-4 border-y border-emerald-900">
          <SectionReveal className="mx-auto max-w-[1040px]">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <motion.span
                  whileHover={{ scale: 1.05 }}
                  className="rounded-full bg-[#FE0000] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-xs"
                >
                  LIVE FLASH SALE
                </motion.span>
                <h2 className="text-lg sm:text-xl font-extrabold">
                  {lang === 'ur' ? t.flashSale : getSectionTitle('flash_sale', 'Flash Sale — Limited Time Herbal Deals')}
                </h2>
              </div>
              <FlashSaleTimer flashSaleEndsAt={settings.flashSaleEndsAt} />
            </div>

            <StaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4" stagger={0.055}>
              {flashSaleItems.map((item) => {
                const isSaved = savedProducts.some((s) => s.id === item.id);
                const outOfStock = 'stock' in item && item.stock <= 0;
                return (
                  <StaggerItem key={`flash-${item.id}`}>
                    <motion.div
                      className="relative flex h-full flex-col justify-between rounded-xl bg-white dark:bg-[#0D2112] p-3 text-[#142314] dark:text-white"
                    >
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={() => toggleSaveProduct(item)}
                        aria-label="Toggle wishlist"
                        className={`absolute right-2.5 top-2.5 z-10 rounded-full p-1.5 transition-colors cursor-pointer ${
                          isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-gray-100/90 text-gray-500 hover:text-[#024414]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => openQuickView(item)}
                        className="text-left"
                      >
                        <div className="flex h-24 items-center justify-center rounded-lg bg-white p-1.5 overflow-hidden">
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="max-h-full w-full object-contain"
                          />
                        </div>
                        <p className="mt-2 line-clamp-1 text-xs font-extrabold">{item.title}</p>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-sm font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                            {formatCurrency(item.price, settings.currency)}
                          </span>
                          {item.originalPrice && item.originalPrice > item.price && (
                            <span className="text-[11px] text-gray-400 line-through tabular-nums">
                              {formatCurrency(item.originalPrice, settings.currency)}
                            </span>
                          )}
                        </div>
                      </button>
                      {outOfStock ? (
                        <button
                          type="button"
                          disabled
                          className="mt-2.5 w-full rounded-md bg-gray-200 py-1.5 text-xs font-bold text-gray-500 cursor-not-allowed"
                        >
                          Out of Stock
                        </button>
                      ) : (
                        <div className="mt-2.5 flex gap-1.5">
                          <AddToBagMorphButton
                            label={t.addToCart}
                            productImage={item.image}
                            productTitle={item.title}
                            onAdd={() => addToCart(item, false)}
                            className="btn-sheen flex-1 rounded-md bg-[#033F12] py-1.5 text-[11px] font-bold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => addToCart(item, true)}
                            className="btn-sheen rounded-md bg-[#FCE014] px-2.5 py-1.5 text-[11px] font-extrabold text-[#142314] hover:bg-[#efd310] transition-colors cursor-pointer"
                          >
                            {t.buyNow}
                          </motion.button>
                        </div>
                      )}
                    </motion.div>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </SectionReveal>
        </section>
      )}

      {/* 6. Today's Deals */}
      {isSectionEnabled('todays_deals') && (
        <section id="todays-deals" className="bg-[#FEF4D2] dark:bg-[#0B2212] py-5 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={<>{lang === 'ur' ? t.todaysDeals : getSectionTitle('todays_deals', "Today's Deals")}</>}
              lineClassName="h-[1.5px] flex-1 max-w-[360px] bg-[#D6CA9F]"
              headingClassName="text-[19px] sm:text-[21px] font-extrabold text-[#142314] dark:text-white shrink-0"
            />

            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {/* Bundle Deals Card */}
              <SectionReveal className="rounded-xl border border-[#EAE0B8] dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-[18px] font-extrabold text-[#142314] dark:text-white">Bundle Deals</h3>
                  <span className="rounded-full bg-[#F4D803] px-3 py-1 text-[11px] font-extrabold text-[#142314] whitespace-nowrap">
                    Save Big | Get 2 for 3,999!
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {liveBundles.map((item) => {
                    const isSaved = savedProducts.some((s) => s.id === item.id);
                    return (
                      <motion.div
                        key={item.id}
                        className="relative flex flex-col justify-between rounded-lg bg-white dark:bg-[#06140A] p-2"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSaveProduct(item)}
                          aria-label="Toggle wishlist"
                          className={`absolute right-2 top-2 z-10 rounded-full p-1 transition-colors cursor-pointer ${
                            isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                          }`}
                        >
                          <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickView(item)}
                          className="text-left cursor-pointer"
                        >
                          <div className="flex h-[68px] items-center justify-center overflow-hidden rounded bg-white">
                            <img
                              src={item.image}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="max-h-full w-full object-contain"
                            />
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-[11px] font-bold text-[#142314] dark:text-white">
                            {item.title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1">
                            <div className="flex text-[#F5B400]">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`h-2.5 w-2.5 ${
                                    item.reviews > 0 && i < Math.round(item.rating)
                                      ? 'fill-current'
                                      : 'text-gray-300 dark:text-emerald-800'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-semibold text-gray-500 dark:text-emerald-200/70 tabular-nums">
                              {item.reviews > 0 ? item.rating.toFixed(1) : 'New'}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-baseline gap-1">
                            <span className="text-[12px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums">
                              {formatCurrency(item.price, settings.currency)}
                            </span>
                            {item.originalPrice && item.originalPrice > item.price && (
                              <span className="text-[10px] text-gray-400 line-through tabular-nums">
                                {formatCurrency(item.originalPrice, settings.currency)}
                              </span>
                            )}
                          </div>
                        </button>
                        <div className="mt-2 flex gap-1">
                          <AddToBagMorphButton
                            label="+ Add"
                            productImage={item.image}
                            productTitle={item.title}
                            onAdd={() => addToCart(item, false)}
                            className="flex-1 rounded bg-[#033F12] py-1 text-[10.5px] font-bold text-white hover:bg-[#055819] cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => addToCart(item, true)}
                            className="rounded bg-[#FCE014] px-2 py-1 text-[10.5px] font-extrabold text-[#142314] hover:bg-[#efd310] cursor-pointer"
                          >
                            Buy
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </SectionReveal>

              {/* Super Deals Card */}
              <SectionReveal delay={0.08} className="rounded-xl border border-[#EAE0B8] dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-[18px] font-extrabold text-[#142314] dark:text-white">Super Deals</h3>
                  <span className="rounded-full bg-[#FE0000] px-3 py-1 text-[11px] font-extrabold text-white whitespace-nowrap">
                    Up to 50% OFF
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {liveSuperDeals.map((item) => {
                    const isSaved = savedProducts.some((s) => s.id === item.id);
                    return (
                      <motion.div
                        key={item.id}
                        className="relative flex flex-col justify-between rounded-lg bg-white dark:bg-[#06140A] p-2"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSaveProduct(item)}
                          aria-label="Toggle wishlist"
                          className={`absolute right-2 top-2 z-10 rounded-full p-1 transition-colors cursor-pointer ${
                            isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                          }`}
                        >
                          <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickView(item)}
                          className="text-left cursor-pointer"
                        >
                          <div className="flex h-[74px] items-center justify-center overflow-hidden rounded bg-white">
                            <img
                              src={item.image}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="max-h-full w-full object-contain"
                            />
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-[11px] font-bold text-[#142314] dark:text-white">
                            {item.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-baseline gap-1">
                            <span className="text-[12px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums">
                              {formatCurrency(item.price, settings.currency)}
                            </span>
                            {item.originalPrice && item.originalPrice > item.price && (
                              <span className="text-[10px] text-gray-500 line-through tabular-nums">
                                {formatCurrency(item.originalPrice, settings.currency)}
                              </span>
                            )}
                          </div>
                        </button>
                        <div className="mt-2 flex gap-1">
                          <AddToBagMorphButton
                            label="+ Add"
                            productImage={item.image}
                            productTitle={item.title}
                            onAdd={() => addToCart(item, false)}
                            className="flex-1 rounded bg-[#033F12] py-1 text-[10.5px] font-bold text-white hover:bg-[#055819] cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => addToCart(item, true)}
                            className="rounded bg-[#FCE014] px-2 py-1 text-[10.5px] font-extrabold text-[#142314] hover:bg-[#efd310] cursor-pointer"
                          >
                            Buy
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </SectionReveal>
            </div>
          </div>
        </section>
      )}

      {/* 6b. Curated Tabs: Featured / New Arrivals / Trending / Special Offers */}
      {isSectionEnabled('featured_tabs') && (
        <section className="bg-white dark:bg-[#06140A] py-6 px-4">
          <SectionReveal className="mx-auto max-w-[1040px]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#142314] dark:text-white">
                {getSectionTitle('featured_tabs', 'Curated Unani Collections')}
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'featured', label: t.featuredProducts },
                  { id: 'new', label: t.newArrivals },
                  { id: 'trending', label: t.trendingNow },
                  { id: 'offers', label: t.specialOffers },
                ].map((tb) => {
                  const active = curatedTab === tb.id;
                  return (
                    <motion.button
                      key={tb.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setCuratedTab(tb.id as typeof curatedTab)}
                      className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? 'text-white'
                          : 'border border-gray-200 dark:border-emerald-800 text-gray-700 dark:text-emerald-100 hover:border-[#0AA725]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="curatedTabActive"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-[#023F12]"
                        />
                      )}
                      <span className="relative z-10">{tb.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <motion.div
              key={curatedTab}
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.055 } },
              }}
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              {curatedItems.map((prod) => {
                const isSaved = savedProducts.some((s) => s.id === prod.id);
                const outOfStock = prod.stock <= 0;
                return (
                  <motion.div
                    key={`curated-${curatedTab}-${prod.id}`}
                    variants={{
                      hidden: { opacity: 0, y: 14, scale: 0.98 },
                      visible: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: { duration: 0.36, ease: EASE_OUT_EXPO },
                      },
                    }}
                    transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                    className="relative flex flex-col justify-between rounded-xl bg-white dark:bg-[#0D2112] p-3"
                  >
                    <div className="absolute left-2.5 top-2.5 z-10 flex flex-col gap-1">
                      {outOfStock ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9.5px] font-extrabold text-red-700">
                          Out of Stock
                        </span>
                      ) : (
                        prod.stock <= prod.lowStockThreshold && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-800">
                            Low Stock
                          </span>
                        )
                      )}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.88 }}
                      onClick={() => toggleSaveProduct(prod)}
                      aria-label="Toggle wishlist"
                      className={`absolute right-2.5 top-2.5 z-10 rounded-full p-1.5 transition-colors cursor-pointer ${
                        isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-gray-100/90 text-gray-500 hover:text-[#024414]'
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </motion.button>
                    <div>
                      <button
                        type="button"
                        onClick={() => openQuickView(prod)}
                        className="flex h-28 w-full items-center justify-center rounded-lg bg-white p-2 overflow-hidden"
                      >
                        <img
                          src={prod.image}
                          alt={prod.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full w-full object-contain"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuickView(prod)}
                        className="mt-2 line-clamp-1 text-left text-xs font-extrabold text-[#142314] dark:text-white"
                      >
                        {prod.title}
                      </button>
                      <p className="mt-0.5 text-[11px] text-gray-500 dark:text-emerald-200/70">
                        {prod.brand}
                      </p>
                      <div className="mt-1 flex items-center gap-1">
                        <div className="flex">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-2.5 w-2.5 ${
                                prod.reviews > 0 && i < Math.round(prod.rating)
                                  ? 'fill-current text-[#F5B400]'
                                  : 'text-gray-300 dark:text-emerald-800'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] font-semibold text-gray-500 tabular-nums">
                          {prod.reviews > 0 ? `${prod.rating.toFixed(1)} (${prod.reviews})` : 'New'}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <span className="text-sm font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(prod.price, settings.currency)}
                        </span>
                        {prod.originalPrice && prod.originalPrice > prod.price && (
                          <span className="text-[11px] text-gray-400 line-through tabular-nums">
                            {formatCurrency(prod.originalPrice, settings.currency)}
                          </span>
                        )}
                      </div>
                    </div>
                    {outOfStock ? (
                      <button
                        type="button"
                        disabled
                        className="mt-2.5 w-full rounded-md bg-gray-200 py-1.5 text-[11px] font-bold text-gray-500 cursor-not-allowed"
                      >
                        Out of Stock
                      </button>
                    ) : (
                      <div className="mt-2.5 flex gap-1.5">
                        <AddToBagMorphButton
                          label={t.addToCart}
                          productImage={prod.image}
                          productTitle={prod.title}
                          onAdd={() => addToCart(prod, false)}
                          className="btn-sheen flex-1 rounded-md bg-[#033F12] py-1.5 text-[11px] font-bold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                        />
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => addToCart(prod, true)}
                          className="btn-sheen rounded-md bg-[#FCE014] px-2.5 py-1.5 text-[11px] font-extrabold text-[#142314] hover:bg-[#efd310] transition-colors cursor-pointer"
                        >
                          {t.buyNow}
                        </motion.button>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          </SectionReveal>
        </section>
      )}

      {/* 7. Build Your Custom Herbal Basket */}
      {isSectionEnabled('custom_baskets') && (
        <section className="relative overflow-hidden bg-[#BCEAA8] dark:bg-[#0D2E17] py-4 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={<>{lang === 'ur' ? t.customBasketTitle : getSectionTitle('custom_baskets', 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%')}</>}
              lineClassName="h-[1.5px] w-10 sm:w-20 bg-[#5C9E54]"
              headingClassName="text-[16px] sm:text-[19px] font-extrabold text-[#142314] dark:text-white text-center"
            />

            <StaggerGrid className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {CUSTOM_BASKETS.map((basket) => (
                <StaggerItem key={basket.id}>
                  <motion.div
                    className="flex flex-col items-center rounded-xl bg-[#FDF5D5] dark:bg-[#0D2112] px-4 py-2.5 text-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openQuickView({
                          id: basket.id,
                          title: basket.title,
                          category: 'immunity',
                          price: basket.price,
                          originalPrice: Math.round(basket.price * 1.25),
                          rating: 0,
                          reviews: 0,
                          image: basket.image,
                          description:
                            'Curated 3-item Unani wellness basket combining pure herbal jars, syrups, and botanicals at 20% bundle savings.',
                          ingredients: 'Sidr Honey, Amla, Kalonji, Saffron, Ashwagandha',
                        })
                      }
                      className="overflow-hidden cursor-pointer"
                      aria-label={`View ${basket.title}`}
                    >
                      <img
                        src={basket.image}
                        alt={basket.title}
                        referrerPolicy="no-referrer"
                        className="h-[70px] w-auto object-contain"
                      />
                    </button>
                    <h3 className="mt-1.5 text-[12px] font-bold text-[#142314] dark:text-white">
                      {basket.title}
                    </h3>
                    <p className="mt-0.5 text-[14px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums">
                      {formatCurrency(basket.price, settings.currency)}
                    </p>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setActiveBasket(basket)}
                      className="btn-sheen mt-1.5 rounded bg-[#034312] px-4 py-1 text-[11px] font-bold text-white hover:bg-[#055b1a] transition-colors"
                    >
                      Customize Basket
                    </motion.button>
                  </motion.div>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>
      )}

      {/* 8. Trust Strip & Buy 5 / Buy Again */}
      {isSectionEnabled('buy_packs') && (
        <section className="relative overflow-hidden bg-[#023E11] py-5 px-4">
          <FloatingBotanicalBackdrop variant="trust" />
          <div className="relative z-10 mx-auto max-w-[1040px]">
            {/* 4 Trust Badges */}
            <StaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-4 px-2">
              <StaggerItem>
                <button
                  type="button"
                  onClick={() => navigate({ type: 'nav', pageId: 'herbal-remedies' })}
                  className="group flex w-full items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-left text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 hover:ring-1 hover:ring-[#C9E828]/45 hover:shadow-md cursor-pointer"
                >
                  <GlowingOrbitalRing
                    tone="gold"
                    ringPadding="p-[2.5px]"
                    innerClassName="h-10 w-10 bg-[#034E18] group-hover:bg-[#045F1E] transition-colors"
                    className="shrink-0"
                  >
                    <ShieldCheck className="h-5 w-5 text-[#C9E828] stroke-[1.9] transition-all duration-200 group-hover:scale-110 group-hover:text-[#FACC15]" />
                  </GlowingOrbitalRing>
                  <div className="leading-tight">
                    <span className="block text-[15px] font-extrabold transition-colors duration-200 group-hover:text-[#FACC15]">
                      100%
                    </span>
                    <span className="block text-[11px] text-white/90 group-hover:text-white">
                      Pure &amp; Natural
                    </span>
                  </div>
                </button>
              </StaggerItem>

              <StaggerItem>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('bestsellers-section')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="group flex w-full items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-left text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 hover:ring-1 hover:ring-[#C9E828]/45 hover:shadow-md cursor-pointer"
                >
                  <GlowingOrbitalRing
                    tone="gold"
                    ringPadding="p-[2.5px]"
                    innerClassName="h-10 w-10 bg-[#034E18] group-hover:bg-[#045F1E] transition-colors"
                    className="shrink-0"
                  >
                    <BadgeCheck className="h-5 w-5 text-[#C9E828] stroke-[1.9] transition-all duration-200 group-hover:scale-110 group-hover:text-[#FACC15]" />
                  </GlowingOrbitalRing>
                  <div className="leading-tight">
                    <span className="block text-[15px] font-extrabold tabular-nums transition-colors duration-200 group-hover:text-[#FACC15]">
                      500+
                    </span>
                    <span className="block text-[11px] text-white/90 group-hover:text-white">
                      Happy Customers
                    </span>
                  </div>
                </button>
              </StaggerItem>

              <StaggerItem>
                <button
                  type="button"
                  onClick={() => openTrackModal()}
                  className="group flex w-full items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-left text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 hover:ring-1 hover:ring-[#C9E828]/45 hover:shadow-md cursor-pointer"
                >
                  <GlowingOrbitalRing
                    tone="gold"
                    ringPadding="p-[2.5px]"
                    innerClassName="h-10 w-10 bg-[#034E18] group-hover:bg-[#045F1E] transition-colors"
                    className="shrink-0"
                  >
                    <Banknote className="h-5 w-5 text-[#C9E828] stroke-[1.9] transition-all duration-200 group-hover:scale-110 group-hover:text-[#FACC15]" />
                  </GlowingOrbitalRing>
                  <div className="leading-tight">
                    <span className="block text-[15px] font-extrabold transition-colors duration-200 group-hover:text-[#FACC15]">
                      Cash
                    </span>
                    <span className="block text-[11px] text-white/90 group-hover:text-white">
                      On Delivery
                    </span>
                  </div>
                </button>
              </StaggerItem>

              <StaggerItem>
                <button
                  type="button"
                  onClick={() => navigate({ type: 'nav', pageId: 'hakeem-consult' })}
                  className="group flex w-full items-center justify-center gap-2.5 rounded-xl px-3 py-2 text-left text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 hover:ring-1 hover:ring-[#C9E828]/45 hover:shadow-md cursor-pointer"
                >
                  <GlowingOrbitalRing
                    tone="gold"
                    ringPadding="p-[2.5px]"
                    innerClassName="h-10 w-10 bg-[#034E18] group-hover:bg-[#045F1E] transition-colors"
                    className="shrink-0"
                  >
                    <Headphones className="h-5 w-5 text-[#C9E828] stroke-[1.9] transition-all duration-200 group-hover:scale-110 group-hover:text-[#FACC15]" />
                  </GlowingOrbitalRing>
                  <div className="leading-tight">
                    <span className="block text-[15px] font-extrabold tabular-nums transition-colors duration-200 group-hover:text-[#FACC15]">
                      24/7
                    </span>
                    <span className="block text-[11px] text-white/90 group-hover:text-white">
                      Patient Support
                    </span>
                  </div>
                </button>
              </StaggerItem>
            </StaggerGrid>

            {/* Buy 5 & Buy Again Cards */}
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              <SectionReveal className="rounded-xl bg-white dark:bg-[#0D2112] p-3.5 shadow-sm">
                <h3 className="text-[14px] font-extrabold text-[#142314] dark:text-white mb-2.5">
                  Buy 5 Save More Pack
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BUY_5_ITEMS.map((item) => (
                    <motion.div
                      key={item.id}
                      className="flex flex-col justify-between rounded-lg bg-white dark:bg-[#06140A] p-1.5 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => openQuickView(item)}
                        className="flex flex-col items-center cursor-pointer"
                      >
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-[52px] w-full object-contain bg-white rounded"
                        />
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-gray-800 dark:text-emerald-100 leading-tight">
                          {item.title}
                        </span>
                        <span className="mt-0.5 text-[11px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(item.price, settings.currency)}
                        </span>
                      </button>
                      <div className="mt-1.5 flex gap-1">
                        <AddToBagMorphButton
                          label="+ Add"
                          productImage={item.image}
                          productTitle={item.title}
                          onAdd={() => addToCart(item, false)}
                          className="flex-1 rounded bg-[#033F12] py-1 text-[9.5px] font-bold text-white hover:bg-[#055819] cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => addToCart(item, true)}
                          className="rounded bg-[#FCE014] px-1.5 py-1 text-[9.5px] font-extrabold text-[#142314] hover:bg-[#efd310] cursor-pointer"
                        >
                          Buy
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </SectionReveal>

              <SectionReveal delay={0.08} className="rounded-xl bg-white dark:bg-[#0D2112] p-3.5 shadow-sm">
                <h3 className="text-[14px] font-extrabold text-[#142314] dark:text-white mb-2.5">
                  Buy Again – Revive Your Wellness
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BUY_AGAIN_ITEMS.map((item) => (
                    <motion.div
                      key={item.id}
                      className="flex flex-col justify-between rounded-lg bg-white dark:bg-[#06140A] p-1.5 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => openQuickView(item)}
                        className="flex flex-col items-center cursor-pointer"
                      >
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-[52px] w-full object-contain bg-white rounded"
                        />
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-gray-800 dark:text-emerald-100 leading-tight">
                          {item.title}
                        </span>
                        <span className="mt-0.5 text-[11px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums leading-tight">
                          {formatCurrency(item.price, settings.currency)}
                        </span>
                      </button>
                      <div className="mt-1.5 flex gap-1">
                        <AddToBagMorphButton
                          label="+ Add"
                          productImage={item.image}
                          productTitle={item.title}
                          onAdd={() => addToCart(item, false)}
                          className="flex-1 rounded bg-[#033F12] py-1 text-[9.5px] font-bold text-white hover:bg-[#055819] cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => addToCart(item, true)}
                          className="rounded bg-[#FCE014] px-1.5 py-1 text-[9.5px] font-extrabold text-[#142314] hover:bg-[#efd310] cursor-pointer"
                        >
                          Buy
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </SectionReveal>
            </div>
          </div>
        </section>
      )}

      {/* 9. Bestselling Herbal Products & Flash Offers */}
      {isSectionEnabled('bestsellers') && (
        <section id="bestsellers-section" className="bg-white dark:bg-[#06140A] py-6 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={<>{lang === 'ur' ? t.bestsellers : getSectionTitle('bestsellers', 'Bestselling Herbal Products & Flash Offers')}</>}
              lineClassName="h-[2px] w-12 sm:w-20 bg-[#276A31]"
              headingClassName="text-[18px] sm:text-[21px] font-extrabold text-[#142314] dark:text-white text-center"
            />

            <StaggerGrid className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6" stagger={0.045}>
              {liveBestsellers.map((prod) => {
                const isSaved = savedProducts.some((s) => s.id === prod.id);
                const outOfStock = 'stock' in prod && typeof prod.stock === 'number' && prod.stock <= 0;
                return (
                  <StaggerItem key={prod.id}>
                    <motion.div
                      className="relative flex h-full flex-col justify-between rounded-lg bg-white dark:bg-[#0D2112] p-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSaveProduct(prod)}
                        aria-label="Toggle wishlist"
                        className={`absolute right-1.5 top-1.5 z-10 rounded-full p-1 transition-colors cursor-pointer ${
                          isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-white/90 text-gray-400 hover:text-[#024414]'
                        }`}
                      >
                        <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                      <div>
                        <button
                          type="button"
                          onClick={() => openQuickView(prod)}
                          className="w-full overflow-hidden rounded bg-white"
                        >
                          <img
                            src={prod.image}
                            alt={prod.title}
                            referrerPolicy="no-referrer"
                            className="h-[84px] w-full object-contain"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickView(prod)}
                          className="mt-1.5 line-clamp-2 text-left text-[12px] font-bold leading-snug text-[#142314] dark:text-white"
                        >
                          {prod.title}
                        </button>
                        <div className="mt-1 flex items-center gap-1">
                          <div className="flex">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-2.5 w-2.5 ${
                                  prod.reviews > 0 && i < Math.round(prod.rating)
                                    ? 'fill-current text-[#F5B400]'
                                    : 'text-gray-300 dark:text-emerald-800'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[10px] font-semibold text-gray-600 dark:text-emerald-200/75 tabular-nums">
                            {prod.reviews > 0 ? `${prod.rating.toFixed(1)} (${prod.reviews})` : 'New'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-[13px] font-extrabold text-[#142314] dark:text-[#FACC15] tabular-nums">
                            {formatCurrency(prod.price, settings.currency)}
                          </span>
                          {prod.originalPrice && prod.originalPrice > prod.price && (
                            <span className="text-[11px] text-gray-500 line-through tabular-nums">
                              {formatCurrency(prod.originalPrice, settings.currency)}
                            </span>
                          )}
                        </div>
                      </div>

                      {outOfStock ? (
                        <button
                          type="button"
                          disabled
                          className="mt-2.5 w-full rounded bg-gray-200 py-1.5 text-[10.5px] font-bold text-gray-500 cursor-not-allowed"
                        >
                          Out of Stock
                        </button>
                      ) : (
                        <div className="mt-2.5 flex gap-1">
                          <AddToBagMorphButton
                            label="+ Add"
                            productImage={prod.image}
                            productTitle={prod.title}
                            onAdd={() => addToCart(prod, false)}
                            className="btn-sheen flex-1 rounded bg-[#033F12] py-1.5 text-[10.5px] font-bold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => addToCart(prod, true)}
                            className="btn-sheen rounded bg-[#FCE014] px-2 py-1.5 text-[10.5px] font-extrabold text-[#142314] hover:bg-[#efd310] transition-colors cursor-pointer"
                          >
                            Buy
                          </motion.button>
                        </div>
                      )}
                    </motion.div>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </div>
        </section>
      )}

      {/* 9b. AI Recommended Remedies For You */}
      {isSectionEnabled('ai_recommended') && (
        <section className="bg-[#F2FBF0] dark:bg-[#0B2212] py-6 px-4 border-y border-[#DCE5DD] dark:border-emerald-900">
          <SectionReveal className="mx-auto max-w-[1040px]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <motion.span
                  animate={{ rotate: [0, 8, -8, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="inline-flex"
                >
                  <Sparkles className="h-5 w-5 text-[#0AA725]" />
                </motion.span>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#023F12] dark:text-white">
                  {lang === 'ur' ? t.aiRecommended : getSectionTitle('ai_recommended', 'AI Recommended Remedies For You')}
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Immunity & Respiratory',
                  'Joints & Back Pain',
                  'Digestion & Gut',
                  'Energy & Vitality',
                ].map((goalOpt) => (
                  <motion.button
                    key={goalOpt}
                    type="button"
                    whileHover={{ y: -1.5 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => fetchAiRecommendations(goalOpt)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      aiGoal === goalOpt && aiRecIds.length > 0
                        ? 'bg-[#024414] text-white shadow-xs'
                        : 'border border-[#0AA725]/40 bg-white dark:bg-[#0D2112] text-[#024414] dark:text-[#86EFAC] hover:bg-[#EFF9EE]'
                    }`}
                  >
                    {goalOpt}
                  </motion.button>
                ))}
                <motion.button
                  type="button"
                  whileHover={{ y: -1.5, scale: 1.02 }}
                  whileTap={{ scale: 0.95 }}
                  disabled={aiRecLoading}
                  onClick={() => fetchAiRecommendations()}
                  className="btn-sheen rounded-full bg-[#0AA725] px-3.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#098d20] disabled:opacity-60 transition-colors"
                >
                  {aiRecLoading ? 'Asking AI...' : 'Get AI Picks'}
                </motion.button>
              </div>
            </div>

            <AnimatePresence>
              {aiRecReason && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                  className="mb-3 rounded-xl border border-[#CBE7C8] bg-white dark:bg-[#0D2112] px-4 py-2.5 text-xs font-semibold text-[#024414] dark:text-[#86EFAC]"
                >
                  <strong>AI Hikmat Advisor:</strong> {aiRecReason}
                </motion.div>
              )}
              {aiRecError && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                  className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800"
                >
                  {aiRecError} Showing curated top remedies below.
                </motion.div>
              )}
            </AnimatePresence>

            <StaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4" stagger={0.055}>
              {aiDisplayProducts.map((item) => {
                const isSaved = savedProducts.some((s) => s.id === item.id);
                const outOfStock = item.stock <= 0;
                return (
                  <StaggerItem key={`ai-${item.id}`}>
                    <motion.div
                      className="relative flex h-full flex-col justify-between rounded-xl bg-white dark:bg-[#0D2112] p-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSaveProduct(item)}
                        aria-label="Toggle wishlist"
                        className={`absolute right-2.5 top-2.5 z-10 rounded-full p-1 transition-colors cursor-pointer ${
                          isSaved ? 'bg-[#EFF9EE] text-[#024414]' : 'bg-gray-100/90 text-gray-400 hover:text-[#024414]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                      <button type="button" onClick={() => openQuickView(item)} className="text-left">
                        <div className="flex h-24 items-center justify-center rounded-lg bg-white p-1.5 overflow-hidden">
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="max-h-full w-full object-contain"
                          />
                        </div>
                        <p className="mt-2 line-clamp-1 text-xs font-extrabold text-[#142314] dark:text-white">
                          {item.title}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1">
                          <Star className={`h-2.5 w-2.5 ${item.reviews > 0 ? 'fill-[#F5B400] text-[#F5B400]' : 'text-gray-300'}`} />
                          <span className="text-[10px] font-semibold text-gray-500 tabular-nums">
                            {item.reviews > 0 ? `${item.rating.toFixed(1)} (${item.reviews})` : 'Pure Unani'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                            {formatCurrency(item.price, settings.currency)}
                          </span>
                          {item.originalPrice && item.originalPrice > item.price && (
                            <span className="text-[10px] text-gray-400 line-through tabular-nums">
                              {formatCurrency(item.originalPrice, settings.currency)}
                            </span>
                          )}
                        </div>
                      </button>
                      {outOfStock ? (
                        <button
                          type="button"
                          disabled
                          className="mt-2.5 w-full rounded-md bg-gray-200 py-1.5 text-[11px] font-bold text-gray-500 cursor-not-allowed"
                        >
                          Out of Stock
                        </button>
                      ) : (
                        <div className="mt-2.5 flex gap-1.5">
                          <AddToBagMorphButton
                            label={t.addToCart}
                            productImage={item.image}
                            productTitle={item.title}
                            onAdd={() => addToCart(item, false)}
                            className="btn-sheen flex-1 rounded-md bg-[#023F12] py-1.5 text-[11px] font-bold text-white hover:bg-[#055819] transition-colors cursor-pointer"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => addToCart(item, true)}
                            className="btn-sheen rounded-md bg-[#FCE014] px-2.5 py-1.5 text-[11px] font-extrabold text-[#142314] hover:bg-[#efd310] transition-colors cursor-pointer"
                          >
                            {t.buyNow}
                          </motion.button>
                        </div>
                      )}
                    </motion.div>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </SectionReveal>
        </section>
      )}

      {/* 9c. Top Unani & Herbal Brands */}
      {isSectionEnabled('brands') && (
        <section className="bg-white dark:bg-[#06140A] py-5 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={lang === 'ur' ? t.topBrands : getSectionTitle('brands', 'Trusted Unani & Herbal Brands')}
              lineClassName="h-[2px] w-12 sm:w-20 bg-[#276A31]"
              headingClassName="text-base sm:text-lg font-extrabold text-[#142314] dark:text-white text-center"
            />
            <StaggerGrid className="grid grid-cols-2 sm:grid-cols-5 gap-2.5" stagger={0.05}>
              {[
                'Karar Matab Classical',
                'Karar Raw Herbs',
                'Karar Gold Reserve',
                'Karar Express Care',
                'Tibb-e-Nabawi Selects',
              ].map((brandName) => (
                <StaggerItem key={brandName}>
                  <motion.button
                    type="button"
                    whileHover={{ y: -3, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                    onClick={() => navigate({ type: 'shop', query: brandName.split(' ')[1] || '' })}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] dark:bg-[#0D2112] px-3 py-3 text-xs font-extrabold text-[#023F12] dark:text-[#86EFAC] hover:border-[#0AA725] hover:shadow-md transition-all duration-200"
                  >
                    <Award className="h-4 w-4 text-[#0AA725] shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-[-6deg]" />
                    <span className="truncate">{brandName}</span>
                  </motion.button>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>
      )}

      {/* 9c-2. Interactive Remedies Dual-Row Marquee Showcase */}
      <RemediesMarqueeSlider
        products={products}
        currency={settings.currency}
        onSelectProduct={(prod) => openQuickView(prod)}
      />

      {/* 9d. Verified Customer Reviews */}
      {isSectionEnabled('reviews') && (
        <section className="bg-[#FAFAFA] dark:bg-[#081A0D] py-8 px-4 border-t border-gray-100 dark:border-emerald-900">
          <div className="mx-auto max-w-[1040px]">
            <AnimatedReviewsAccordion
              reviews={reviews}
              title={<>{lang === 'ur' ? t.customerReviews : getSectionTitle('reviews', 'Verified Customer Reviews')}</>}
              products={products}
              defaultUserName={session?.name || ''}
              sessionToken={session?.token}
              onViewProduct={(rev) => {
                const matched =
                  products.find((p) => p.id === rev.productId) ||
                  products.find(
                    (p) =>
                      rev.productTitle &&
                      p.title.toLowerCase() === rev.productTitle.toLowerCase()
                  );
                if (matched) {
                  openQuickView(matched);
                } else {
                  navigate({ type: 'nav', pageId: 'herbal-remedies' });
                }
              }}
              onReviewAdded={(rev) => {
                setReviews((prev) => [rev, ...prev]);
                fetchStorefront();
              }}
            />
          </div>
        </section>
      )}

      {/* 9e. Herbal Video Showcase (Admin Managed) */}
      {isSectionEnabled('videos') && (
        <section className="bg-white dark:bg-[#06140A] py-7 px-4 border-t border-gray-100 dark:border-emerald-900">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={getSectionTitle('videos', 'Karar Matab Video Showcase')}
              lineClassName="h-[2px] w-12 sm:w-20 bg-[#276A31]"
              headingClassName="text-[18px] sm:text-[21px] font-extrabold text-[#142314] dark:text-white text-center"
            />
            <VideoShowcaseSection
              videos={videos}
              getProductImage={(pid) => products.find((p) => p.id === pid)?.image}
              getProductPriceLabel={(pid) => {
                const matched = products.find((p) => p.id === pid);
                return matched ? formatCurrency(matched.price, settings.currency) : undefined;
              }}
              onViewProduct={(pid) => {
                const matched = products.find((p) => p.id === pid);
                if (matched) {
                  openQuickView(matched);
                }
              }}
              onAddToCartProduct={(pid) => {
                const matched = products.find((p) => p.id === pid);
                if (matched) {
                  if (matched.stock <= 0) {
                    showToast(`"${matched.title}" is currently out of stock`);
                  } else {
                    addToCart(matched, false);
                  }
                }
              }}
            />
          </div>
        </section>
      )}

      {/* 10. Upcoming Herbal Formulations (Coming Soon) */}
      {isSectionEnabled('upcoming') && (
        <section className="bg-[#FCE6A6] dark:bg-[#192813] py-5 px-4">
          <div className="mx-auto max-w-[1040px]">
            <SectionHeadingAnimated
              title={lang === 'ur' ? t.upcomingTitle : getSectionTitle('upcoming', 'Upcoming Herbal Formulations')}
              subtitle={<span className="text-[13px] font-bold text-[#142314] dark:text-emerald-100 mt-0.5 block">(Coming Soon)</span>}
              lineClassName="h-[2px] w-12 sm:w-20 bg-[#276A31]"
              headingClassName="text-[18px] sm:text-[21px] font-extrabold text-[#142314] dark:text-white text-center"
            />

            <StaggerGrid className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {UPCOMING_FORMULATIONS.map((item) => {
                const isNotified = notifiedIds.includes(item.id);
                return (
                  <StaggerItem key={item.id}>
                    <motion.div
                      className="flex items-center gap-3.5 rounded-xl bg-[#ECCB79] dark:bg-[#0D2112] p-3"
                    >
                      <div className="flex h-[84px] w-[90px] sm:h-[96px] sm:w-[112px] shrink-0 items-center justify-center rounded-lg bg-white p-1.5 overflow-hidden">
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="max-h-full w-full object-contain"
                        />
                      </div>
                      <div className="flex flex-1 flex-col items-start">
                        <h3 className="text-[14px] font-extrabold leading-snug text-[#142314] dark:text-white">
                          {item.title}
                        </h3>
                        <div className="mt-3 flex w-full gap-1.5">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => {
                              setNotifiedIds((prev) => {
                                const next = prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id];
                                try {
                                  window.localStorage.setItem('km_notified_ids_v1', JSON.stringify(next));
                                } catch {
                                  // ignore storage errors
                                }
                                showToast(
                                  prev.includes(item.id)
                                    ? `Removed alert for "${item.title}"`
                                    : `We'll notify you when "${item.title}" launches!`
                                );
                                return next;
                              });
                            }}
                            className={`btn-sheen flex-1 rounded py-1.5 text-[11px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                              isNotified
                                ? 'bg-[#0AA725] text-white'
                                : 'bg-[#013F11] text-white hover:bg-[#055819]'
                            }`}
                          >
                            {isNotified ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Notified
                              </>
                            ) : (
                              'Notify Me'
                            )}
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => navigate({ type: 'shop', query: '' })}
                            className="rounded border border-[#013F11]/30 bg-white/80 px-2.5 py-1.5 text-[11px] font-bold text-[#013F11] hover:bg-white cursor-pointer"
                          >
                            Shop
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>
          </div>
        </section>
      )}

      {/* 10b. Instagram & Botanical Community Moments */}
      {isSectionEnabled('social') && (
        <section className="bg-white dark:bg-[#06140A] py-6 px-4">
          <SectionReveal className="mx-auto max-w-[1040px]">
            <div className="flex items-center justify-center gap-2 mb-4">
              <Instagram className="h-5 w-5 text-[#023F12] dark:text-[#86EFAC]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#142314] dark:text-white">
                {lang === 'ur' ? t.socialTitle : getSectionTitle('social', 'Karar Matab Community & Botanical Moments')}
              </h2>
            </div>
            <StaggerGrid className="grid grid-cols-3 sm:grid-cols-6 gap-2.5" stagger={0.045}>
              {products.slice(0, 6).map((p) => (
                <StaggerItem key={`soc-${p.id}`}>
                  <motion.button
                    type="button"
                    whileHover={{ y: -4, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                    onClick={() => openQuickView(p)}
                    className="group relative aspect-square w-full overflow-hidden rounded-xl border border-gray-200 dark:border-emerald-900 bg-[#F9FCF8] p-2 hover:border-[#0AA725] hover:shadow-md transition-all"
                  >
                    <img
                      src={p.image}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-110"
                    />
                    <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 bg-[#023F12]/92 px-1 py-1.5 text-[10px] font-bold text-white transition-transform duration-300 text-center">
                      <span className="block truncate">{formatCurrency(p.price, settings.currency)}</span>
                      <span className="text-[#FACC15]">Shop Remedy →</span>
                    </div>
                  </motion.button>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </SectionReveal>
        </section>
      )}

        </motion.div>
      )}
      </AnimatePresence>

      {/* 10c. Website QR Share Widget */}
      <section
        ref={qrSectionRef}
        className="border-t border-emerald-900/10 dark:border-emerald-900/50 bg-[#F8FAF7] dark:bg-[#081A0D] py-10 px-4"
      >
        <div className="mx-auto max-w-[1040px] flex flex-col items-center text-center">
          <h2 className="text-base sm:text-lg font-extrabold text-[#142314] dark:text-white mb-1">
            {lang === 'ur' ? 'فون پر ویب سائٹ کھولیں' : 'Open Karar Matab on Any Phone'}
          </h2>
          <p className="text-xs text-gray-600 dark:text-emerald-200/75 mb-5 max-w-md">
            {lang === 'ur'
              ? 'کیو آر کوڈ اسکین کریں یا لنک شیئر کریں تاکہ کوئی بھی براہِ راست ہماری ویب سائٹ کھول سکے'
              : 'Share or scan this QR code so anyone can open our official website instantly'}
          </p>
          <WebsiteQrShare forceOpenKey={qrForceOpenKey} />
        </div>
      </section>

      {/* 11. Footer (Floating Rounded Card + Animated Skywriting, Karar Matab Colors) */}
      <footer className="relative mt-auto bg-[#F8FAF7] dark:bg-[#06140A] px-3 sm:px-6 pb-6 pt-3">
        <div className="relative mx-auto max-w-[1140px] overflow-hidden rounded-[26px] sm:rounded-[30px] bg-gradient-to-br from-[#034C17] via-[#023F13] to-[#01280B] text-white shadow-[0_24px_60px_rgba(2,63,19,0.26)] border border-[#0AA725]/25 px-5 sm:px-9 pt-5 pb-6">
          <FloatingBotanicalBackdrop variant="footer" />


          <SectionReveal className="relative z-10 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {/* Left Newsletter Drop Block (Matches Video's Left Card Section) */}
            <div className="lg:col-span-5">
              <h3 className="text-lg sm:text-[21px] font-extrabold tracking-tight text-white">
                The Weekly Hikmat Drop
              </h3>
              <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-white/80 max-w-sm">
                Fresh Unani formulations, seasonal herbal blends, and wellness offers straight to your inbox.
              </p>

              <form
                onSubmit={handleNewsletter}
                className="mt-4 flex items-center rounded-full bg-white/12 border border-white/25 p-1.5 backdrop-blur-xs focus-within:border-[#FCE014]/80 transition-colors max-w-md"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={newsletterSaved ? 'Subscribed to Karar Matab!' : 'you@example.com'}
                  aria-label="Newsletter email"
                  className="min-w-0 flex-1 bg-transparent px-4 py-1.5 text-xs sm:text-sm text-white placeholder-white/60 focus:outline-none"
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.95 }}
                  aria-label="Subscribe"
                  className="shrink-0 rounded-full bg-white px-5 py-2 text-xs font-extrabold text-[#023F13] shadow-sm hover:bg-[#FADB65] hover:text-[#142314] transition-colors cursor-pointer"
                >
                  {newsletterSaved ? 'Subscribed ✓' : 'Subscribe'}
                </motion.button>
              </form>

              <p className="mt-2 text-[11px] text-white/65">
                Pure botanical updates only. Leave with one click.
              </p>

              {/* Payment Method Cards */}
              <div className="mt-4 flex items-center gap-2">
                <div className="flex h-8 w-[60px] cursor-pointer items-center justify-center rounded-md bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:ring-2 hover:ring-[#FCE014]/85">
                  <span className="text-[13px] font-black italic tracking-tight text-[#1A1F71]">
                    VISA
                  </span>
                </div>
                <div className="flex h-8 w-[60px] cursor-pointer items-center justify-center rounded-md bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:ring-2 hover:ring-[#FCE014]/85">
                  <div className="flex items-center">
                    <span className="h-4.5 w-4.5 rounded-full bg-[#EB001B]" />
                    <span className="-ml-1.5 h-4.5 w-4.5 rounded-full bg-[#F79E1B]/90" />
                  </div>
                </div>
                <div className="flex h-8 w-[60px] cursor-pointer flex-col items-center justify-center rounded-md bg-white shadow-xs leading-none transition-all duration-200 hover:-translate-y-0.5 hover:ring-2 hover:ring-[#FCE014]/85">
                  <span className="text-[8px] font-black tracking-tight text-[#142314]">
                    DISCOVER
                  </span>
                  <span className="mt-0.5 text-[7px] font-bold tracking-tight text-[#142314]">
                    DISCOVER
                  </span>
                </div>
              </div>
            </div>

            {/* Right 3 Clean Columns */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-8 lg:pl-6">
              {/* Quick Links */}
              <div>
                <h4 className="text-[13px] font-extrabold text-white mb-3">Quick Links</h4>
                <ul className="space-y-2 text-[12.5px] text-white/85">
                  <li>
                    <a
                      href="#/"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'home' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Home
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/info/about"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'info', pageId: 'about' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      About Us
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/herbal-remedies"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'nav', pageId: 'herbal-remedies' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Our Products
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/info/contact"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'info', pageId: 'contact' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Contact Us
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/account"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'account' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Customer Account
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/admin"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'admin' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Admin Portal
                    </a>
                  </li>
                </ul>
              </div>

              {/* Health Categories */}
              <div>
                <h4 className="text-[13px] font-extrabold text-white mb-3">Health Categories</h4>
                <ul className="space-y-2 text-[12.5px] text-white/85">
                  <li>
                    <a
                      href="#/category/cat-immunity"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'category', categoryId: 'cat-immunity' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Immunity
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/category/cat-joint"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'category', categoryId: 'cat-joint' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Joint Care
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/category/cat-mens"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'category', categoryId: 'cat-mens' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Men&apos;s Health
                    </a>
                  </li>
                  <li>
                    <a
                      href="#/info/women"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'info', pageId: 'women' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Women Care
                    </a>
                  </li>
                </ul>
              </div>

              {/* Customer Support */}
              <div>
                <h4 className="text-[13px] font-extrabold text-white mb-3">Customer Support</h4>
                <ul className="space-y-2 text-[12.5px] text-white/85">
                  <li>
                    <a
                      href="#/info/faqs"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'info', pageId: 'faqs' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      FAQs
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openTrackModal()}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014] cursor-pointer"
                    >
                      Track Order
                    </button>
                  </li>
                  <li>
                    <a
                      href="#/info/returns"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ type: 'info', pageId: 'returns' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014]"
                    >
                      Return Policy
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setQrForceOpenKey((k) => k + 1);
                        qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="inline-block transition-all duration-200 hover:translate-x-1 hover:text-[#FCE014] cursor-pointer"
                    >
                      Share Website QR
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </SectionReveal>

          {/* Bottom Divider & Legal Bar */}
          <div className="relative z-10 mt-7 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-[11.5px] text-white/75">
            <div className="flex flex-wrap items-center gap-2.5">
              <motion.img
                whileHover={{ rotate: -6, scale: 1.08 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                src="/assets/extracted/footer_leaf.png"
                alt="Karar Matab Leaf Emblem"
                referrerPolicy="no-referrer"
                className="h-6 w-6 object-contain"
              />
              <span className="font-extrabold text-white">Karar Matab</span>
              <span className="text-white/50">·</span>
              <span>© 2026 Karar Matab · Matab open Monday to Saturday, 9:00 to 20:00</span>
            </div>

            <div className="flex items-center gap-4 font-medium">
              <a
                href="#/info/about"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ type: 'info', pageId: 'about' });
                }}
                className="hover:text-[#FCE014] transition-colors"
              >
                About
              </a>
              <a
                href="#/info/faqs"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ type: 'info', pageId: 'faqs' });
                }}
                className="hover:text-[#FCE014] transition-colors"
              >
                FAQs
              </a>
              <button
                type="button"
                onClick={() => {
                  setQrForceOpenKey((k) => k + 1);
                  qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="hover:text-[#FCE014] transition-colors cursor-pointer"
              >
                Website QR
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Top-Right Account Connected Banner (Matching Google Auth Flow) */}
      <AnimatePresence>
        {authConnectedBanner && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
            className="fixed top-4 right-4 z-[90] flex max-w-[calc(100vw-2rem)] sm:max-w-sm items-center gap-3 rounded-2xl border border-emerald-700/70 bg-[#071D0E] px-4 py-3 text-white shadow-[0_18px_40px_rgba(0,0,0,0.38)]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full overflow-hidden ring-2 ring-[#FACC15]/85 bg-[#024414] text-xs font-extrabold text-[#FACC15]">
              {authConnectedBanner.avatarUrl ? (
                <img
                  src={authConnectedBanner.avatarUrl}
                  alt={authConnectedBanner.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                authConnectedBanner.name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#FACC15]">
                {authConnectedBanner.title}
              </p>
              <p className="text-xs font-semibold text-white/90 truncate">
                {authConnectedBanner.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAuthConnectedBanner(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-[#023F12] px-4 py-2.5 text-xs font-bold text-white shadow-xl border border-[#FCE014]/60"
          >
            <Check className="h-4 w-4 text-[#FCE014]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Drawers & Modals */}
      <CartDrawer
        isOpen={cartOpen}
        initialView={cartInitialView}
        onClose={() => {
          setCartOpen(false);
          setCartInitialView('bag');
        }}
        items={cart}
        savedItems={savedProducts}
        orders={orders}
        appliedPromo={appliedPromo}
        settings={settings}
        coupons={coupons}
        sessionToken={session?.token}
        session={session}
        savedAddresses={savedAddresses}
        onApplyPromo={setAppliedPromo}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        onClear={() => setCart([])}
        onOrderCreated={(order) => setOrders((prev) => [order, ...prev])}
        onToggleSave={toggleSaveProduct}
        onSaveCartItem={saveCartItem}
        onMoveSavedToBag={(prod) => {
          addToCart(
            {
              id: `${prod.id}-Regular Family Bundle-Natural Botanical`,
              title: prod.title,
              price: prod.price,
              image: prod.image,
              packSize: 'Regular Family Bundle',
              variant: 'Natural Botanical',
            },
            true
          );
          setSavedProducts((prev) => prev.filter((p) => p.id !== prod.id));
        }}
        onOpenTrackOrder={(id) => openTrackModal(id)}
        onProceedToCheckout={() => {
          setCartOpen(false);
          navigate({ type: 'checkout' });
        }}
        onBrowseShop={() => navigate({ type: 'shop', query: '' })}
        onReorder={(ord) => {
          const ordItems = Array.isArray(ord.items) ? ord.items : [];
          ordItems.forEach((it) => {
            addToCart(
              {
                id: it.id,
                title: it.title,
                price: it.price,
                image: it.image,
                packSize: it.packSize,
                variant: it.variant,
              },
              false,
              Math.max(1, Number(it.quantity) || 1)
            );
          });
          showToast(`Added ${ordItems.length} item${ordItems.length === 1 ? '' : 's'} from ${ord.trackingId} back to bag`);
        }}
      />
      <TrackPackageModal
        isOpen={trackOpen}
        onClose={() => setTrackOpen(false)}
        orders={orders}
        initialTrackingId={trackTargetId}
        isAdmin={session?.role === 'admin'}
        authToken={session?.token}
        adminToken={session?.role === 'admin' ? session.token : undefined}
        onOrderStatusUpdated={(trackingId, statusStep) =>
          setOrders((prev) =>
            prev.map((o) =>
              o.trackingId.toUpperCase() === trackingId.toUpperCase()
                ? { ...o, statusStep }
                : o
            )
          )
        }
      />
      <SignInLogoSplash
        open={signInSplashOpen}
        variant="fullscreen"
        onDismiss={dismissSignInSplash}
      />
      <SignInRewardModal
        isOpen={rewardModalOpen && Boolean(session?.token) && session?.role !== 'admin'}
        userName={session?.name || 'Guest'}
        userEmail={session?.email || ''}
        onClose={() => setRewardModalOpen(false)}
        onClaimed={(pts) => showToast(`+${pts} loyalty points claimed!`)}
      />
      <AnimatePresence>
        {recoveryOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 backdrop-blur-[4px] p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              onSubmit={async (e) => {
                e.preventDefault();
                setRecoveryError(null);
                if (recoveryPassword.trim().length < 8) {
                  setRecoveryError('New password must be at least 8 characters.');
                  return;
                }
                setRecoverySaving(true);
                try {
                  await supabaseUpdatePassword(recoveryPassword.trim());
                  const supaSession = await supabaseGetSession();
                  if (supaSession?.access_token) {
                    await fetch('/api/auth/customer-sync-password', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${supaSession.access_token}`,
                      },
                      body: JSON.stringify({ newPassword: recoveryPassword.trim() }),
                    }).catch(() => {});
                  }
                  setRecoveryOpen(false);
                  setRecoveryPassword('');
                  showToast('Password updated! You are signed in.');
                  if (session && session.role !== 'admin') {
                    setRewardModalOpen(true);
                  }
                } catch (err) {
                  setRecoveryError(
                    err instanceof Error ? err.message : 'Unable to update password right now.'
                  );
                } finally {
                  setRecoverySaving(false);
                }
              }}
              className="w-full max-w-[360px] rounded-2xl border border-[#CBE7C8] bg-white dark:bg-[#0D1E12] p-6 shadow-2xl space-y-3"
            >
              <h3 className="text-lg font-extrabold text-[#111827] dark:text-white">
                Set New Password
              </h3>
              <p className="text-xs text-gray-500 dark:text-emerald-200/70">
                Enter a new password (minimum 8 characters) to complete your account recovery.
              </p>
              <input
                type="password"
                required
                minLength={8}
                value={recoveryPassword}
                onChange={(e) => setRecoveryPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
              />
              {recoveryError && (
                <p className="text-xs font-semibold text-red-600">{recoveryError}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRecoveryOpen(false)}
                  className="flex-1 rounded-xl border border-gray-300 dark:border-emerald-800 py-2 text-xs font-bold text-gray-700 dark:text-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recoverySaving}
                  className="flex-1 rounded-xl bg-[#023F12] hover:bg-[#055a1c] py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  {recoverySaving ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      <BasketBuilderModal
        basket={activeBasket}
        products={products}
        onClose={() => setActiveBasket(null)}
        onAddBasket={(title, price, image, bundleItemIds) =>
          addToCart({ id: `custom-${Date.now()}`, title, price, image, bundleItemIds }, true)
        }
      />
      <ProductQuickViewModal
        product={quickViewProduct}
        allProducts={products}
        recentlyViewedProducts={recentlyViewedProducts}
        reviews={reviews}
        settings={settings}
        savedIds={savedProducts.map((p) => p.id)}
        cartCount={cartCount}
        onOpenCart={() => {
          setCartInitialView('bag');
          setCartOpen(true);
        }}
        onClose={() => setQuickViewProduct(null)}
        onSelectProduct={(prod) => openQuickView(prod)}
        onToggleSave={(prod) => toggleSaveProduct(prod)}
        onAddToCart={addToCart}
        onBuyNow={() => {
          setCartInitialView('checkout');
          setCartOpen(true);
        }}
        onReviewAdded={(rev) => {
          setReviews((prev) => [rev, ...prev]);
          fetchStorefront();
        }}
      />
      <CategoryAppMorphModal
        openedCategoryId={openedCategoryId}
        categories={HEALTH_CATEGORIES}
        isHomeRoute={route.type === 'home'}
        onClose={() => setOpenedCategoryId(null)}
        onOpenFullPage={(categoryId) => navigate({ type: 'category', categoryId })}
      />
      <GlobalFlyToBagOverlay targetRef={headerCartBtnRef} />
      <OfflineIndicator />
      <KararMatabLiveChat
        onOpenTrackPackage={() => openTrackModal()}
        trackLabel={t.trackPackage}
      />
      <SignOutFlyawayModal
        open={signOutModalOpen}
        userName={signOutUserName}
        onClose={() => setSignOutModalOpen(false)}
        onSignInAgain={() => {
          setSignOutModalOpen(false);
          openSignInWithSplash();
        }}
      />
      <AdminWelcomeModal
        open={adminWelcomeOpen}
        adminName={adminWelcomeName}
        title={adminWelcomeName === 'Guest' ? 'Karar Matab Live Herbal Masterclass' : 'Karar Matab Admin Command & Live Masterclass'}
        subtitle={adminWelcomeName === 'Guest' ? 'Explore 100% pure Unani remedies & wellness formulations' : `Welcome back, ${adminWelcomeName}. Your secure session is active.`}
        actionLabel="Join now"
        onClose={() => setAdminWelcomeOpen(false)}
        onJoin={() => {
          setAdminWelcomeOpen(false);
          if (adminWelcomeName === 'Guest') {
            openSmartSearch();
          } else {
            navigate({ type: 'admin' });
          }
        }}
      />
      <VoiceGreetingHologram
        open={voiceGreetingOpen}
        message={voiceGreetingMessage}
        onClose={() => {
          if (greetingTimerRef.current) {
            window.clearTimeout(greetingTimerRef.current);
          }
          setVoiceGreetingOpen(false);
          if (searchOpen) {
            window.setTimeout(() => searchInputRef.current?.focus(), 60);
          }
        }}
      />
      <HologramSearchOverlay
        query={hologramSearchQuery}
        onCancel={() => {
          if (hologramTimerRef.current) {
            window.clearTimeout(hologramTimerRef.current);
          }
          const q = hologramSearchQuery;
          setHologramSearchQuery(null);
          if (q) {
            handleGlobalSearch(q);
          }
        }}
      />
    </div>
    </MotionConfig>
  );
}
