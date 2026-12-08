import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  db,
  seedDatabaseIfEmpty,
  serializeProduct,
  hashSecret,
  verifySecret,
  isSafeAssetOrHttpUrl,
  type ProductRow,
} from './db.js';
import {
  supabaseServer,
  supabaseAdmin,
  getSupabaseForRequest,
  getValidSupabaseAdmin,
  checkSupabaseAdminHealth,
  supabaseAnonKey,
} from './supabase.js';

seedDatabaseIfEmpty();

const app = express();

// CORS Headers
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Normalize request URL & body for Vercel Serverless environments
app.use((req, _res, next) => {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const vpath = parsed.searchParams.get('__vpath');
    if (vpath !== null) {
      parsed.searchParams.delete('__vpath');
      const cleanSub = vpath.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${cleanSub}${qs ? `?${qs}` : ''}`;
      return next();
    }
    if (parsed.pathname === '/' || parsed.pathname === '/api/index' || parsed.pathname === '/index') {
      const candidateHeader =
        req.headers['x-vercel-original-url'] ||
        req.headers['x-forwarded-uri'] ||
        req.headers['x-invoke-path'] ||
        req.headers['x-matched-path'];
      if (typeof candidateHeader === 'string' && candidateHeader.trim()) {
        const cleanCandidate = candidateHeader.trim();
        if (cleanCandidate.startsWith('/api/') && !cleanCandidate.startsWith('/api/index')) {
          req.url = cleanCandidate;
        }
      }
    }
  } catch {
    // keep req.url as-is
  }
  next();
});

// Body Parser with safe fallback for pre-parsed Vercel serverless requests
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return next();
  }
  if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
    try {
      req.body = JSON.parse(req.body);
      return next();
    } catch {
      // fall through to express.json
    }
  }
  express.json({ limit: '30mb' })(req, res, next);
});

interface AuthUser {
  id: number;
  supaId?: string;
  supaToken?: string;
  supaRefreshToken?: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

const TOKEN_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  crypto.createHash('sha256').update(`${supabaseAnonKey}:karar-matab-stateless-session`).digest('hex');

function signSessionPayload(payload: AuthUser & { exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `km.${encoded}.${sig}`;
}

function verifySignedPayload(token: string): (AuthUser & { exp: number }) | null {
  if (!token.startsWith('km.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthUser & { exp: number };
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return {
      id: Number(parsed.id) || 1,
      supaId: parsed.supaId,
      supaToken: parsed.supaToken,
      supaRefreshToken: parsed.supaRefreshToken,
      name: String(parsed.name || ''),
      email: String(parsed.email || ''),
      phone: String(parsed.phone || ''),
      role: parsed.role === 'admin' ? 'admin' : 'customer',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function resolveSessionUser(req: Request): AuthUser | null {
  const token = getBearerToken(req);
  if (!token) return null;

  // 1. Stateless HMAC-signed token (works across all Vercel serverless instances)
  const signed = verifySignedPayload(token);
  if (signed) {
    return signed;
  }

  // 2. Fallback to local session table
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (AuthUser & { expires_at: number }) | undefined;

  if (!row) return null;
  if (Date.now() > row.expires_at) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role === 'admin' ? 'admin' : 'customer',
  };
}

function createSession(
  user: {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'customer' | 'admin';
    supaId?: string;
    supaToken?: string;
    supaRefreshToken?: string;
  },
  rememberMe = false
): string {
  const ttlMs = rememberMe ? 14 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  const token = signSessionPayload({
    id: user.id,
    supaId: user.supaId,
    supaToken: user.supaToken,
    supaRefreshToken: user.supaRefreshToken,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    exp: expiresAt,
  });

  // Also record locally when possible
  try {
    db.prepare('INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
      token,
      user.id,
      user.role,
      expiresAt
    );
  } catch {
    // ignore
  }
  return token;
}

function decodeJwtExpMs(jwtToken?: string): number | null {
  if (!jwtToken) return null;
  const parts = jwtToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function getActiveSupabaseForUser(user?: AuthUser) {
  let token = user?.supaToken;
  const expMs = decodeJwtExpMs(token);
  const needsRefresh = Boolean(user?.supaRefreshToken && (!token || (expMs !== null && Date.now() > expMs - 60_000)));
  if (needsRefresh && user?.supaRefreshToken) {
    try {
      const refreshed = await supabaseServer.auth.refreshSession({ refresh_token: user.supaRefreshToken });
      if (refreshed.data?.session?.access_token) {
        token = refreshed.data.session.access_token;
        user.supaToken = token;
        if (refreshed.data.session.refresh_token) {
          user.supaRefreshToken = refreshed.data.session.refresh_token;
        }
      }
    } catch {
      // keep existing token if refresh fails
    }
  }

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    return { client: validAdmin, hasAuthContext: true };
  }

  return { client: getSupabaseForRequest(token), hasAuthContext: Boolean(token) };
}

function normalizeAssetPath(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  let val = raw.trim();
  if (!val) return fallback;
  if (val.startsWith('assets/')) {
    val = `/${val}`;
  }
  return isSafeAssetOrHttpUrl(val) ? val : fallback;
}

function toFiniteNumber(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function formatSupabaseWriteError(action: string, error: { message?: string; code?: string }): { status: number; error: string } {
  const msg = String(error?.message || 'Unknown database error');
  const lower = msg.toLowerCase();
  if (lower.includes('jwt expired') || lower.includes('invalid jwt') || error?.code === 'PGRST301') {
    return {
      status: 401,
      error: 'Your admin session expired. Please sign out and sign in again.',
    };
  }
  if (lower.includes('row-level security') || error?.code === '42501') {
    return {
      status: 403,
      error: `Supabase permission denied (${msg}). Ensure your admin email has role = 'admin' in public.users (run supabase-schema.sql in Supabase SQL Editor) or set SUPABASE_SERVICE_ROLE_KEY.`,
    };
  }
  return {
    status: 400,
    error: `${action}: ${msg}`,
  };
}

async function getMissingSupabaseAuthError(userEmail?: string): Promise<string> {
  const health = await checkSupabaseAdminHealth();
  const targetEmail = userEmail || DEFAULT_ADMIN_EMAIL;
  if (supabaseAdmin && !health.ok) {
    return `Supabase write access failed because SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets is invalid (${health.error || 'Invalid API key'}). Replace it with the valid Secret / service_role key from Supabase Dashboard → Project Settings → API, OR create & Auto-Confirm ${targetEmail} in Supabase Auth → Users, run supabase-schema.sql, and sign in again.`;
  }
  return `Supabase write access is not authorized yet. Add a valid SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets, OR create & Auto-Confirm ${targetEmail} in Supabase Auth → Users, run supabase-schema.sql, and sign in again.`;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (user) {
    req.user = user;
    return next();
  }

  const token = getBearerToken(req);
  if (token && !token.startsWith('km.') && token.includes('.')) {
    try {
      const { data, error } = await supabaseServer.auth.getUser(token);
      if (!error && data?.user) {
        const meta = data.user.user_metadata || {};
        const email = String(data.user.email || '').trim().toLowerCase();
        req.user = {
          id: 1,
          supaId: data.user.id,
          supaToken: token,
          name: String(meta.name || email.split('@')[0] || 'Customer'),
          email,
          phone: String(meta.phone || ''),
          role: 'customer',
        };
        return next();
      }
    } catch {
      // fall through to 401
    }
  }

  return res.status(401).json({ error: 'Authentication required. Please sign in.' });
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin authorization required.' });
  }
  req.user = user;
  next();
}

const ORDER_STATUS_LABELS: Record<number, { label: string; headline: string; note: string }> = {
  0: {
    label: 'Order Confirmed',
    headline: 'Your order has been confirmed!',
    note: 'Our team at Karar Matab has confirmed your order and is preparing your herbal remedies for dispatch.',
  },
  1: {
    label: 'Herbal Lab Packed',
    headline: 'Your herbal package has been packed!',
    note: 'Your Karar Matab herbal package has been freshly quality-checked and packed at our lab.',
  },
  2: {
    label: 'In Transit',
    headline: 'Your order is on the way!',
    note: 'Your parcel has been handed over to the courier and is currently in transit to your address.',
  },
  3: {
    label: 'Delivered',
    headline: 'Your order has been delivered!',
    note: 'Your Karar Matab parcel has been marked as delivered. JazakAllah for trusting Karar Matab.',
  },
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function formatPkr(amount: unknown): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? Math.round(num) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

interface OrderEmailDraft {
  to: string;
  subject: string;
  text: string;
  gmailUrl: string;
  mailtoUrl: string;
}

function buildOrderEmailPayload(order: Record<string, any>, statusStep: number) {
  const trackingId = String(order.tracking_id || order.trackingId || '').trim();
  const customerName = String(order.customer_name || order.customerName || 'Valued Customer').trim();
  const toEmail = String(order.email || '').trim();
  const phone = String(order.phone || '').trim();
  const address = String(order.shipping_address || order.address || '').trim();
  const paymentMethod = String(order.payment_method || order.paymentMethod || 'cod').toUpperCase();
  const subtotal = Number(order.subtotal ?? 0);
  const shippingFee = Number(order.shipping_fee ?? order.shippingFee ?? 0);
  const discountAmount = Number(order.discount_amount ?? order.discountAmount ?? 0);
  const total = Number(order.total ?? 0);
  const rawItems = order.items_json ?? order.items ?? [];
  let items: Array<Record<string, any>> = [];
  if (Array.isArray(rawItems)) {
    items = rawItems;
  } else if (typeof rawItems === 'string') {
    try {
      const parsed = JSON.parse(rawItems || '[]');
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
  }

  const STORE_DISPLAY_NAME = 'Karar Matab';
  const STORE_CONTACT_EMAIL = 'abdullahwev6@gmail.com';
  const statusMeta = ORDER_STATUS_LABELS[statusStep] || ORDER_STATUS_LABELS[0];
  const subject = `${STORE_DISPLAY_NAME} — Order ${statusMeta.label} (${trackingId})`;

  const itemsTextLines = items.length
    ? items.map((item, idx) => {
        const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
        const unitPrice = Number(item.price) || 0;
        const meta = [item.packSize, item.variant].filter(Boolean).join(' / ');
        return `${idx + 1}. ${String(item.title || 'Herbal Product')}${meta ? ` (${meta})` : ''} x${qty} — ${formatPkr(unitPrice * qty)}`;
      })
    : ['(Order items attached on store record)'];

  const textLines = [
    `${STORE_DISPLAY_NAME} — Pure Unani Herbal Care`,
    `Support Email: ${STORE_CONTACT_EMAIL}`,
    '',
    `Assalam-o-Alaikum ${customerName},`,
    '',
    statusMeta.headline,
    statusMeta.note,
    '',
    '--- ORDER DETAILS ---',
    `Store Name: ${STORE_DISPLAY_NAME}`,
    `Store Email: ${STORE_CONTACT_EMAIL}`,
    `Tracking Number: ${trackingId}`,
    `Order Status: ${statusMeta.label}`,
    `Customer Name: ${customerName}`,
    phone ? `Phone: ${phone}` : '',
    `Payment Method: ${paymentMethod}`,
    `Delivery Address: ${address}`,
    '',
    '--- ITEMS ORDERED ---',
    ...itemsTextLines,
    '',
    subtotal > 0 ? `Subtotal: ${formatPkr(subtotal)}` : '',
    shippingFee > 0 ? `Shipping Fee: ${formatPkr(shippingFee)}` : 'Shipping Fee: FREE',
    discountAmount > 0 ? `Discount: -${formatPkr(discountAmount)}` : '',
    `Total Amount: ${formatPkr(total)}`,
    '',
    `You can track your package anytime on ${STORE_DISPLAY_NAME} using Tracking ID: ${trackingId}`,
    `For help, contact ${STORE_DISPLAY_NAME} at ${STORE_CONTACT_EMAIL}.`,
    '',
    'JazakAllah,',
    STORE_DISPLAY_NAME,
    STORE_CONTACT_EMAIL,
  ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

  const text = textLines.join('\n');

  const itemsHtmlRows = items.length
    ? items
        .map((item) => {
          const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
          const unitPrice = Number(item.price) || 0;
          const meta = [item.packSize, item.variant].filter(Boolean).join(' / ');
          return `
            <tr>
              <td style="padding:10px 12px;border-bottom:1px solid #e5ece6;font-size:13px;color:#142314;">
                <strong>${escapeHtml(item.title || 'Herbal Product')}</strong>
                ${meta ? `<div style="font-size:11px;color:#5f6f61;margin-top:2px;">${escapeHtml(meta)}</div>` : ''}
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #e5ece6;font-size:13px;color:#142314;text-align:center;">${qty}</td>
              <td style="padding:10px 12px;border-bottom:1px solid #e5ece6;font-size:13px;color:#024414;font-weight:700;text-align:right;">${escapeHtml(formatPkr(unitPrice * qty))}</td>
            </tr>`;
        })
        .join('')
    : `<tr><td colspan="3" style="padding:10px 12px;font-size:13px;color:#5f6f61;">Order items saved under tracking ID ${escapeHtml(trackingId)}.</td></tr>`;

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f5f8f5;padding:24px 12px;color:#142314;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d7e5d9;border-radius:16px;overflow:hidden;">
      <div style="background:#024414;padding:20px 24px;color:#ffffff;">
        <div style="font-size:14px;letter-spacing:0.06em;text-transform:uppercase;color:#FACC15;font-weight:800;">Karar Matab</div>
        <div style="font-size:11px;color:#d6ead8;margin-top:2px;">Pure Unani Herbal Care · ${escapeHtml(STORE_CONTACT_EMAIL)}</div>
        <h1 style="margin:10px 0 0;font-size:22px;line-height:1.25;">${escapeHtml(statusMeta.headline)}</h1>
      </div>
      <div style="padding:22px 24px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Assalam-o-Alaikum <strong>${escapeHtml(customerName)}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#394a3b;">${escapeHtml(statusMeta.note)}</p>

        <div style="background:#f6fcf5;border:1px solid #cbe7c8;border-radius:12px;padding:14px 16px;margin-bottom:18px;font-size:13px;">
          <div style="margin-bottom:6px;"><strong>From Store:</strong> <span style="color:#024414;font-weight:800;">${escapeHtml(STORE_DISPLAY_NAME)}</span> (${escapeHtml(STORE_CONTACT_EMAIL)})</div>
          <div style="margin-bottom:6px;"><strong>Tracking Number:</strong> <span style="color:#024414;font-weight:800;">${escapeHtml(trackingId)}</span></div>
          <div style="margin-bottom:6px;"><strong>Order Status:</strong> <span style="color:#0AA725;font-weight:700;">${escapeHtml(statusMeta.label)}</span></div>
          ${phone ? `<div style="margin-bottom:6px;"><strong>Phone:</strong> ${escapeHtml(phone)}</div>` : ''}
          <div style="margin-bottom:6px;"><strong>Payment Method:</strong> ${escapeHtml(paymentMethod)}</div>
          <div><strong>Delivery Address:</strong> ${escapeHtml(address)}</div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <thead>
            <tr style="background:#eef5ef;">
              <th style="padding:9px 12px;text-align:left;font-size:12px;color:#024414;">Item</th>
              <th style="padding:9px 12px;text-align:center;font-size:12px;color:#024414;">Qty</th>
              <th style="padding:9px 12px;text-align:right;font-size:12px;color:#024414;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtmlRows}
          </tbody>
        </table>

        <div style="border-top:1px solid #e5ece6;padding-top:12px;font-size:13px;">
          ${subtotal > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Subtotal</span><span>${escapeHtml(formatPkr(subtotal))}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Shipping</span><span>${shippingFee > 0 ? escapeHtml(formatPkr(shippingFee)) : 'FREE'}</span></div>
          ${discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;color:#0AA725;"><span>Discount</span><span>-${escapeHtml(formatPkr(discountAmount))}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:8px;border-top:1px solid #e5ece6;font-size:16px;font-weight:800;color:#024414;">
            <span>Total</span>
            <span>${escapeHtml(formatPkr(total))}</span>
          </div>
        </div>

        <p style="margin:18px 0 0;font-size:12px;color:#5f6f61;line-height:1.5;">
          Track your package anytime on <strong>${escapeHtml(STORE_DISPLAY_NAME)}</strong> with Tracking ID <strong>${escapeHtml(trackingId)}</strong>. Questions? Email <strong>${escapeHtml(STORE_CONTACT_EMAIL)}</strong>.
        </p>
      </div>
    </div>
  </div>`;

  const gmailUrl = isValidEmailAddress(toEmail)
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
    : '';
  const mailtoUrl = isValidEmailAddress(toEmail)
    ? `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
    : '';

  const emailDraft: OrderEmailDraft = {
    to: toEmail,
    subject,
    text,
    gmailUrl,
    mailtoUrl,
  };

  return { toEmail, subject, text, html, emailDraft };
}

const UNVERIFIED_CONSUMER_EMAIL_DOMAINS = new Set([
  'email.com',
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'aol.com',
  'mail.com',
]);

function extractEmailDomain(addr: string): string {
  const match = addr.match(/@([^>\s]+)/);
  return match ? match[1].toLowerCase() : '';
}

function getEmailProviderStatus() {
  const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const rawEmailFrom = process.env.EMAIL_FROM?.trim() || '';
  const fromDomain = extractEmailDomain(rawEmailFrom);
  const hasVerifiedDomainFrom = Boolean(
    rawEmailFrom && fromDomain && !UNVERIFIED_CONSUMER_EMAIL_DOMAINS.has(fromDomain)
  );
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  const smtpConfigured = Boolean(smtpUser && smtpPass);
  const canSendToAnyRecipient = (resendConfigured && hasVerifiedDomainFrom) || smtpConfigured;

  return {
    resendConfigured,
    hasVerifiedDomainFrom,
    emailFromDomain: hasVerifiedDomainFrom ? fromDomain : null,
    smtpConfigured,
    canSendToAnyRecipient,
    sandboxOnly: resendConfigured && !hasVerifiedDomainFrom && !smtpConfigured,
  };
}

async function sendRawEmail(params: {
  to: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
}): Promise<{
  sent: boolean;
  provider?: string;
  emailId?: string;
  error?: string;
}> {
  const validRecipients = params.to.map((e) => e.trim()).filter(isValidEmailAddress);
  if (validRecipients.length === 0) {
    return { sent: false, error: 'No valid recipient email address.' };
  }

  const rawEmailFrom = process.env.EMAIL_FROM?.trim() || '';
  const fromDomain = extractEmailDomain(rawEmailFrom);
  const canUseCustomResendFrom = Boolean(
    rawEmailFrom && fromDomain && !UNVERIFIED_CONSUMER_EMAIL_DOMAINS.has(fromDomain)
  );
  const resendFromCandidates = canUseCustomResendFrom
    ? [rawEmailFrom, 'Karar Matab <onboarding@resend.dev>']
    : ['Karar Matab <onboarding@resend.dev>'];

  const providerErrors: string[] = [];
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  if (resendApiKey) {
    const resend = new Resend(resendApiKey);
    for (let idx = 0; idx < resendFromCandidates.length; idx++) {
      const resendFrom = resendFromCandidates[idx];
      const attemptKey = params.idempotencyKey
        ? `${params.idempotencyKey}${idx > 0 ? `-fallback-${idx}` : ''}`
        : undefined;
      try {
        const { data, error } = await resend.emails.send(
          {
            from: resendFrom,
            replyTo: params.replyTo || 'abdullahwev6@gmail.com',
            to: validRecipients,
            subject: params.subject,
            html: params.html,
            text: params.text,
          },
          attemptKey ? { idempotencyKey: attemptKey } : undefined
        );

        if (!error && data?.id) {
          console.log('[Resend email sent]', {
            id: data.id,
            to: validRecipients,
            from: resendFrom,
          });
          return { sent: true, provider: 'resend', emailId: data.id };
        }

        const msg = error?.message || 'Resend rejected the email request.';
        if (
          msg.toLowerCase().includes('domain is not verified') &&
          resendFrom !== 'Karar Matab <onboarding@resend.dev>'
        ) {
          providerErrors.push(`Resend domain ${fromDomain} is not verified yet.`);
          continue;
        }
        if (msg.toLowerCase().includes('only send testing emails')) {
          const matchEmail = msg.match(/\(([^)\s]+@[^)\s]+)\)/);
          const ownerEmail = matchEmail?.[1]?.trim() || 'the Resend account owner';
          providerErrors.push(
            `Resend test sender (onboarding@resend.dev) can only deliver to ${ownerEmail}. To send to any email address, verify a custom domain at resend.com/domains and set EMAIL_FROM in Settings > Secrets, OR add Gmail SMTP_USER + SMTP_PASS (16-char Google App Password).`
          );
          break;
        }
        providerErrors.push(`Resend: ${msg}`);
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Resend request failed';
        providerErrors.push(`Resend: ${msg}`);
        break;
      }
    }
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const rawSmtpPass = process.env.SMTP_PASS?.trim() || '';
  const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const smtpPass = smtpHost.includes('gmail') ? rawSmtpPass.replace(/\s+/g, '') : rawSmtpPass;

  if (smtpUser && smtpPass) {
    try {
      const smtpPort = Number(process.env.SMTP_PORT) || 465;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      const smtpFrom =
        rawEmailFrom && extractEmailDomain(rawEmailFrom) === extractEmailDomain(smtpUser)
          ? rawEmailFrom.includes('<')
            ? rawEmailFrom
            : `"Karar Matab" <${rawEmailFrom}>`
          : `"Karar Matab" <${smtpUser}>`;

      const info = await transporter.sendMail({
        from: smtpFrom,
        replyTo: params.replyTo || 'abdullahwev6@gmail.com',
        to: validRecipients.join(', '),
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      console.log('[SMTP email sent]', {
        messageId: info.messageId,
        to: validRecipients,
      });
      return { sent: true, provider: 'smtp', emailId: info.messageId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
      if (msg.includes('535') || msg.toLowerCase().includes('username and password not accepted')) {
        providerErrors.push(
          'Gmail SMTP login rejected (535-5.7.8): SMTP_PASS must be a 16-character Google App Password (with 2-Step Verification enabled), not your regular Gmail password.'
        );
      } else {
        providerErrors.push(`SMTP: ${msg}`);
      }
    }
  }

  return {
    sent: false,
    provider: 'unconfigured',
    error:
      providerErrors.join(' | ') ||
      'No server email service is configured yet. Add RESEND_API_KEY + verified domain EMAIL_FROM (or Gmail SMTP_USER + 16-char App Password SMTP_PASS) in Settings > Secrets to email any recipient.',
  };
}

async function sendCustomerOrderEmail(
  order: Record<string, any>,
  statusStep: number
): Promise<{
  sent: boolean;
  provider?: string;
  emailId?: string;
  error?: string;
  emailDraft: OrderEmailDraft | null;
}> {
  const { toEmail, subject, text, html, emailDraft } = buildOrderEmailPayload(order, statusStep);
  if (!isValidEmailAddress(toEmail)) {
    return {
      sent: false,
      error: 'Customer did not enter a valid email address for this order.',
      emailDraft: null,
    };
  }

  const orderTracking = String(order.tracking_id || order.trackingId || 'order').trim().toUpperCase();
  const delivery = await sendRawEmail({
    to: [toEmail],
    replyTo: 'abdullahwev6@gmail.com',
    subject,
    text,
    html,
    idempotencyKey: `karar-order-${orderTracking}-step-${statusStep}`,
  });

  if (delivery.sent) {
    return {
      sent: true,
      provider: delivery.provider,
      emailId: delivery.emailId,
      emailDraft,
    };
  }

  return {
    sent: false,
    provider: delivery.provider || 'manual',
    error: delivery.error,
    emailDraft,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const DEFAULT_ADMIN_EMAIL = 'abdullahwev6@email.com';

function getAdminConfigRow() {
  return db
    .prepare('SELECT admin_email, passcode_hash, reset_token_hash, reset_expires_at FROM admin_config WHERE id = 1')
    .get() as
    | {
        admin_email: string;
        passcode_hash: string;
        reset_token_hash: string;
        reset_expires_at: number;
      }
    | undefined;
}

function getExpectedAdminEmail(row?: { admin_email: string }): string {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (envEmail) return envEmail;
  if (row?.admin_email?.trim()) return row.admin_email.trim().toLowerCase();
  return DEFAULT_ADMIN_EMAIL;
}

function isAuthorizedAdminEmail(email: string, row?: { admin_email: string }): boolean {
  const expected = getExpectedAdminEmail(row);
  if (email === expected) return true;
  if (
    (expected === 'abdullahwev6@email.com' || expected === 'abdullahwev6@gmail.com') &&
    (email === 'abdullahwev6@email.com' || email === 'abdullahwev6@gmail.com')
  ) {
    return true;
  }
  return false;
}

function serializeSupabaseProduct(row: Record<string, any>) {
  const parseList = (raw: unknown, fallback: string[]): string[] => {
    if (Array.isArray(raw)) return raw.map(String);
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(String) : fallback;
      } catch {
        return fallback;
      }
    }
    return fallback;
  };

  const image = String(row.image || '/assets/extracted/best_1.png');
  const gallery = parseList(row.gallery_json, []);

  return {
    id: String(row.id),
    title: String(row.title || ''),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    category: String(row.category || 'herbs'),
    subcategory: String(row.subcategory || 'Unani Remedies'),
    brand: String(row.brand || 'Karar Matab Classical'),
    sku: String(row.sku || ''),
    barcode: String(row.barcode || ''),
    productType: String(row.product_type || 'physical'),
    price: Number(row.price ?? 0),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    stock: Number(row.stock ?? 0),
    lowStockThreshold: Number(row.low_stock_threshold ?? 8),
    rating: Number(row.rating ?? 4.8),
    reviews: Number(row.reviews_count ?? 0),
    image,
    gallery: gallery.length > 0 ? gallery : [image],
    videoUrl: row.video_url ? String(row.video_url) : undefined,
    ctaLabel: (row.cta_label === 'Buy Now' ? 'Buy Now' : 'Add to Cart') as 'Add to Cart' | 'Buy Now',
    description: String(row.description || ''),
    shortDescription: String(row.short_description || ''),
    ingredients: String(row.ingredients || ''),
    specifications: parseList(row.specifications_json, [
      '100% Pure Unani Botanicals',
      'Lab Tested for Purity & Potency',
    ]),
    sizes: parseList(row.sizes_json, ['Regular Family Bundle', 'Large Value Bundle']),
    colors: parseList(row.colors_json, ['Natural Botanical', 'Classical Glass Jar']),
    relatedIds: parseList(row.related_ids_json, []),
    isFeatured: Boolean(row.is_featured),
    isBestseller: Boolean(row.is_bestseller),
    isNewArrival: Boolean(row.is_new_arrival),
    isTrending: Boolean(row.is_trending),
    isSpecialOffer: Boolean(row.is_special_offer),
    isFlashSale: Boolean(row.is_flash_sale),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

const router = express.Router();

// ---------- AUTH ROUTES ----------
router.post('/auth/register', async (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !isValidEmailAddress(email.trim()) ||
    password.trim().length < 8
  ) {
    return res.status(400).json({ error: 'Name, valid email, and password (8+ chars) are required.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanPass = password.trim();

  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    try {
      const created = await validAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: cleanPass,
        email_confirm: true,
        user_metadata: {
          name: cleanName,
          phone: cleanPhone,
        },
      });
      if (created.error) {
        const msg = created.error.message.toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
          return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        }
      } else if (created.data?.user) {
        supaId = created.data.user.id;
        const signInAfterCreate = await supabaseServer.auth.signInWithPassword({
          email: normalizedEmail,
          password: cleanPass,
        });
        if (signInAfterCreate.data?.session) {
          supaToken = signInAfterCreate.data.session.access_token;
          supaRefreshToken = signInAfterCreate.data.session.refresh_token;
        }
      }
    } catch (err) {
      console.warn('[Supabase Admin register notice]', err);
    }
  }

  if (!supaId) {
    try {
      const supaRes = await supabaseServer.auth.signUp({
        email: normalizedEmail,
        password: cleanPass,
        options: {
          data: {
            name: cleanName,
            phone: cleanPhone,
          },
        },
      });
      if (supaRes.error) {
        const errLower = supaRes.error.message.toLowerCase();
        if (errLower.includes('already registered') || errLower.includes('already exists')) {
          return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        }
        if (
          errLower.includes('rate limit') ||
          errLower.includes('sending confirmation') ||
          errLower.includes('email rate')
        ) {
          if (process.env.VERCEL) {
            return res.status(429).json({
              error:
                'Email confirmation limit reached. Please wait a few minutes, or disable Confirm Email in Supabase Auth settings.',
            });
          }
        } else {
          return res.status(400).json({ error: supaRes.error.message });
        }
      } else if (supaRes.data?.user) {
        if (Array.isArray(supaRes.data.user.identities) && supaRes.data.user.identities.length === 0) {
          return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        }
        supaId = supaRes.data.user.id;
        supaToken = supaRes.data.session?.access_token;
        supaRefreshToken = supaRes.data.session?.refresh_token;
      }
    } catch (err) {
      console.warn('[Supabase Auth register notice]', err);
    }
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  let userId = 1;
  if (!existing) {
    const passwordHash = hashSecret(cleanPass);
    const now = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(cleanName, normalizedEmail, cleanPhone, passwordHash, 'customer', now);
    userId = Number(result.lastInsertRowid);
  } else {
    userId = Number((existing as { id: number }).id);
  }

  const userObj = {
    id: userId,
    supaId,
    supaToken,
    supaRefreshToken,
    name: cleanName,
    email: normalizedEmail,
    phone: cleanPhone,
    role: 'customer' as const,
  };
  const token = createSession(userObj, true);
  res.json({
    id: userId,
    name: cleanName,
    email: normalizedEmail,
    phone: cleanPhone,
    role: 'customer',
    token,
    needsEmailConfirmation: Boolean(supaId && !supaToken),
  });
});

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password.trim()) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const cleanPass = password.trim();

  let authenticated = false;
  let userRole: 'customer' | 'admin' = 'customer';
  let userId = 1;
  let userName = normalizedEmail.split('@')[0];
  let userPhone = '';
  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;
  let supaErrorMsg = '';

  try {
    const supaRes = await supabaseServer.auth.signInWithPassword({
      email: normalizedEmail,
      password: cleanPass,
    });
    if (supaRes.data?.user) {
      authenticated = true;
      supaId = supaRes.data.user.id;
      supaToken = supaRes.data.session?.access_token;
      supaRefreshToken = supaRes.data.session?.refresh_token;
      const meta = supaRes.data.user.user_metadata || {};
      userName = meta.name || userName;
      userPhone = meta.phone || '';
      userRole = isAuthorizedAdminEmail(normalizedEmail, getAdminConfigRow()) ? 'admin' : 'customer';

      if (supaToken) {
        const supaClient = getSupabaseForRequest(supaToken);
        const { data: profile } = await supaClient
          .from('users')
          .select('name, phone, role')
          .eq('id', supaId)
          .maybeSingle();
        if (profile) {
          userName = profile.name || userName;
          userPhone = profile.phone || userPhone;
          if (profile.role === 'admin') userRole = 'admin';
        }
      }
    } else if (supaRes.error) {
      supaErrorMsg = supaRes.error.message || '';
    }
  } catch (err) {
    supaErrorMsg = err instanceof Error ? err.message : '';
  }

  const localUser = db
    .prepare('SELECT id, name, email, phone, password_hash, role FROM users WHERE email = ?')
    .get(normalizedEmail) as (AuthUser & { password_hash: string }) | undefined;

  if (!authenticated && localUser && (verifySecret(cleanPass, localUser.password_hash) || verifySecret(password, localUser.password_hash))) {
    authenticated = true;
    userId = localUser.id;
    userName = localUser.name;
    userPhone = localUser.phone;
    userRole = localUser.role === 'admin' ? 'admin' : 'customer';
  } else if (authenticated) {
    if (localUser) {
      userId = localUser.id;
    } else {
      const insertRes = db
        .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(userName, normalizedEmail, userPhone, hashSecret(cleanPass), userRole, new Date().toISOString());
      userId = Number(insertRes.lastInsertRowid);
    }
  }

  if (!authenticated) {
    if (supaErrorMsg.toLowerCase().includes('email not confirmed')) {
      return res.status(403).json({
        error: `Please confirm the verification email sent to ${normalizedEmail} before signing in.`,
      });
    }
    return res.status(401).json({
      error: 'Invalid email or password. New user? Switch to Create Account, or click Forgot password.',
    });
  }

  const token = createSession(
    {
      id: userId,
      supaId,
      supaToken,
      supaRefreshToken,
      name: userName,
      email: normalizedEmail,
      phone: userPhone,
      role: userRole,
    },
    true
  );

  res.json({
    id: userId,
    name: userName,
    email: normalizedEmail,
    phone: userPhone,
    role: userRole,
    token,
  });
});

router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    user: {
      id: req.user!.id,
      name: req.user!.name,
      email: req.user!.email,
      phone: req.user!.phone,
      role: req.user!.role,
    },
  });
});

router.post('/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

router.get('/auth/admin-status', async (_req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return res.json({ configured: true, viaEnv: true });
  }

  // Check Supabase via valid service role or public RPC
  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    try {
      const { data: cfg } = await validAdmin.from('admin_config').select('passcode_hash').eq('id', 1).maybeSingle();
      const { data: adm } = await validAdmin.from('users').select('id').eq('role', 'admin').limit(1);
      if (Boolean(cfg?.passcode_hash) || (adm && adm.length > 0)) {
        return res.json({ configured: true, viaEnv: false });
      }
    } catch {
      // continue
    }
  } else {
    try {
      const { data, error } = await supabaseServer.rpc('get_admin_status');
      if (!error && data === true) {
        return res.json({ configured: true, viaEnv: false });
      }
    } catch {
      // continue
    }
  }

  const row = getAdminConfigRow();
  res.json({ configured: Boolean(row?.passcode_hash), viaEnv: false });
});

router.post('/auth/admin-claim', async (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return res.status(403).json({ error: 'Admin passcode is managed via server environment.' });
  }

  const { email, password, rememberMe } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();
  const expectedEmail = getExpectedAdminEmail(row);

  if (!normalizedEmail || !isAuthorizedAdminEmail(normalizedEmail, row)) {
    return res.status(400).json({
      error: `Please enter the authorized Karar Matab admin email address (${expectedEmail}).`,
    });
  }
  if (typeof password !== 'string' || password.trim().length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const cleanPass = password.trim();
  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;

  const validAdmin = await getValidSupabaseAdmin();

  // Try signing into Supabase Auth first (handles cold starts where admin already exists)
  const signInRes = await supabaseServer.auth.signInWithPassword({
    email: normalizedEmail,
    password: cleanPass,
  });

  if (signInRes.data?.user) {
    supaId = signInRes.data.user.id;
    supaToken = signInRes.data.session?.access_token;
    supaRefreshToken = signInRes.data.session?.refresh_token;
  } else {
    // Attempt first-time Supabase Auth registration for the admin account
    const signUpRes = await supabaseServer.auth.signUp({
      email: normalizedEmail,
      password: cleanPass,
      options: {
        data: {
          name: 'Karar Matab Admin',
          phone: '+92 300 0485271',
        },
      },
    });

    if (signUpRes.error) {
      if (signUpRes.error.message.toLowerCase().includes('already registered')) {
        return res.status(409).json({
          error: 'Admin portal is already claimed with a different password. Please sign in with your admin password.',
        });
      }
      return res.status(400).json({ error: signUpRes.error.message });
    }

    supaId = signUpRes.data?.user?.id;
    supaToken = signUpRes.data?.session?.access_token;
    supaRefreshToken = signUpRes.data?.session?.refresh_token;

    if (!supaToken && !validAdmin) {
      return res.status(202).json({
        error: `Admin account created! Please confirm the verification email sent to ${normalizedEmail} (or disable 'Confirm email' in Supabase Auth → Providers → Email) and then sign in.`,
      });
    }
  }

  if (validAdmin && supaId) {
    await validAdmin
      .from('users')
      .upsert(
        {
          id: supaId,
          email: normalizedEmail,
          name: 'Karar Matab Admin',
          phone: '+92 300 0485271',
          role: 'admin',
        },
        { onConflict: 'id' }
      );
  }

  const hash = hashSecret(cleanPass);
  const now = new Date().toISOString();

  // Persist admin_config in Supabase
  const supaClient = validAdmin || getSupabaseForRequest(supaToken);
  if (supaToken || validAdmin) {
    await supaClient
      .from('admin_config')
      .upsert(
        {
          id: 1,
          admin_email: normalizedEmail,
          passcode_hash: hash,
          claimed_at: now,
          reset_token_hash: '',
          reset_expires_at: 0,
        },
        { onConflict: 'id' }
      );
  }

  db.prepare(
    'INSERT OR REPLACE INTO admin_config (id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at) VALUES (1, ?, ?, ?, "", 0)'
  ).run(normalizedEmail, hash, now);

  let adminUser = db
    .prepare('SELECT id, name, email, phone FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; email: string; phone: string } | undefined;

  if (!adminUser) {
    const resInsert = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('Karar Matab Admin', normalizedEmail, '+92 300 0485271', hash, 'admin', now);
    adminUser = {
      id: Number(resInsert.lastInsertRowid),
      name: 'Karar Matab Admin',
      email: normalizedEmail,
      phone: '+92 300 0485271',
    };
  } else {
    db.prepare("UPDATE users SET password_hash = ?, role = 'admin' WHERE id = ?").run(hash, adminUser.id);
  }

  const token = createSession(
    { ...adminUser, supaId, supaToken, supaRefreshToken, role: 'admin' },
    Boolean(rememberMe)
  );
  res.json({ ...adminUser, role: 'admin', token });
});

router.post('/auth/admin-login', async (req, res) => {
  const { email, password, rememberMe } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail || typeof password !== 'string' || !password.trim()) {
    return res.status(400).json({ error: 'Email address and password are required.' });
  }

  const cleanPass = password.trim();
  const row = getAdminConfigRow();
  if (!isAuthorizedAdminEmail(normalizedEmail, row)) {
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  let authorized = false;
  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;

  // Always authenticate with Supabase Auth so RLS-protected admin edits persist globally
  let supaAuthErrorMsg = '';
  let supaNetworkError = false;
  try {
    const supaSignIn = await supabaseServer.auth.signInWithPassword({
      email: normalizedEmail,
      password: cleanPass,
    });

    if (supaSignIn.data?.user) {
      supaId = supaSignIn.data.user.id;
      supaToken = supaSignIn.data.session?.access_token;
      supaRefreshToken = supaSignIn.data.session?.refresh_token;
      authorized = true;
    } else if (supaSignIn.error) {
      supaAuthErrorMsg = supaSignIn.error.message || '';
    }
  } catch (err) {
    supaNetworkError = true;
    supaAuthErrorMsg = err instanceof Error ? err.message : 'Unable to reach Supabase authentication service.';
    console.error('[Admin Login Supabase connection error]', supaAuthErrorMsg);
  }

  const validAdmin = await getValidSupabaseAdmin();

  if (envPass) {
    const a = Buffer.from(cleanPass);
    const b = Buffer.from(envPass);
    const envMatches = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (envMatches) {
      authorized = true;
      // Auto-provision Supabase Auth admin if missing when ADMIN_PASSCODE matches
      if (!supaToken) {
        try {
          const up = await supabaseServer.auth.signUp({
            email: normalizedEmail,
            password: cleanPass,
            options: { data: { name: 'Karar Matab Admin', phone: '+92 300 0485271' } },
          });
          if (!up.error && up.data?.user) {
            supaId = up.data.user.id;
            supaToken = up.data.session?.access_token;
            supaRefreshToken = up.data.session?.refresh_token;
          }
        } catch {
          // Ignore rate-limit or email confirmation errors so admin login still succeeds
        }
      }
    }
  } else if (!authorized) {
    // Check Supabase admin_config if service role key is valid
    if (validAdmin) {
      const { data: cfg } = await validAdmin
        .from('admin_config')
        .select('passcode_hash')
        .eq('id', 1)
        .maybeSingle();
      if (cfg?.passcode_hash && verifySecret(cleanPass, cfg.passcode_hash)) {
        authorized = true;
      }
    }
    if (!authorized && row?.passcode_hash && verifySecret(cleanPass, row.passcode_hash)) {
      authorized = true;
    }
  }

  if (!authorized) {
    if (supaNetworkError) {
      return res.status(502).json({
        error: 'Unable to reach Supabase authentication service. Please check Supabase environment variables and network connectivity.',
      });
    }
    if (supaAuthErrorMsg.toLowerCase().includes('email not confirmed')) {
      return res.status(403).json({
        error: `Admin email (${normalizedEmail}) is not confirmed in Supabase Auth yet. Please confirm it in Supabase Dashboard → Authentication → Users.`,
      });
    }
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }

  if (validAdmin && supaId) {
    await validAdmin
      .from('users')
      .upsert(
        {
          id: supaId,
          email: normalizedEmail,
          name: 'Karar Matab Admin',
          phone: '+92 300 0485271',
          role: 'admin',
        },
        { onConflict: 'id' }
      );
  }

  const now = new Date().toISOString();
  let adminUser = db
    .prepare('SELECT id, name, email, phone FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; email: string; phone: string } | undefined;

  if (!adminUser) {
    const resInsert = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('Karar Matab Admin', normalizedEmail, '+92 300 0485271', hashSecret(cleanPass), 'admin', now);
    adminUser = {
      id: Number(resInsert.lastInsertRowid),
      name: 'Karar Matab Admin',
      email: normalizedEmail,
      phone: '+92 300 0485271',
    };
  }

  const token = createSession(
    { ...adminUser, supaId, supaToken, supaRefreshToken, role: 'admin' },
    Boolean(rememberMe)
  );
  res.json({ ...adminUser, role: 'admin', token });
});

router.post('/auth/admin-forgot', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();

  if (!email || !isAuthorizedAdminEmail(email, row)) {
    return res.status(404).json({ error: 'No admin portal account found for that email address.' });
  }

  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.json({
      viaEnv: true,
      message: 'Admin password is managed via server secrets. Update ADMIN_PASSCODE in Environment Variables.',
    });
  }

  // Trigger Supabase password recovery email as well
  try {
    await supabaseServer.auth.resetPasswordForEmail(email);
  } catch {
    // ignore
  }

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecret(code);
  const expiresAt = Date.now() + 15 * 60 * 1000;
  db.prepare('UPDATE admin_config SET reset_token_hash = ?, reset_expires_at = ? WHERE id = 1').run(
    codeHash,
    expiresAt
  );
  console.info(`[Karar Matab Admin Recovery] 6-digit verification code for ${email}: ${code}`);

  res.json({
    viaEnv: false,
    message: 'Password reset initiated. Check your inbox or server administrator log (valid for 15 minutes).',
  });
});

router.post('/auth/admin-reset', (req, res) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.status(403).json({ error: 'Password is managed via server environment.' });
  }
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();

  if (!row || !isAuthorizedAdminEmail(normalizedEmail, row)) {
    return res.status(400).json({ error: 'Invalid admin email address.' });
  }
  if (!row.reset_token_hash || Date.now() > row.reset_expires_at) {
    return res.status(400).json({ error: 'Reset code is missing or expired. Request a new code.' });
  }
  if (typeof code !== 'string' || !verifySecret(code.trim(), row.reset_token_hash)) {
    return res.status(401).json({ error: 'Invalid verification code.' });
  }
  if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const newHash = hashSecret(newPassword.trim());
  db.prepare(
    'UPDATE admin_config SET passcode_hash = ?, reset_token_hash = "", reset_expires_at = 0 WHERE id = 1'
  ).run(newHash);
  db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(newHash, normalizedEmail);

  res.json({ ok: true, message: 'Admin password updated! You can now sign in with your new password.' });
});

async function getSerializedVideos(productTitleById: Map<string, string>) {
  const localRows = db.prepare('SELECT * FROM videos').all() as Array<{
    id: string;
    title: string;
    caption: string;
    video_url: string;
    thumbnail_url: string;
    product_id: string;
    created_at: string;
  }>;

  let merged = [...localRows];
  try {
    const { data, error } = await supabaseServer
      .from('store_videos')
      .select('id, title, caption, video_url, thumbnail_url, product_id, created_at')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data) && data.length > 0) {
      const byId = new Map<string, any>();
      for (const row of localRows) byId.set(String(row.id), row);
      for (const row of data) byId.set(String(row.id), row);
      merged = Array.from(byId.values());
    }
  } catch {
    // store_videos table optional in Supabase; local store handles cleanly
  }

  return merged.map((v) => ({
    id: String(v.id),
    title: String(v.title),
    caption: v.caption ? String(v.caption) : undefined,
    videoUrl: String(v.video_url),
    thumbnailUrl: v.thumbnail_url ? String(v.thumbnail_url) : undefined,
    productId: v.product_id ? String(v.product_id) : undefined,
    productTitle: v.product_id ? productTitleById.get(String(v.product_id)) || undefined : undefined,
    createdAt: String(v.created_at || ''),
  }));
}

// ---------- PUBLIC STOREFRONT ROUTES (LIVE SUPABASE READS) ----------
router.get('/storefront', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');

  try {
    const [productsRes, sectionsRes, settingsRes, couponsRes, reviewsRes] = await Promise.all([
      supabaseServer.from('products').select('*').order('created_at', { ascending: true }),
      supabaseServer.from('homepage_sections').select('id, label, title, enabled, sort_order').order('sort_order', { ascending: true }),
      supabaseServer.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      supabaseServer.from('coupons').select('code, type, value, active').eq('active', true),
      supabaseServer.from('reviews').select('id, product_id, user_name, rating, comment, verified, created_at').order('id', { ascending: false }).limit(30),
    ]);

    if (!productsRes.error && Array.isArray(productsRes.data) && productsRes.data.length > 0) {
      const products = productsRes.data.map(serializeSupabaseProduct);
      const productTitleById = new Map(products.map((p) => [p.id, p.title]));

      const sections = (sectionsRes.data || []).map((s: any) => ({
        id: String(s.id),
        label: String(s.label),
        title: String(s.title),
        enabled: Boolean(s.enabled),
        sortOrder: Number(s.sort_order ?? 0),
      }));

      const settingsRow = settingsRes.data;
      const settings = settingsRow
        ? {
            storeName: String(settingsRow.store_name || 'Karar Matab'),
            currency: String(settingsRow.currency || 'PKR'),
            taxRate: Number(settingsRow.tax_rate ?? 0),
            freeShippingThreshold: Number(settingsRow.free_shipping_threshold ?? 2000),
            standardShippingFee: Number(settingsRow.standard_shipping_fee ?? 200),
            expressShippingFee: Number(settingsRow.express_shipping_fee ?? 350),
            announcementText: String(
              settingsRow.announcement_text || 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care'
            ),
            flashSaleEndsAt: String(
              settingsRow.flash_sale_ends_at || new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString()
            ),
          }
        : {
            storeName: 'Karar Matab',
            currency: 'PKR',
            taxRate: 0,
            freeShippingThreshold: 2000,
            standardShippingFee: 200,
            expressShippingFee: 350,
            announcementText: 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
            flashSaleEndsAt: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
          };

      const coupons = (couponsRes.data || []).map((c: any) => ({
        code: String(c.code),
        type: String(c.type),
        value: Number(c.value ?? 0),
        active: Boolean(c.active),
      }));

      const reviews = (reviewsRes.data || []).map((r: any) => ({
        id: Number(r.id),
        productId: String(r.product_id),
        productTitle: productTitleById.get(String(r.product_id)) || undefined,
        userName: String(r.user_name),
        rating: Number(r.rating),
        comment: String(r.comment),
        verified: Boolean(r.verified),
        createdAt: String(r.created_at),
      }));

      const videos = await getSerializedVideos(productTitleById);

      return res.json({ products, sections, settings, coupons, reviews, videos });
    }
  } catch (err) {
    console.warn('[Supabase /storefront fallback to local cache]', err);
  }

  // Fallback to local database if Supabase is unreachable
  const productRows = db.prepare('SELECT * FROM products ORDER BY rowid ASC').all() as unknown as ProductRow[];
  const products = productRows.map(serializeProduct);
  const sectionRows = db
    .prepare('SELECT id, label, title, enabled, sort_order FROM homepage_sections ORDER BY sort_order ASC')
    .all() as Array<{ id: string; label: string; title: string; enabled: number; sort_order: number }>;
  const settingsRow = db.prepare('SELECT * FROM store_settings WHERE id = 1').get() as any;
  const couponRows = db.prepare('SELECT code, type, value, active FROM coupons WHERE active = 1').all() as any[];
  const reviewRows = db
    .prepare(
      `SELECT r.id, r.product_id, p.title as product_title, r.user_name, r.rating, r.comment, r.verified, r.created_at
       FROM reviews r
       LEFT JOIN products p ON p.id = r.product_id
       ORDER BY r.id DESC
       LIMIT 30`
    )
    .all() as any[];

  res.json({
    products,
    sections: sectionRows.map((s) => ({
      id: s.id,
      label: s.label,
      title: s.title,
      enabled: Boolean(s.enabled),
      sortOrder: s.sort_order,
    })),
    settings: {
      storeName: settingsRow.store_name,
      currency: settingsRow.currency,
      taxRate: settingsRow.tax_rate,
      freeShippingThreshold: settingsRow.free_shipping_threshold,
      standardShippingFee: settingsRow.standard_shipping_fee,
      expressShippingFee: settingsRow.express_shipping_fee,
      announcementText: settingsRow.announcement_text,
      flashSaleEndsAt: settingsRow.flash_sale_ends_at,
    },
    coupons: couponRows.map((c) => ({
      code: c.code,
      type: c.type,
      value: c.value,
      active: Boolean(c.active),
    })),
    reviews: reviewRows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      productTitle: r.product_title || undefined,
      userName: r.user_name,
      rating: r.rating,
      comment: r.comment,
      verified: Boolean(r.verified),
      createdAt: r.created_at,
    })),
    videos: await getSerializedVideos(new Map(products.map((p) => [p.id, p.title]))),
  });
});

router.post('/reviews', async (req, res) => {
  const { productId, userName, rating, comment } = req.body || {};
  if (
    typeof productId !== 'string' ||
    typeof userName !== 'string' ||
    typeof comment !== 'string' ||
    !productId.trim() ||
    !userName.trim() ||
    !comment.trim()
  ) {
    return res.status(400).json({ error: 'Product, name, and review comment are required.' });
  }

  const user = resolveSessionUser(req);
  const numericRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const createdAt = new Date().toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const supa = getSupabaseForRequest(user?.supaToken);
  const { data: supaReview, error } = await supa
    .from('reviews')
    .insert({
      product_id: productId.trim(),
      user_id: user?.supaId || null,
      user_name: userName.trim(),
      rating: numericRating,
      comment: comment.trim(),
      verified: false,
      created_at: createdAt,
    })
    .select('*')
    .single();

  if (error) {
    return res.status(400).json({ error: error.message });
  }

  // Sync local fallback too
  db.prepare(
    'INSERT INTO reviews (product_id, user_name, rating, comment, verified, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(productId.trim(), userName.trim(), numericRating, comment.trim(), supaReview.verified ? 1 : 0, createdAt);

  res.status(201).json({
    id: Number(supaReview.id),
    productId: String(supaReview.product_id),
    userName: String(supaReview.user_name),
    rating: Number(supaReview.rating),
    comment: String(supaReview.comment),
    verified: Boolean(supaReview.verified),
    createdAt: String(supaReview.created_at || createdAt),
  });
});

router.post('/coupons/validate', async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code) return res.status(400).json({ error: 'Coupon code required.' });

  const { data: supaCoupon } = await supabaseServer
    .from('coupons')
    .select('code, type, value, active')
    .eq('code', code)
    .eq('active', true)
    .maybeSingle();

  if (supaCoupon) {
    return res.json({
      code: supaCoupon.code,
      type: supaCoupon.type,
      value: Number(supaCoupon.value),
      active: true,
    });
  }

  const row = db
    .prepare('SELECT code, type, value, active FROM coupons WHERE code = ? AND active = 1')
    .get(code) as { code: string; type: string; value: number; active: number } | undefined;
  if (!row) {
    return res.status(404).json({ error: 'Invalid or expired coupon code.' });
  }
  res.json({ code: row.code, type: row.type, value: row.value, active: true });
});

router.get('/cart/:sessionKey', async (req, res) => {
  const key = req.params.sessionKey?.trim();
  if (!key) return res.json({ items: [] });

  const user = resolveSessionUser(req);
  const supa = getSupabaseForRequest(user?.supaToken, key);
  try {
    const { data } = await supa.from('carts').select('items_json').eq('session_key', key).maybeSingle();
    if (data && Array.isArray(data.items_json)) {
      return res.json({ items: data.items_json });
    }
  } catch {
    // fallback
  }

  const row = db.prepare('SELECT items_json FROM carts WHERE session_key = ?').get(key) as
    | { items_json: string }
    | undefined;
  try {
    res.json({ items: row ? JSON.parse(row.items_json) : [] });
  } catch {
    res.json({ items: [] });
  }
});

router.put('/cart/:sessionKey', async (req, res) => {
  const key = req.params.sessionKey?.trim();
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!key) return res.status(400).json({ error: 'Invalid cart session key.' });

  const user = resolveSessionUser(req);
  const supa = getSupabaseForRequest(user?.supaToken, key);
  try {
    await supa.from('carts').upsert(
      {
        session_key: key,
        user_id: user?.supaId || null,
        items_json: items,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'session_key' }
    );
  } catch {
    // ignore
  }

  db.prepare(
    'INSERT OR REPLACE INTO carts (session_key, items_json, updated_at) VALUES (?, ?, ?)'
  ).run(key, JSON.stringify(items), new Date().toISOString());
  res.json({ ok: true });
});

router.post('/orders', async (req, res) => {
  const body = req.body || {};
  const user = resolveSessionUser(req);
  const trackingId = `KM-${Math.floor(10000 + Math.random() * 89999)}`;
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const shippingAddress =
    typeof body.shippingAddress === 'string' ? body.shippingAddress.trim() : '';
  const billingAddress =
    typeof body.billingAddress === 'string' && body.billingAddress.trim()
      ? body.billingAddress.trim()
      : shippingAddress;
  const items = Array.isArray(body.items) ? body.items : [];

  if (!customerName || !phone || !shippingAddress || items.length === 0) {
    return res.status(400).json({ error: 'Customer name, phone, address, and items are required.' });
  }

  const createdAt = new Date().toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const subtotal = Number(body.subtotal) || 0;
  const shippingFee = Number(body.shippingFee) || 0;
  const taxAmount = Number(body.taxAmount) || 0;
  const discountAmount = Number(body.discountAmount) || 0;
  const total = Math.max(0, Number(body.total) || subtotal + shippingFee + taxAmount - discountAmount);
  const email = typeof body.email === 'string' ? body.email.trim() : user?.email || '';
  const shippingMethod = typeof body.shippingMethod === 'string' ? body.shippingMethod : 'standard';
  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : 'cod';
  const couponCode = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';

  // Save directly to Supabase Orders (and trigger trg_orders_decrement_stock updates stock)
  const { client: supa } =
    user?.supaToken || user?.supaRefreshToken
      ? await getActiveSupabaseForUser(user)
      : { client: getSupabaseForRequest(null) };
  const { error: supaError } = await supa.from('orders').insert({
    tracking_id: trackingId,
    user_id: user?.supaId || null,
    customer_name: customerName,
    email,
    phone,
    shipping_address: shippingAddress,
    billing_address: billingAddress,
    shipping_method: shippingMethod,
    payment_method: paymentMethod,
    subtotal,
    shipping_fee: shippingFee,
    tax_amount: taxAmount,
    discount_amount: discountAmount,
    coupon_code: couponCode,
    total,
    items_json: items,
    status_step: 1,
  });

  if (supaError) {
    console.error('[Supabase order save error]', supaError);
    return res.status(502).json({ error: `Could not save order to database: ${supaError.message}` });
  }

  // Also decrement stock via admin client if valid (when trigger isn't installed yet)
  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    for (const item of items) {
      const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
      if (typeof item.id === 'string') {
        const { data: prod } = await validAdmin.from('products').select('stock').eq('id', item.id).maybeSingle();
        if (prod) {
          await validAdmin
            .from('products')
            .update({ stock: Math.max(0, Number(prod.stock) - qty) })
            .eq('id', item.id);
        }
      }
    }
  }

  db.prepare(`
    INSERT INTO orders (
      tracking_id, user_id, customer_name, email, phone, shipping_address, billing_address,
      shipping_method, payment_method, subtotal, shipping_fee, tax_amount, discount_amount,
      coupon_code, total, items_json, status_step, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    trackingId,
    user ? user.id : null,
    customerName,
    email,
    phone,
    shippingAddress,
    billingAddress,
    shippingMethod,
    paymentMethod,
    subtotal,
    shippingFee,
    taxAmount,
    discountAmount,
    couponCode,
    total,
    JSON.stringify(items),
    1,
    createdAt
  );

  const decStock = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');
  for (const item of items) {
    const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
    if (typeof item.id === 'string') {
      decStock.run(qty, item.id);
    }
  }

  let emailResult: Awaited<ReturnType<typeof sendCustomerOrderEmail>> = {
    sent: false,
    error: undefined,
    emailDraft: null,
  };
  if (isValidEmailAddress(email)) {
    emailResult = await sendCustomerOrderEmail(
      {
        tracking_id: trackingId,
        customer_name: customerName,
        email,
        phone,
        shipping_address: shippingAddress,
        payment_method: paymentMethod,
        subtotal,
        shipping_fee: shippingFee,
        discount_amount: discountAmount,
        total,
        items_json: items,
      },
      1
    );
  }

  res.status(201).json({
    trackingId,
    customerName,
    email,
    phone,
    address: shippingAddress,
    billingAddress,
    paymentMethod,
    subtotal,
    shippingFee,
    taxAmount,
    discountAmount,
    total,
    items,
    createdAt,
    statusStep: 1,
    emailSent: emailResult.sent,
    emailProvider: emailResult.provider || null,
    emailId: emailResult.emailId || null,
    emailError: emailResult.error || null,
    emailDraft: emailResult.emailDraft,
  });
});

router.get('/orders/track/:trackingId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const rawId = req.params.trackingId.trim().toUpperCase();
  const baseId = rawId.replace(/-[123]$/, '');
  const lookupIds = rawId === baseId ? [rawId] : [rawId, baseId];

  for (const candidateId of lookupIds) {
    try {
      const { data, error } = await supabaseServer.rpc('track_order', { p_tracking_id: candidateId });
      if (!error && data) {
        return res.json(data);
      }
    } catch {
      // fallback
    }
  }

  let row:
    | {
        tracking_id: string;
        customer_name: string;
        email: string;
        phone: string;
        shipping_address: string;
        total: number;
        items_json: string;
        status_step: number;
        created_at: string;
      }
    | undefined;

  for (const candidateId of lookupIds) {
    row = db.prepare('SELECT * FROM orders WHERE UPPER(tracking_id) = ?').get(candidateId) as
      | typeof row
      | undefined;
    if (row) break;
  }

  if (!row) return res.status(404).json({ error: 'Order not found.' });
  res.json({
    trackingId: row.tracking_id,
    customerName: row.customer_name,
    email: row.email || '',
    phone: row.phone || '',
    address: row.shipping_address,
    total: row.total,
    items: typeof row.items_json === 'string' ? JSON.parse(row.items_json || '[]') : row.items_json,
    statusStep: row.status_step,
    createdAt: row.created_at,
  });
});

