import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ArrowLeft,
  ShieldCheck,
  Package,
  ShoppingCart,
  BarChart3,
  Settings,
  Loader2,
  AlertCircle,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { UserSession } from '../types/store';
import adminBackdropImg from '../assets/images/admin_botanical_backdrop_1796109581484.jpg';

interface AdminLoginScreenProps {
  adminConfigured: boolean | null;
  onAdminAuthenticated: (user: UserSession) => void;
  onAdminClaimed: () => void;
  onBackHome: () => void;
}

const REMEMBER_EMAIL_KEY = 'km_remembered_admin_email';

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  adminConfigured,
  onAdminAuthenticated,
  onAdminClaimed,
  onBackHome,
}) => {
  const [email, setEmail] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.localStorage.getItem(REMEMBER_EMAIL_KEY));
  });
  const [loading, setLoading] = useState(false);
  const [signingSuccess, setSigningSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot Password modal state
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  useEffect(() => {
    if (!rememberMe && typeof window !== 'undefined') {
      window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
    }
  }, [rememberMe]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid admin email address.');
      return;
    }
    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }
    if (adminConfigured === false && password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = adminConfigured === false ? '/api/auth/admin-claim' : '/api/auth/admin-login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password: password.trim(),
          rememberMe,
        }),
      });
      const rawText = await resp.text();
      let data: Record<string, any> = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          console.error('[Admin Auth non-JSON response]', resp.status, rawText.slice(0, 200));
        }
      }
      if (!resp.ok) {
        setError(
          (typeof data.error === 'string' && data.error) ||
            (resp.status >= 500
              ? 'Authentication server error. Please verify Supabase and Vercel environment variables.'
              : resp.status === 404
              ? 'Authentication endpoint not found on server.'
              : 'Invalid email address or password.')
        );
        return;
      }

      if (!data.token) {
        setError('Invalid authentication response from server. Please try again.');
        return;
      }

      if (typeof window !== 'undefined') {
        if (rememberMe) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, trimmedEmail);
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      }

      setSigningSuccess(true);
      await new Promise((resolve) => setTimeout(resolve, 380));
      onAdminClaimed();
      onAdminAuthenticated(data as UserSession);
    } catch (err) {
      console.error('[Admin Auth network error]', err);
      setSigningSuccess(false);
      setError('Unable to reach authentication server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotNotice(null);
    if (!forgotEmail.trim()) {
      setForgotError('Enter your admin email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const resp = await fetch('/api/auth/admin-forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setForgotError(data.error || 'Could not process recovery request.');
        return;
      }
      setForgotNotice(data.message);
      if (!data.viaEnv && !data.unclaimed) {
        setForgotStep('verify');
      }
    } catch {
      setForgotError('Network error while requesting reset.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotNotice(null);
    setForgotLoading(true);
    try {
      const resp = await fetch('/api/auth/admin-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          code: resetCode.trim(),
          newPassword: newPassword.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setForgotError(data.error || 'Password reset failed.');
        return;
      }
      setMode('login');
      setEmail(forgotEmail.trim());
      setPassword('');
      setError(null);
      setForgotNotice(null);
      setForgotStep('request');
    } catch {
      setForgotError('Unable to reset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const features = [
    { label: 'Products & Inventory', icon: Package },
    { label: 'Orders & Customers', icon: ShoppingCart },
    { label: 'Reports & Analytics', icon: BarChart3 },
    { label: 'Store Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F8F5E8] text-[#142314] selection:bg-[#063D20] selection:text-white">
      {/* Main Split Section */}
      <div className="flex-1 flex flex-col lg:flex-row relative overflow-hidden">
        {/* LEFT HERO SECTION (~56%) */}
        <section className="relative w-full lg:w-[56%] bg-[#022C17] text-white flex flex-col justify-between overflow-hidden min-h-[500px] lg:min-h-0">
          {/* Generated Botanical Apothecary Backdrop */}
          <img
            src={adminBackdropImg}
            alt="Karar Matab Unani botanical jars, mortar and pestle"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-bottom"
          />

          {/* Readability Gradient Scrim matching dark forest green left side */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(115deg, rgba(2,44,23,0.92) 0%, rgba(6,61,32,0.78) 48%, rgba(6,61,32,0.28) 78%, rgba(2,44,23,0.12) 100%)',
            }}
          />

          {/* Subtle bottom shadow scrim so table edge melts smoothly into copyright bar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#022C17]/80 to-transparent"
          />

          {/* Left Content Column */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={signingSuccess ? { opacity: 0, x: -16 } : { opacity: 1, y: 0, x: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 px-7 pt-7 pb-44 sm:px-12 sm:pt-9 lg:pl-14 lg:pr-24 lg:pt-10 lg:pb-40 max-w-[600px]"
          >
            {/* Top Brand Header — matches website Karar Matab logo */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-4"
            >
              <img
                src="/assets/extracted/footer_leaf.png"
                alt="Karar Matab Logo"
                referrerPolicy="no-referrer"
                className="h-14 w-14 sm:h-16 sm:w-16 object-contain shrink-0"
              />
              <div className="h-14 w-[1.5px] bg-[#D9AA38]/75 shrink-0" />
              <div>
                <h2 className="font-['Playfair_Display',Georgia,serif] text-[30px] sm:text-[38px] font-bold tracking-tight leading-none text-white">
                  Karar <span className="text-[#D9AA38]">Matab</span>
                </h2>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <span className="h-[1px] w-7 bg-[#D9AA38]/80" />
                  <p className="font-['Playfair_Display',Georgia,serif] italic text-[13px] sm:text-[14px] text-white/95 tracking-wide whitespace-nowrap">
                    Pure Unani Herbal Care
                  </p>
                  <span className="h-[1px] w-7 bg-[#D9AA38]/80" />
                </div>
              </div>
            </motion.div>

            {/* Gold-outlined Admin Portal Badge */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-[#D9AA38]/85 bg-[#032614]/70 px-4 py-1.5 text-[11px] sm:text-[12px] font-semibold tracking-[0.14em] text-[#F5DF96] uppercase shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D9AA38]" />
                ADMIN PORTAL
              </span>
            </motion.div>

            {/* Main Heading */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5"
            >
              <h1 className="font-['Playfair_Display',Georgia,serif] text-[30px] sm:text-[38px] xl:text-[42px] font-semibold leading-[1.1] text-white">
                Welcome to Your
                <span className="block text-[36px] sm:text-[46px] xl:text-[52px] font-bold mt-0.5">
                  <span className="text-[#D9AA38]">Admin</span> Dashboard
                </span>
              </h1>
              <p className="mt-3.5 text-[14px] sm:text-[15px] leading-relaxed text-white/90 max-w-[330px]">
                Manage products, orders, customers and store operations.
              </p>
            </motion.div>

            {/* Feature List */}
            <ul className="mt-6 max-w-[290px] divide-y divide-white/15">
              {features.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.li
                    key={item.label}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.32, delay: 0.24 + idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                    className="group -mx-3 flex cursor-pointer items-center gap-3.5 rounded-xl px-3 py-2.5 transition-all duration-200 hover:translate-x-2 hover:bg-white/12 hover:shadow-[0_6px_18px_rgba(0,0,0,0.28)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C572E]/85 border border-[#D9AA38]/40 text-[#F5DF96] shadow-inner transition-all duration-200 group-hover:scale-110 group-hover:border-[#F5DF96] group-hover:bg-[#D9AA38] group-hover:text-[#022C17] group-hover:shadow-[0_0_16px_rgba(217,170,56,0.65)]">
                      <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                    </span>
                    <span className="text-[14px] sm:text-[15px] font-medium text-white/95 tracking-wide transition-colors duration-200 group-hover:text-[#F5DF96]">
                      {item.label}
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </motion.div>

          {/* Curved Gold S-Curve Divider along Right Edge (Desktop) */}
          <svg
            viewBox="0 0 120 900"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute right-0 top-0 h-full w-24 xl:w-28 z-20"
          >
            {/* Cream fill matching Right Panel */}
            <path
              d="M98,0 C45,180 18,300 42,460 C65,610 105,740 16,900 L120,900 L120,0 Z"
              fill="#F8F5E8"
            />
            {/* Soft inner cream halo along curve */}
            <path
              d="M98,0 C45,180 18,300 42,460 C65,610 105,740 16,900"
              fill="none"
              stroke="#E6D6A2"
              strokeWidth="12"
              opacity="0.35"
            />
            {/* Crisp Gold Curved Border */}
            <path
              d="M98,0 C45,180 18,300 42,460 C65,610 105,740 16,900"
              fill="none"
              stroke="#D9AA38"
              strokeWidth="4.5"
            />
          </svg>
        </section>

        {/* RIGHT LOGIN PANEL (~44%) */}
        <section className="relative w-full lg:w-[44%] bg-gradient-to-br from-[#FBF8EC] via-[#F8F5E8] to-[#EFE9D2] flex items-center justify-center px-5 py-8 sm:px-10 lg:px-8 lg:py-6 overflow-hidden">
          {/* Subtle Top-Right & Bottom-Right Botanical Leaf Accents */}
          <svg
            viewBox="0 0 180 180"
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -top-4 h-36 w-36 opacity-80"
          >
            <path d="M165 10 C120 20 95 55 95 85 C135 80 160 45 165 10Z" fill="#467D2C" />
            <path d="M175 55 C140 60 115 88 118 115 C150 112 172 82 175 55Z" fill="#5D963C" />
            <path d="M135 4 C105 18 85 45 86 68 C112 62 130 35 135 4Z" fill="#6AA849" />
          </svg>
          <svg
            viewBox="0 0 180 180"
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -bottom-4 h-36 w-36 opacity-75"
          >
            <path d="M165 170 C120 155 95 120 98 88 C138 92 162 130 165 170Z" fill="#5D963C" />
            <path d="M175 115 C145 112 125 85 128 62 C158 68 175 95 175 115Z" fill="#77B152" />
          </svg>

          {/* Cream / Ivory Rounded Login Card */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={
              signingSuccess
                ? { opacity: 0, y: -10, scale: 0.95 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-[430px] rounded-[24px] bg-[#FCFBF5] border border-[#E8E0C8] px-7 py-7 sm:px-9 sm:py-8 shadow-[0_22px_52px_rgba(2,44,23,0.12)]"
          >
            {/* Card Top Logo Lockup */}
            <div className="flex flex-col items-center text-center">
              <div className="flex items-center justify-center gap-4 w-full">
                <span className="h-[1px] flex-1 max-w-[64px] bg-[#D9AA38]/75" />
                <img
                  src="/assets/extracted/logo_leaf.png"
                  alt="Karar Matab Logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 object-contain shrink-0"
                />
                <span className="h-[1px] flex-1 max-w-[64px] bg-[#D9AA38]/75" />
              </div>

              <h2 className="mt-1.5 font-['Playfair_Display',Georgia,serif] text-[30px] sm:text-[34px] font-bold tracking-tight text-[#063D20] leading-none">
                Karar Matab
              </h2>

              <div className="mt-1.5 flex items-center justify-center gap-2.5">
                <span className="h-[1px] w-8 bg-[#D9AA38]/80" />
                <p className="font-['Playfair_Display',Georgia,serif] italic text-[13px] font-medium text-[#063D20]">
                  Pure Unani Herbal Care
                </p>
                <span className="h-[1px] w-8 bg-[#D9AA38]/80" />
              </div>

              <h3 className="mt-4 font-['Playfair_Display',Georgia,serif] text-[24px] sm:text-[27px] font-bold text-[#063D20] leading-tight">
                {mode === 'login' ? 'Admin Login' : 'Reset Admin Password'}
              </h3>
              <p className="mt-1 text-[13px] text-[#5B665D]">
                {mode === 'login'
                  ? 'Sign in to manage your store'
                  : 'Verify your admin email to update credentials'}
              </p>

              {mode === 'login' && adminConfigured === false && (
                <p className="mt-2.5 rounded-lg border border-[#C6DEC8] bg-[#EFF7F0] px-3 py-2 text-[11px] font-medium text-[#063D20] leading-relaxed">
                  Admin setup required: Promote your confirmed Supabase Auth User UUID in Supabase SQL Editor or configure server admin secrets, then sign in here.
                </p>
              )}
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
                {/* Email Address Input */}
                <div className="flex items-center overflow-hidden rounded-lg border border-[#D4D2C7] bg-white transition-all focus-within:border-[#063D20] focus-within:ring-2 focus-within:ring-[#063D20]/15">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center border-r border-[#E6E4DA] bg-[#F4F5EF] text-[#063D20]">
                    <Mail className="h-4.5 w-4.5" />
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    aria-label="Email Address"
                    className="h-11 w-full bg-white px-3.5 text-[14px] text-[#142314] placeholder-[#6B756D] focus:outline-none"
                  />
                </div>

                {/* Password Input */}
                <div className="flex items-center overflow-hidden rounded-lg border border-[#D4D2C7] bg-white transition-all focus-within:border-[#063D20] focus-within:ring-2 focus-within:ring-[#063D20]/15">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center border-r border-[#E6E4DA] bg-[#F4F5EF] text-[#063D20]">
                    <Lock className="h-4.5 w-4.5" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    aria-label="Password"
                    className="h-11 w-full bg-white px-3.5 text-[14px] text-[#142314] placeholder-[#6B756D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="px-3 text-[#6B756D] hover:text-[#063D20] transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {/* Remember Me & Forgot Password */}
                <div className="flex items-center justify-between pt-0.5 text-[13px]">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[#1E2E20] select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-[#C2C4BA] accent-[#063D20]"
                    />
                    <span>Remember Me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setForgotEmail(email);
                      setForgotError(null);
                      setForgotNotice(null);
                      setForgotStep('request');
                    }}
                    className="font-medium text-[#063D20] hover:text-[#0A7039] hover:underline transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>

                {/* Inline Error Feedback */}
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Large Dark Green Sign In Button */}
                <motion.button
                  type="submit"
                  disabled={loading || signingSuccess}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  className="mt-1 flex w-full items-center justify-center gap-2.5 rounded-lg bg-gradient-to-b from-[#0A5A2F] to-[#063D20] py-3 text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(6,61,32,0.28)] transition-all hover:from-[#0C6B38] hover:to-[#074826] disabled:opacity-85 cursor-pointer"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {signingSuccess ? (
                      <motion.span
                        key="btn-verified"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="inline-flex items-center gap-2"
                      >
                        <CheckCircle2 className="h-4.5 w-4.5 text-[#4ADE80]" />
                        <span>Opening Dashboard...</span>
                      </motion.span>
                    ) : loading ? (
                      <motion.span
                        key="btn-loading"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="inline-flex items-center gap-2"
                      >
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                        <span>Signing In...</span>
                      </motion.span>
                    ) : (
                      <motion.span
                        key="btn-idle"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="inline-flex items-center gap-2"
                      >
                        <LogIn className="h-4.5 w-4.5" />
                        <span>Sign In</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </form>
            ) : (
              /* Forgot Password Flow */
              <div className="mt-5 space-y-3.5">
                {forgotNotice && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-[#063D20]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#157B3A]" />
                    <span>{forgotNotice}</span>
                  </div>
                )}
                {forgotError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotStep === 'request' ? (
                  <form onSubmit={handleForgotRequest} className="space-y-3">
                    <div className="flex items-center overflow-hidden rounded-lg border border-[#D4D2C7] bg-white focus-within:border-[#063D20]">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center border-r border-[#E6E4DA] bg-[#F4F5EF] text-[#063D20]">
                        <Mail className="h-4.5 w-4.5" />
                      </span>
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Admin Email Address"
                        className="h-11 w-full bg-white px-3.5 text-[14px] text-[#142314] placeholder-[#6B756D] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#063D20] py-2.5 text-[14px] font-semibold text-white hover:bg-[#08502A] transition-colors disabled:opacity-70"
                    >
                      {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                      <span>Request Reset Code</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetPassword} className="space-y-3">
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-digit verification code"
                      className="h-11 w-full rounded-lg border border-[#D4D2C7] bg-white px-3.5 text-[14px] text-[#142314] focus:border-[#063D20] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password (6+ chars)"
                      className="h-11 w-full rounded-lg border border-[#D4D2C7] bg-white px-3.5 text-[14px] text-[#142314] focus:border-[#063D20] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#063D20] py-2.5 text-[14px] font-semibold text-white hover:bg-[#08502A] transition-colors disabled:opacity-70"
                    >
                      {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>Save New Password</span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setForgotError(null);
                  }}
                  className="w-full text-center text-[12px] font-semibold text-[#063D20] hover:underline"
                >
                  ← Return to Sign In
                </button>
              </div>
            )}

            {/* Divider with "or" */}
            <div className="mt-5 flex items-center gap-3">
              <span className="h-[1px] flex-1 bg-[#E1DFD4]" />
              <span className="text-[12px] font-medium text-[#5B665D]">or</span>
              <span className="h-[1px] flex-1 bg-[#E1DFD4]" />
            </div>

            {/* Back to Website */}
            <div className="mt-3.5 text-center">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#063D20] hover:text-[#0A7039] transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Website</span>
              </button>
            </div>

            {/* Bottom Security Assurance */}
            <div className="mt-5 flex items-center justify-center gap-2.5 pt-1">
              <ShieldCheck className="h-6 w-6 text-[#157B3A] shrink-0" />
              <div className="text-left leading-tight">
                <p className="text-[12.5px] font-semibold text-[#157B3A]">Secure Admin Access</p>
                <p className="text-[11px] text-[#5B665D]">Your data is safe with us</p>
              </div>
            </div>
          </motion.div>
        </section>
      </div>

      {/* Bottom Copyright Footer */}
      <footer className="bg-[#022C17] border-t border-[#D9AA38]/25 px-6 py-2.5 text-center">
        <div className="mx-auto flex max-w-[1360px] items-center justify-center gap-5">
          <span className="hidden sm:block h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#D9AA38]/40" />
          <p className="text-[12px] text-white/90 tracking-wide whitespace-nowrap">
            © 2026 Karar Matab. All rights reserved.
          </p>
          <span className="hidden sm:block h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#D9AA38]/40" />
        </div>
      </footer>
    </div>
  );
};
