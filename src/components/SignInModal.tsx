import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Smartphone,
  UserPlus,
  X,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { UserSession } from '../types/store';
import { PullChainLamp } from './PullChainLamp';
import { SignInLogoSplash } from './SignInLogoSplash';
import { ClaimRewardButton } from './ClaimRewardButton';
import {
  supabase,
  supabaseGetGoogleOAuthUrl,
  supabaseResetPassword,
  supabaseSignIn,
  supabaseSignUp,
} from '../lib/supabase';

interface SavedQuickAccount {
  name: string;
  email: string;
  color: string;
}

interface SignInModalProps {
  isOpen: boolean;
  session: UserSession | null;
  onClose: () => void;
  onLoginSuccess: (user: UserSession) => void;
  onLogout: () => void;
  onOpenDashboard: () => void;
}

const SAVED_ACCOUNTS_KEY = 'km_quick_accounts_v1';
const AVATAR_COLORS = ['#0AA725', '#024414', '#16A34A', '#0D9488'];

const readSavedAccounts = (): SavedQuickAccount[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.email === 'string' && x.email.includes('@'))
      .map((x, idx) => ({
        name: String(x.name || String(x.email).split('@')[0]),
        email: String(x.email),
        color: String(x.color || AVATAR_COLORS[idx % AVATAR_COLORS.length]),
      }));
  } catch {
    return [];
  }
};

