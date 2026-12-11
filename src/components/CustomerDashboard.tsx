import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  User,
  MapPin,
  PackageCheck,
  Bookmark,
  Clock,
  LogOut,
  Plus,
  Trash2,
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
import { supabaseResetPassword, supabaseSignIn, supabaseSignUp } from '../lib/supabase';

interface CustomerDashboardProps {
  session: UserSession | null;
  products: StoreProduct[];
  recentlyViewedIds: string[];
  savedProducts: StoreProduct[];
  settings: StoreSettings;
  onLoginSuccess: (user: UserSession) => void;
  onLogout: () => void;
  onBackHome: () => void;
  onQuickView: (prod: StoreProduct) => void;
  onAddToCart: (prod: StoreProduct, openCart?: boolean) => void;
  onOpenTrackModal: (trackingId?: string) => void;
  onAddressesUpdated: (addrs: SavedAddress[]) => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  session,
  products,
  recentlyViewedIds,
  savedProducts,
  settings,
  onLoginSuccess,
  onLogout,
  onBackHome,
  onQuickView,
  onAddToCart,
  onOpenTrackModal,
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

  useEffect(() => {
    setRewardPoints(readUserRewardPoints(session?.email));
  }, [session?.email]);

  const [tab, setTab] = useState<'orders' | 'addresses' | 'wishlist' | 'recent'>('orders');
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
            role: 'customer',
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
        onLoginSuccess(data as UserSession);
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

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.token) return;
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
    }
  };

  const handleDeleteAddress = async (id: number) => {
    if (!session?.token) return;
    await fetch(`/api/customer/addresses/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    loadDashboard();
  };

  const recentlyViewed = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is StoreProduct => Boolean(p));

  return (
    <div className="bg-white dark:bg-[#0B160D] pb-14">
      <div className="border-b border-gray-200 dark:border-[#1E3522] bg-[#F7FAF7] dark:bg-[#0F1F12] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 font-bold text-[#023F12] dark:text-[#86EFAC] hover:text-[#0AA725]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
          <span className="font-semibold text-gray-500 dark:text-gray-400">
            Home / <strong className="text-[#023F12] dark:text-[#FACC15]">Customer Dashboard</strong>
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-[1100px] px-4 pt-8">
        {!session ? (
          <div
            className={`relative mx-auto max-w-md overflow-hidden rounded-[28px] border px-6 pb-6 pt-0 shadow-lg transition-colors duration-400 ${
              lightsOn
                ? 'border-[#E6E0D0] bg-[#FAF8F2] text-[#142314]'
                : 'border-white/10 bg-[#121416] text-white'
            }`}
          >
            <SignInLogoSplash open={authLoading} variant="translucent" contained />
            <PullChainLamp
              lightsOn={lightsOn}
              onToggle={() => setLightsOn((prev) => !prev)}
            />
            <div className={`mt-1 flex items-center gap-2 ${lightsOn ? 'text-[#024414]' : 'text-[#4ADE80]'}`}>
              <User className="h-5 w-5" />
              <h1 className={`text-xl font-extrabold ${lightsOn ? 'text-[#142314]' : 'text-white'}`}>
                {authMode === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
              </h1>
            </div>
            <p className={`mt-1 text-xs ${lightsOn ? 'text-gray-500' : 'text-white/60'}`}>
              Manage your orders, saved delivery addresses, wishlist, and faster checkout.
            </p>

            <div className="mt-4 grid grid-cols-2 rounded-xl bg-[#F2FBF0] dark:bg-[#0B160D] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`rounded-lg py-2 transition-colors ${
                  authMode === 'login'
                    ? 'bg-[#024414] text-white'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`rounded-lg py-2 transition-colors ${
                  authMode === 'register'
                    ? 'bg-[#024414] text-white'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Muhammad Ahmed"
                      className="mt-1 w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-sm text-[#142314] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="mt-1 w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-sm text-[#142314] dark:text-white"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-sm text-[#142314] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={authMode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-sm text-[#142314] dark:text-white"
                />
              </div>

              {authMode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={authLoading}
                    className="text-xs font-semibold text-[#024414] dark:text-[#86EFAC] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {authError && (
                <p className="text-xs font-bold text-red-600">{authError}</p>
              )}

              {authNotice && (
                <p className="text-xs font-bold text-[#02661c] dark:text-[#4ADE80]">{authNotice}</p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="btn-sheen w-full rounded-xl bg-[#024414] py-2.5 text-sm font-extrabold text-white hover:bg-[#065d1c]"
              >
                {authLoading
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Sign In to Account'
                  : 'Create Account'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#CBE7C8] dark:border-[#2B4B30] bg-[#F2FBF0] dark:bg-[#101E13] p-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#024414] text-[#FACC15] font-extrabold text-lg">
                  {session.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-[#142314] dark:text-white">
                    {session.name}
                  </h1>
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    {session.email} {session.phone ? `· ${session.phone}` : ''}
                    {rewardPoints > 0 && (
                      <span className="ml-2 inline-flex items-center rounded-md bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        {rewardPoints} pts
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ClaimRewardButton
                  userEmail={session.email}
                  pointsAmount={500}
                  size="md"
                  onClaimed={(pts) => setRewardPoints((prev) => (prev > 0 ? prev : pts))}
                />
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-4 py-2 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-red-500 hover:text-red-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'orders' as const, label: `Orders (${orders.length})`, icon: PackageCheck },
                { id: 'addresses' as const, label: `Saved Addresses (${addresses.length})`, icon: MapPin },
                { id: 'wishlist' as const, label: `Wishlist (${savedProducts.length})`, icon: Bookmark },
                { id: 'recent' as const, label: `Recently Viewed (${recentlyViewed.length})`, icon: Clock },
              ].map((tItem) => {
                const Icon = tItem.icon;
                return (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => setTab(tItem.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
                      tab === tItem.id
                        ? 'bg-[#024414] text-white'
                        : 'border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tItem.label}
                  </button>
                );
              })}
            </div>

            {tab === 'orders' && (
              <div className="space-y-3">
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] p-8 text-center text-xs text-gray-500">
                    No orders linked to this account yet. Place an order while signed in to view it here.
                  </div>
                ) : (
                  orders.map((ord) => (
                    <div
                      key={ord.trackingId}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-4"
                    >
                      <div>
                        <span className="text-sm font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                          {ord.trackingId}
                        </span>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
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
                          className="rounded-lg bg-[#EFF9EE] px-3 py-1.5 text-xs font-bold text-[#024414] hover:bg-[#024414] hover:text-white transition-colors"
                        >
                          Track Order
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'addresses' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-3">
                  {addresses.length === 0 ? (
                    <div className="rounded-2xl border border-gray-200 dark:border-[#1E3522] p-6 text-xs text-gray-500">
                      No saved addresses yet. Add one on the right for 1-click checkout!
                    </div>
                  ) : (
                    addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-[#142314] dark:text-white">
                              {addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="rounded-full bg-[#EFF9EE] px-2 py-0.5 text-[10px] font-bold text-[#024414]">
                                Default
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
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete address"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddAddress}
                  className="lg:col-span-5 rounded-2xl border border-gray-200 dark:border-[#1E3522] bg-[#FAFAFA] dark:bg-[#101E13] p-4 space-y-3"
                >
                  <h3 className="text-sm font-extrabold text-[#142314] dark:text-white">
                    Add New Shipping Address
                  </h3>
                  <input
                    type="text"
                    placeholder="Label (Home / Office)"
                    value={newAddr.label}
                    onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={newAddr.fullName}
                    onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Mobile / WhatsApp *"
                    value={newAddr.phone}
                    onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Street Address *"
                    value={newAddr.addressLine1}
                    onChange={(e) => setNewAddr({ ...newAddr, addressLine1: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="City *"
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Postal Code"
                      value={newAddr.postalCode}
                      onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                      className="rounded-lg border border-gray-300 dark:border-[#2B4B30] bg-white dark:bg-[#0B160D] px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#024414] py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save Address
                  </button>
                </form>
              </div>
            )}

            {tab === 'wishlist' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {savedProducts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-3 flex flex-col justify-between"
                  >
                    <button type="button" onClick={() => onQuickView(p)} className="text-left">
                      <img
                        src={p.image}
                        alt={p.title}
                        className="h-28 w-full object-contain bg-white rounded-lg p-2"
                      />
                      <p className="mt-2 text-xs font-extrabold text-[#142314] dark:text-white">
                        {p.title}
                      </p>
                      <p className="text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                        {formatCurrency(p.price, settings.currency)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToCart(p, true)}
                      className="mt-3 w-full rounded-lg bg-[#024414] py-1.5 text-xs font-bold text-white"
                    >
                      Add to Bag
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'recent' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {recentlyViewed.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onQuickView(p)}
                    className="rounded-xl border border-gray-200 dark:border-[#1E3522] bg-white dark:bg-[#101E13] p-3 text-left hover:border-[#024414]"
                  >
                    <img
                      src={p.image}
                      alt={p.title}
                      className="h-28 w-full object-contain bg-white rounded-lg p-2"
                    />
                    <p className="mt-2 text-xs font-extrabold text-[#142314] dark:text-white">
                      {p.title}
                    </p>
                    <p className="text-xs font-extrabold text-[#024414] dark:text-[#FACC15] tabular-nums">
                      {formatCurrency(p.price, settings.currency)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
