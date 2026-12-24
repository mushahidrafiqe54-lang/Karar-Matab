import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Lock,
  Mail,
  Moon,
  Phone,
  Sun,
  User,
} from 'lucide-react';
import { UserSession } from '../types/store';
import { PullChainLamp } from './PullChainLamp';
import { supabaseResetPassword, supabaseSignIn, supabaseSignUp } from '../lib/supabase';
import {
  readStoredMemberProfile,
  resizeImageFileToDataUrl,
  writeStoredMemberProfile,
} from '../lib/memberProfile';

const REMEMBERED_EMAIL_KEY = 'km_remembered_email_v1';

interface LoginPageProps {
  onLoginSuccess: (user: UserSession) => void;
  onBackHome?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onBackHome }) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [lightsOn, setLightsOn] = useState(true);
  const [logoError, setLogoError] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoManuallySet, setPhotoManuallySet] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [resetMode, setResetMode] = useState<'none' | 'code'>('none');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (saved && saved.includes('@')) {
        setEmail(saved);
        setRememberMe(true);
        const existingProfile = readStoredMemberProfile(saved);
        if (existingProfile?.avatarUrl) {
          setPhotoDataUrl(existingProfile.avatarUrl);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (photoManuallySet) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setPhotoDataUrl('');
      return;
    }
    const existingProfile = readStoredMemberProfile(cleanEmail);
    setPhotoDataUrl(existingProfile?.avatarUrl || '');
  }, [email, photoManuallySet]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const resized = await resizeImageFileToDataUrl(file, 256);
      setPhotoDataUrl(resized);
      setPhotoManuallySet(true);
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail && cleanEmail.includes('@')) {
        writeStoredMemberProfile(cleanEmail, { avatarUrl: resized });
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl('');
    setPhotoManuallySet(true);
    setPhotoError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && cleanEmail.includes('@')) {
      writeStoredMemberProfile(cleanEmail, { avatarUrl: '' });
    }
  };

  const persistRememberedEmail = (cleanEmail: string) => {
    try {
      if (rememberMe && cleanEmail.includes('@')) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, cleanEmail);
      } else {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const formatAuthError = (rawMsg: string): string => {
    const lower = rawMsg.toLowerCase();
    if (lower.includes('email not confirmed')) {
      return `Please confirm the verification email sent to ${email.trim()} before signing in.`;
    }
    if (lower.includes('invalid login credentials')) {
      return 'Invalid email or password. New here? Switch to Create Account below, or use Forgot Password.';
    }
    return rawMsg;
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (authMode === 'register' && !name.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (authMode === 'register' && password.trim().length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (authMode === 'login' && !password.trim()) {
      setAuthError('Please enter your password.');
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          authMode === 'login'
            ? { email: cleanEmail, password }
            : { name: name.trim(), email: cleanEmail, phone: phone.trim(), password }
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
        persistRememberedEmail(cleanEmail);
        if (photoManuallySet) {
          writeStoredMemberProfile(cleanEmail, { avatarUrl: photoDataUrl });
        }
        setPassword('');
        onLoginSuccess({
          ...(data as UserSession),
          avatarUrl: photoManuallySet ? photoDataUrl : (photoDataUrl || data.avatarUrl || ''),
          provider: 'email',
        });
        return;
      }

      if (data?.error && resp.status < 500 && resp.status !== 404) {
        setAuthError(formatAuthError(String(data.error)));
        return;
      }

      try {
        const fallbackSession = await tryDirectSupabase();
        if (fallbackSession?.token) {
          persistRememberedEmail(cleanEmail);
          if (photoManuallySet) {
            writeStoredMemberProfile(cleanEmail, { avatarUrl: photoDataUrl });
          }
          setPassword('');
          onLoginSuccess({
            ...fallbackSession,
            avatarUrl: photoManuallySet ? photoDataUrl : (photoDataUrl || fallbackSession.avatarUrl || ''),
          });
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
          persistRememberedEmail(cleanEmail);
          if (photoManuallySet) {
            writeStoredMemberProfile(cleanEmail, { avatarUrl: photoDataUrl });
          }
          setPassword('');
          onLoginSuccess({
            ...fallbackSession,
            avatarUrl: photoManuallySet ? photoDataUrl : (photoDataUrl || fallbackSession.avatarUrl || ''),
          });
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

  const handleForgotPassword = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Enter your email address first to reset your password.');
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
      if (resp.ok) {
        if (data.sent) {
          setResetMode('code');
          setResetCode('');
          setResetNewPass('');
        }
        setAuthNotice(
          data.message || `Password reset instructions sent to ${cleanEmail}. Check your inbox.`
        );
        return;
      }
      if (resp.status !== 404 && data?.error) {
        setAuthError(String(data.error));
        return;
      }
      await supabaseResetPassword(cleanEmail);
      setAuthNotice(`Password reset link sent to ${cleanEmail}. Please check your inbox.`);
    } catch (err) {
      try {
        await supabaseResetPassword(cleanEmail);
        setAuthNotice(`Password reset link sent to ${cleanEmail}. Please check your inbox.`);
      } catch (supaErr) {
        const msg =
          supaErr instanceof Error
            ? supaErr.message
            : err instanceof Error
            ? err.message
            : 'Unable to send password reset email.';
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConfirmResetCode = async () => {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (resetCode.trim().length < 6) {
      setAuthError('Enter the 6-digit verification code from your email.');
      return;
    }
    if (resetNewPass.trim().length < 8) {
      setAuthError('New password must be at least 8 characters.');
      return;
    }
    setAuthLoading(true);
    try {
      const resp = await fetch('/api/auth/customer-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: resetCode.trim(),
          newPassword: resetNewPass.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAuthError(data.error || 'Could not reset password. Please check your code.');
        return;
      }
      setResetMode('none');
      setResetCode('');
      setPassword(resetNewPass.trim());
      setResetNewPass('');
      setAuthMode('login');
      setAuthNotice(data.message || 'Password updated! Press Login to sign in.');
    } catch {
      setAuthError('Network error while resetting password.');
    } finally {
      setAuthLoading(false);
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    setAuthMode(next);
    setAuthError(null);
    setAuthNotice(null);
    setResetMode('none');
  };

  const inputWrapperClass = lightsOn
    ? 'bg-[#F3F8F4] border-white shadow-[inset_0_2px_5px_rgba(2,63,18,0.08),0_1px_0_rgba(255,255,255,0.95)] focus-within:border-[#0AA725]/60 focus-within:shadow-[0_0_0_3px_rgba(10,167,37,0.14)]'
    : 'bg-white/[0.06] border-white/10 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)] focus-within:border-[#4ADE80]/60 focus-within:shadow-[0_0_0_3px_rgba(74,222,128,0.16)]';

  const inputTextClass = lightsOn
    ? 'text-[#0F2414] placeholder:text-[#6B7F70]'
    : 'text-white placeholder:text-white/45';

  const iconColorClass = lightsOn ? 'text-[#55705C]' : 'text-emerald-200/70';

  return (
    <div
      className={`relative flex min-h-[calc(100vh-140px)] w-full items-center justify-center overflow-hidden px-4 py-8 sm:py-12 transition-colors duration-500 ${
        lightsOn
          ? 'bg-gradient-to-br from-[#EDF5EF] via-[#F6FBF7] to-[#E4F0E7]'
          : 'bg-gradient-to-br from-[#07110B] via-[#0B1710] to-[#040A06]'
      }`}
    >
      {/* Soft Sculpted Decorative Orbs matching the frosted aesthetic */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full transition-colors duration-500 ${
          lightsOn
            ? 'bg-gradient-to-br from-[#CBEAD2]/75 to-white/60 shadow-[16px_16px_42px_rgba(2,63,18,0.10),-12px_-12px_32px_rgba(255,255,255,0.9)]'
            : 'bg-gradient-to-br from-[#0AA725]/18 to-transparent border border-white/8 shadow-[0_0_80px_rgba(10,167,37,0.14)]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/3 -right-16 h-52 w-52 rounded-full transition-colors duration-500 ${
          lightsOn
            ? 'bg-gradient-to-tl from-[#BFE7C7]/70 to-[#F3FAF4]/80 shadow-[12px_12px_36px_rgba(2,63,18,0.09),-10px_-10px_28px_rgba(255,255,255,0.95)]'
            : 'bg-gradient-to-tl from-[#14532D]/30 to-transparent border border-white/8'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full transition-colors duration-500 ${
          lightsOn
            ? 'bg-gradient-to-tr from-[#D4EED9]/70 to-white/60 shadow-[10px_10px_30px_rgba(2,63,18,0.08)]'
            : 'bg-gradient-to-tr from-[#064E22]/25 to-transparent border border-white/5'
        }`}
      />

      {/* Centered Sculpted Glass Login Card */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className={`relative z-10 w-full max-w-[432px] overflow-hidden rounded-[32px] border px-6 pb-7 pt-0 transition-all duration-500 ${
          lightsOn
            ? 'border-white/90 bg-white/82 backdrop-blur-xl shadow-[0_24px_60px_rgba(2,63,18,0.14),inset_0_1px_0_rgba(255,255,255,1)] text-[#0F2414]'
            : 'border-white/12 bg-[#0F1B13]/88 backdrop-blur-xl shadow-[0_28px_72px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] text-white'
        }`}
      >
        {/* Top-Right Moon / Sun Quick Light Toggle */}
        <button
          type="button"
          onClick={() => setLightsOn((prev) => !prev)}
          aria-label={lightsOn ? 'Dim room lights' : 'Turn room lights on'}
          title={lightsOn ? 'Turn lights off' : 'Turn lights on'}
          className={`absolute right-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-2xl border transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0AA725] ${
            lightsOn
              ? 'border-white bg-[#F3F8F4] text-[#0F2414] shadow-[4px_4px_12px_rgba(2,63,18,0.10),-4px_-4px_10px_rgba(255,255,255,0.95)] hover:bg-white'
              : 'border-white/15 bg-white/10 text-[#FACC15] shadow-[0_4px_14px_rgba(0,0,0,0.45)] hover:bg-white/16'
          }`}
        >
          {lightsOn ? <Moon className="h-4.5 w-4.5" /> : <Sun className="h-4.5 w-4.5" />}
        </button>

        {/* Hanging Emerald Pendant Lamp with Pull Chain & Warm Light Beam */}
        <PullChainLamp
          lightsOn={lightsOn}
          onToggle={() => setLightsOn((prev) => !prev)}
          compact
        />

        {/* Softly Sculpted Center Profile Photo / Brand Emblem Upload Button */}
        <div className="relative z-10 mt-1 flex flex-col items-center">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelect}
            className="hidden"
            aria-label="Upload profile photo"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            aria-label={photoDataUrl ? 'Change profile photo' : 'Upload profile photo'}
            title={photoDataUrl ? 'Change profile photo' : 'Upload profile photo'}
            className="group relative flex h-24 w-24 items-center justify-center rounded-[28px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0AA725]"
          >
            <div
              className={`flex h-24 w-24 items-center justify-center overflow-hidden rounded-[28px] border transition-all duration-300 group-hover:scale-[1.03] ${
                lightsOn
                  ? 'border-white bg-gradient-to-br from-white via-[#F6FBF7] to-[#E5F2E8] shadow-[10px_12px_24px_rgba(2,63,18,0.12),-8px_-8px_20px_rgba(255,255,255,0.95)]'
                  : 'border-emerald-400/25 bg-gradient-to-br from-[#13331F] to-[#0A1E12] shadow-[0_14px_28px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)]'
              }`}
            >
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="Selected profile photo"
                  className="h-full w-full object-cover"
                />
              ) : !logoError ? (
                <img
                  src="/assets/extracted/logo_leaf.png"
                  alt="Karar Matab emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-14 w-14 object-contain drop-shadow-[0_6px_12px_rgba(10,167,37,0.22)]"
                />
              ) : (
                <Leaf
                  className={`h-11 w-11 ${lightsOn ? 'text-[#0AA725]' : 'text-[#4ADE80]'}`}
                  aria-hidden="true"
                />
              )}
            </div>
            <span
              aria-hidden="true"
              className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#0AA725] text-white shadow-md transition-transform duration-200 group-hover:scale-110"
            >
              <Camera className="h-3.5 w-3.5" />
            </span>
          </button>

          <div className="mt-2.5 flex items-center gap-2 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className={`hover:underline cursor-pointer ${
                lightsOn ? 'text-[#026B1C]' : 'text-[#86EFAC]'
              }`}
            >
              {photoDataUrl ? 'Change Photo' : 'Upload Profile Photo'}
            </button>
            {photoDataUrl && (
              <>
                <span aria-hidden="true" className={lightsOn ? 'text-gray-300' : 'text-white/25'}>
                  ·
                </span>
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className={`hover:underline cursor-pointer ${
                    lightsOn ? 'text-gray-500 hover:text-red-600' : 'text-white/55 hover:text-red-300'
                  }`}
                >
                  Remove
                </button>
              </>
            )}
          </div>

          {photoError && (
            <p className="mt-1.5 text-[11px] font-semibold text-red-600">{photoError}</p>
          )}
        </div>

        {/* Heading & Subtitle */}
        <div className="relative z-10 mt-4 text-center">
          <h1
            className={`text-2xl sm:text-[26px] font-extrabold tracking-tight ${
              lightsOn ? 'text-[#0D2112]' : 'text-white'
            }`}
          >
            {authMode === 'login' ? 'Welcome Back' : 'Create Account'}
          </h1>
          <p
            className={`mt-1 text-xs sm:text-[13px] font-medium tracking-[0.06em] ${
              lightsOn ? 'text-[#5A6F60]' : 'text-emerald-100/65'
            }`}
          >
            {authMode === 'login'
              ? 'Sign in to continue'
              : 'Join Karar Matab to continue'}
          </p>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="relative z-10 mt-6 space-y-3.5">
          <AnimatePresence initial={false}>
            {authMode === 'register' && (
              <motion.div
                key="register-extra"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-3.5 overflow-hidden"
              >
                <div className={`flex h-12 items-center gap-3 rounded-2xl border px-4 transition-all ${inputWrapperClass}`}>
                  <User className={`h-4.5 w-4.5 shrink-0 ${iconColorClass}`} />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name"
                    aria-label="Full Name"
                    className={`w-full bg-transparent text-sm font-medium focus:outline-none ${inputTextClass}`}
                  />
                </div>
                <div className={`flex h-12 items-center gap-3 rounded-2xl border px-4 transition-all ${inputWrapperClass}`}>
                  <Phone className={`h-4.5 w-4.5 shrink-0 ${iconColorClass}`} />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone / WhatsApp (optional)"
                    aria-label="Phone or WhatsApp"
                    className={`w-full bg-transparent text-sm font-medium focus:outline-none ${inputTextClass}`}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Email Field */}
          <div className={`flex h-12 items-center gap-3 rounded-2xl border px-4 transition-all ${inputWrapperClass}`}>
            <Mail className={`h-4.5 w-4.5 shrink-0 ${iconColorClass}`} />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              aria-label="Email address"
              className={`w-full bg-transparent text-sm font-medium focus:outline-none ${inputTextClass}`}
            />
          </div>

          {/* Password Field with Visibility Toggle */}
          <div className={`flex h-12 items-center gap-3 rounded-2xl border px-4 transition-all ${inputWrapperClass}`}>
            <Lock className={`h-4.5 w-4.5 shrink-0 ${iconColorClass}`} />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={authMode === 'register' ? 8 : 1}
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authMode === 'register' ? 'Password (min 8 characters)' : 'Password'}
              aria-label="Password"
              className={`w-full bg-transparent text-sm font-medium focus:outline-none ${inputTextClass}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                lightsOn
                  ? 'text-[#55705C] hover:bg-black/5'
                  : 'text-emerald-200/70 hover:bg-white/10'
              }`}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {/* Remember Me & Forgot Password */}
          {authMode === 'login' && resetMode === 'none' && (
            <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-xs">
              <button
                type="button"
                role="checkbox"
                aria-checked={rememberMe}
                onClick={() => setRememberMe((prev) => !prev)}
                className="inline-flex items-center gap-2 font-medium cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={`flex h-4.5 w-4.5 items-center justify-center rounded-md border transition-colors ${
                    rememberMe
                      ? 'border-[#0AA725] bg-gradient-to-br from-[#16C63B] to-[#024414] text-white shadow-xs'
                      : lightsOn
                      ? 'border-gray-300 bg-white'
                      : 'border-white/25 bg-white/10'
                  }`}
                >
                  {rememberMe && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span className={lightsOn ? 'text-[#2C4032]' : 'text-emerald-100/80'}>
                  Remember Me
                </span>
              </button>

              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={authLoading}
                className={`font-bold hover:underline cursor-pointer disabled:opacity-50 ${
                  lightsOn ? 'text-[#026B1C]' : 'text-[#4ADE80]'
                }`}
              >
                Forgot Password?
              </button>
            </div>
          )}

          {/* Inline 6-Digit Email Password Reset Code Box */}
          {authMode === 'login' && resetMode === 'code' && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                lightsOn
                  ? 'border-emerald-200 bg-[#EFF8F1]'
                  : 'border-emerald-700/50 bg-emerald-950/50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className={`font-bold ${lightsOn ? 'text-[#024414]' : 'text-[#86EFAC]'}`}>
                  Enter 6-Digit Email Code
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode('none');
                    setAuthError(null);
                  }}
                  className={`font-semibold cursor-pointer ${
                    lightsOn ? 'text-gray-500 hover:text-gray-800' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Cancel
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                className={`w-full rounded-xl border px-3 py-2 text-xs font-bold tracking-widest focus:border-[#0AA725] focus:outline-none ${
                  lightsOn
                    ? 'border-emerald-200 bg-white text-[#0F2414]'
                    : 'border-white/15 bg-black/30 text-white'
                }`}
              />
              <input
                type="password"
                minLength={8}
                value={resetNewPass}
                onChange={(e) => setResetNewPass(e.target.value)}
                placeholder="New password (min 8 characters)"
                className={`w-full rounded-xl border px-3 py-2 text-xs focus:border-[#0AA725] focus:outline-none ${
                  lightsOn
                    ? 'border-emerald-200 bg-white text-[#0F2414]'
                    : 'border-white/15 bg-black/30 text-white'
                }`}
              />
              <button
                type="button"
                disabled={authLoading}
                onClick={handleConfirmResetCode}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0AA725] py-2.5 text-xs font-bold text-white hover:bg-[#088a1e] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update Password'}
              </button>
            </div>
          )}

          {/* Error & Notice Messages */}
          {authError && (
            <p className="flex items-start gap-2 rounded-xl border border-red-200/70 bg-red-50/90 px-3 py-2 text-xs font-semibold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </p>
          )}
          {authNotice && (
            <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-semibold text-[#025E18]">
              <Check className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </p>
          )}

          {/* Signature Glossy Gradient Login CTA with Circular Trailing Arrow */}
          {resetMode === 'none' && (
            <motion.button
              type="submit"
              whileTap={{ scale: 0.985 }}
              disabled={authLoading}
              className="relative mt-1 flex h-12 sm:h-[52px] w-full items-center justify-center rounded-full bg-gradient-to-r from-[#0AA725] via-[#078020] to-[#024414] px-6 text-sm sm:text-[15px] font-extrabold text-white shadow-[0_14px_28px_rgba(10,167,37,0.34),inset_0_1px_1px_rgba(255,255,255,0.45)] hover:brightness-105 transition-all disabled:opacity-65 cursor-pointer"
            >
              {authLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <span>{authMode === 'login' ? 'Login' : 'Create Account'}</span>
                  <span className="absolute right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/18 border border-white/20">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </>
              )}
            </motion.button>
          )}
        </form>

        {/* Hairline Divider & Mode Switcher */}
        <div className="relative z-10 mt-6">
          <div className="flex items-center gap-3">
            <span className={`h-[1px] flex-1 ${lightsOn ? 'bg-[#D3E0D6]' : 'bg-white/12'}`} />
            <span
              className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${
                lightsOn ? 'text-[#6A8070]' : 'text-white/45'
              }`}
            >
              or
            </span>
            <span className={`h-[1px] flex-1 ${lightsOn ? 'bg-[#D3E0D6]' : 'bg-white/12'}`} />
          </div>

          <div className="mt-4 text-center text-xs">
            {authMode === 'login' ? (
              <p className={lightsOn ? 'text-[#4D6353]' : 'text-emerald-100/70'}>
                New to Karar Matab?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`font-bold hover:underline cursor-pointer ${
                    lightsOn ? 'text-[#025E18]' : 'text-[#4ADE80]'
                  }`}
                >
                  Create Account
                </button>
              </p>
            ) : (
              <p className={lightsOn ? 'text-[#4D6353]' : 'text-emerald-100/70'}>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`font-bold hover:underline cursor-pointer ${
                    lightsOn ? 'text-[#025E18]' : 'text-[#4ADE80]'
                  }`}
                >
                  Sign In
                </button>
              </p>
            )}
          </div>

          {onBackHome && (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={onBackHome}
                className={`text-[11px] font-semibold hover:underline cursor-pointer ${
                  lightsOn ? 'text-[#5A7060]' : 'text-white/55'
                }`}
              >
                Back to Storefront
              </button>
            </div>
          )}

          {/* Quiet Footer Motto */}
          <p
            className={`mt-5 text-center text-[10px] font-semibold tracking-[0.22em] uppercase ${
              lightsOn ? 'text-[#738A78]' : 'text-white/40'
            }`}
          >
            Pure Herbs · Trusted Care · Delivered
          </p>
        </div>
      </motion.div>
    </div>
  );
};