router.post('/orders/track/message', async (req, res) => {
  const body = req.body || {};
  const trackingId = typeof body.trackingId === 'string' ? body.trackingId.trim().toUpperCase() : '';
  const senderName = typeof body.senderName === 'string' ? body.senderName.trim() : '';
  const senderEmail = typeof body.senderEmail === 'string' ? body.senderEmail.trim() : '';
  const senderPhone = typeof body.senderPhone === 'string' ? body.senderPhone.trim() : '';
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
  const message =
    rawMessage ||
    (trackingId
      ? `Order delivery update & receipt copy requested for ${trackingId}.`
      : 'Order delivery update & receipt copy requested.');
  const sendReceiptToCustomer = body.sendReceipt !== false;

  if (senderEmail && !isValidEmailAddress(senderEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  let orderRecord: Record<string, any> | null = null;
  if (trackingId) {
    try {
      const { data: trackedRpc } = await supabaseServer.rpc('track_order', { p_tracking_id: trackingId });
      if (trackedRpc) {
        orderRecord = trackedRpc as Record<string, any>;
      } else {
        const supa = getSupabaseForRequest(null);
        const { data } = await supa
          .from('orders')
          .select('*')
          .eq('tracking_id', trackingId)
          .maybeSingle();
        if (data) orderRecord = data as Record<string, any>;
      }
    } catch {
      // fallback to local SQLite
    }
    if (!orderRecord) {
      const local = db
        .prepare('SELECT * FROM orders WHERE UPPER(tracking_id) = ?')
        .get(trackingId) as Record<string, any> | undefined;
      if (local) orderRecord = local;
    }
  }

  const resolvedName =
    senderName || String(orderRecord?.customer_name || orderRecord?.customerName || 'Customer').trim();
  const resolvedPhone = senderPhone || String(orderRecord?.phone || 'N/A').trim();
  const resolvedCustomerEmail = senderEmail || String(orderRecord?.email || '').trim();
  const resolvedAddress = String(orderRecord?.shipping_address || orderRecord?.address || '').trim();
  const resolvedTotal = Number(orderRecord?.total ?? body.total ?? 0);
  const statusStep = Number(orderRecord?.status_step ?? orderRecord?.statusStep ?? body.statusStep ?? 0);
  const statusLabel = (ORDER_STATUS_LABELS[statusStep] || ORDER_STATUS_LABELS[0]).label;

  let items: Array<Record<string, any>> = [];
  const rawItems = orderRecord?.items_json ?? orderRecord?.items ?? body.items ?? [];
  if (Array.isArray(rawItems)) {
    items = rawItems;
  } else if (typeof rawItems === 'string') {
    try {
      const parsed = JSON.parse(rawItems || '[]');
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
  }

  const STORE_SUPPORT_EMAIL = 'abdullahwev6@gmail.com';
  const subject = `Karar Matab Order Message${trackingId ? ` (${trackingId})` : ''} — ${resolvedName}`;

  const itemLines = items.length
    ? items.map((it, idx) => {
        const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
        const unit = Number(it.price) || 0;
        return `${idx + 1}. ${String(it.title || 'Herbal Product')} x${qty} — ${formatPkr(unit * qty)}`;
      })
    : ['(No itemized rows attached)'];

  const text = [
    'Karar Matab — Order Tracking Message & Receipt',
    '',
    `Order Tracking ID: ${trackingId || 'N/A'}`,
    `Current Status: ${statusLabel}`,
    `Customer Name: ${resolvedName}`,
    `Phone Number: ${resolvedPhone}`,
    resolvedCustomerEmail ? `Customer Email: ${resolvedCustomerEmail}` : '',
    resolvedAddress ? `Delivery Address: ${resolvedAddress}` : '',
    '',
    '--- CUSTOMER MESSAGE ---',
    message,
    '',
    '--- ORDER RECEIPT SUMMARY ---',
    ...itemLines,
    `Total Amount: ${formatPkr(resolvedTotal)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const htmlItems = items.length
    ? items
        .map((it) => {
          const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
          const unit = Number(it.price) || 0;
          return `<tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e5ece6;font-size:13px;">${escapeHtml(it.title || 'Herbal Product')} x${qty}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e5ece6;font-size:13px;text-align:right;font-weight:700;color:#024414;">${escapeHtml(formatPkr(unit * qty))}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="2" style="padding:8px 10px;font-size:13px;color:#5f6f61;">Order ${escapeHtml(trackingId || 'N/A')}</td></tr>`;

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f5f8f5;padding:24px 12px;color:#142314;">
    <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #d7e5d9;border-radius:16px;overflow:hidden;">
      <div style="background:#024414;padding:18px 22px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#FACC15;font-weight:800;">Karar Matab · Order Support</div>
        <h2 style="margin:6px 0 0;font-size:20px;">Order Message ${trackingId ? `· ${escapeHtml(trackingId)}` : ''}</h2>
      </div>
      <div style="padding:20px 22px;">
        <div style="background:#f6fcf5;border:1px solid #cbe7c8;border-radius:12px;padding:12px 14px;font-size:13px;margin-bottom:16px;">
          <div><strong>Name:</strong> ${escapeHtml(resolvedName)}</div>
          <div><strong>Phone:</strong> ${escapeHtml(resolvedPhone)}</div>
          ${resolvedCustomerEmail ? `<div><strong>Email:</strong> ${escapeHtml(resolvedCustomerEmail)}</div>` : ''}
          <div><strong>Order Status:</strong> <span style="color:#0AA725;font-weight:700;">${escapeHtml(statusLabel)}</span></div>
          ${resolvedAddress ? `<div><strong>Address:</strong> ${escapeHtml(resolvedAddress)}</div>` : ''}
        </div>
        <div style="background:#f9fafb;border-left:4px solid #0AA725;padding:12px 14px;border-radius:6px;margin-bottom:16px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#6b7280;margin-bottom:4px;">Message</div>
          <div style="font-size:14px;line-height:1.55;white-space:pre-line;">${escapeHtml(message)}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
          <tbody>${htmlItems}</tbody>
        </table>
        <div style="display:flex;justify-content:space-between;border-top:1px solid #e5ece6;padding-top:10px;font-size:15px;font-weight:800;color:#024414;">
          <span>Total Price</span>
          <span>${escapeHtml(formatPkr(resolvedTotal))}</span>
        </div>
      </div>
    </div>
  </div>`;

  const recipients = [STORE_SUPPORT_EMAIL];
  if (sendReceiptToCustomer && isValidEmailAddress(resolvedCustomerEmail) && resolvedCustomerEmail.toLowerCase() !== STORE_SUPPORT_EMAIL) {
    recipients.push(resolvedCustomerEmail);
  }

  const delivery = await sendRawEmail({
    to: recipients,
    replyTo: isValidEmailAddress(resolvedCustomerEmail) ? resolvedCustomerEmail : STORE_SUPPORT_EMAIL,
    subject,
    text,
    html,
  });

  const emailDraft: OrderEmailDraft = {
    to: STORE_SUPPORT_EMAIL,
    subject,
    text,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(STORE_SUPPORT_EMAIL)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
    mailtoUrl: `mailto:${encodeURIComponent(STORE_SUPPORT_EMAIL)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
  };

  res.json({
    sent: delivery.sent,
    provider: delivery.provider || null,
    error: delivery.error || null,
    recipients,
    emailDraft,
  });
});

router.post('/newsletter', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  await supabaseServer.from('newsletter').upsert({ email }, { onConflict: 'email' });
  db.prepare('INSERT OR IGNORE INTO newsletter (email, created_at) VALUES (?, ?)').run(
    email,
    new Date().toISOString()
  );
  res.json({ ok: true });
});

// ---------- CUSTOMER DASHBOARD ROUTES (SUPABASE-SYNCED) ----------
router.get('/customer/dashboard', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);

  if (user.supaId && hasAuthContext) {
    try {
      const [addrRes, ordRes, wishRes] = await Promise.all([
        supa.from('addresses').select('*').eq('user_id', user.supaId).order('is_default', { ascending: false }).order('id', { ascending: false }),
        supa.from('orders').select('*').eq('user_id', user.supaId).order('id', { ascending: false }),
        supa.from('wishlist').select('product_id').eq('user_id', user.supaId).order('created_at', { ascending: false }),
      ]);

      return res.json({
        addresses: (addrRes.data || []).map((a: any) => ({
          id: Number(a.id),
          label: String(a.label),
          fullName: String(a.full_name),
          phone: String(a.phone),
          email: String(a.email || ''),
          addressLine1: String(a.address_line1),
          addressLine2: String(a.address_line2 || ''),
          city: String(a.city),
          province: String(a.province),
          postalCode: String(a.postal_code || ''),
          country: String(a.country),
          isDefault: Boolean(a.is_default),
        })),
        orders: (ordRes.data || []).map((o: any) => ({
          trackingId: String(o.tracking_id),
          customerName: String(o.customer_name),
          phone: String(o.phone),
          address: String(o.shipping_address),
          total: Number(o.total),
          items: Array.isArray(o.items_json) ? o.items_json : JSON.parse(o.items_json || '[]'),
          statusStep: Number(o.status_step ?? 1),
          createdAt: new Date(o.created_at).toLocaleDateString('en-PK', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
        })),
        wishlistIds: (wishRes.data || []).map((w: any) => String(w.product_id)),
      });
    } catch {
      // fallback below
    }
  }

  const userId = user.id;
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
    .all(userId) as any[];
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(userId) as any[];
  const wishlistRows = db
    .prepare('SELECT product_id FROM wishlist WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as Array<{ product_id: string }>;

  res.json({
    addresses: addresses.map((a) => ({
      id: a.id,
      label: a.label,
      fullName: a.full_name,
      phone: a.phone,
      email: a.email,
      addressLine1: a.address_line1,
      addressLine2: a.address_line2,
      city: a.city,
      province: a.province,
      postalCode: a.postal_code,
      country: a.country,
      isDefault: Boolean(a.is_default),
    })),
    orders: orders.map((o) => ({
      trackingId: o.tracking_id,
      customerName: o.customer_name,
      phone: o.phone,
      address: o.shipping_address,
      total: o.total,
      items: JSON.parse(o.items_json || '[]'),
      statusStep: o.status_step,
      createdAt: o.created_at,
    })),
    wishlistIds: wishlistRows.map((w) => w.product_id),
  });
});

router.post('/customer/addresses', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const b = req.body || {};
  if (!b.fullName || !b.phone || !b.addressLine1 || !b.city) {
    return res.status(400).json({ error: 'Full name, phone, address line 1, and city are required.' });
  }

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);
  if (user.supaId && hasAuthContext) {
    if (b.isDefault) {
      await supa.from('addresses').update({ is_default: false }).eq('user_id', user.supaId);
    }
    const { data, error } = await supa
      .from('addresses')
      .insert({
        user_id: user.supaId,
        label: String(b.label || 'Home'),
        full_name: String(b.fullName),
        phone: String(b.phone),
        email: String(b.email || user.email),
        address_line1: String(b.addressLine1),
        address_line2: String(b.addressLine2 || ''),
        city: String(b.city),
        province: String(b.province || 'Punjab'),
        postal_code: String(b.postalCode || ''),
        country: String(b.country || 'Pakistan'),
        is_default: Boolean(b.isDefault),
      })
      .select('id')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(201).json({ id: Number(data.id) });
  }

  if (b.isDefault) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
  }
  const info = db
    .prepare(`
      INSERT INTO addresses (
        user_id, label, full_name, phone, email, address_line1, address_line2,
        city, province, postal_code, country, is_default
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      user.id,
      String(b.label || 'Home'),
      String(b.fullName),
      String(b.phone),
      String(b.email || user.email),
      String(b.addressLine1),
      String(b.addressLine2 || ''),
      String(b.city),
      String(b.province || 'Punjab'),
      String(b.postalCode || ''),
      String(b.country || 'Pakistan'),
      b.isDefault ? 1 : 0
    );

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.delete('/customer/addresses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);
  if (user.supaId && hasAuthContext) {
    await supa.from('addresses').delete().eq('id', Number(req.params.id)).eq('user_id', user.supaId);
  }
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(Number(req.params.id), user.id);
  res.json({ ok: true });
});

router.post('/customer/wishlist/:productId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const productId = req.params.productId;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);

  if (user.supaId && hasAuthContext) {
    const { data: exists } = await supa
      .from('wishlist')
      .select('product_id')
      .eq('user_id', user.supaId)
      .eq('product_id', productId)
      .maybeSingle();

    if (exists) {
      await supa.from('wishlist').delete().eq('user_id', user.supaId).eq('product_id', productId);
      return res.json({ saved: false });
    }
    await supa.from('wishlist').insert({ user_id: user.supaId, product_id: productId });
    return res.json({ saved: true });
  }

  const exists = db
    .prepare('SELECT product_id FROM wishlist WHERE user_id = ? AND product_id = ?')
    .get(user.id, productId);
  if (exists) {
    db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(user.id, productId);
    return res.json({ saved: false });
  }
  db.prepare('INSERT INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)').run(
    user.id,
    productId,
    new Date().toISOString()
  );
  res.json({ saved: true });
});

// ---------- ADMIN DASHBOARD ROUTES (ALL CHANGES SYNCED TO SUPABASE) ----------
router.get('/admin/overview', requireAdmin, async (req: AuthenticatedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const { client: supa } = await getActiveSupabaseForUser(req.user);

  try {
    const [ordersRes, productsRes, couponsRes, usersCountRes, newsletterCountRes] = await Promise.all([
      supa.from('orders').select('*').order('id', { ascending: false }),
      supa.from('products').select('*').order('stock', { ascending: true }),
      supa.from('coupons').select('code, type, value, active').order('code', { ascending: true }),
      supa.from('users').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
      supa.from('newsletter').select('email', { count: 'exact', head: true }),
    ]);

    if (!ordersRes.error && !productsRes.error) {
      const supaOrders = ordersRes.data || [];
      const supaProducts = (productsRes.data || []).map(serializeSupabaseProduct);
      const lowStock = supaProducts.filter((p) => p.stock <= p.lowStockThreshold);
      const totalRevenue = supaOrders.reduce((s: number, o: any) => s + Number(o.total || 0), 0);

      return res.json({
        metrics: {
          totalRevenue,
          totalOrders: supaOrders.length,
          totalProducts: supaProducts.length,
          lowStockCount: lowStock.length,
          customersCount: usersCountRes.count ?? 0,
          newsletterCount: newsletterCountRes.count ?? 0,
        },
        lowStockProducts: lowStock,
        orders: supaOrders.map((o: any) => ({
          id: Number(o.id),
          trackingId: String(o.tracking_id),
          customerName: String(o.customer_name),
          email: String(o.email || ''),
          phone: String(o.phone),
          address: String(o.shipping_address),
          paymentMethod: String(o.payment_method || 'cod'),
          total: Number(o.total || 0),
          items: Array.isArray(o.items_json) ? o.items_json : JSON.parse(o.items_json || '[]'),
          statusStep: Number(o.status_step ?? 1),
          createdAt: new Date(o.created_at).toLocaleDateString('en-PK', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
        })),
        coupons: (couponsRes.data || []).map((c: any) => ({
          code: String(c.code),
          type: String(c.type),
          value: Number(c.value ?? 0),
          active: Boolean(c.active),
        })),
      });
    }
  } catch (err) {
    console.warn('[Supabase admin/overview fallback]', err);
  }

  // Fallback to local db
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as any[];
  const products = db.prepare('SELECT * FROM products ORDER BY stock ASC').all() as unknown as ProductRow[];
  const lowStock = products.filter((p) => p.stock <= p.low_stock_threshold).map(serializeProduct);
  const totalRevenue = orders.reduce((s, o) => s + o.total, 0);
  const customersCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }).c;
  const newsletterCount = (db.prepare('SELECT COUNT(*) as c FROM newsletter').get() as { c: number }).c;
  const coupons = db.prepare('SELECT code, type, value, active FROM coupons ORDER BY code ASC').all() as any[];

  res.json({
    metrics: {
      totalRevenue,
      totalOrders: orders.length,
      totalProducts: products.length,
      lowStockCount: lowStock.length,
      customersCount,
      newsletterCount,
    },
    lowStockProducts: lowStock,
    orders: orders.map((o) => ({
      id: o.id,
      trackingId: o.tracking_id,
      customerName: o.customer_name,
      email: String(o.email || ''),
      phone: o.phone,
      address: o.shipping_address,
      paymentMethod: o.payment_method,
      total: o.total,
      items: JSON.parse(o.items_json || '[]'),
      statusStep: o.status_step,
      createdAt: o.created_at,
    })),
    coupons: coupons.map((c) => ({
      code: c.code,
      type: c.type,
      value: c.value,
      active: Boolean(c.active),
    })),
  });
});

router.post('/admin/products', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const p = req.body || {};
  const title = typeof p.title === 'string' ? p.title.trim() : '';
  const category = typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'immunity';
  const price = toFiniteNumber(p.price, 0);

  if (!title || price <= 0) {
    return res.status(400).json({ error: 'Product name and a positive sale price are required.' });
  }

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({
      error: await getMissingSupabaseAuthError(req.user?.email),
    });
  }

  const image = normalizeAssetPath(p.image, '/assets/extracted/best_1.png') || '/assets/extracted/best_1.png';
  const videoUrl = normalizeAssetPath(p.videoUrl, '');
  const id =
    typeof p.id === 'string' && p.id.trim()
      ? p.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')
      : `km-${Date.now()}`;

  const gallery =
    Array.isArray(p.gallery) && p.gallery.length
      ? p.gallery.map((g: unknown) => normalizeAssetPath(g, '')).filter(Boolean)
      : [image];
  if (gallery.length === 0) gallery.push(image);

  const specifications = Array.isArray(p.specifications) ? p.specifications : [];
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ['Regular Family Bundle', 'Large Value Bundle'];
  const colors = Array.isArray(p.colors) && p.colors.length ? p.colors : ['Natural Botanical', 'Classical Glass Jar'];
  const relatedIds = Array.isArray(p.relatedIds) ? p.relatedIds : [];

  const parsedOriginal = toFiniteNumber(p.originalPrice, 0);
  const originalPrice = parsedOriginal > 0 ? parsedOriginal : null;
  const stock = Math.max(0, Math.round(toFiniteNumber(p.stock, 20)));
  const lowStockThreshold = Math.max(1, Math.round(toFiniteNumber(p.lowStockThreshold, 8)));
  const rating = Math.min(5, Math.max(0, toFiniteNumber(p.rating, 4.8)));
  const reviewsCount = Math.max(0, Math.round(toFiniteNumber(p.reviews, 0)));

  const { data: createdSupa, error } = await supa
    .from('products')
    .insert({
      id,
      title,
      subtitle: String(p.subtitle || ''),
      category,
      subcategory: String(p.subcategory || 'Unani Remedies'),
      brand: String(p.brand || 'Karar Matab Classical'),
      sku: String(p.sku || `KM-${id.toUpperCase()}`),
      barcode: String(p.barcode || `8964${Math.floor(10000000 + Math.random() * 89999999)}`),
      product_type: String(p.productType || 'physical'),
      price,
      original_price: originalPrice,
      stock,
      low_stock_threshold: lowStockThreshold,
      rating,
      reviews_count: reviewsCount,
      image,
      gallery_json: gallery,
      video_url: videoUrl,
      cta_label: p.ctaLabel === 'Buy Now' ? 'Buy Now' : 'Add to Cart',
      description: String(p.description || ''),
      short_description: String(p.shortDescription || ''),
      ingredients: String(p.ingredients || 'Pure Unani Botanicals'),
      specifications_json: specifications,
      sizes_json: sizes,
      colors_json: colors,
      related_ids_json: relatedIds,
      is_featured: Boolean(p.isFeatured),
      is_bestseller: Boolean(p.isBestseller),
      is_new_arrival: Boolean(p.isNewArrival),
      is_trending: Boolean(p.isTrending),
      is_special_offer: Boolean(p.isSpecialOffer),
      is_flash_sale: Boolean(p.isFlashSale),
    })
    .select('*')
    .single();

  if (error) {
    const formatted = formatSupabaseWriteError('Failed to save product to Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  db.prepare(`
    INSERT OR REPLACE INTO products (
      id, title, subtitle, category, subcategory, brand, sku, barcode, product_type,
      price, original_price, stock, low_stock_threshold, rating, reviews_count,
      image, gallery_json, video_url, cta_label, description, short_description,
      ingredients, specifications_json, sizes_json, colors_json, related_ids_json,
      is_featured, is_bestseller, is_new_arrival, is_trending, is_special_offer, is_flash_sale, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    title,
    String(p.subtitle || ''),
    category,
    String(p.subcategory || 'Unani Remedies'),
    String(p.brand || 'Karar Matab Classical'),
    String(p.sku || `KM-${id.toUpperCase()}`),
    String(p.barcode || `8964${Math.floor(10000000 + Math.random() * 89999999)}`),
    String(p.productType || 'physical'),
    price,
    originalPrice,
    stock,
    lowStockThreshold,
    rating,
    reviewsCount,
    image,
    JSON.stringify(gallery),
    videoUrl,
    p.ctaLabel === 'Buy Now' ? 'Buy Now' : 'Add to Cart',
    String(p.description || ''),
    String(p.shortDescription || ''),
    String(p.ingredients || 'Pure Unani Botanicals'),
    JSON.stringify(specifications),
    JSON.stringify(sizes),
    JSON.stringify(colors),
    JSON.stringify(relatedIds),
    p.isFeatured ? 1 : 0,
    p.isBestseller ? 1 : 0,
    p.isNewArrival ? 1 : 0,
    p.isTrending ? 1 : 0,
    p.isSpecialOffer ? 1 : 0,
    p.isFlashSale ? 1 : 0,
    new Date().toISOString()
  );

  res.status(201).json(serializeSupabaseProduct(createdSupa));
});

router.put('/admin/products/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const id = req.params.id;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({
      error: await getMissingSupabaseAuthError(req.user?.email),
    });
  }

  const { data: existingSupa, error: fetchErr } = await supa.from('products').select('*').eq('id', id).maybeSingle();
  if (fetchErr) {
    const formatted = formatSupabaseWriteError('Could not load product', fetchErr);
    return res.status(formatted.status).json({ error: formatted.error });
  }
  if (!existingSupa) return res.status(404).json({ error: 'Product not found.' });

  const p = req.body || {};
  const image = normalizeAssetPath(p.image, existingSupa.image) || existingSupa.image;
  const videoUrl = p.videoUrl !== undefined ? normalizeAssetPath(p.videoUrl, '') : existingSupa.video_url;
  const price = p.price !== undefined ? toFiniteNumber(p.price, Number(existingSupa.price)) : Number(existingSupa.price);
  if (price <= 0) {
    return res.status(400).json({ error: 'Sale price must be greater than 0.' });
  }
  const parsedOriginal = p.originalPrice !== undefined ? toFiniteNumber(p.originalPrice, 0) : null;

  const updatePayload = {
    title: String(p.title ?? existingSupa.title).trim(),
    category: String(p.category ?? existingSupa.category),
    subcategory: String(p.subcategory ?? existingSupa.subcategory),
    brand: String(p.brand ?? existingSupa.brand),
    sku: String(p.sku ?? existingSupa.sku),
    barcode: String(p.barcode ?? existingSupa.barcode),
    product_type: String(p.productType ?? existingSupa.product_type),
    price,
    original_price: parsedOriginal !== null ? (parsedOriginal > 0 ? parsedOriginal : null) : existingSupa.original_price,
    stock: p.stock !== undefined ? Math.max(0, Math.round(toFiniteNumber(p.stock, existingSupa.stock))) : existingSupa.stock,
    low_stock_threshold:
      p.lowStockThreshold !== undefined
        ? Math.max(1, Math.round(toFiniteNumber(p.lowStockThreshold, existingSupa.low_stock_threshold)))
        : existingSupa.low_stock_threshold,
    image,
    gallery_json: Array.isArray(p.gallery)
      ? p.gallery.map((g: unknown) => normalizeAssetPath(g, '')).filter(Boolean)
      : existingSupa.gallery_json,
    video_url: videoUrl,
    description: String(p.description ?? existingSupa.description),
    short_description: String(p.shortDescription ?? existingSupa.short_description),
    ingredients: String(p.ingredients ?? existingSupa.ingredients),
    sizes_json: Array.isArray(p.sizes) ? p.sizes : existingSupa.sizes_json,
    colors_json: Array.isArray(p.colors) ? p.colors : existingSupa.colors_json,
    is_featured: p.isFeatured !== undefined ? Boolean(p.isFeatured) : existingSupa.is_featured,
    is_bestseller: p.isBestseller !== undefined ? Boolean(p.isBestseller) : existingSupa.is_bestseller,
    is_new_arrival: p.isNewArrival !== undefined ? Boolean(p.isNewArrival) : existingSupa.is_new_arrival,
    is_trending: p.isTrending !== undefined ? Boolean(p.isTrending) : existingSupa.is_trending,
    is_special_offer: p.isSpecialOffer !== undefined ? Boolean(p.isSpecialOffer) : existingSupa.is_special_offer,
    is_flash_sale: p.isFlashSale !== undefined ? Boolean(p.isFlashSale) : existingSupa.is_flash_sale,
  };

  const { data: updatedSupa, error: updateErr } = await supa
    .from('products')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (updateErr) {
    const formatted = formatSupabaseWriteError('Failed to update product in Supabase', updateErr);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  db.prepare(`
    UPDATE products SET
      title = ?, category = ?, subcategory = ?, brand = ?, sku = ?, barcode = ?, product_type = ?,
      price = ?, original_price = ?, stock = ?, low_stock_threshold = ?,
      image = ?, gallery_json = ?, video_url = ?, description = ?, short_description = ?, ingredients = ?,
      sizes_json = ?, colors_json = ?,
      is_featured = ?, is_bestseller = ?, is_new_arrival = ?, is_trending = ?, is_special_offer = ?, is_flash_sale = ?
    WHERE id = ?
  `).run(
    updatePayload.title,
    updatePayload.category,
    updatePayload.subcategory,
    updatePayload.brand,
    updatePayload.sku,
    updatePayload.barcode,
    updatePayload.product_type,
    updatePayload.price,
    updatePayload.original_price,
    updatePayload.stock,
    updatePayload.low_stock_threshold,
    updatePayload.image,
    JSON.stringify(updatePayload.gallery_json),
    updatePayload.video_url,
    updatePayload.description,
    updatePayload.short_description,
    updatePayload.ingredients,
    JSON.stringify(updatePayload.sizes_json),
    JSON.stringify(updatePayload.colors_json),
    updatePayload.is_featured ? 1 : 0,
    updatePayload.is_bestseller ? 1 : 0,
    updatePayload.is_new_arrival ? 1 : 0,
    updatePayload.is_trending ? 1 : 0,
    updatePayload.is_special_offer ? 1 : 0,
    updatePayload.is_flash_sale ? 1 : 0,
    id
  );

  res.json(serializeSupabaseProduct(updatedSupa));
});

router.delete('/admin/products/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }
  const { error } = await supa.from('products').delete().eq('id', req.params.id);
  if (error) {
    const formatted = formatSupabaseWriteError('Failed to delete product from Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/admin/products/bulk-import', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const items = Array.isArray(req.body?.products) ? req.body.products : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'Provide a non-empty products array.' });
  }

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }

  const rowsToUpsert: any[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const price = toFiniteNumber(item?.price, 0);
    if (!item?.title || price <= 0) continue;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')
        : `imp-${Date.now()}-${i}`;
    const img = normalizeAssetPath(item.image, '/assets/extracted/best_1.png') || '/assets/extracted/best_1.png';
    const orig = toFiniteNumber(item.originalPrice, 0);

    rowsToUpsert.push({
      id,
      title: String(item.title).trim(),
      subtitle: '',
      category: String(item.category || 'herbs'),
      subcategory: String(item.subcategory || 'Unani Remedies'),
      brand: String(item.brand || 'Karar Matab Classical'),
      sku: String(item.sku || `KM-${id.toUpperCase()}`),
      barcode: String(item.barcode || `8964${Math.floor(10000000 + Math.random() * 89999999)}`),
      product_type: String(item.productType || 'physical'),
      price,
      original_price: orig > 0 ? orig : null,
      stock: Math.max(0, Math.round(toFiniteNumber(item.stock, 20))),
      low_stock_threshold: 8,
      rating: 4.8,
      reviews_count: 0,
      image: img,
      gallery_json: [img],
      video_url: '',
      cta_label: 'Add to Cart',
      description: String(item.description || ''),
      short_description: String(item.shortDescription || ''),
      ingredients: String(item.ingredients || 'Natural Unani Herbs'),
      specifications_json: [],
      sizes_json: ['Regular Family Bundle', 'Large Value Bundle'],
      colors_json: ['Natural Botanical', 'Classical Glass Jar'],
      related_ids_json: [],
      is_featured: Boolean(item.isFeatured),
      is_bestseller: Boolean(item.isBestseller),
      is_new_arrival: Boolean(item.isNewArrival),
      is_trending: Boolean(item.isTrending),
      is_special_offer: Boolean(item.isSpecialOffer),
      is_flash_sale: Boolean(item.isFlashSale),
    });
  }

  if (rowsToUpsert.length === 0) {
    return res.status(400).json({ error: 'No valid products found in import payload.' });
  }

  const { error } = await supa.from('products').upsert(rowsToUpsert, { onConflict: 'id' });
  if (error) {
    const formatted = formatSupabaseWriteError('Supabase bulk import failed', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  res.json({ imported: rowsToUpsert.length });
});

