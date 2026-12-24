import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  HeartPulse,
  LayoutGrid,
  LogOut,
  Mail,
  MapPin,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import {
  UserSession,
  SavedAddress,
  StoreProduct,
  StoreSettings,
} from '../types/store';
import { OrderRecord } from './CartDrawer';
import { formatCurrency } from '../i18n/translations';
import { PullChainLamp } from './PullChainLamp';
import { SignInLogoSplash } from './SignInLogoSplash';
import { ClaimRewardButton, readUserRewardPoints } from './ClaimRewardButton';
import { LoginPage } from './LoginPage';
import { supabase, supabaseResetPassword, supabaseSignIn, supabaseSignUp } from '../lib/supabase';
import {
  ALL_WELLNESS_INTERESTS,
  DEFAULT_WELLNESS_INTERESTS,
  resizeImageFileToDataUrl,
  writeStoredMemberProfile,
} from '../lib/memberProfile';

type DashboardTab = 'overview' | 'orders' | 'addresses' | 'wishlist' | 'recent' | 'profile';

interface CustomerDashboardProps {
  session: UserSession | null;
  products: StoreProduct[];
  recentlyViewedIds: string[];
  savedProducts: StoreProduct[];
  settings: StoreSettings;
  cartCount?: number;
  onLoginSuccess: (user: UserSession) => void;
  onUpdateProfile?: (user: UserSession) => void;
  onLogout: () => void;
  onBackHome: () => void;
  onQuickView: (prod: StoreProduct) => void;
  onAddToCart: (prod: StoreProduct, openCart?: boolean) => void;
  onOpenCart?: () => void;
  onOpenTrackModal: (trackingId?: string) => void;
  onNavigateShop?: () => void;
  onNavigateConsult?: () => void;
  onNavigateBaskets?: () => void;
  onAddressesUpdated: (addrs: SavedAddress[]) => void;
}