const writeSavedAccount = (user: UserSession) => {
  if (typeof window === 'undefined' || user.role === 'admin') return;
  try {
    const existing = readSavedAccounts().filter(
      (a) => a.email.toLowerCase() !== user.email.toLowerCase()
    );
    const next: SavedQuickAccount[] = [
      {
        name: user.name || user.email.split('@')[0],
        email: user.email,
        color: AVATAR_COLORS[existing.length % AVATAR_COLORS.length],
      },
      ...existing,
    ].slice(0, 3);
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
};

export const SignInModal: React.FC<SignInModalProps> = ({
  isOpen,
  session,
  onClose,
  onLoginSuccess,
  onLogout,
  onOpenDashboard,
}) => {
  const [activeProvider, setActiveProvider] = useState<'google' | 'apple' | 'phone' | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedQuickAccount[]>([]);
  const [lightsOn, setLightsOn] = useState(true);
  const [resetMode, setResetMode] = useState<'none' | 'code'>('none');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googlePopupBlockedUrl, setGooglePopupBlockedUrl] = useState<string | null>(null);
  const [googleSetupInfo, setGoogleSetupInfo] = useState<{
    supabaseCallbackUrl: string;
    directCallbackUrl: string;
    appOrigin: string;
  } | null>(null);
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const isSignedIn = Boolean(session?.token);

  const stopGooglePopupMonitor = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const resetGoogleUiState = useCallback(() => {
    stopGooglePopupMonitor();
    if (popupRef.current && !popupRef.current.closed) {
      try {
        popupRef.current.close();
      } catch {
        // ignore cross-window close errors
      }
    }
    popupRef.current = null;
    setGoogleError(null);
    setGooglePopupBlockedUrl(null);
    setGoogleSetupInfo(null);
    setCopiedUrlKey(null);
  }, [stopGooglePopupMonitor]);

  const finishGoogleSession = useCallback(
    (userSession: UserSession) => {
      stopGooglePopupMonitor();
      popupRef.current = null;
      writeSavedAccount(userSession);
      setSavedAccounts(readSavedAccounts());
      setActiveProvider(null);
      setGoogleError(null);
      setGooglePopupBlockedUrl(null);
      setGoogleSetupInfo(null);
      setEmailFormOpen(false);
      setPickerOpen(false);
      onLoginSuccess(userSession);
    },
    [onLoginSuccess, stopGooglePopupMonitor]
  );

  useEffect(() => {
    if (isOpen) {
      setSavedAccounts(readSavedAccounts());
      setPickerOpen(false);
      setActiveProvider(null);
      setFormError(null);
      setFormNotice(null);
      setResetMode('none');
      setResetCode('');
      setResetNewPass('');
      resetGoogleUiState();
    } else {
      setPickerOpen(false);
      setActiveProvider(null);
      setEmailFormOpen(false);
      setFormError(null);
      setFormNotice(null);
      setResetMode('none');
      setResetCode('');
      setResetNewPass('');
      resetGoogleUiState();
    }
  }, [isOpen, resetGoogleUiState]);

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;
      const msg = event.data as Record<string, any> | null;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        stopGooglePopupMonitor();
        setActiveProvider('google');
        setGoogleError(null);
        try {
          const resp = await fetch('/api/auth/google/complete', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data?.token) {
            throw new Error(data?.error || 'Could not complete Google sign-in.');
          }
          finishGoogleSession(data as UserSession);
        } catch (err) {
          setActiveProvider(null);
          setGoogleError(err instanceof Error ? err.message : 'Google sign-in failed.');
        }
        return;
      }

      if (msg.type === 'OAUTH_AUTH_ERROR') {
        stopGooglePopupMonitor();
        popupRef.current = null;
        setActiveProvider(null);
        setGoogleError(String(msg.error || 'Google sign-in was cancelled or failed.'));
        return;
      }

      if (msg.type === 'SUPABASE_OAUTH_CALLBACK') {
        stopGooglePopupMonitor();
        popupRef.current = null;
        if (msg.error) {
          setActiveProvider(null);
          setGoogleError(String(msg.error));
          return;
        }
        setActiveProvider('google');
        setGoogleError(null);
        try {
          let supaSession = null;
          if (typeof msg.code === 'string' && msg.code) {
            const exchanged = await supabase.auth.exchangeCodeForSession(msg.code);
            if (exchanged.error) throw exchanged.error;
            supaSession = exchanged.data.session;
          } else if (typeof msg.access_token === 'string' && msg.access_token) {
            const setRes = await supabase.auth.setSession({
              access_token: msg.access_token,
              refresh_token: typeof msg.refresh_token === 'string' ? msg.refresh_token : '',
            });
            if (setRes.error) throw setRes.error;
            supaSession = setRes.data.session;
          }
          if (!supaSession?.access_token || !supaSession.user?.email) {
            throw new Error('Could not verify your Google account session.');
          }

          const exchangeResp = await fetch('/api/auth/supabase-exchange', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${supaSession.access_token}`,
            },
            body: JSON.stringify({ refreshToken: supaSession.refresh_token || '' }),
          });
          const exchangeData = await exchangeResp.json().catch(() => null);
          if (exchangeResp.ok && exchangeData?.token) {
            finishGoogleSession(exchangeData as UserSession);
            return;
          }

          const meta = supaSession.user.user_metadata || {};
          const email = String(supaSession.user.email).trim().toLowerCase();
          finishGoogleSession({
            id: 1,
            name: String(meta.full_name || meta.name || email.split('@')[0]),
            email,
            phone: String(meta.phone || ''),
            role: 'customer',
            token: supaSession.access_token,
          });
        } catch (err) {
          setActiveProvider(null);
          setGoogleError(err instanceof Error ? err.message : 'Google sign-in failed.');
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopGooglePopupMonitor();
    };
  }, [finishGoogleSession, stopGooglePopupMonitor]);

  const openCenteredPopup = (url: string): Window | null => {
    const width = 500;
    const height = 640;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const features = `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`;
    return window.open(url, 'karar_matab_google_oauth', features);
  };

  const watchPopupWindow = (popup: Window) => {
    popupRef.current = popup;
    stopGooglePopupMonitor();
    pollTimerRef.current = window.setInterval(() => {
      if (!popupRef.current || popupRef.current.closed) {
        stopGooglePopupMonitor();
        popupRef.current = null;
        setActiveProvider((prev) => (prev === 'google' ? null : prev));
      }
    }, 450);
  };

  const handleGoogleSignIn = async () => {
    setEmailFormOpen(false);
    setPickerOpen(false);
    setFormError(null);
    setFormNotice(null);
    setGoogleError(null);
    setGooglePopupBlockedUrl(null);
    setGoogleSetupInfo(null);
    setActiveProvider('google');

    try {
      const resp = await fetch('/api/auth/google/url', { cache: 'no-store' });
      const data = (await resp.json().catch(() => ({}))) as {
        mode?: 'direct' | 'supabase' | 'unconfigured';
        url?: string;
        callbackUrl?: string;
        supabaseCallbackUrl?: string;
        directCallbackUrl?: string;
        appOrigin?: string;
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'Could not initialize Google Sign-In.');
      }

      if (data.mode === 'direct' && data.url) {
        const popup = openCenteredPopup(data.url);
        if (!popup || popup.closed) {
          setActiveProvider(null);
          setGooglePopupBlockedUrl(data.url);
          return;
        }
        watchPopupWindow(popup);
        return;
      }

      if (data.mode === 'supabase' && data.callbackUrl) {
        const supaUrl = await supabaseGetGoogleOAuthUrl(data.callbackUrl);
        const popup = openCenteredPopup(supaUrl);
        if (!popup || popup.closed) {
          setActiveProvider(null);
          setGooglePopupBlockedUrl(supaUrl);
          return;
        }
        watchPopupWindow(popup);
        return;
      }

      setActiveProvider(null);
      setGoogleSetupInfo({
        supabaseCallbackUrl:
          data.supabaseCallbackUrl || 'https://ybmatmeuphniqvaksemz.supabase.co/auth/v1/callback',
        directCallbackUrl:
          data.directCallbackUrl || `${window.location.origin}/api/auth/google/direct-callback`,
        appOrigin: data.appOrigin || window.location.origin,
      });
    } catch (err) {
      setActiveProvider(null);
      setGoogleError(err instanceof Error ? err.message : 'Unable to start Google Sign-In.');
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrlKey(key);
      window.setTimeout(() => setCopiedUrlKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleProviderClick = (provider: 'google' | 'apple' | 'phone') => {
    if (isSignedIn) {
      if (provider === 'google') {
        onOpenDashboard();
        onClose();
      }
      return;
    }
    if (provider === 'google') {
      void handleGoogleSignIn();
      return;
    }
    setEmailFormOpen(false);
    setFormError(null);
    setFormNotice(null);
    setGoogleError(null);
    setGooglePopupBlockedUrl(null);
    setGoogleSetupInfo(null);
    setActiveProvider(provider);
    setPickerOpen(true);
  };

  const handlePickSavedAccount = (acct: SavedQuickAccount) => {
    setPickerOpen(false);
    setFormError(null);
    setFormNotice(null);
    setActiveProvider(null);
    setEmailMode('login');
    setEmailInput(acct.email);
    setPasswordInput('');
    setResetMode('none');
    setEmailFormOpen(true);
  };

  const handleOpenCreateAccount = () => {
    setPickerOpen(false);
    setFormError(null);
    setFormNotice(null);
    setActiveProvider(null);
    setResetMode('none');
    setEmailMode('register');
    setEmailFormOpen(true);
  };

  const tryDirectSupabaseAuth = async (): Promise<UserSession | null> => {
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanPassword = passwordInput.trim();
    if (emailMode === 'login') {
      const authData = await supabaseSignIn(cleanEmail, cleanPassword);
      if (authData.user && authData.session?.access_token) {
        const meta = authData.user.user_metadata || {};
        return {
          id: 1,
          name: String(meta.name || cleanEmail.split('@')[0]),
          email: cleanEmail,
          phone: String(meta.phone || ''),
          role: 'customer',
          token: authData.session.access_token,
        };
      }
      return null;
    }

    const signUpData = await supabaseSignUp(nameInput.trim(), cleanEmail, cleanPassword, phoneInput.trim());
    if (signUpData.user && Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please switch to Sign In.');
    }
    if (signUpData.user && signUpData.session?.access_token) {
      return {
        id: 1,
        name: nameInput.trim(),
        email: cleanEmail,
        phone: phoneInput.trim(),
        role: 'customer',
        token: signUpData.session.access_token,
      };
    }
    if (signUpData.user) {
      throw new Error(
        `Account created! Please check ${cleanEmail} and click the confirmation link before signing in.`
      );
    }
    return null;
  };

  const formatAuthError = (rawMsg: string): string => {
    const lower = rawMsg.toLowerCase();
    if (lower.includes('email not confirmed')) {
      return `Please confirm the verification email sent to ${emailInput.trim()} before signing in.`;
    }
    if (lower.includes('invalid login credentials')) {
      return 'Invalid email or password. New here? Click Create Account above, or use Forgot password below.';
    }
    return rawMsg;
  };

  const handleForgotPassword = async () => {
    setFormError(null);
    setFormNotice(null);
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Enter your email address above first to reset your password.');
      return;
    }
    setFormLoading(true);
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
        setFormNotice(
          data.message ||
            `Password reset instructions sent to ${cleanEmail}. Check your inbox.`
        );
        return;
      }
      if (resp.status !== 404 && data?.error) {
        setFormError(String(data.error));
        return;
      }
      await supabaseResetPassword(cleanEmail);
      setFormNotice(`Password reset link sent to ${cleanEmail}. Please check your inbox.`);
    } catch (err) {
      try {
        await supabaseResetPassword(cleanEmail);
        setFormNotice(`Password reset link sent to ${cleanEmail}. Please check your inbox.`);
      } catch (supaErr) {
        const msg =
          supaErr instanceof Error
            ? supaErr.message
            : err instanceof Error
            ? err.message
            : 'Unable to send password reset email.';
        setFormError(msg);
      }
    } finally {
      setFormLoading(false);
    }
  };

  const handleConfirmResetCode = async () => {
    setFormError(null);
    setFormNotice(null);
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!resetCode.trim() || resetCode.trim().length < 6) {
      setFormError('Enter the 6-digit verification code from your email.');
      return;
    }
    if (resetNewPass.trim().length < 8) {
      setFormError('New password must be at least 8 characters.');
      return;
    }
    setFormLoading(true);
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
        setFormError(data.error || 'Could not reset password. Please check your code.');
        return;
      }
      setResetMode('none');
      setResetCode('');
      setPasswordInput(resetNewPass.trim());
      setResetNewPass('');
      setEmailMode('login');
      setFormNotice(data.message || 'Password updated! Click Sign In Now to log in.');
    } catch {
      setFormError('Network error while resetting password.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormNotice(null);
    if (emailMode === 'register' && passwordInput.trim().length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    if (emailMode === 'login' && !passwordInput.trim()) {
      setFormError('Please enter your password.');
      return;
    }
    setFormLoading(true);
    try {
      const endpoint = emailMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        emailMode === 'login'
          ? { email: emailInput.trim(), password: passwordInput }
          : {
              name: nameInput.trim(),
              email: emailInput.trim(),
              phone: phoneInput.trim(),
              password: passwordInput,
            };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
        const userSession = data as UserSession;
        writeSavedAccount(userSession);
        setSavedAccounts(readSavedAccounts());
        setEmailFormOpen(false);
        setPasswordInput('');
        onLoginSuccess(userSession);
        return;
      }

      // If server returned an explicit JSON validation/auth rejection (400/401/403/409/429), show it directly
      if (data?.error && resp.status < 500 && resp.status !== 404) {
        setFormError(formatAuthError(String(data.error)));
        return;
      }

      // If API route failed on Vercel/serverless (404, 5xx, or non-JSON), fall back to direct Supabase Auth
      try {
        const fallbackSession = await tryDirectSupabaseAuth();
        if (fallbackSession?.token) {
          writeSavedAccount(fallbackSession);
          setSavedAccounts(readSavedAccounts());
          setEmailFormOpen(false);
          setPasswordInput('');
          onLoginSuccess(fallbackSession);
          return;
        }
      } catch (supaErr) {
        const msg = supaErr instanceof Error ? supaErr.message : '';
        if (msg) {
          setFormError(formatAuthError(msg));
        } else {
          setFormError(
            emailMode === 'login'
              ? 'Invalid email or password.'
              : 'Could not create account. Please try again.'
          );
        }
        return;
      }

      setFormError(
        data?.error ||
          (emailMode === 'login'
            ? 'Invalid email or password.'
            : 'Could not create account. Please check your details and try again.')
      );
    } catch {
      try {
        const fallbackSession = await tryDirectSupabaseAuth();
        if (fallbackSession?.token) {
          writeSavedAccount(fallbackSession);
          setSavedAccounts(readSavedAccounts());
          setEmailFormOpen(false);
          setPasswordInput('');
          onLoginSuccess(fallbackSession);
          return;
        }
      } catch (supaErr) {
        const msg = supaErr instanceof Error ? supaErr.message : '';
        if (msg) {
          setFormError(formatAuthError(msg));
          return;
        }
      }
      setFormError('Could not connect to authentication server.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleSignOutClick = () => {
    setPickerOpen(false);
    setActiveProvider(null);
    setEmailFormOpen(false);
    onLogout();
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
          className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-[4px] p-4 transition-colors duration-400 ${
            lightsOn ? 'bg-black/40' : 'bg-black/75'
          }`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className={`relative w-full max-w-[372px] max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-[28px] border px-6 pb-6 pt-0 text-center shadow-[0_24px_64px_rgba(0,0,0,0.28)] transition-colors duration-400 ${
              lightsOn
                ? 'border-[#E6E0D0] bg-[#FAF8F2] text-[#111827]'
                : 'border-white/10 bg-[#121416] text-white'
            }`}
          >
            {/* Blurred centered brand emblem loader while authenticating */}
            <SignInLogoSplash
              open={!isSignedIn && formLoading}
              variant="translucent"
              contained
            />
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className={`absolute right-4 top-4 z-30 flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                lightsOn
                  ? 'bg-black/5 text-gray-500 hover:bg-black/10'
                  : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {/* Interactive Hanging Emerald Lamp with Pull Chain */}
            <PullChainLamp
              lightsOn={lightsOn}
              onToggle={() => setLightsOn((prev) => !prev)}
              compact
            />

            {/* Title & Dynamic Signed-In Subtitle */}
            <h2
              className={`relative z-10 mt-1 text-lg sm:text-xl font-extrabold tracking-tight transition-colors duration-300 ${
                lightsOn ? 'text-[#111827]' : 'text-white'
              }`}
            >
              Sign in to Karar Matab
            </h2>
            <div className="relative z-10 mt-1 min-h-[20px]">
              <AnimatePresence mode="wait">
                <motion.p
                  key={isSignedIn ? `signed-${session?.email}` : 'signed-out'}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className={`text-xs font-medium truncate transition-colors duration-300 ${
                    lightsOn ? 'text-gray-500' : 'text-white/60'
                  }`}
                >
                  {isSignedIn
                    ? `Signed in as ${session?.email}`
                    : 'Herbal care & orders synced with you.'}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Primary Stacked Auth Buttons (Matching Video Choreography) */}
            <div className="mt-5 space-y-2.5">
              {/* Row 1: Google / Morphs into Loader -> Green Signed In Pill */}
              <motion.button
                type="button"
                layout
                whileTap={{ scale: 0.98 }}
                onClick={() => handleProviderClick('google')}
                className={`flex h-11 w-full items-center justify-center gap-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer ${
                  isSignedIn || activeProvider === 'google'
                    ? 'bg-[#0AA725] text-white shadow-[0_10px_24px_rgba(10,167,37,0.28)]'
                    : lightsOn
                    ? 'border border-gray-200 bg-white text-[#111827] hover:bg-gray-50'
                    : 'border border-white/15 bg-white/8 text-white hover:bg-white/14'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {activeProvider === 'google' ? (
                    <motion.span
                      key="google-spin"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.7 }}
                      className="inline-flex items-center justify-center"
                    >
                      <Loader2 className="h-4 w-4 animate-spin text-white" />
                    </motion.span>
                  ) : isSignedIn ? (
                    <motion.span
                      key="google-signed-in"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Check className="h-4 w-4 stroke-[3]" />
                      <span>Signed in</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="google-idle"
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className="inline-flex items-center gap-2"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              {/* Row 2: Apple Quick Sign-In */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={isSignedIn}
                onClick={() => handleProviderClick('apple')}
                className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-xs sm:text-[13px] font-bold transition-all ${
                  isSignedIn || activeProvider === 'google'
                    ? 'opacity-45 cursor-default'
                    : activeProvider === 'apple'
                    ? 'bg-[#0AA725] border-[#0AA725] text-white'
                    : lightsOn
                    ? 'border-gray-200 bg-white text-[#111827] hover:bg-gray-50 cursor-pointer'
                    : 'border-white/15 bg-white/8 text-white hover:bg-white/14 cursor-pointer'
                }`}
              >
                {activeProvider === 'apple' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-white" />
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                    </svg>
                    <span>Continue with Apple</span>
                  </>
                )}
              </motion.button>

              {/* Row 3: Quick Phone / Guest Shopper */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={isSignedIn}
                onClick={() => handleProviderClick('phone')}
                className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-xs sm:text-[13px] font-bold transition-all ${
                  isSignedIn || (activeProvider && activeProvider !== 'phone')
                    ? 'opacity-45 cursor-default'
                    : activeProvider === 'phone'
                    ? 'bg-[#0AA725] border-[#0AA725] text-white'
                    : lightsOn
                    ? 'border-gray-200 bg-white text-[#111827] hover:bg-gray-50 cursor-pointer'
                    : 'border-white/15 bg-white/8 text-white hover:bg-white/14 cursor-pointer'
                }`}
              >
                {activeProvider === 'phone' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-white" />
                ) : (
                  <>
                    <Smartphone className="h-4 w-4" />
                    <span>Continue with Phone</span>
                  </>
                )}
              </motion.button>

              {/* "or" Hairline Divider */}
              <div className="flex items-center gap-3 py-1">
                <span className={`h-[1px] flex-1 ${lightsOn ? 'bg-gray-200' : 'bg-white/12'}`} />
                <span className={`text-[11px] font-semibold uppercase tracking-wider ${lightsOn ? 'text-gray-400' : 'text-white/45'}`}>
                  or
                </span>
                <span className={`h-[1px] flex-1 ${lightsOn ? 'bg-gray-200' : 'bg-white/12'}`} />
              </div>

              {/* Row 4: Dark / Bright Pill "Continue with email" */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={isSignedIn}
                onClick={() => {
                  setFormError(null);
                  setGoogleError(null);
                  setGooglePopupBlockedUrl(null);
                  setGoogleSetupInfo(null);
                  setEmailFormOpen((prev) => !prev);
                }}
                className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all ${
                  isSignedIn
                    ? 'bg-gray-400/55 text-white cursor-default'
                    : lightsOn
                    ? 'bg-[#111517] text-white hover:bg-black shadow-sm cursor-pointer'
                    : 'bg-[#0AA725] text-white hover:bg-[#10b92e] shadow-[0_8px_20px_rgba(10,167,37,0.3)] cursor-pointer'
                }`}
              >
                <Mail className="h-4 w-4" />
                <span>Continue with email</span>
              </motion.button>
            </div>

            {/* Google OAuth Status / Popup Fallback / One-Time Setup Guide */}
            <AnimatePresence>
              {!isSignedIn && (googleError || googlePopupBlockedUrl || googleSetupInfo) && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className={`mt-3 rounded-xl border p-3 text-left text-[11px] leading-relaxed ${
                    lightsOn
                      ? 'border-[#E6E0D0] bg-white text-[#111827]'
                      : 'border-white/15 bg-white/8 text-white'
                  }`}
                >
                  {googleError && (
                    <div className="flex items-start gap-2 text-red-500 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{googleError}</span>
                    </div>
                  )}

                  {googlePopupBlockedUrl && (
                    <div className="space-y-2">
                      <p className="font-bold">
                        Browser blocked the automatic popup. Click below to open Sign in with Google:
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const targetUrl = googlePopupBlockedUrl;
                          const popup = openCenteredPopup(targetUrl);
                          if (popup && !popup.closed) {
                            setGooglePopupBlockedUrl(null);
                            setActiveProvider('google');
                            watchPopupWindow(popup);
                          } else {
                            setGoogleError('Please allow popups for this site in your browser settings and try again.');
                          }
                        }}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0AA725] hover:bg-[#088a1e] py-2 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Google Sign-In</span>
                      </button>
                    </div>
                  )}

                  {googleSetupInfo && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">
                          Google Sign-In Setup Required
                        </span>
                        <button
                          type="button"
                          onClick={() => setGoogleSetupInfo(null)}
                          className="text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                      <p className="opacity-80">
                        Enable Google Sign-In once using either option below so clicking Continue with Google opens Google&apos;s real sign-in page:
                      </p>
                      <div className="space-y-1.5 rounded-lg bg-black/5 dark:bg-black/30 p-2">
                        <p className="font-bold">Option 1 — Supabase Google Provider:</p>
                        <p className="opacity-75">
                          Supabase Dashboard → Authentication → Providers → Google (add Client ID &amp; Secret). Authorized Redirect URI:
                        </p>
                        <div className="flex items-center justify-between gap-1.5 rounded bg-black/5 px-2 py-1 font-mono text-[10px]">
                          <span className="truncate">{googleSetupInfo.supabaseCallbackUrl}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText('supa', googleSetupInfo.supabaseCallbackUrl)}
                            className="shrink-0 inline-flex items-center gap-1 font-sans font-bold text-[#0AA725] cursor-pointer"
                          >
                            {copiedUrlKey === 'supa' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5 rounded-lg bg-black/5 dark:bg-black/30 p-2">
                        <p className="font-bold">Option 2 — Direct Google OAuth Secrets:</p>
                        <p className="opacity-75">
                          Add GOOGLE_CLIENT_ID &amp; GOOGLE_CLIENT_SECRET in Settings → Secrets. Redirect URI:
                        </p>
                        <div className="flex items-center justify-between gap-1.5 rounded bg-black/5 px-2 py-1 font-mono text-[10px]">
                          <span className="truncate">{googleSetupInfo.directCallbackUrl}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText('direct', googleSetupInfo.directCallbackUrl)}
                            className="shrink-0 inline-flex items-center gap-1 font-sans font-bold text-[#0AA725] cursor-pointer"
                          >
                            {copiedUrlKey === 'direct' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setGoogleSetupInfo(null);
                          setEmailFormOpen(true);
                        }}
                        className="w-full rounded-lg bg-[#023F12] hover:bg-[#055a1c] py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        Sign in with Email Instead
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Expandable Real Email Sign-In / Register Form */}
            <AnimatePresence>
              {emailFormOpen && !isSignedIn && (
                <motion.form
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: 'auto', marginTop: 14 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  onSubmit={handleEmailSubmit}
                  className="overflow-hidden text-left space-y-2.5 border-t border-gray-200/80 dark:border-emerald-900 pt-3.5"
                >
                  <div className="grid grid-cols-2 rounded-lg bg-gray-100 dark:bg-[#06140A] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('login');
                        setFormError(null);
                      }}
                      className={`rounded-md py-1.5 transition-colors cursor-pointer ${
                        emailMode === 'login'
                          ? 'bg-white dark:bg-[#023F12] text-[#023F12] dark:text-white shadow-xs'
                          : 'text-gray-500'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('register');
                        setFormError(null);
                      }}
                      className={`rounded-md py-1.5 transition-colors cursor-pointer ${
                        emailMode === 'register'
                          ? 'bg-white dark:bg-[#023F12] text-[#023F12] dark:text-white shadow-xs'
                          : 'text-gray-500'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {emailMode === 'register' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Full Name"
                        className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-2.5 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="Phone (optional)"
                        className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-2.5 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                    </div>
                  )}

                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Email address"
                    className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={emailMode === 'register' ? 8 : 1}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={emailMode === 'register' ? 'Password (min 8 chars)' : 'Enter password'}
                    className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] px-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                  />

                  {emailMode === 'login' && resetMode === 'none' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={formLoading}
                        className="text-[11px] font-semibold text-[#023F12] dark:text-[#86EFAC] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  {emailMode === 'login' && resetMode === 'code' && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-[#F2FBF0] dark:bg-[#06140A] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-[#023F12] dark:text-[#86EFAC]">
                          Enter 6-Digit Email Code
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setResetMode('none');
                            setFormError(null);
                          }}
                          className="text-[10px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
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
                        placeholder="6-digit code from email"
                        className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-3 py-1.5 text-xs tracking-widest font-bold text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                      <input
                        type="password"
                        minLength={8}
                        value={resetNewPass}
                        onChange={(e) => setResetNewPass(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        className="w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#0D2112] px-3 py-1.5 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={formLoading}
                        onClick={handleConfirmResetCode}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0AA725] hover:bg-[#088a1e] py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {formLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm New Password'}
                      </button>
                    </div>
                  )}

                  {formError && (
                    <div className="space-y-1.5">
                      <p className="flex items-start gap-1.5 text-[11px] font-semibold text-red-600">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{formError}</span>
                      </p>
                      {emailMode === 'login' && formError.toLowerCase().includes('invalid email or password') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmailMode('register');
                            setFormError(null);
                          }}
                          className="text-[11px] font-bold text-[#023F12] dark:text-[#86EFAC] hover:underline cursor-pointer"
                        >
                          Switch to Create Account with this email →
                        </button>
                      )}
                    </div>
                  )}

                  {formNotice && (
                    <p className="flex items-start gap-1.5 text-[11px] font-semibold text-[#02661c] dark:text-[#4ADE80]">
                      <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{formNotice}</span>
                    </p>
                  )}

                  {resetMode === 'none' && (
                    <button
                      type="submit"
                      disabled={formLoading}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#023F12] hover:bg-[#055a1c] py-2.5 text-xs font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {formLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <span>{emailMode === 'login' ? 'Sign In Now' : 'Create & Sign In'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </motion.form>
              )}
            </AnimatePresence>

            {/* Bottom Signed-In Actions: Claim Reward + Open Dashboard + Sign Out */}
            <AnimatePresence>
              {isSignedIn && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4 flex flex-col items-center gap-3.5"
                >
                  <ClaimRewardButton userEmail={session?.email} pointsAmount={500} size="md" />
                  <div className="flex items-center justify-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDashboard();
                      onClose();
                    }}
                    className="font-bold text-[#023F12] dark:text-[#86EFAC] hover:underline cursor-pointer"
                  >
                    My Account →
                  </button>
                  <span className="text-gray-300 dark:text-emerald-800">|</span>
                  <button
                    type="button"
                    onClick={handleSignOutClick}
                    className="font-semibold text-gray-500 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    Sign out
                  </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Slide-Up "Choose an account" Sheet (Matches Video Frames 00:07 - 00:17) */}
            <AnimatePresence>
              {pickerOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setPickerOpen(false);
                      setActiveProvider(null);
                    }
                  }}
                  className="absolute inset-0 z-20 flex items-end bg-black/15 backdrop-blur-[1px]"
                >
                  <motion.div
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="w-full rounded-t-[24px] border-t border-gray-200 dark:border-emerald-800 bg-white dark:bg-[#0D2112] p-5 text-left shadow-[0_-14px_40px_rgba(0,0,0,0.16)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-center flex-1 pl-5">
                        <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                          Choose an account
                        </h3>
                        <p className="text-[11px] font-medium text-gray-500 dark:text-emerald-200/70">
                          To continue to Karar Matab
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPickerOpen(false);
                          setActiveProvider(null);
                        }}
                        aria-label="Close account picker"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 dark:hover:bg-emerald-950 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-4 space-y-2">
                      {savedAccounts.map((acct) => (
                        <button
                          key={acct.email}
                          type="button"
                          onClick={() => handlePickSavedAccount(acct)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200/80 dark:border-emerald-900 bg-[#FAFAFA] dark:bg-[#081A0D] px-3 py-2.5 text-left hover:border-[#0AA725] hover:bg-[#EFF9EE] dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              style={{ backgroundColor: acct.color }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                            >
                              {acct.name.charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#111827] dark:text-white truncate">
                                {acct.name}
                              </p>
                              <p className="text-[11px] text-gray-500 dark:text-emerald-200/70 truncate">
                                {acct.email}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={handleOpenCreateAccount}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200/80 dark:border-emerald-900 bg-[#FAFAFA] dark:bg-[#081A0D] px-3 py-2.5 text-left hover:border-[#0AA725] hover:bg-[#EFF9EE] dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#023F12] text-white">
                            <UserPlus className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#111827] dark:text-white">
                              Create Shopper Account
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-emerald-200/70">
                              Register for instant checkout &amp; order tracking
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPickerOpen(false);
                          setActiveProvider(null);
                          setEmailFormOpen(true);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200/80 dark:border-emerald-900 bg-white dark:bg-[#081A0D] px-3 py-2.5 text-left hover:border-[#0AA725] hover:bg-gray-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-emerald-950 text-[#111827] dark:text-emerald-200">
                            <Mail className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#111827] dark:text-white">
                              Use email &amp; password
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-emerald-200/70">
                              Sign in or create a new account
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