router.get('/admin/products/export', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { client: supa } = await getActiveSupabaseForUser(req.user);
  const { data } = await supa.from('products').select('*').order('created_at', { ascending: true });
  if (data && data.length > 0) {
    return res.json({ products: data.map(serializeSupabaseProduct) });
  }
  const rows = db.prepare('SELECT * FROM products ORDER BY rowid ASC').all() as unknown as ProductRow[];
  res.json({ products: rows.map(serializeProduct) });
});

router.put('/admin/orders/:trackingId/status', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const trackingId = typeof req.params.trackingId === 'string' ? req.params.trackingId.trim().toUpperCase() : '';
  if (!trackingId) {
    return res.status(400).json({ error: 'Valid tracking ID is required.' });
  }
  const step = Math.min(3, Math.max(0, Math.round(toFiniteNumber(req.body?.statusStep, 0))));
  const shouldSendEmail = req.body?.sendEmail !== false;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }

  const { data: supaOrder, error: fetchErr } = await supa
    .from('orders')
    .select('*')
    .eq('tracking_id', trackingId)
    .maybeSingle();

  if (fetchErr) {
    const formatted = formatSupabaseWriteError('Failed to fetch order from Supabase', fetchErr);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  const localOrder = db
    .prepare('SELECT * FROM orders WHERE UPPER(tracking_id) = ?')
    .get(trackingId) as Record<string, any> | undefined;

  if (!supaOrder && !localOrder) {
    return res.status(404).json({ error: `Order ${trackingId} not found.` });
  }

  if (supaOrder) {
    const { error } = await supa
      .from('orders')
      .update({ status_step: step })
      .eq('tracking_id', trackingId);

    if (error) {
      const formatted = formatSupabaseWriteError('Failed to update order status in Supabase', error);
      return res.status(formatted.status).json({ error: formatted.error });
    }
  }

  db.prepare('UPDATE orders SET status_step = ? WHERE UPPER(tracking_id) = ?').run(step, trackingId);

  const orderForEmail: Record<string, any> = supaOrder || localOrder!;
  if (!orderForEmail.email && localOrder?.email) {
    orderForEmail.email = localOrder.email;
  }

  const emailResult = shouldSendEmail
    ? await sendCustomerOrderEmail(orderForEmail, step)
    : { sent: false, error: 'Email sending skipped by admin.', emailDraft: null };

  res.json({
    ok: true,
    statusStep: step,
    customerName: String(orderForEmail.customer_name || ''),
    customerEmail: String(orderForEmail.email || ''),
    emailSent: emailResult.sent,
    emailProvider: emailResult.provider || null,
    emailError: emailResult.error || null,
    emailDraft: emailResult.emailDraft,
  });
});