const ORDER_STATUS_LABELS: Record<number, string> = {
  0: 'Order Confirmed',
  1: 'Herbal Lab Packed',
  2: 'In Transit',
  3: 'Delivered',
};

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  session,
  products,
  recentlyViewedIds,
  savedProducts,
  settings,
  cartCount = 0,
  onLoginSuccess,
  onUpdateProfile,
  onLogout,
  onBackHome,
  onQuickView,
  onAddToCart,
  onOpenCart,
  onOpenTrackModal,
  onNavigateShop,
  onNavigateConsult,
  onNavigateBaskets,
  onAddressesUpdated,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [lightsOn, setLightsOn] = useState(true);
  const [rewardPoints, setRewardPoints] = useState<number>(0);

  const [tab, setTab] = useState<DashboardTab>('overview');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    addressLine1: '',
    city: '',
    province: 'Punjab',
    postalCode: '',
    isDefault: true,
  });

  // Editable profile fields
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editInterests, setEditInterests] = useState<string[]>(DEFAULT_WELLNESS_INTERESTS);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileStatusMsg, setProfileStatusMsg] = useState<string | null>(null);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRewardPoints(readUserRewardPoints(session?.email));
  }, [session?.email]);

  useEffect(() => {
    if (!session) return;
    setEditName(session.name || '');
    setEditPhone(session.phone || '');
    setEditCity(session.city || '');
    setEditAvatarUrl(session.avatarUrl || '');
    setEditInterests(
      session.wellnessInterests && session.wellnessInterests.length > 0
        ? session.wellnessInterests
        : DEFAULT_WELLNESS_INTERESTS
    );
  }, [session]);

  const loadDashboard = useCallback(async () => {
    if (!session?.token) return;
    try {
      const resp = await fetch('/api/customer/dashboard', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setOrders(data.orders || []);
        setAddresses(data.addresses || []);
        onAddressesUpdated(data.addresses || []);
      }
    } catch {
      // ignore network error
    }
  }, [session?.token, onAddressesUpdated]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const formatAuthError = (rawMsg: string): string => {
    const lower = rawMsg.toLowerCase();
    if (lower.includes('email not confirmed')) {
      return `Please confirm the verification email sent to ${email.trim()} before signing in.`;
    }
    if (lower.includes('invalid login credentials')) {
      return 'Invalid email or password. New user? Switch to Register above, or click Forgot password below.';
    }
    return rawMsg;
  };

  const handleForgotPassword = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Enter your email address above first to reset your password.');
      return;
    }
    setAuthLoading(true);
    try {
      const resp = await fetch('/api/auth/customer-forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await resp.json().catch(() => ({}));
      await supabaseResetPassword(cleanEmail).catch(() => {});
      if (resp.ok) {
        setAuthNotice(
          data.message || `Password reset instructions sent to ${cleanEmail}. Check your inbox.`
        );
      } else {
        setAuthNotice(`Password reset link requested for ${cleanEmail}. Please check your inbox.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (authMode === 'register' && password.trim().length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (authMode === 'login' && !password.trim()) {
      setAuthError('Please enter your password.');
      return;
    }
    setAuthLoading(true);

    const tryDirectSupabase = async (): Promise<UserSession | null> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();
      if (authMode === 'login') {
        const res = await supabaseSignIn(cleanEmail, cleanPass);
        if (res.user && res.session?.access_token) {
          const meta = res.user.user_metadata || {};
          return {
            id: 1,
            name: String(meta.name || cleanEmail.split('@')[0]),
            email: cleanEmail,
            phone: String(meta.phone || ''),
            city: String(meta.city || ''),
            avatarUrl: String(meta.avatar_url || meta.picture || ''),
            role: 'customer',
            provider: 'email',
            token: res.session.access_token,
          };
        }
        return null;
      }
      const res = await supabaseSignUp(name.trim(), cleanEmail, cleanPass, phone.trim());
      if (res.user && Array.isArray(res.user.identities) && res.user.identities.length === 0) {
        throw new Error('An account with this email already exists. Please switch to Sign In.');
      }
      if (res.user && res.session?.access_token) {
        return {
          id: 1,
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          role: 'customer',
          provider: 'email',
          token: res.session.access_token,
        };
      }
      if (res.user) {
        throw new Error(
          `Account created! Please check ${cleanEmail} and confirm your email before signing in.`
        );
      }
      return null;
    };

    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          authMode === 'login' ? { email, password } : { name, email, phone, password }
        ),
      });
      const rawText = await resp.text();
      let data: Record<string, any> | null = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (resp.ok && data?.token) {
        onLoginSuccess({ ...(data as UserSession), provider: 'email' });
        return;
      }

      if (data?.error && resp.status < 500 && resp.status !== 404) {
        setAuthError(formatAuthError(String(data.error)));
        return;
      }

      try {
        const fallbackSession = await tryDirectSupabase();
        if (fallbackSession?.token) {
          onLoginSuccess(fallbackSession);
          return;
        }
      } catch (supaErr) {
        const msg = supaErr instanceof Error ? supaErr.message : '';
        setAuthError(msg ? formatAuthError(msg) : 'Authentication failed.');
        return;
      }

      setAuthError(data?.error || 'Authentication failed.');
    } catch {
      try {
        const fallbackSession = await tryDirectSupabase();
        if (fallbackSession?.token) {
          onLoginSuccess(fallbackSession);
          return;
        }
      } catch (supaErr) {
        const msg = supaErr instanceof Error ? supaErr.message : '';
        if (msg) {
          setAuthError(formatAuthError(msg));
          return;
        }
      }
      setAuthError('Could not connect to authentication server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const [addressFeedback, setAddressFeedback] = useState<string | null>(null);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token) return;
    setAddressFeedback(null);
    const resp = await fetch('/api/customer/addresses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(newAddr),
    });
    if (resp.ok) {
      setNewAddr({
        label: 'Home',
        fullName: '',
        phone: '',
        addressLine1: '',
        city: '',
        province: 'Punjab',
        postalCode: '',
        isDefault: false,
      });
      loadDashboard();
    } else {
      const errData = await resp.json().catch(() => ({}));
      setAddressFeedback(errData.error || 'Could not save address.');
    }
  };

  const handleSetDefaultAddress = async (id: number) => {
    if (!session?.token) return;
    setAddressFeedback(null);
    const resp = await fetch(`/api/customer/addresses/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ isDefault: true }),
    });
    if (resp.ok) {
      loadDashboard();
    } else {
      const errData = await resp.json().catch(() => ({}));
      setAddressFeedback(errData.error || 'Could not update default address.');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    if (!session?.token) return;
    setAddressFeedback(null);
    const resp = await fetch(`/api/customer/addresses/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (resp.ok) {
      loadDashboard();
    } else {
      setAddressFeedback('Could not delete address.');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setProfileErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileErrorMsg('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const resized = await resizeImageFileToDataUrl(file, 256);
      setEditAvatarUrl(resized);
    } catch (err) {
      setProfileErrorMsg(err instanceof Error ? err.message : 'Unable to process photo.');
    }
  };

  const toggleInterest = (interest: string) => {
    setEditInterests((prev) =>
      prev.includes(interest)
        ? prev.length > 1
          ? prev.filter((item) => item !== interest)
          : prev
        : [...prev, interest]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setProfileStatusMsg(null);
    setProfileErrorMsg(null);
    const cleanName = editName.trim() || session.name;
    const cleanPhone = editPhone.trim();
    const cleanCity = editCity.trim();
    setProfileSaving(true);
    try {
      const saved = writeStoredMemberProfile(session.email, {
        name: cleanName,
        phone: cleanPhone,
        city: cleanCity,
        avatarUrl: editAvatarUrl,
        wellnessInterests: editInterests,
        memberSince: session.memberSince,
        provider: session.provider,
      });

      if (session.token) {
        const profileResp = await fetch('/api/customer/profile', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ name: cleanName, phone: cleanPhone }),
        });
        if (!profileResp.ok) {
          const errData = await profileResp.json().catch(() => ({}));
          setProfileErrorMsg(errData.error || 'Could not sync profile to database.');
        }
      }

      supabase.auth
        .updateUser({
          data: {
            name: cleanName,
            phone: cleanPhone,
            city: cleanCity,
          },
        })
        .catch(() => {});

      const updatedSession: UserSession = {
        ...session,
        name: saved.name || cleanName,
        phone: saved.phone ?? cleanPhone,
        city: saved.city ?? cleanCity,
        avatarUrl: saved.avatarUrl ?? editAvatarUrl,
        wellnessInterests: saved.wellnessInterests ?? editInterests,
        memberSince: saved.memberSince || session.memberSince,
      };
      onUpdateProfile?.(updatedSession);
      setProfileStatusMsg('Profile changes saved successfully.');
    } catch {
      setProfileErrorMsg('Could not save profile changes. Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const recentlyViewed = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is StoreProduct => Boolean(p));

  const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0] || null;
  const activeInterests =
    session?.wellnessInterests && session.wellnessInterests.length > 0
      ? session.wellnessInterests
      : DEFAULT_WELLNESS_INTERESTS;
  const memberSince = session?.memberSince || new Date().toLocaleDateString('en-GB');

  if (!session) {
    return <LoginPage onLoginSuccess={onLoginSuccess} onBackHome={onBackHome} />;
  }

  return (
    <div className="bg-[#F6F8F6] dark:bg-[#08120A] min-h-[75vh] pb-14">
      {/* Breadcrumb Top Bar */}
      <div className="border-b border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0B170D] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1140px] items-center justify-between text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 font-bold text-[#023F12] dark:text-[#86EFAC] hover:text-[#0AA725] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Storefront
          </button>
          <span className="font-semibold text-gray-500 dark:text-gray-400">
            Home / <strong className="text-[#023F12] dark:text-[#FACC15]">Member Profile</strong>
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-[1140px] px-4 pt-6 sm:pt-8">
        {true && (
          <div className="space-y-5">
            {/* 1. Dark Botanical Member Profile Banner Card */}
            <div className="relative overflow-hidden rounded-2xl border border-emerald-900/70 bg-gradient-to-br from-[#071D0E] via-[#0B2A15] to-[#041208] p-5 sm:p-7 text-white shadow-sm">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                {/* Left: Photo + Identity + Contact Meta + Preferences */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setTab('profile')}
                    title="Change profile photo"
                    className="group relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-full ring-2 ring-[#FACC15]/90 overflow-hidden bg-[#024414] cursor-pointer"
                  >
                    {session.avatarUrl ? (
                      <img
                        src={session.avatarUrl}
                        alt={session.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-2xl sm:text-3xl font-extrabold text-[#FACC15]">
                        {session.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                      <Camera className="h-5 w-5 text-white" />
                    </span>
                  </button>

                  <div className="min-w-0">
                    {/* Verification & Member Since Metadata */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1 uppercase tracking-wider text-[#FACC15] font-extrabold">
                        <Award className="h-3.5 w-3.5 shrink-0" />
                        Karar Member
                      </span>
                      <span aria-hidden="true" className="text-white/30">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#86EFAC]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        {session.provider === 'google' ? 'Google Verified' : 'Verified Account'}
                      </span>
                      <span aria-hidden="true" className="text-white/30">
                        ·
                      </span>
                      <span className="text-white/65 tabular-nums">
                        Member since {memberSince}
                      </span>
                    </div>

                    {/* Member Full Name */}
                    <h1 className="mt-1.5 text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                      {session.name}
                    </h1>

                    {/* Contact Metadata Row */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Mail className="h-3.5 w-3.5 text-[#86EFAC] shrink-0" />
                        <span className="truncate">{session.email}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab('profile')}
                        className="inline-flex items-center gap-1.5 text-white/80 hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#86EFAC] shrink-0" />
                        <span>{session.phone || 'Add phone'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('profile')}
                        className="inline-flex items-center gap-1.5 text-white/80 hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#86EFAC] shrink-0" />
                        <span>{session.city || 'Add city'}</span>
                      </button>
                    </div>

                    {/* Wellness Interests Row (Clean Unboxed Typography) */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-emerald-200/85">
                      <HeartPulse className="h-3.5 w-3.5 text-[#FACC15] shrink-0" />
                      {activeInterests.map((interest, idx) => (
                        <React.Fragment key={interest}>
                          <span>{interest}</span>
                          {idx < activeInterests.length - 1 && (
                            <span aria-hidden="true" className="text-white/30">
                              ·
                            </span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTab('profile')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/18 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Photo &amp; Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => (onOpenCart ? onOpenCart() : setTab('orders'))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] px-4 py-2.5 text-xs font-extrabold text-[#05180A] hover:bg-[#FDE047] transition-colors cursor-pointer tabular-nums whitespace-nowrap"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    My Bag ({cartCount})
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5 text-xs font-bold text-white/90 hover:border-red-400/70 hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            </div>

            {/* 2. 4-Column Stat Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => setTab('orders')}
                className="group flex flex-col items-start rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4 sm:p-5 text-left hover:border-[#0AA725] transition-colors cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Herbal Orders
                  </span>
                  <PackageCheck className="h-4 w-4 text-[#0AA725]" />
                </div>
                <span className="mt-2 text-2xl sm:text-[28px] font-extrabold text-[#142314] dark:text-white tabular-nums">
                  {orders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('wishlist')}
                className="group flex flex-col items-start rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4 sm:p-5 text-left hover:border-[#0AA725] transition-colors cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Saved Remedies
                  </span>
                  <Bookmark className="h-4 w-4 text-[#0AA725]" />
                </div>
                <span className="mt-2 text-2xl sm:text-[28px] font-extrabold text-[#142314] dark:text-white tabular-nums">
                  {savedProducts.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('addresses')}
                className="group flex flex-col items-start rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4 sm:p-5 text-left hover:border-[#0AA725] transition-colors cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Saved Addresses
                  </span>
                  <MapPin className="h-4 w-4 text-[#0AA725]" />
                </div>
                <span className="mt-2 text-2xl sm:text-[28px] font-extrabold text-[#142314] dark:text-white tabular-nums">
                  {addresses.length}
                </span>
              </button>

              <div className="flex flex-col items-start rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4 sm:p-5 text-left">
                <div className="flex w-full items-center justify-between">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Loyalty Points
                  </span>
                  <Award className="h-4 w-4 text-[#D97706] dark:text-[#FACC15]" />
                </div>
                <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="text-2xl sm:text-[28px] font-extrabold text-[#142314] dark:text-white tabular-nums">
                    {rewardPoints}
                  </span>
                  {rewardPoints === 0 && (
                    <ClaimRewardButton
                      userEmail={session.email}
                      pointsAmount={500}
                      size="md"
                      onClaimed={(pts) => setRewardPoints((prev) => (prev > 0 ? prev : pts))}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* 3. Navigation Tabs Strip */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-1.5">
              {[
                { id: 'overview' as const, label: 'Overview & Activity', icon: LayoutGrid },
                { id: 'orders' as const, label: `Herbal Orders (${orders.length})`, icon: PackageCheck },
                { id: 'addresses' as const, label: `Saved Addresses (${addresses.length})`, icon: MapPin },
                { id: 'wishlist' as const, label: `Saved Remedies (${savedProducts.length})`, icon: Bookmark },
                { id: 'recent' as const, label: `Recently Viewed (${recentlyViewed.length})`, icon: Clock },
                { id: 'profile' as const, label: 'Edit Profile & Photo', icon: Camera },
              ].map((tItem) => {
                const Icon = tItem.icon;
                const active = tab === tItem.id;
                return (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => setTab(tItem.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#024414] text-white'
                        : 'text-gray-600 dark:text-gray-300 hover:bg-[#F2FBF0] dark:hover:bg-[#142919]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tItem.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 4. Overview & Activity View (Matches Reference Video 2-Column Layout) */}
            {tab === 'overview' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
                {/* Left Main Column */}
                <div className="lg:col-span-8 space-y-5">
                  {/* Card 1: Recent Herbal Orders */}
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-5">
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-gray-100 dark:border-[#1E3522]">
                      <div className="flex items-center gap-2">
                        <PackageCheck className="h-4 w-4 text-[#0AA725]" />
                        <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                          Recent Herbal Orders
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#024414] dark:text-[#FACC15] hover:underline cursor-pointer"
                      >
                        View All Orders
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {orders.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          No orders placed yet under your account. Your remedies and tracking updates will appear here.
                        </p>
                        {onNavigateShop && (
                          <button
                            type="button"
                            onClick={onNavigateShop}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#EFF9EE] dark:bg-emerald-950/60 px-4 py-2 text-xs font-extrabold text-[#024414] dark:text-[#86EFAC] hover:bg-[#024414] hover:text-white transition-colors cursor-pointer"
                          >
                            Browse Unani Remedies
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100 dark:divide-[#1E3522]">
                        {orders.slice(0, 3).map((ord) => (
                          <div
                            key={ord.trackingId}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-3 last:pb-1"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2.5">
                                <span className="text-xs sm:text-sm font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                                  {ord.trackingId}
                                </span>
                                <span className="text-[11px] font-bold text-[#0AA725]">
                                  {ORDER_STATUS_LABELS[ord.statusStep || 1] || 'Confirmed'}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 truncate">
                                {ord.createdAt} · {ord.address}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs sm:text-sm font-extrabold text-[#142314] dark:text-white tabular-nums">
                                {formatCurrency(ord.total, settings.currency)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenTrackModal(ord.trackingId)}
                                className="rounded-lg bg-[#EFF9EE] dark:bg-emerald-950/70 px-3 py-1.5 text-xs font-bold text-[#024414] dark:text-[#86EFAC] hover:bg-[#024414] hover:text-white transition-colors cursor-pointer"
                              >
                                Track
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card 2: Delivery Address & Member Perks */}
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-5">
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-gray-100 dark:border-[#1E3522]">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[#0AA725]" />
                        <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                          Default Delivery Address
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('addresses')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#024414] dark:text-[#FACC15] hover:underline cursor-pointer"
                      >
                        Manage Addresses
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {defaultAddress ? (
                      <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-xs sm:text-sm font-extrabold text-[#142314] dark:text-white">
                            {defaultAddress.label} — {defaultAddress.fullName}
                          </p>
                          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            {defaultAddress.addressLine1}, {defaultAddress.city}, {defaultAddress.province} ·{' '}
                            {defaultAddress.phone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('addresses')}
                          className="rounded-lg border border-gray-200 dark:border-[#2B4B30] px-3 py-1.5 text-xs font-bold text-[#142314] dark:text-white hover:border-[#0AA725] cursor-pointer"
                        >
                          Edit Address
                        </button>
                      </div>
                    ) : (
                      <div className="py-6 text-center">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          You have not saved a shipping address yet. Save your address for fast 1-click COD checkout.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('addresses')}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-[#2B4B30] px-4 py-2 text-xs font-bold text-[#024414] dark:text-[#86EFAC] hover:border-[#0AA725] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Shipping Address
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Quick Actions Sidebar (Matching Video Layout) */}
                <div className="lg:col-span-4 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-5">
                  <h2 className="text-sm font-extrabold text-[#142314] dark:text-white">
                    Quick Actions
                  </h2>
                  <div className="mt-3.5 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => (onNavigateShop ? onNavigateShop() : onBackHome())}
                      className="flex w-full items-center justify-between rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#0B170D] px-3.5 py-2.5 text-xs font-bold text-[#142314] dark:text-white hover:border-[#0AA725] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <ShoppingBag className="h-4 w-4 text-[#0AA725]" />
                        Shop Unani Remedies
                      </span>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => (onNavigateBaskets ? onNavigateBaskets() : onBackHome())}
                      className="flex w-full items-center justify-between rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#0B170D] px-3.5 py-2.5 text-xs font-bold text-[#142314] dark:text-white hover:border-[#0AA725] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Sparkles className="h-4 w-4 text-[#0AA725]" />
                        Build Custom Herbal Basket
                      </span>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </button>

                    {/* Highlighted Primary Quick Action Matching Video's Bright Pill CTA */}
                    <button
                      type="button"
                      onClick={() => (onNavigateConsult ? onNavigateConsult() : onBackHome())}
                      className="btn-sheen flex w-full items-center justify-between rounded-xl bg-[#024414] hover:bg-[#065E1E] px-3.5 py-3 text-xs font-extrabold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Stethoscope className="h-4 w-4 text-[#FACC15]" />
                        Book Free Hakeem Consult
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#FACC15]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenTrackModal()}
                      className="flex w-full items-center justify-between rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#0B170D] px-3.5 py-2.5 text-xs font-bold text-[#142314] dark:text-white hover:border-[#0AA725] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Truck className="h-4 w-4 text-[#0AA725]" />
                        Track My Package
                      </span>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('profile')}
                      className="flex w-full items-center justify-between rounded-xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#0B170D] px-3.5 py-2.5 text-xs font-bold text-[#142314] dark:text-white hover:border-[#0AA725] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Camera className="h-4 w-4 text-[#0AA725]" />
                        Edit Profile &amp; Photo
                      </span>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 5. Orders Tab */}
            {tab === 'orders' && (
              <div className="space-y-3">
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-10 text-center">
                    <PackageCheck className="mx-auto h-8 w-8 text-gray-400" />
                    <p className="mt-2 text-sm font-bold text-[#142314] dark:text-white">
                      No orders linked to this account yet
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Place an order while signed in to track deliveries and reorder herbal bundles effortlessly.
                    </p>
                  </div>
                ) : (
                  orders.map((ord) => (
                    <div
                      key={ord.trackingId}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4 sm:p-5"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                            {ord.trackingId}
                          </span>
                          <span className="text-xs font-bold text-[#0AA725]">
                            {ORDER_STATUS_LABELS[Math.min(3, Math.max(0, ord.statusStep ?? 0))] || 'Order Confirmed'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                          {ord.createdAt} · {ord.address}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-extrabold text-[#142314] dark:text-white tabular-nums">
                          {formatCurrency(ord.total, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenTrackModal(ord.trackingId)}
                          className="rounded-lg bg-[#EFF9EE] dark:bg-emerald-950/70 px-3.5 py-1.5 text-xs font-bold text-[#024414] dark:text-[#86EFAC] hover:bg-[#024414] hover:text-white transition-colors cursor-pointer"
                        >
                          Track Order
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 6. Saved Addresses Tab */}
            {tab === 'addresses' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-3">
                  {addresses.length === 0 ? (
                    <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-8 text-center text-xs text-gray-500">
                      No saved addresses yet. Add one on the right for 1-click COD checkout!
                    </div>
                  ) : (
                    addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-[#142314] dark:text-white">
                              {addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="text-[11px] font-bold text-[#0AA725]">
                                · Default
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mt-1">
                            {addr.fullName} · {addr.phone}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {addr.addressLine1}, {addr.city}, {addr.province}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="rounded-lg border border-gray-200 dark:border-[#2B4B30] px-2.5 py-1 text-[11px] font-bold text-[#024414] dark:text-[#86EFAC] hover:border-[#0AA725] cursor-pointer"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            aria-label="Delete address"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                  {addressFeedback && (
                    <p className="text-xs font-bold text-red-600">{addressFeedback}</p>
                  )}
                </div>

                <form
                  onSubmit={handleAddAddress}
                  className="lg:col-span-5 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-5 space-y-3"
                >
                  <h3 className="text-sm font-extrabold text-[#142314] dark:text-white">
                    Add New Shipping Address
                  </h3>
                  <input
                    type="text"
                    placeholder="Label (Home / Office)"
                    value={newAddr.label}
                    onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={newAddr.fullName}
                    onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Mobile / WhatsApp *"
                    value={newAddr.phone}
                    onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Street Address *"
                    value={newAddr.addressLine1}
                    onChange={(e) => setNewAddr({ ...newAddr, addressLine1: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="City *"
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Postal Code"
                      value={newAddr.postalCode}
                      onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs text-[#142314] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#024414] py-2.5 text-xs font-bold text-white hover:bg-[#065E1E] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save Address
                  </button>
                </form>
              </div>
            )}

            {/* 7. Saved Remedies (Wishlist) Tab */}
            {tab === 'wishlist' && (
              savedProducts.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-10 text-center">
                  <Bookmark className="mx-auto h-8 w-8 text-gray-400" />
                  <p className="mt-2 text-sm font-bold text-[#142314] dark:text-white">
                    No saved herbal remedies yet
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Tap the bookmark icon on any product to save it here for quick reordering.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {savedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-white dark:bg-[#0F1F12] p-3.5 flex flex-col justify-between"
                    >
                      <button type="button" onClick={() => onQuickView(p)} className="text-left cursor-pointer">
                        <img
                          src={p.image}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="h-32 w-full object-contain bg-[#F9FBF9] rounded-xl p-2"
                        />
                        <p className="mt-2.5 text-xs font-extrabold text-[#142314] dark:text-white">
                          {p.title}
                        </p>
                        <p className="mt-0.5 text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {formatCurrency(p.price, settings.currency)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddToCart(p, true)}
                        className="mt-3 w-full rounded-xl bg-[#024414] py-2 text-xs font-bold text-white hover:bg-[#065E1E] cursor-pointer"
                      >
                        Add to Bag
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* 8. Recently Viewed Tab */}
            {tab === 'recent' && (
              recentlyViewed.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-10 text-center">
                  <Clock className="mx-auto h-8 w-8 text-gray-400" />
                  <p className="mt-2 text-sm font-bold text-[#142314] dark:text-white">
                    No recently viewed remedies
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Herbal formulations you inspect will show up right here for easy access.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {recentlyViewed.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onQuickView(p)}
                      className="rounded-2xl bg-white dark:bg-[#0F1F12] p-3.5 text-left cursor-pointer"
                    >
                      <img
                        src={p.image}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        className="h-32 w-full object-contain bg-[#F9FBF9] rounded-xl p-2"
                      />
                      <p className="mt-2.5 text-xs font-extrabold text-[#142314] dark:text-white">
                        {p.title}
                      </p>
                      <p className="mt-0.5 text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                        {formatCurrency(p.price, settings.currency)}
                      </p>
                    </button>
                  ))}
                </div>
              )
            )}

            {/* 9. Edit Profile & Photo Tab (Matches Video 00:37) */}
            {tab === 'profile' && (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#0F1F12] p-5 sm:p-7 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100 dark:border-[#1E3522]">
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-20 shrink-0 rounded-full ring-2 ring-[#0AA725] overflow-hidden bg-[#024414] flex items-center justify-center">
                      {editAvatarUrl ? (
                        <img
                          src={editAvatarUrl}
                          alt={editName || session.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl font-extrabold text-[#FACC15]">
                          {(editName || session.name).charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-[#142314] dark:text-white">
                        Profile Photo
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Upload a custom photo or use your synced Google profile picture.
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#024414] hover:bg-[#065E1E] px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition-colors">
                          <Camera className="h-3.5 w-3.5" />
                          <span>Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="sr-only"
                          />
                        </label>
                        {editAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => setEditAvatarUrl('')}
                            className="rounded-xl border border-gray-200 dark:border-[#2B4B30] px-3 py-2 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-red-500 hover:text-red-600 cursor-pointer"
                          >
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1.5 w-full rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3.5 py-2.5 text-sm text-[#142314] dark:text-white focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="mt-1.5 w-full rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3.5 py-2.5 text-sm text-[#142314] dark:text-white focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      City
                    </label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="e.g. Faisalabad, Lahore, Karachi"
                      className="mt-1.5 w-full rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3.5 py-2.5 text-sm text-[#142314] dark:text-white focus:border-[#0AA725] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                    Unani Wellness Focus
                  </label>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    Select the herbal categories you are most interested in:
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {ALL_WELLNESS_INTERESTS.map((item) => {
                      const selected = editInterests.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleInterest(item)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#024414] text-white'
                              : 'border border-gray-200 dark:border-[#2B4B30] bg-[#F7FAF7] dark:bg-[#0B160D] text-gray-700 dark:text-gray-300 hover:border-[#0AA725]'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 text-[#FACC15]" />}
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {profileErrorMsg && (
                  <p className="text-xs font-bold text-red-600">{profileErrorMsg}</p>
                )}
                {profileStatusMsg && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0AA725]">
                    <CheckCircle2 className="h-4 w-4" />
                    {profileStatusMsg}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-gray-100 dark:border-[#1E3522]">
                  <button
                    type="button"
                    onClick={() => setTab('overview')}
                    className="rounded-xl border border-gray-200 dark:border-[#2B4B30] px-4 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#142919] cursor-pointer"
                  >
                    Back to Overview
                  </button>
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="btn-sheen rounded-xl bg-[#024414] hover:bg-[#065E1E] px-5 py-2.5 text-xs font-extrabold text-white transition-colors cursor-pointer"
                  >
                    {profileSaving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