router.put('/admin/sections', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }

  for (const s of sections) {
    const { error } = await supa
      .from('homepage_sections')
      .update({
        title: String(s.title),
        enabled: Boolean(s.enabled),
        sort_order: Number(s.sortOrder) || 0,
      })
      .eq('id', String(s.id));
    if (error) {
      const formatted = formatSupabaseWriteError('Failed to save sections to Supabase', error);
      return res.status(formatted.status).json({ error: formatted.error });
    }
  }

  const stmt = db.prepare('UPDATE homepage_sections SET title = ?, enabled = ?, sort_order = ? WHERE id = ?');
  for (const s of sections) {
    stmt.run(String(s.title), s.enabled ? 1 : 0, Number(s.sortOrder) || 0, String(s.id));
  }
  res.json({ ok: true });
});

router.put('/admin/settings', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const s = req.body || {};
  const payload = {
    store_name: String(s.storeName || 'Karar Matab'),
    currency: ['PKR', 'USD', 'AED'].includes(s.currency) ? s.currency : 'PKR',
    tax_rate: Math.max(0, toFiniteNumber(s.taxRate, 0)),
    free_shipping_threshold: Math.max(0, toFiniteNumber(s.freeShippingThreshold, 2000)),
    standard_shipping_fee: Math.max(0, toFiniteNumber(s.standardShippingFee, 200)),
    express_shipping_fee: Math.max(0, toFiniteNumber(s.expressShippingFee, 350)),
    announcement_text: String(s.announcementText || 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care'),
    flash_sale_ends_at: String(s.flashSaleEndsAt || new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString()),
  };

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }
  const { error } = await supa.from('store_settings').update(payload).eq('id', 1);
  if (error) {
    const formatted = formatSupabaseWriteError('Failed to save settings to Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  db.prepare(`
    UPDATE store_settings SET
      store_name = ?, currency = ?, tax_rate = ?, free_shipping_threshold = ?,
      standard_shipping_fee = ?, express_shipping_fee = ?, announcement_text = ?,
      flash_sale_ends_at = ?
    WHERE id = 1
  `).run(
    payload.store_name,
    payload.currency,
    payload.tax_rate,
    payload.free_shipping_threshold,
    payload.standard_shipping_fee,
    payload.express_shipping_fee,
    payload.announcement_text,
    payload.flash_sale_ends_at
  );
  res.json({ ok: true });
});

router.post('/admin/coupons', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const type = ['percent', 'flat', 'freeship'].includes(req.body?.type) ? req.body.type : 'percent';
  const value = Math.max(0, toFiniteNumber(req.body?.value, 10));
  if (!code) return res.status(400).json({ error: 'Coupon code is required.' });

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }
  const { error } = await supa
    .from('coupons')
    .upsert({ code, type, value, active: true }, { onConflict: 'code' });

  if (error) {
    const formatted = formatSupabaseWriteError('Failed to save coupon to Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  db.prepare('INSERT OR REPLACE INTO coupons (code, type, value, active) VALUES (?, ?, ?, 1)').run(code, type, value);
  res.json({ code, type, value, active: true });
});

router.delete('/admin/coupons/:code', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const code = req.params.code.toUpperCase();
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }
  const { error } = await supa.from('coupons').delete().eq('code', code);
  if (error) {
    const formatted = formatSupabaseWriteError('Failed to delete coupon from Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }
  db.prepare('DELETE FROM coupons WHERE code = ?').run(code);
  res.json({ ok: true });
});

// ---------- ADMIN-ONLY VIDEO SHOWCASE ROUTES ----------
router.get('/admin/videos', requireAdmin, async (_req: AuthenticatedRequest, res) => {
  const productRows = db.prepare('SELECT id, title FROM products').all() as Array<{ id: string; title: string }>;
  const productTitleById = new Map(productRows.map((p) => [p.id, p.title]));
  const videos = await getSerializedVideos(productTitleById);
  res.json({ videos });
});

router.post('/admin/videos', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
  let videoUrl = typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : '';
  const thumbnailUrl = typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : '';
  const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';

  if (!title) {
    return res.status(400).json({ error: 'Video title is required.' });
  }
  if (!videoUrl) {
    return res.status(400).json({ error: 'Please provide a video URL or upload a video file.' });
  }
  if (!isSafeAssetOrHttpUrl(videoUrl) || (thumbnailUrl && !isSafeAssetOrHttpUrl(thumbnailUrl))) {
    return res.status(400).json({ error: 'Invalid video or thumbnail URL.' });
  }

  const videoId = `vid-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  // If uploaded as base64 data:video/..., try saving as a static file under public/assets/uploads for fast streaming
  const dataVideoMatch = videoUrl.match(/^data:video\/([a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataVideoMatch) {
    const rawSubtype = dataVideoMatch[1].toLowerCase();
    const ext =
      rawSubtype === 'quicktime'
        ? 'mov'
        : rawSubtype.includes('mp4')
        ? 'mp4'
        : rawSubtype.includes('webm')
        ? 'webm'
        : 'mp4';
    const b64 = dataVideoMatch[2];
    try {
      const uploadsDir = path.resolve(process.cwd(), 'public', 'assets', 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      const filename = `${videoId}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, filename), Buffer.from(b64, 'base64'));
      videoUrl = `/assets/uploads/${filename}`;
    } catch {
      // Fallback: keep data:video/... URI if filesystem is read-only
    }
  }

  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO videos (id, title, caption, video_url, thumbnail_url, product_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(videoId, title, caption, videoUrl, thumbnailUrl, productId, createdAt);

  // Best-effort sync to Supabase if store_videos table is provisioned
  try {
    const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
    if (hasAuthContext) {
      await supa.from('store_videos').upsert({
        id: videoId,
        title,
        caption,
        video_url: videoUrl,
        thumbnail_url: thumbnailUrl,
        product_id: productId,
        created_at: createdAt,
      });
    }
  } catch {
    // store_videos table optional
  }

  const prod = productId
    ? (db.prepare('SELECT title FROM products WHERE id = ?').get(productId) as { title?: string } | undefined)
    : undefined;

  res.status(201).json({
    id: videoId,
    title,
    caption: caption || undefined,
    videoUrl,
    thumbnailUrl: thumbnailUrl || undefined,
    productId: productId || undefined,
    productTitle: prod?.title || undefined,
    createdAt,
  });
});

router.delete('/admin/videos/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id || '').trim();
  if (!id) {
    return res.status(400).json({ error: 'Video ID is required.' });
  }

  const existing = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as
    | { id: string; video_url?: string }
    | undefined;

  if (existing?.video_url && existing.video_url.startsWith('/assets/uploads/')) {
    try {
      const filePath = path.resolve(process.cwd(), 'public', existing.video_url.replace(/^\/+/, ''));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore unlink errors
    }
  }

  db.prepare('DELETE FROM videos WHERE id = ?').run(id);

  try {
    const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
    if (hasAuthContext) {
      await supa.from('store_videos').delete().eq('id', id);
    }
  } catch {
    // ignore if table not present
  }

  res.json({ ok: true });
});

// ---------- ADMIN EMAIL DIAGNOSTICS & TEST SEND ROUTES ----------
router.get('/admin/email-status', requireAdmin, (_req: AuthenticatedRequest, res) => {
  res.json(getEmailProviderStatus());
});

router.post('/admin/test-email', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
  if (!isValidEmailAddress(to)) {
    return res.status(400).json({ error: 'Please enter a valid recipient email address.' });
  }

  const subject = 'Karar Matab — Email Delivery Test';
  const text = [
    'Assalam-o-Alaikum,',
    '',
    'This is a live email delivery test from Karar Matab.',
    `Recipient: ${to}`,
    `Sent at: ${new Date().toISOString()}`,
    '',
    'If you received this message, your automated email delivery is active.',
  ].join('\n');

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f5f8f5;padding:24px 12px;color:#142314;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d7e5d9;border-radius:16px;overflow:hidden;">
      <div style="background:#024414;padding:18px 22px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#FACC15;font-weight:800;">Karar Matab</div>
        <h2 style="margin:6px 0 0;font-size:19px;">Email Delivery Verified</h2>
      </div>
      <div style="padding:20px 22px;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 10px;">Assalam-o-Alaikum,</p>
        <p style="margin:0 0 12px;">Your Karar Matab store successfully delivered this test email to <strong>${escapeHtml(to)}</strong>.</p>
        <div style="background:#f6fcf5;border:1px solid #cbe7c8;border-radius:10px;padding:10px 14px;font-size:12px;color:#024414;">
          Sent at ${escapeHtml(new Date().toUTCString())}
        </div>
      </div>
    </div>
  </div>`;

  const delivery = await sendRawEmail({
    to: [to],
    replyTo: 'abdullahwev6@gmail.com',
    subject,
    text,
    html,
  });

  if (!delivery.sent) {
    return res.status(422).json({
      sent: false,
      provider: delivery.provider || 'unconfigured',
      error: delivery.error || 'Could not send test email.',
      status: getEmailProviderStatus(),
    });
  }

  return res.json({
    sent: true,
    to,
    provider: delivery.provider || 'resend',
    emailId: delivery.emailId || null,
    status: getEmailProviderStatus(),
  });
});

// ---------- GEMINI AI ROUTES (SERVER-SIDE ONLY) ----------
router.post('/ai/search', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!query) {
    return res.status(400).json({ error: 'Please enter a search query.' });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AI Search needs GEMINI_API_KEY configured in Settings > Secrets.',
    });
  }

  const { data: supaRows } = await supabaseServer
    .from('products')
    .select('id, title, category, subcategory, brand, price, description, ingredients');

  const rows =
    supaRows && supaRows.length > 0
      ? supaRows
      : db.prepare('SELECT id, title, category, subcategory, brand, price, description, ingredients FROM products').all();

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Customer Query (may be English or Roman Urdu): "${query}"\n\nCatalog JSON:\n${JSON.stringify(rows)}`,
      config: {
        systemInstruction:
          'You are a knowledgeable Unani Hikmat e-commerce search assistant for Karar Matab. Match the customer query (including symptoms, Roman Urdu, Urdu health goals, ingredients, or price intent) to the most relevant product IDs from the provided Catalog JSON. Always return valid JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchedIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Ordered list of matching product IDs from Catalog JSON.',
            },
            summary: {
              type: Type.STRING,
              description: 'Short 1-2 sentence helpful recommendation explaining why these Unani remedies fit.',
            },
            suggestedTerms: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 4 short related search keywords.',
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      matchedIds: Array.isArray(parsed.matchedIds) ? parsed.matchedIds : [],
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      suggestedTerms: Array.isArray(parsed.suggestedTerms) ? parsed.suggestedTerms : [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI search request failed.';
    res.status(502).json({ error: message });
  }
});

router.post('/ai/recommend', async (req, res) => {
  const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : 'Daily immunity, digestion & vitality';
  const viewedTitles = Array.isArray(req.body?.viewedTitles) ? req.body.viewedTitles : [];
  const cartTitles = Array.isArray(req.body?.cartTitles) ? req.body.cartTitles : [];

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AI Recommendations need GEMINI_API_KEY configured in Settings > Secrets.',
    });
  }

  const { data: supaRows } = await supabaseServer
    .from('products')
    .select('id, title, category, price, ingredients, short_description');

  const rows =
    supaRows && supaRows.length > 0
      ? supaRows
      : db.prepare('SELECT id, title, category, price, ingredients, short_description FROM products').all();

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Customer wellness goal: "${goal}"\nRecently viewed: ${JSON.stringify(viewedTitles)}\nIn bag: ${JSON.stringify(cartTitles)}\n\nCatalog:\n${JSON.stringify(rows)}`,
      config: {
        systemInstruction:
          'You are Karar Matab’s Unani AI Advisor. Recommend exactly 4 complementary herbal products from Catalog that best suit the customer goal and browsing context.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            reason: {
              type: Type.STRING,
              description: 'Concise 1-sentence personalized Hikmat insight.',
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      recommendedIds: Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds : [],
      reason: typeof parsed.reason === 'string' ? parsed.reason : '',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI recommendation failed.';
    res.status(502).json({ error: message });
  }
});

router.post('/ai/chat', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AI Assistant needs GEMINI_API_KEY configured in Settings > Secrets.',
    });
  }

  const rawHistory: unknown[] = Array.isArray(req.body?.history) ? req.body.history : [];
  const history = rawHistory
    .slice(-12)
    .filter(
      (item): item is { sender: 'user' | 'bot'; text: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as { sender?: unknown }).sender === 'user' ||
          (item as { sender?: unknown }).sender === 'bot') &&
        typeof (item as { text?: unknown }).text === 'string' &&
        Boolean((item as { text: string }).text.trim())
    )
    .map((item: { sender: 'user' | 'bot'; text: string }) => ({
      role: item.sender === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: item.text.trim() }],
    }));

  const { data: supaRows } = await supabaseServer
    .from('products')
    .select('id, title, category, subcategory, brand, price, short_description, description, ingredients, stock');

  const catalogRows =
    supaRows && supaRows.length > 0
      ? supaRows
      : db
          .prepare(
            'SELECT id, title, category, subcategory, brand, price, short_description, description, ingredients, stock FROM products'
          )
          .all();

  const systemInstruction = `You are the Karar Matab Unani Herbal Care AI Assistant for an authentic Pakistani Unani & Herbal e-commerce store ("Karar Matab").

CRITICAL RULES:
1. Answer ONLY what the user actually asked — directly, accurately, and naturally. Never give generic canned greetings or unrelated answers.
2. Match the user's language automatically: if they write in Roman Urdu (e.g., "kya", "hai", "kitne ka hai", "batao"), reply in natural Roman Urdu; if in Urdu script, reply in Urdu; if in English, reply in clear, warm English.
3. Keep replies concise and helpful (typically 2 to 4 clear sentences, plain text without markdown **bold** stars or bullet clutter so it reads cleanly in a chat bubble).
4. When the user asks about products, prices, ingredients, benefits, or recommendations, use ONLY real products and prices (in Rs.) from the Store Catalog JSON below.
5. For medical/health questions, recommend suitable Unani/herbal products from the catalog thoughtfully and suggest consulting a qualified Hakim or physician for serious conditions.

STORE DETAILS & POLICIES:
- Store Name: Karar Matab — 100% Pure Unani Herbal Care (Pakistan)
- Payments Accepted: Cash on Delivery (COD), JazzCash, Easypaisa, Meezan Bank transfer, Mastercard/Visa Card
- Shipping: Express delivery (1-2 days) & Standard delivery (2-4 days) nationwide across Pakistan
- Order Tracking: Click "Track Package" in the website header and enter the Order ID
- Custom Bundles: Use the Interactive Wellness Basket Builder on the homepage to bundle 3+ herbs for extra savings
- Return Policy: 7-day purity & exchange guarantee on sealed Unani formulations

LIVE STORE CATALOG JSON:
${JSON.stringify(catalogRows)}`;

  try {
    const chat = ai.chats.create({
      model: 'gemini-4-hydrogen',
      history,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const response = await chat.sendMessage({ message });
    const reply = (response.text ?? '').trim();
    if (!reply) {
      return res.status(422).json({ error: 'AI returned an empty response. Please try again.' });
    }
    res.json({ reply });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'AI chat request failed.';
    let cleanMsg = rawMsg;
    try {
      const parsedErr = JSON.parse(rawMsg);
      if (parsedErr?.error?.message) {
        cleanMsg = String(parsedErr.error.message);
      }
    } catch {
      // rawMsg is already plain text
    }
    if (
      cleanMsg.includes('PERMISSION_DENIED') ||
      cleanMsg.includes('API_KEY_INVALID') ||
      cleanMsg.includes('free tier is not available')
    ) {
      cleanMsg =
        'Gemini API key needs billing enabled or a valid GEMINI_API_KEY configured in Settings > Secrets.';
    }
    res.status(422).json({ error: cleanMsg });
  }
});

router.get('/health', async (_req, res) => {
  const anonCheck = await supabaseServer.from('products').select('id').limit(1);
  const serviceCheck = supabaseAdmin ? await checkSupabaseAdminHealth() : null;
  res.json({
    status: 'ok',
    store: 'Karar Matab',
    supabaseAnonOk: !anonCheck.error,
    supabaseAnonError: anonCheck.error?.message || null,
    hasServiceRoleKey: Boolean(supabaseAdmin),
    supabaseServiceOk: serviceCheck ? serviceCheck.ok : null,
    supabaseServiceError: serviceCheck?.error || null,
  });
});

// Mount router on BOTH '/api' AND '/' so requests work with or without prefix
app.use('/api', router);
app.use(router);

// Centralized error handler to prevent unhandled crashes
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

export default app;
