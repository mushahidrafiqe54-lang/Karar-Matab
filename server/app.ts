import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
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
  builtInAiChat,
  builtInAiRecommend,
  builtInAiSearch,
  type BuiltInCatalogItem,
} from './builtInAi.js';
import {
  supabaseUrl,
  supabaseServer,
  supabaseAdmin,
  getSupabaseForRequest,
  getValidSupabaseAdmin,
  checkSupabaseAdminHealth,
  supabaseAnonKey,
} from './supabase.js';

seedDatabaseIfEmpty();

const app = express();
app.set('trust proxy', 1);

function cleanEnvValue(val?: string): string {
  if (!val) return '';
  const trimmed = val.trim().replace(/^["']|["']$/g, '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('MY_') ||
    trimmed.startsWith('your-') ||
    trimmed === 'undefined' ||
    trimmed === 'null'
  ) {
    return '';
  }
  return trimmed;
}

function isAllowedCorsOrigin(origin: string, host: string, appUrl?: string): boolean {
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const originHost = parsedOrigin.host.toLowerCase();
    if (
      (host && originHost === host.toLowerCase()) ||
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1' ||
      parsedOrigin.hostname.endsWith('.run.app') ||
      parsedOrigin.hostname.endsWith('.vercel.app')
    ) {
      return true;
    }
    const cleanAppUrl = cleanEnvValue(appUrl);
    if (cleanAppUrl && origin === new URL(cleanAppUrl).origin) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// CORS Headers (avoid wildcard * alongside authenticated Bearer/cookie requests)
app.use((req, res, next) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const appUrl = process.env.APP_URL?.trim();
  const host = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  const allowedOrigin = isAllowedCorsOrigin(origin, host, appUrl) ? origin : '';

  if (allowedOrigin) {
    res.header('Access-Control-Allow-Origin', allowedOrigin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Vary', 'Origin');
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(allowedOrigin || !origin ? 200 : 403);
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
  sid?: string;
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
  crypto.randomBytes(32).toString('hex');

const gAuth = globalThis as typeof globalThis & {
  __kmSupaSessionVault?: Map<string, { supaToken?: string; supaRefreshToken?: string; exp: number }>;
};
const supaSessionVault = (gAuth.__kmSupaSessionVault ??= new Map());
const MAX_SESSION_VAULT_ENTRIES = 4000;

function pruneSupaSessionVault() {
  const now = Date.now();
  for (const [k, v] of supaSessionVault.entries()) {
    if (v.exp <= now) supaSessionVault.delete(k);
  }
  while (supaSessionVault.size > MAX_SESSION_VAULT_ENTRIES) {
    const oldest = supaSessionVault.keys().next().value;
    if (!oldest) break;
    supaSessionVault.delete(oldest);
  }
}

function signSessionPayload(payload: Omit<AuthUser, 'supaToken' | 'supaRefreshToken'> & { exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `km.${encoded}.${sig}`;
}

const revokedTokens = new Map<string, number>();

function hashTokenKey(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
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
    const sid = typeof parsed.sid === 'string' && parsed.sid ? parsed.sid : undefined;
    const vaultEntry = sid ? supaSessionVault.get(sid) : undefined;
    return {
      id: Number(parsed.id) || 1,
      sid,
      supaId: parsed.supaId,
      supaToken: vaultEntry?.supaToken,
      supaRefreshToken: vaultEntry?.supaRefreshToken,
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

function revokeToken(token: string) {
  const now = Date.now();
  for (const [k, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(k);
  }
  const signed = verifySignedPayload(token);
  if (signed?.sid) {
    supaSessionVault.delete(signed.sid);
  }
  revokedTokens.set(hashTokenKey(token), now + 7 * 24 * 60 * 60 * 1000);
}

function isTokenRevoked(token: string): boolean {
  const key = hashTokenKey(token);
  const exp = revokedTokens.get(key);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedTokens.delete(key);
    return false;
  }
  return true;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function resolveSessionUser(req: Request): AuthUser | null {
  const token = getBearerToken(req);
  if (!token || isTokenRevoked(token)) return null;

  // 1. Stateless HMAC-signed token (Supabase tokens stay strictly server-side in supaSessionVault)
  const signed = verifySignedPayload(token);
  if (signed) {
    return signed;
  }

  // 2. Fallback to local hashed session table
  const tokenHash = hashTokenKey(token);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(tokenHash) as (AuthUser & { expires_at: number }) | undefined;

  if (!row) return null;
  if (Date.now() > row.expires_at) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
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
  pruneSupaSessionVault();
  const ttlMs = rememberMe ? 14 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  const sid = crypto.randomBytes(24).toString('base64url');

  if (user.supaToken || user.supaRefreshToken) {
    supaSessionVault.set(sid, {
      supaToken: user.supaToken,
      supaRefreshToken: user.supaRefreshToken,
      exp: expiresAt,
    });
  }

  const token = signSessionPayload({
    id: user.id,
    sid,
    supaId: user.supaId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    exp: expiresAt,
  });

  // Record SHA-256 hash of bearer token locally (never raw session secrets)
  try {
    db.prepare('INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
      hashTokenKey(token),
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
        if (user.sid) {
          const existing = supaSessionVault.get(user.sid);
          supaSessionVault.set(user.sid, {
            supaToken: user.supaToken,
            supaRefreshToken: user.supaRefreshToken,
            exp: existing?.exp || Date.now() + 24 * 60 * 60 * 1000,
          });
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

function extractVideoUrlFromInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  if (!val) return '';

  // If an <iframe> or <video> embed snippet was pasted, safely extract only its src URL
  if (/<(iframe|video|source|embed)\b/i.test(val)) {
    const srcMatch = val.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const extracted = srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '';
    if (extracted) {
      val = extracted
        .trim()
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");
    }
  }

  if (val.startsWith('//')) {
    val = `https:${val}`;
  }
  if (val.startsWith('assets/')) {
    val = `/${val}`;
  }
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val;
  }
  if (/^data:video\/[a-zA-Z0-9.+-]+;base64,/i.test(val)) {
    return val;
  }
  if (/^(javascript|vbscript|data):/i.test(val)) {
    return '';
  }
  if (!/^https?:\/\//i.test(val) && /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(val)) {
    val = `https://${val}`;
  }
  return val;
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
  const targetEmail = userEmail || getExpectedAdminEmail(getAdminConfigRow()) || 'your admin email';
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
  if (token && !isTokenRevoked(token) && !token.startsWith('km.') && token.includes('.')) {
    try {
      const { data, error } = await supabaseServer.auth.getUser(token);
      if (!error && data?.user) {
        const meta = data.user.user_metadata || {};
        const email = String(data.user.email || '').trim().toLowerCase();
        let resolvedRole: 'customer' | 'admin' = isAuthorizedAdminEmail(email, getAdminConfigRow())
          ? 'admin'
          : 'customer';
        let resolvedName = String(meta.name || email.split('@')[0] || 'Customer');
        let resolvedPhone = String(meta.phone || '');

        try {
          const supaClient = getSupabaseForRequest(token);
          const { data: profile } = await supaClient
            .from('users')
            .select('name, phone, role')
            .eq('id', data.user.id)
            .maybeSingle();
          if (profile) {
            if (profile.name) resolvedName = String(profile.name);
            if (profile.phone) resolvedPhone = String(profile.phone);
            if (profile.role === 'admin') resolvedRole = 'admin';
          }
        } catch {
          // ignore profile lookup error
        }

        const localMatch = db
          .prepare('SELECT id, role FROM users WHERE email = ?')
          .get(email) as { id: number; role: string } | undefined;
        if (localMatch?.role === 'admin') resolvedRole = 'admin';

        req.user = {
          id: localMatch?.id || 1,
          supaId: data.user.id,
          supaToken: token,
          name: resolvedName,
          email,
          phone: resolvedPhone,
          role: resolvedRole,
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
  const STORE_CONTACT_EMAIL = getStoreSupportEmail(getAdminConfigRow());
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
            replyTo: params.replyTo || getStoreSupportEmail(getAdminConfigRow()),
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
        replyTo: params.replyTo || getStoreSupportEmail(getAdminConfigRow()),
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
    replyTo: getStoreSupportEmail(getAdminConfigRow()),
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
  const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY);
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

function getOpenAIConfig(): { apiKey: string; model: string; baseUrl: string } | null {
  const apiKey = cleanEnvValue(process.env.OPENAI_API_KEY);
  if (!apiKey) return null;
  const model = cleanEnvValue(process.env.OPENAI_MODEL) || 'gpt-4o-mini';
  let baseUrl = cleanEnvValue(process.env.OPENAI_BASE_URL) || 'https://api.openai.com/v1';
  if (!/^https?:\/\//i.test(baseUrl)) {
    baseUrl = 'https://api.openai.com/v1';
  }
  baseUrl = baseUrl.replace(/\/+$/, '');
  return { apiKey, model, baseUrl };
}

type OpenAIChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

async function callOpenAIChatCompletion(opts: {
  messages: OpenAIChatMsg[];
  jsonMode?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const cfg = getOpenAIConfig();
  if (!cfg) {
    throw new Error('OPENAI_API_KEY is not configured.');
  }
  const resp = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    signal: opts.signal || AbortSignal.timeout(25000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: opts.messages,
      ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const text = await resp.text();
  let parsed: any = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    // raw text
  }
  if (!resp.ok) {
    const errMsg = parsed?.error?.message || text || `OpenAI API returned HTTP ${resp.status}`;
    throw new Error(`OPENAI_ERROR:${resp.status}:${errMsg}`);
  }
  const content = String(parsed?.choices?.[0]?.message?.content ?? '').trim();
  if (!content) {
    throw new Error('ChatGPT returned an empty response.');
  }
  return content;
}

async function streamOpenAIChatCompletion(opts: {
  messages: OpenAIChatMsg[];
  onDelta: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const cfg = getOpenAIConfig();
  if (!cfg) {
    throw new Error('OPENAI_API_KEY is not configured.');
  }
  const resp = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    signal: opts.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: opts.messages,
      stream: true,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let parsed: any = {};
    try {
      parsed = JSON.parse(errText);
    } catch {
      // ignore
    }
    const errMsg = parsed?.error?.message || errText || `OpenAI API returned HTTP ${resp.status}`;
    throw new Error(`OPENAI_ERROR:${resp.status}:${errMsg}`);
  }
  if (!resp.body) {
    throw new Error('OpenAI stream body unavailable.');
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const chunk = JSON.parse(payload);
        const delta = chunk?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          opts.onDelta(delta);
        }
      } catch {
        // ignore partial chunk
      }
    }
  }
  return fullText.trim();
}

function formatGeminiApiError(err: unknown, fallback: string): string {
  const rawMsg = err instanceof Error ? err.message : fallback;
  if (rawMsg.startsWith('OPENAI_ERROR:')) {
    const detail = rawMsg.split(':').slice(2).join(':').trim();
    if (/invalid_api_key|incorrect api key|unauthorized/i.test(detail)) {
      return 'Your ChatGPT API key appears invalid. Please verify OPENAI_API_KEY in Settings > Secrets.';
    }
    if (/insufficient_quota|exceeded your current quota|billing/i.test(detail)) {
      return 'Your OpenAI/ChatGPT account quota is exhausted. Please check billing on platform.openai.com or update OPENAI_API_KEY in Settings > Secrets.';
    }
    return detail || fallback;
  }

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
    return 'Add OPENAI_API_KEY (for ChatGPT) or a billing-enabled GEMINI_API_KEY in Settings > Secrets to activate the AI Assistant.';
  }
  return cleanMsg || fallback;
}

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

function getExpectedAdminEmail(row?: { admin_email?: string }): string {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (envEmail && isValidEmailAddress(envEmail)) return envEmail;
  const dbEmail = row?.admin_email?.trim().toLowerCase();
  if (dbEmail && isValidEmailAddress(dbEmail)) return dbEmail;
  return '';
}

function isAuthorizedAdminEmail(email: string, row?: { admin_email?: string }): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isValidEmailAddress(normalized)) return false;
  const expected = getExpectedAdminEmail(row);
  if (!expected) return false;
  return normalized === expected;
}

function getStoreSupportEmail(row?: { admin_email?: string }): string {
  const candidates = [
    process.env.STORE_SUPPORT_EMAIL,
    process.env.ADMIN_EMAIL,
    row?.admin_email,
    process.env.SMTP_USER,
  ];
  for (const candidate of candidates) {
    const clean = typeof candidate === 'string' ? candidate.trim().toLowerCase() : '';
    if (clean && isValidEmailAddress(clean)) return clean;
  }
  return 'support@kararmatab.com';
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
    rating: Number(row.rating ?? 0),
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
    revokeToken(token);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(hashTokenKey(token));
  }
  res.json({ ok: true });
});

// ---------- GOOGLE OAUTH POPUP AUTHENTICATION ----------
interface GoogleOAuthStateRecord {
  nonceHash: string;
  createdAt: number;
}

interface GoogleOAuthHandoffRecord {
  user: {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'customer' | 'admin';
    avatarUrl?: string;
    provider?: 'google' | 'email';
    token: string;
  };
  createdAt: number;
}

const GOOGLE_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const GOOGLE_OAUTH_HANDOFF_TTL_MS = 60 * 1000;
const MAX_GOOGLE_OAUTH_ENTRIES = 2000;
const GOOGLE_STATE_COOKIE = 'km_google_oauth_nonce';
const GOOGLE_HANDOFF_COOKIE = 'km_google_handoff';

const gOAuth = globalThis as typeof globalThis & {
  __kmGoogleOAuthStates?: Map<string, GoogleOAuthStateRecord>;
  __kmGoogleOAuthHandoffs?: Map<string, GoogleOAuthHandoffRecord>;
  __kmSupabaseGoogleCache?: { checkedAt: number; enabled: boolean };
};

const googleOAuthStates = (gOAuth.__kmGoogleOAuthStates ??= new Map());
const googleOAuthHandoffs = (gOAuth.__kmGoogleOAuthHandoffs ??= new Map());

function pruneOAuthMaps() {
  const now = Date.now();
  for (const [k, v] of googleOAuthStates.entries()) {
    if (now - v.createdAt > GOOGLE_OAUTH_STATE_TTL_MS) googleOAuthStates.delete(k);
  }
  for (const [k, v] of googleOAuthHandoffs.entries()) {
    if (now - v.createdAt > GOOGLE_OAUTH_HANDOFF_TTL_MS) googleOAuthHandoffs.delete(k);
  }
  while (googleOAuthStates.size > MAX_GOOGLE_OAUTH_ENTRIES) {
    const oldest = googleOAuthStates.keys().next().value;
    if (!oldest) break;
    googleOAuthStates.delete(oldest);
  }
  while (googleOAuthHandoffs.size > MAX_GOOGLE_OAUTH_ENTRIES) {
    const oldest = googleOAuthHandoffs.keys().next().value;
    if (!oldest) break;
    googleOAuthHandoffs.delete(oldest);
  }
}

function parseCookies(req: Request): Record<string, string> {
  const raw = typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (xfProto === 'https') return true;
  const appUrl = cleanEnvValue(process.env.APP_URL);
  return appUrl.startsWith('https://');
}

function resolveExternalAppOrigin(req: Request): string {
  const envAppUrl = cleanEnvValue(process.env.APP_URL);
  if (envAppUrl) {
    try {
      return new URL(envAppUrl).origin;
    } catch {
      // fall back to request headers
    }
  }
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const proto = xfProto === 'https' || req.secure ? 'https' : 'http';
  const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = xfHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  if (host) {
    return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

function setOAuthCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  options: { path: string; maxAgeSec: number }
) {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSec))}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthCookie(req: Request, res: Response, name: string, path: string) {
  setOAuthCookie(req, res, name, '', { path, maxAgeSec: 0 });
}

function safeTimingEqualSha256(raw: string, expectedHex: string): boolean {
  const actualHex = crypto.createHash('sha256').update(raw).digest('hex');
  const a = Buffer.from(actualHex, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isValidGoogleOAuthClientId(value: string): boolean {
  if (!value || value.includes('://') || /\s/.test(value)) return false;
  return value.endsWith('.apps.googleusercontent.com');
}

function getGoogleOAuthClientConfig() {
  const clientId = cleanEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET);
  const validClientId = isValidGoogleOAuthClientId(clientId);
  const validSecret = Boolean(clientSecret && !clientSecret.includes('://'));
  return {
    clientId: validClientId ? clientId : '',
    clientSecret: validSecret ? clientSecret : '',
    configured: Boolean(validClientId && validSecret),
  };
}

async function isSupabaseGoogleProviderEnabled(): Promise<boolean> {
  const cached = gOAuth.__kmSupabaseGoogleCache;
  if (cached && Date.now() - cached.checkedAt < 15_000) {
    return cached.enabled;
  }
  try {
    const resp = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      gOAuth.__kmSupabaseGoogleCache = { checkedAt: Date.now(), enabled: false };
      return false;
    }
    const json = (await resp.json()) as { external?: { google?: boolean } };
    const enabled = Boolean(json?.external?.google);
    gOAuth.__kmSupabaseGoogleCache = { checkedAt: Date.now(), enabled };
    return enabled;
  } catch {
    return false;
  }
}

function renderGooglePopupResultHtml(opts: {
  ok: boolean;
  title: string;
  subtitle: string;
  messageType: 'OAUTH_AUTH_SUCCESS' | 'OAUTH_AUTH_ERROR';
  errorMessage?: string;
}): string {
  const safePayloadJson = JSON.stringify(
    opts.ok
      ? { type: opts.messageType }
      : { type: opts.messageType, error: opts.errorMessage || opts.subtitle }
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(opts.title)} — Karar Matab</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #FAF8F2; color: #111827; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
    .card { max-width: 380px; width: 100%; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 18px 48px rgba(0,0,0,0.08); }
    .badge { width: 48px; height: 48px; border-radius: 999px; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; color: #fff; background: ${opts.ok ? '#0AA725' : '#DC2626'}; }
    h1 { margin: 0 0 8px; font-size: 18px; font-weight: 800; }
    p { margin: 0; font-size: 13px; color: #4B5563; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${opts.ok ? '✓' : '!'}</div>
    <h1>${escapeHtml(opts.title)}</h1>
    <p>${escapeHtml(opts.subtitle)}</p>
  </div>
  <script>
    (function () {
      var payload = ${safePayloadJson};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, ${opts.ok ? 250 : 1800});
    })();
  </script>
</body>
</html>`;
}

function renderSupabaseOAuthPopupHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Completing Google Sign-In — Karar Matab</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #FAF8F2; color: #111827; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
    .card { max-width: 360px; width: 100%; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 18px 48px rgba(0,0,0,0.08); }
    .spin { width: 34px; height: 34px; border: 3px solid #E5E7EB; border-top-color: #0AA725; border-radius: 50%; margin: 0 auto 14px; animation: s 0.75s linear infinite; }
    @keyframes s { to { transform: rotate(360deg); } }
    h1 { margin: 0 0 6px; font-size: 16px; font-weight: 800; }
    p { margin: 0; font-size: 13px; color: #4B5563; }
  </style>
</head>
<body>
  <div class="card">
    <div class="spin"></div>
    <h1>Processing your request...</h1>
    <p id="status-msg">Returning you to Karar Matab safely.</p>
  </div>
  <script>
    (function () {
      var searchParams = new URLSearchParams(window.location.search || '');
      var hashStr = (window.location.hash || '').replace(/^#/, '');
      var hashParams = new URLSearchParams(hashStr);
      var code = searchParams.get('code') || '';
      var accessToken = hashParams.get('access_token') || '';
      var refreshToken = hashParams.get('refresh_token') || '';
      var error = searchParams.get('error_description') || searchParams.get('error') || hashParams.get('error_description') || hashParams.get('error') || '';
      var payload = {
        type: 'SUPABASE_OAUTH_CALLBACK',
        code: code,
        access_token: accessToken,
        refresh_token: refreshToken,
        error: error
      };
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
        } else {
          document.getElementById('status-msg').textContent = 'You can close this window and return to Karar Matab.';
        }
      } catch (e) {}
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, 300);
    })();
  </script>
</body>
</html>`;
}

async function upsertGoogleCustomerAccount(profile: {
  email: string;
  name: string;
  picture?: string;
}): Promise<{
  id: number;
  supaId?: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
}> {
  const normalizedEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim() || normalizedEmail.split('@')[0] || 'Customer';

  let role: 'customer' | 'admin' = 'customer';
  let supaId: string | undefined;
  let phone = '';

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    try {
      const { data: existingSupa } = await validAdmin
        .from('users')
        .select('id, name, phone, role')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existingSupa) {
        supaId = String(existingSupa.id);
        if (existingSupa.phone) phone = String(existingSupa.phone);
        if (existingSupa.role === 'admin') role = 'admin';
      } else {
        const created = await validAdmin.auth.admin.createUser({
          email: normalizedEmail,
          email_confirm: true,
          user_metadata: {
            name: cleanName,
            avatar_url: profile.picture || '',
            provider: 'google',
          },
        });
        if (created.data?.user) {
          supaId = created.data.user.id;
        }
      }
    } catch (err) {
      console.warn('[Google OAuth Supabase sync notice]', err);
    }
  }

  const localUser = db
    .prepare('SELECT id, name, phone, role FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; phone: string; role: string } | undefined;

  let userId = 1;
  if (localUser) {
    userId = Number(localUser.id);
    if (localUser.role === 'admin') role = 'admin';
    if (!phone && localUser.phone) phone = localUser.phone;
    if (cleanName && localUser.name !== cleanName) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(cleanName, userId);
    }
  } else {
    const randomHash = hashSecret(crypto.randomBytes(24).toString('hex'));
    const insertRes = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(cleanName, normalizedEmail, phone, randomHash, role, new Date().toISOString());
    userId = Number(insertRes.lastInsertRowid);
  }

  return {
    id: userId,
    supaId,
    name: cleanName,
    email: normalizedEmail,
    phone,
    role,
  };
}

router.get('/auth/google/url', async (req, res) => {
  pruneOAuthMaps();
  const appOrigin = resolveExternalAppOrigin(req);
  const directCallbackUrl = `${appOrigin}/api/auth/google/direct-callback`;
  const supabasePopupCallbackUrl = `${appOrigin}/api/auth/google/supabase-callback`;
  const supabaseAuthCallbackUrl = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/callback`;

  const { clientId, configured } = getGoogleOAuthClientConfig();
  if (configured) {
    const state = crypto.randomBytes(32).toString('base64url');
    const nonce = crypto.randomBytes(32).toString('base64url');
    const nonceHash = crypto.createHash('sha256').update(nonce).digest('hex');

    googleOAuthStates.set(state, { nonceHash, createdAt: Date.now() });
    setOAuthCookie(req, res, GOOGLE_STATE_COOKIE, nonce, {
      path: '/api/auth/google/direct-callback',
      maxAgeSec: 600,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: directCallbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    return res.json({
      mode: 'direct',
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      callbackUrl: directCallbackUrl,
    });
  }

  const supaGoogleEnabled = await isSupabaseGoogleProviderEnabled();
  if (supaGoogleEnabled) {
    return res.json({
      mode: 'supabase',
      callbackUrl: supabasePopupCallbackUrl,
      supabaseCallbackUrl: supabaseAuthCallbackUrl,
    });
  }

  return res.json({
    mode: 'unconfigured',
    supabaseCallbackUrl: supabaseAuthCallbackUrl,
    directCallbackUrl,
    supabasePopupCallbackUrl,
    appOrigin,
  });
});

router.get(['/auth/google/direct-callback', '/auth/google/direct-callback/'], async (req, res) => {
  pruneOAuthMaps();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const queryError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
  const queryErrorDesc = typeof req.query.error_description === 'string' ? req.query.error_description.trim() : '';
  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';

  const cookies = parseCookies(req);
  const nonceCookie = cookies[GOOGLE_STATE_COOKIE] || '';
  clearOAuthCookie(req, res, GOOGLE_STATE_COOKIE, '/api/auth/google/direct-callback');

  if (queryError) {
    const msg = queryErrorDesc || (queryError === 'access_denied' ? 'Google sign-in was cancelled.' : queryError);
    return res
      .status(400)
      .type('html')
      .send(
        renderGooglePopupResultHtml({
          ok: false,
          title: 'Google Sign-In Cancelled',
          subtitle: msg,
          messageType: 'OAUTH_AUTH_ERROR',
          errorMessage: msg,
        })
      );
  }

  const savedState = state ? googleOAuthStates.get(state) : undefined;
  if (state) googleOAuthStates.delete(state);

  if (
    !code ||
    !state ||
    !savedState ||
    Date.now() - savedState.createdAt > GOOGLE_OAUTH_STATE_TTL_MS ||
    !nonceCookie ||
    !safeTimingEqualSha256(nonceCookie, savedState.nonceHash)
  ) {
    return res
      .status(400)
      .type('html')
      .send(
        renderGooglePopupResultHtml({
          ok: false,
          title: 'Sign-In Verification Failed',
          subtitle: 'Security verification failed or expired. Please click Continue with Google again.',
          messageType: 'OAUTH_AUTH_ERROR',
          errorMessage: 'OAuth security verification failed or expired. Please try again.',
        })
      );
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthClientConfig();
  if (!configured) {
    return res
      .status(503)
      .type('html')
      .send(
        renderGooglePopupResultHtml({
          ok: false,
          title: 'Google OAuth Not Configured',
          subtitle: 'Google OAuth client credentials are not configured on the server.',
          messageType: 'OAUTH_AUTH_ERROR',
          errorMessage: 'Google OAuth client credentials are not configured on the server.',
        })
      );
  }

  try {
    const appOrigin = resolveExternalAppOrigin(req);
    const redirectUri = `${appOrigin}/api/auth/google/direct-callback`;

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string; error_description?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Google authorization code.');
    }

    const userInfoResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const profile = (await userInfoResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!userInfoResp.ok || !profile.email || !isValidEmailAddress(profile.email)) {
      throw new Error('Could not retrieve a verified email address from Google.');
    }
    if (profile.email_verified === false) {
      throw new Error('Your Google account email address must be verified before signing in.');
    }

    const account = await upsertGoogleCustomerAccount({
      email: profile.email,
      name: profile.name || profile.email.split('@')[0],
      picture: profile.picture,
    });

    const sessionToken = createSession(
      {
        id: account.id,
        supaId: account.supaId,
        name: account.name,
        email: account.email,
        phone: account.phone,
        role: account.role,
      },
      true
    );

    const handoffToken = crypto.randomBytes(32).toString('base64url');
    const handoffHash = crypto.createHash('sha256').update(handoffToken).digest('hex');
    googleOAuthHandoffs.set(handoffHash, {
      user: {
        id: account.id,
        name: account.name,
        email: account.email,
        phone: account.phone,
        role: account.role,
        avatarUrl: profile.picture || '',
        provider: 'google',
        token: sessionToken,
      },
      createdAt: Date.now(),
    });

    setOAuthCookie(req, res, GOOGLE_HANDOFF_COOKIE, handoffToken, {
      path: '/api/auth/google/complete',
      maxAgeSec: 60,
    });

    return res
      .status(200)
      .type('html')
      .send(
        renderGooglePopupResultHtml({
          ok: true,
          title: 'Signed in with Google',
          subtitle: 'Processing your request and returning to Karar Matab...',
          messageType: 'OAUTH_AUTH_SUCCESS',
        })
      );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
    return res
      .status(400)
      .type('html')
      .send(
        renderGooglePopupResultHtml({
          ok: false,
          title: 'Google Sign-In Failed',
          subtitle: msg,
          messageType: 'OAUTH_AUTH_ERROR',
          errorMessage: msg,
        })
      );
  }
});

router.get(['/auth/google/supabase-callback', '/auth/google/supabase-callback/'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).type('html').send(renderSupabaseOAuthPopupHtml());
});

router.post('/auth/google/complete', (req, res) => {
  pruneOAuthMaps();
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const host = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  const xhrHeader = String(req.headers['x-requested-with'] || '').toLowerCase();

  if (!origin || !isAllowedCorsOrigin(origin, host, process.env.APP_URL) || xhrHeader !== 'xmlhttprequest') {
    return res.status(403).json({ error: 'Forbidden cross-origin OAuth handoff request.' });
  }

  const cookies = parseCookies(req);
  const handoffToken = cookies[GOOGLE_HANDOFF_COOKIE] || '';
  clearOAuthCookie(req, res, GOOGLE_HANDOFF_COOKIE, '/api/auth/google/complete');

  if (!handoffToken) {
    return res.status(401).json({ error: 'Google sign-in session expired or missing. Please try again.' });
  }

  const handoffHash = crypto.createHash('sha256').update(handoffToken).digest('hex');
  const record = googleOAuthHandoffs.get(handoffHash);
  googleOAuthHandoffs.delete(handoffHash);

  if (!record || Date.now() - record.createdAt > GOOGLE_OAUTH_HANDOFF_TTL_MS) {
    return res.status(401).json({ error: 'Google sign-in handoff expired. Please sign in again.' });
  }

  return res.json(record.user);
});

router.post('/auth/supabase-exchange', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const cleanEmail = user.email.trim().toLowerCase();
  const cleanName = user.name.trim() || cleanEmail.split('@')[0] || 'Customer';
  let userId = user.id;
  let role: 'customer' | 'admin' = user.role === 'admin' ? 'admin' : 'customer';

  const existing = db
    .prepare('SELECT id, role FROM users WHERE email = ?')
    .get(cleanEmail) as { id: number; role: string } | undefined;

  if (existing) {
    userId = Number(existing.id);
    if (existing.role === 'admin') role = 'admin';
  } else {
    const randomHash = hashSecret(crypto.randomBytes(24).toString('hex'));
    const insertRes = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(cleanName, cleanEmail, user.phone || '', randomHash, role, new Date().toISOString());
    userId = Number(insertRes.lastInsertRowid);
  }

  const refreshToken =
    typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()
      ? req.body.refreshToken.trim()
      : user.supaRefreshToken;

  const sessionToken = createSession(
    {
      id: userId,
      supaId: user.supaId,
      supaToken: user.supaToken,
      supaRefreshToken: refreshToken,
      name: cleanName,
      email: cleanEmail,
      phone: user.phone || '',
      role,
    },
    true
  );

  const avatarUrl =
    typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.trim()
      ? req.body.avatarUrl.trim()
      : '';
  const provider =
    typeof req.body?.provider === 'string' && req.body.provider.trim()
      ? req.body.provider.trim()
      : undefined;

  return res.json({
    id: userId,
    name: cleanName,
    email: cleanEmail,
    phone: user.phone || '',
    role,
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(provider ? { provider } : {}),
    token: sessionToken,
  });
});

router.get('/auth/admin-status', async (_req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const validAdmin = await getValidSupabaseAdmin();
  const serverClaimReady = Boolean(!envPass && envEmail && isValidEmailAddress(envEmail) && validAdmin);

  if (envPass) {
    return res.json({ configured: true, viaEnv: true, serverClaimReady: false });
  }

  // Check Supabase via valid service role or public boolean-only RPC
  if (validAdmin) {
    try {
      const [{ data: cfg }, { data: adm }] = await Promise.all([
        validAdmin.from('admin_config').select('passcode_hash, admin_user_id').eq('id', 1).maybeSingle(),
        validAdmin.from('users').select('id').eq('role', 'admin').limit(1),
      ]);
      if (Boolean(cfg?.passcode_hash) || Boolean(cfg?.admin_user_id) || (adm && adm.length > 0)) {
        return res.json({ configured: true, viaEnv: false, serverClaimReady });
      }
    } catch {
      // continue
    }
  } else {
    try {
      const { data, error } = await supabaseServer.rpc('get_admin_status');
      if (!error && data === true) {
        return res.json({ configured: true, viaEnv: false, serverClaimReady });
      }
    } catch {
      // continue
    }
  }

  const row = getAdminConfigRow();
  res.json({ configured: Boolean(row?.passcode_hash), viaEnv: false, serverClaimReady });
});

router.post('/auth/admin-claim', async (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return res.status(403).json({
      error: 'Admin credentials are managed via server secrets. Sign in with your configured admin email and passcode.',
    });
  }

  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || '';
  const validAdmin = await getValidSupabaseAdmin();

  if (!envEmail || !isValidEmailAddress(envEmail) || !validAdmin) {
    return res.status(403).json({
      error:
        'Public first-admin self-claim is disabled. Configure ADMIN_EMAIL and SUPABASE_SERVICE_ROLE_KEY in server secrets for initial setup, or manually promote your confirmed Supabase Auth User UUID in Supabase Dashboard → SQL Editor.',
    });
  }

  const row = getAdminConfigRow();
  let alreadyClaimed = Boolean(row?.passcode_hash);
  if (!alreadyClaimed) {
    try {
      const [{ data: cfg }, { data: adm }] = await Promise.all([
        validAdmin.from('admin_config').select('passcode_hash, admin_user_id').eq('id', 1).maybeSingle(),
        validAdmin.from('users').select('id').eq('role', 'admin').limit(1),
      ]);
      if (Boolean(cfg?.passcode_hash) || Boolean(cfg?.admin_user_id) || (adm && adm.length > 0)) {
        alreadyClaimed = true;
      }
    } catch {
      // continue
    }
  }

  if (alreadyClaimed) {
    return res.status(409).json({
      error: 'Admin portal is already claimed. Please sign in with your password or use Forgot Password.',
    });
  }

  const { email, password, rememberMe } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedEmail || !isValidEmailAddress(normalizedEmail)) {
    return res.status(400).json({ error: 'Please enter a valid admin email address.' });
  }
  if (normalizedEmail !== envEmail) {
    return res.status(403).json({
      error: 'Access denied: Email does not match the pre-configured server ADMIN_EMAIL.',
    });
  }
  if (typeof password !== 'string' || password.trim().length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const cleanPass = password.trim();
  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;

  // Sign in if pre-created in Auth, otherwise create via trusted service_role Admin API
  const signInRes = await supabaseServer.auth.signInWithPassword({
    email: normalizedEmail,
    password: cleanPass,
  });

  if (signInRes.data?.user) {
    supaId = signInRes.data.user.id;
    supaToken = signInRes.data.session?.access_token;
    supaRefreshToken = signInRes.data.session?.refresh_token;
  } else {
    const createRes = await validAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: cleanPass,
      email_confirm: true,
      user_metadata: {
        name: 'Karar Matab Admin',
        phone: '+92 300 0485271',
      },
    });

    if (createRes.error) {
      if (createRes.error.message.toLowerCase().includes('already')) {
        return res.status(409).json({
          error: 'This email already exists in Supabase Auth with another password. Sign in or promote its UUID in SQL Editor.',
        });
      }
      return res.status(400).json({ error: createRes.error.message });
    }

    supaId = createRes.data?.user?.id;
    const postSignIn = await supabaseServer.auth.signInWithPassword({
      email: normalizedEmail,
      password: cleanPass,
    });
    if (postSignIn.data?.session) {
      supaToken = postSignIn.data.session.access_token;
      supaRefreshToken = postSignIn.data.session.refresh_token;
    }
  }

  if (!supaId) {
    return res.status(500).json({ error: 'Failed to resolve Supabase Auth user UUID for admin setup.' });
  }

  const hash = hashSecret(cleanPass);
  const now = new Date().toISOString();

  // Trusted service_role call ONLY — never callable with an authenticated customer JWT
  const { error: claimRpcErr } = await validAdmin.rpc('claim_admin_portal', {
    p_admin_user_id: supaId,
    p_passcode_hash: hash,
  });
  if (claimRpcErr) {
    const msg = claimRpcErr.message.toLowerCase();
    if (msg.includes('already')) {
      return res.status(409).json({ error: claimRpcErr.message });
    }
    return res.status(403).json({ error: claimRpcErr.message });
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
  if (!normalizedEmail || !isValidEmailAddress(normalizedEmail) || typeof password !== 'string' || !password.trim()) {
    return res.status(400).json({ error: 'Valid email address and password are required.' });
  }

  const cleanPass = password.trim();
  const row = getAdminConfigRow();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || '';
  const expectedEmail = getExpectedAdminEmail(row);

  if (envEmail && isValidEmailAddress(envEmail) && normalizedEmail !== envEmail) {
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }
  if (expectedEmail && normalizedEmail !== expectedEmail) {
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }

  let authorized = false;
  let supaId: string | undefined;
  let supaToken: string | undefined;
  let supaRefreshToken: string | undefined;
  let supaUserRole = '';

  // Authenticate against Supabase Auth & check strict database role = 'admin'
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
      if (supaToken) {
        const userClient = getSupabaseForRequest(supaToken);
        const { data: profile } = await userClient
          .from('users')
          .select('role')
          .eq('id', supaId)
          .maybeSingle();
        supaUserRole = String(profile?.role || '');
      }
      if (supaUserRole === 'admin' && (!expectedEmail || normalizedEmail === expectedEmail)) {
        authorized = true;
      }
    } else if (supaSignIn.error) {
      supaAuthErrorMsg = supaSignIn.error.message || '';
    }
  } catch (err) {
    supaNetworkError = true;
    supaAuthErrorMsg = err instanceof Error ? err.message : 'Unable to reach Supabase authentication service.';
    console.error('[Admin Login Supabase connection error]', supaAuthErrorMsg);
  }

  const validAdmin = await getValidSupabaseAdmin();
  let envMatches = false;

  if (envPass) {
    const a = Buffer.from(cleanPass);
    const b = Buffer.from(envPass);
    envMatches = a.length === b.length && crypto.timingSafeEqual(a, b);
    const emailAuthorizedForEnv = Boolean(
      supaUserRole === 'admin' ||
        (envEmail && isValidEmailAddress(envEmail) && normalizedEmail === envEmail) ||
        (expectedEmail && normalizedEmail === expectedEmail)
    );
    if (envMatches && emailAuthorizedForEnv) {
      authorized = true;
      // Trusted provisioning via service_role only when ADMIN_EMAIL + ADMIN_PASSCODE are both set
      if (!supaToken && validAdmin && envEmail && normalizedEmail === envEmail) {
        try {
          const createRes = await validAdmin.auth.admin.createUser({
            email: normalizedEmail,
            password: cleanPass,
            email_confirm: true,
            user_metadata: { name: 'Karar Matab Admin', phone: '+92 300 0485271' },
          });
          if (createRes.data?.user?.id) {
            supaId = createRes.data.user.id;
            const postSignIn = await supabaseServer.auth.signInWithPassword({
              email: normalizedEmail,
              password: cleanPass,
            });
            supaToken = postSignIn.data?.session?.access_token;
            supaRefreshToken = postSignIn.data?.session?.refresh_token;
          }
        } catch {
          // Ignore if user already exists in Auth with a different password
        }
      }
    } else if (envMatches && !emailAuthorizedForEnv) {
      return res.status(403).json({
        error:
          'Admin email is not configured on this server. Set ADMIN_EMAIL in server secrets or promote your Supabase Auth User UUID in Supabase SQL Editor.',
      });
    }
  } else if (!authorized) {
    if (validAdmin) {
      const { data: cfg } = await validAdmin
        .from('admin_config')
        .select('admin_user_id, admin_email, passcode_hash')
        .eq('id', 1)
        .maybeSingle();
      const cfgEmail = String(cfg?.admin_email || '').trim().toLowerCase();
      if (
        cfg?.passcode_hash &&
        cfgEmail === normalizedEmail &&
        (!supaId || !cfg.admin_user_id || cfg.admin_user_id === supaId) &&
        verifySecret(cleanPass, cfg.passcode_hash)
      ) {
        authorized = true;
      }
    }
    if (
      !authorized &&
      row?.passcode_hash &&
      row.admin_email &&
      row.admin_email.trim().toLowerCase() === normalizedEmail &&
      verifySecret(cleanPass, row.passcode_hash)
    ) {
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

  const now = new Date().toISOString();
  const passHash = hashSecret(cleanPass);

  // Sync admin promotion strictly via service_role when server secrets verified the admin email
  if (validAdmin && supaId && supaUserRole !== 'admin' && envMatches && envEmail && normalizedEmail === envEmail) {
    try {
      await validAdmin.rpc('claim_admin_portal', {
        p_admin_user_id: supaId,
        p_passcode_hash: passHash,
      });
    } catch {
      // Ignore if already bound to another UUID
    }
  }

  if (!row?.admin_email?.trim()) {
    db.prepare(
      'INSERT OR REPLACE INTO admin_config (id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at) VALUES (1, ?, ?, ?, "", 0)'
    ).run(normalizedEmail, row?.passcode_hash || passHash, now);
  }

  let adminUser = db
    .prepare('SELECT id, name, email, phone FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; email: string; phone: string } | undefined;

  if (!adminUser) {
    const resInsert = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('Karar Matab Admin', normalizedEmail, '+92 300 0485271', passHash, 'admin', now);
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

const customerResetMemory = new Map<string, { codeHash: string; expiresAt: number }>();

function buildPasswordResetEmail(recipientEmail: string, code: string, isAdminReset: boolean) {
  const title = isAdminReset ? 'Admin Portal Password Reset' : 'Account Password Reset';
  const subject = `Karar Matab — ${title} Verification Code (${code})`;
  const text = [
    'Karar Matab — Pure Unani Herbal Care',
    '',
    `Assalam-o-Alaikum,`,
    '',
    `We received a request to reset the password for ${recipientEmail}.`,
    `Your 6-digit verification code is: ${code}`,
    '',
    'This verification code expires in 15 minutes.',
    'If you did not request this password reset, you may safely ignore this email.',
  ].join('\n');

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f5f8f5;padding:24px 12px;color:#142314;">
    <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #d7e5d9;border-radius:16px;overflow:hidden;">
      <div style="background:#024414;padding:18px 22px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#FACC15;font-weight:800;">Karar Matab · Account Security</div>
        <h2 style="margin:6px 0 0;font-size:20px;">${escapeHtml(title)}</h2>
      </div>
      <div style="padding:22px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Assalam-o-Alaikum,</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#394a3b;">
          Use the 6-digit verification code below to reset the password for <strong>${escapeHtml(recipientEmail)}</strong>:
        </p>
        <div style="background:#f6fcf5;border:2px dashed #0AA725;border-radius:12px;padding:16px;text-align:center;margin-bottom:18px;">
          <span style="font-size:30px;font-weight:900;letter-spacing:0.25em;color:#024414;">${escapeHtml(code)}</span>
        </div>
        <p style="margin:0;font-size:12px;color:#5f6f61;">This code expires in 15 minutes. Never share this code with anyone.</p>
      </div>
    </div>
  </div>`;

  return { subject, text, html };
}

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

  const redirectTo = process.env.APP_URL?.trim() || undefined;
  try {
    await supabaseServer.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
  } catch {
    // Best-effort Supabase reset link
  }

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecret(code);
  const expiresAt = Date.now() + 15 * 60 * 1000;
  db.prepare('UPDATE admin_config SET reset_token_hash = ?, reset_expires_at = ? WHERE id = 1').run(
    codeHash,
    expiresAt
  );

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    try {
      await validAdmin
        .from('admin_config')
        .update({ reset_token_hash: codeHash, reset_expires_at: expiresAt })
        .eq('id', 1);
    } catch {
      // ignore if Supabase service write fails
    }
  }

  const emailTarget = isValidEmailAddress(email) ? email : getStoreSupportEmail(row);
  const mailPayload = buildPasswordResetEmail(emailTarget, code, true);
  const delivery = await sendRawEmail({
    to: [emailTarget],
    replyTo: getStoreSupportEmail(row),
    subject: mailPayload.subject,
    text: mailPayload.text,
    html: mailPayload.html,
  });

  res.json({
    viaEnv: false,
    emailSent: delivery.sent,
    provider: delivery.provider || null,
    emailError: delivery.error || null,
    message: delivery.sent
      ? `A 6-digit verification code has been emailed to ${emailTarget} (valid for 15 minutes).`
      : 'Password recovery link requested via Supabase Auth. Check your email inbox or configure Resend / Gmail SMTP for 6-digit OTP emails.',
  });
});

router.post('/auth/admin-reset', async (req, res) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.status(403).json({ error: 'Password is managed via server environment.' });
  }
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();

  if (!row || !isAuthorizedAdminEmail(normalizedEmail, row)) {
    return res.status(400).json({ error: 'Invalid admin email address.' });
  }

  let storedHash = row.reset_token_hash || '';
  let storedExpiresAt = Number(row.reset_expires_at || 0);
  const validAdmin = await getValidSupabaseAdmin();
  if ((!storedHash || Date.now() > storedExpiresAt) && validAdmin) {
    try {
      const { data: cfg } = await validAdmin
        .from('admin_config')
        .select('reset_token_hash, reset_expires_at')
        .eq('id', 1)
        .maybeSingle();
      if (cfg?.reset_token_hash) {
        storedHash = String(cfg.reset_token_hash);
        storedExpiresAt = Number(cfg.reset_expires_at || 0);
      }
    } catch {
      // ignore
    }
  }

  if (!storedHash || Date.now() > storedExpiresAt) {
    return res.status(400).json({ error: 'Reset code is missing or expired. Request a new code.' });
  }
  if (typeof code !== 'string' || !verifySecret(code.trim(), storedHash)) {
    return res.status(401).json({ error: 'Invalid verification code.' });
  }
  if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const cleanPass = newPassword.trim();
  const newHash = hashSecret(cleanPass);
  db.prepare(
    'UPDATE admin_config SET passcode_hash = ?, reset_token_hash = "", reset_expires_at = 0 WHERE id = 1'
  ).run(newHash);
  db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(newHash, normalizedEmail);

  if (validAdmin) {
    try {
      await validAdmin
        .from('admin_config')
        .update({ passcode_hash: newHash, reset_token_hash: '', reset_expires_at: 0 })
        .eq('id', 1);
      const { data: supaUser } = await validAdmin
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();
      if (supaUser?.id) {
        await validAdmin.auth.admin.updateUserById(String(supaUser.id), { password: cleanPass });
      }
    } catch {
      // ignore Supabase admin sync error
    }
  }

  res.json({ ok: true, message: 'Admin password updated! You can now sign in with your new password.' });
});

router.post('/auth/customer-forgot', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmailAddress(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const redirectTo =
    (typeof req.body?.redirectTo === 'string' && req.body.redirectTo.trim()) ||
    process.env.APP_URL?.trim() ||
    undefined;

  let supaRecoverySent = false;
  let supaRecoveryError = '';
  try {
    const { error } = await supabaseServer.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined
    );
    if (!error) {
      supaRecoverySent = true;
    } else {
      supaRecoveryError = error.message || '';
    }
  } catch (err) {
    supaRecoveryError = err instanceof Error ? err.message : '';
  }

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecret(code);
  const expiresAt = Date.now() + 15 * 60 * 1000;
  customerResetMemory.set(email, { codeHash, expiresAt });
  db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires_at = ? WHERE email = ?').run(
    codeHash,
    expiresAt,
    email
  );

  const mailPayload = buildPasswordResetEmail(email, code, false);
  const delivery = await sendRawEmail({
    to: [email],
    replyTo: getStoreSupportEmail(getAdminConfigRow()),
    subject: mailPayload.subject,
    text: mailPayload.text,
    html: mailPayload.html,
  });

  if (!delivery.sent && !supaRecoverySent) {
    return res.status(422).json({
      sent: false,
      supaRecoverySent: false,
      emailError: delivery.error || supaRecoveryError || 'Could not deliver password reset email.',
      error: delivery.error || supaRecoveryError || 'Password reset email could not be sent right now.',
    });
  }

  res.json({
    ok: true,
    sent: delivery.sent,
    provider: delivery.provider || (supaRecoverySent ? 'supabase' : null),
    supaRecoverySent,
    emailError: delivery.error || null,
    message: delivery.sent
      ? `We sent a 6-digit password reset code to ${email} via ${delivery.provider === 'resend' ? 'Resend' : 'email'} (plus a Supabase recovery link if enabled).`
      : `Password recovery link sent to ${email}. Check your inbox and spam folder.`,
  });
});

router.post('/auth/customer-reset', async (req, res) => {
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmailAddress(normalizedEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof code !== 'string' || !code.trim()) {
    return res.status(400).json({ error: 'Please enter the 6-digit verification code sent to your email.' });
  }
  if (typeof newPassword !== 'string' || newPassword.trim().length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }

  const memEntry = customerResetMemory.get(normalizedEmail);
  const localUser = db
    .prepare('SELECT id, name, email, phone, password_hash, role, reset_token_hash, reset_expires_at FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | (AuthUser & { password_hash: string; reset_token_hash?: string; reset_expires_at?: number })
    | undefined;

  const storedHash = memEntry?.codeHash || localUser?.reset_token_hash || '';
  const storedExpiresAt = memEntry?.expiresAt || Number(localUser?.reset_expires_at || 0);

  if (!storedHash || Date.now() > storedExpiresAt) {
    return res.status(400).json({ error: 'Verification code is missing or expired. Please request a new code.' });
  }
  if (!verifySecret(code.trim(), storedHash)) {
    return res.status(401).json({ error: 'Invalid verification code.' });
  }

  const cleanPass = newPassword.trim();
  const newHash = hashSecret(cleanPass);
  customerResetMemory.delete(normalizedEmail);

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    try {
      const { data: supaUser } = await validAdmin
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();
      if (supaUser?.id) {
        await validAdmin.auth.admin.updateUserById(String(supaUser.id), { password: cleanPass });
      }
    } catch {
      // continue updating local record
    }
  }

  if (localUser) {
    db.prepare(
      'UPDATE users SET password_hash = ?, reset_token_hash = ?, reset_expires_at = 0 WHERE email = ?'
    ).run(newHash, '', normalizedEmail);
  } else {
    db.prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      normalizedEmail.split('@')[0],
      normalizedEmail,
      '',
      newHash,
      'customer',
      new Date().toISOString()
    );
  }

  res.json({
    ok: true,
    message: 'Your password has been updated successfully. You can now sign in with your new password.',
  });
});

router.post('/auth/customer-sync-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const newHash = hashSecret(newPassword);
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(req.user!.email);
  if (existing) {
    db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(newHash, req.user!.email);
  } else {
    db.prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      req.user!.name || req.user!.email.split('@')[0],
      req.user!.email,
      req.user!.phone || '',
      newHash,
      req.user!.role,
      new Date().toISOString()
    );
  }
  res.json({ ok: true });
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

const hiddenReviewsFilePath = path.resolve(process.cwd(), 'data', 'hidden-reviews.json');

function readHiddenReviewIds(): Set<number> {
  try {
    if (!fs.existsSync(hiddenReviewsFilePath)) return new Set();
    const parsed = JSON.parse(fs.readFileSync(hiddenReviewsFilePath, 'utf8'));
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0));
  } catch {
    return new Set();
  }
}

function writeHiddenReviewIds(ids: Set<number>): void {
  try {
    const dir = path.dirname(hiddenReviewsFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(hiddenReviewsFilePath, JSON.stringify(Array.from(ids), null, 2), 'utf8');
  } catch {
    // ignore in read-only environments
  }
}

// ---------- PUBLIC STOREFRONT ROUTES (LIVE SUPABASE READS) ----------
router.get('/storefront', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  const hiddenReviewIds = readHiddenReviewIds();

  try {
    const [productsRes, sectionsRes, settingsRes, couponsRes, reviewsRes] = await Promise.all([
      supabaseServer.from('products').select('*').order('created_at', { ascending: true }),
      supabaseServer.from('homepage_sections').select('id, label, title, enabled, sort_order').order('sort_order', { ascending: true }),
      supabaseServer.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      supabaseServer.from('coupons').select('code, type, value, active').eq('active', true),
      supabaseServer.from('reviews').select('*').order('id', { ascending: false }).limit(50),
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

      const reviews = (reviewsRes.data || [])
        .filter((r: any) => !Boolean(r.is_hidden) && !hiddenReviewIds.has(Number(r.id)))
        .map((r: any) => ({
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
       LIMIT 50`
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
    reviews: reviewRows
      .filter((r) => !Boolean(r.is_hidden) && !hiddenReviewIds.has(Number(r.id)))
      .map((r) => ({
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
  const cleanProductId = typeof productId === 'string' ? productId.trim() : '';
  const cleanUserName = typeof userName === 'string' ? userName.trim() : '';
  const cleanComment = typeof comment === 'string' ? comment.trim() : '';
  if (!cleanProductId || !cleanUserName || !cleanComment) {
    return res.status(400).json({ error: 'Product, name, and review comment are required.' });
  }
  if (cleanUserName.length < 2 || cleanUserName.length > 80) {
    return res.status(400).json({ error: 'Reviewer name must be between 2 and 80 characters.' });
  }
  if (cleanComment.length < 4 || cleanComment.length > 1500) {
    return res.status(400).json({ error: 'Review comment must be between 4 and 1500 characters.' });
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

const CART_SESSION_KEY_REGEX = /^[A-Za-z0-9_-]{32,128}$/;

router.get('/cart/:sessionKey', async (req, res) => {
  const key = req.params.sessionKey?.trim();
  if (!key || !CART_SESSION_KEY_REGEX.test(key)) {
    return res.status(400).json({ error: 'A high-entropy cart session token (32+ characters) is required.' });
  }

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
  if (!key || !CART_SESSION_KEY_REGEX.test(key)) {
    return res.status(400).json({ error: 'A high-entropy cart session token (32+ characters) is required.' });
  }
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length > 50) {
    return res.status(400).json({ error: 'Shopping bag cannot contain more than 50 line items.' });
  }
  const items = rawItems
    .filter((it: any) => it && typeof it === 'object' && typeof it.id === 'string' && it.id.trim())
    .map((it: any) => {
      const sanitized: Record<string, any> = {
        id: String(it.id).trim().slice(0, 120),
        title: String(it.title || 'Herbal Product').trim().slice(0, 180),
        price: Math.max(0, toFiniteNumber(it.price, 0)),
        image: normalizeAssetPath(it.image, '/assets/extracted/best_1.png') || '/assets/extracted/best_1.png',
        quantity: Math.min(50, Math.max(1, Math.round(toFiniteNumber(it.quantity, 1)))),
      };
      if (typeof it.productId === 'string' && it.productId.trim()) sanitized.productId = it.productId.trim().slice(0, 120);
      if (typeof it.packSize === 'string' && it.packSize.trim()) sanitized.packSize = it.packSize.trim().slice(0, 80);
      if (typeof it.variant === 'string' && it.variant.trim()) sanitized.variant = it.variant.trim().slice(0, 80);
      if (Array.isArray(it.bundleItemIds)) {
        sanitized.bundleItemIds = it.bundleItemIds.slice(0, 10).map((b: unknown) => String(b).trim()).filter(Boolean);
      }
      return sanitized;
    });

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
  res.json({ ok: true, count: items.length });
});

const READY_BASKET_CATALOG: Record<string, { title: string; price: number; bundleItemIds: string[] }> = {
  'basket-cough': {
    title: 'Coughs & Piles Care Basket (3 Items)',
    price: 2999,
    bundleItemIds: ['best-1', 'best-2', 'super-1'],
  },
  'basket-immunity': {
    title: 'Congrats Careen Immunity Basket (3 Items)',
    price: 3199,
    bundleItemIds: ['best-6', 'super-2', 'best-1'],
  },
  'basket-vitality': {
    title: "Men's Vitality & Stamina Basket (3 Items)",
    price: 2999,
    bundleItemIds: ['best-3', 'best-4', 'super-3'],
  },
};

const guestOrderIpWindow = new Map<string, number[]>();
const guestOrderContactWindow = new Map<string, number[]>();
const guestOrderDuplicateWindow = new Map<string, number>();
const orderIdempotencyCache = new Map<string, { payload: Record<string, any>; createdAt: number }>();
const ALLOWED_PAYMENT_METHODS = new Set(['cod', 'jazzcash', 'easypaisa', 'ibft', 'card']);
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

function pruneOrderIdempotencyCache() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [k, entry] of orderIdempotencyCache.entries()) {
    if (entry.createdAt < cutoff) orderIdempotencyCache.delete(k);
  }
}

router.get('/payments/status', (_req, res) => {
  res.json({
    cod: { enabled: true, mode: 'cash_on_delivery' },
    jazzcash: { enabled: true, mode: 'manual_verification', gatewayConfigured: Boolean(process.env.JAZZCASH_MERCHANT_ID && process.env.JAZZCASH_INTEGRITY_SALT) },
    easypaisa: { enabled: true, mode: 'manual_verification', gatewayConfigured: Boolean(process.env.EASYPAISA_STORE_ID && process.env.EASYPAISA_HASH_KEY) },
    ibft: { enabled: true, mode: 'manual_verification' },
    card: { enabled: true, mode: 'manual_verification', gatewayConfigured: Boolean(process.env.STRIPE_SECRET_KEY) },
  });
});

function getClientIpKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  return (first || req.ip || req.socket.remoteAddress || 'unknown').trim().toLowerCase();
}

function checkGuestCheckoutSpam(
  req: Request,
  user: AuthUser | null,
  phoneDigits: string,
  email: string
): { blocked: boolean; error?: string } {
  if (user) return { blocked: false };

  const now = Date.now();
  const min15Ago = now - 15 * 60 * 1000;
  const day24Ago = now - 24 * 60 * 60 * 1000;

  const ipKey = getClientIpKey(req);
  const ipTimestamps = (guestOrderIpWindow.get(ipKey) || []).filter((ts) => ts >= min15Ago);
  guestOrderIpWindow.set(ipKey, ipTimestamps);
  if (ipTimestamps.length >= 10) {
    return { blocked: true, error: 'Too many guest checkout requests from this network. Please try again later.' };
  }

  const contactKeys = [`phone:${phoneDigits}`];
  if (email) contactKeys.push(`email:${email.toLowerCase()}`);

  for (const cKey of contactKeys) {
    const timestamps = (guestOrderContactWindow.get(cKey) || []).filter((ts) => ts >= day24Ago);
    guestOrderContactWindow.set(cKey, timestamps);
    const recent15 = timestamps.filter((ts) => ts >= min15Ago);
    if (recent15.length >= 3) {
      return { blocked: true, error: 'Too many guest orders placed recently. Please wait 15 minutes before ordering again.' };
    }
    if (timestamps.length >= 6) {
      return { blocked: true, error: 'Daily guest order limit reached. Please sign in or contact store support.' };
    }
  }

  return { blocked: false };
}

function checkGuestDuplicate(
  user: AuthUser | null,
  phoneDigits: string,
  email: string,
  total: number
): { blocked: boolean; error?: string } {
  const now = Date.now();
  const windowMs = user ? 20 * 1000 : 60 * 1000;
  const cutoff = now - 60 * 1000;
  for (const [k, ts] of guestOrderDuplicateWindow.entries()) {
    if (ts < cutoff) guestOrderDuplicateWindow.delete(k);
  }

  const dupKeys = user
    ? [`user:${user.supaId || user.id}:${Math.round(total)}`]
    : [`phone:${phoneDigits}:${Math.round(total)}`];
  if (!user && email) dupKeys.push(`email:${email.toLowerCase()}:${Math.round(total)}`);
  for (const dk of dupKeys) {
    const lastTs = guestOrderDuplicateWindow.get(dk);
    if (lastTs && lastTs >= now - windowMs) {
      return {
        blocked: true,
        error: user
          ? 'This order was just submitted. Please wait 20 seconds before placing the exact same order again.'
          : 'Duplicate guest order detected. Please wait 60 seconds before submitting the same order again.',
      };
    }
  }
  return { blocked: false };
}

function recordGuestOrderSuccess(
  req: Request,
  user: AuthUser | null,
  phoneDigits: string,
  email: string,
  total: number
): void {
  const now = Date.now();
  if (user) {
    guestOrderDuplicateWindow.set(`user:${user.supaId || user.id}:${Math.round(total)}`, now);
    return;
  }
  const ipKey = getClientIpKey(req);
  guestOrderIpWindow.set(ipKey, [...(guestOrderIpWindow.get(ipKey) || []), now]);
  guestOrderContactWindow.set(`phone:${phoneDigits}`, [...(guestOrderContactWindow.get(`phone:${phoneDigits}`) || []), now]);
  if (email) {
    guestOrderContactWindow.set(`email:${email.toLowerCase()}`, [
      ...(guestOrderContactWindow.get(`email:${email.toLowerCase()}`) || []),
      now,
    ]);
  }
  guestOrderDuplicateWindow.set(`phone:${phoneDigits}:${Math.round(total)}`, now);
  if (email) {
    guestOrderDuplicateWindow.set(`email:${email.toLowerCase()}:${Math.round(total)}`, now);
  }
}

function resolveCatalogProduct(
  rawId: string,
  explicitProductId: string,
  productById: Map<string, { id: string; title: string; price: number; stock: number; sizes?: string[] }>,
  orderedProducts: Array<{ id: string; title: string; price: number; stock: number; sizes?: string[] }>
) {
  if (explicitProductId && productById.has(explicitProductId)) {
    return productById.get(explicitProductId);
  }
  if (productById.has(rawId)) {
    return productById.get(rawId);
  }
  let bestMatch: (typeof orderedProducts)[number] | undefined;
  for (const prod of orderedProducts) {
    if (rawId.startsWith(`${prod.id}-`)) {
      if (!bestMatch || prod.id.length > bestMatch.id.length) {
        bestMatch = prod;
      }
    }
  }
  return bestMatch;
}

router.post('/orders', async (req, res) => {
  const body = req.body || {};
  const user = resolveSessionUser(req);
  let trackingId = `KM-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const phoneDigits = phone.replace(/\D/g, '');
  const shippingAddress =
    typeof body.shippingAddress === 'string' ? body.shippingAddress.trim() : '';
  const billingAddress =
    typeof body.billingAddress === 'string' && body.billingAddress.trim()
      ? body.billingAddress.trim()
      : shippingAddress;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!customerName || !phone || !shippingAddress || rawItems.length === 0) {
    return res.status(400).json({ error: 'Customer name, phone, address, and items are required.' });
  }
  if (customerName.length < 2 || customerName.length > 120) {
    return res.status(400).json({ error: 'Customer name must be between 2 and 120 characters.' });
  }
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    return res.status(400).json({ error: 'Please provide a valid phone number (7 to 15 digits).' });
  }
  if (shippingAddress.length < 8 || shippingAddress.length > 400) {
    return res.status(400).json({ error: 'Shipping address must be between 8 and 400 characters.' });
  }
  if (rawItems.length > 25) {
    return res.status(400).json({ error: 'An order can contain at most 25 line items.' });
  }

  const email = typeof body.email === 'string' ? body.email.trim() : user?.email || '';
  if (email && !isValidEmailAddress(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const rateCheck = checkGuestCheckoutSpam(req, user, phoneDigits, email);
  if (rateCheck.blocked) {
    return res.status(429).json({ error: rateCheck.error });
  }

  const shippingMethod = body.shippingMethod === 'express' ? 'express' : 'standard';
  const rawPaymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim().toLowerCase() : 'cod';
  if (!ALLOWED_PAYMENT_METHODS.has(rawPaymentMethod)) {
    return res.status(400).json({ error: 'Unsupported payment method selected.' });
  }
  const paymentMethod = rawPaymentMethod;
  const paymentStatus = paymentMethod === 'cod' ? 'cod_pending' : 'awaiting_verification';
  const couponCode = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';

  pruneOrderIdempotencyCache();
  const rawIdemKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : '';
  const idemCacheKey =
    rawIdemKey && IDEMPOTENCY_KEY_REGEX.test(rawIdemKey)
      ? `${user?.supaId || user?.id || phoneDigits}:${rawIdemKey}`
      : '';
  if (idemCacheKey && orderIdempotencyCache.has(idemCacheKey)) {
    return res.status(200).json({
      ...orderIdempotencyCache.get(idemCacheKey)!.payload,
      deduplicated: true,
    });
  }

  // Load authoritative catalog prices, settings, and active coupons
  let catalogProducts: Array<{ id: string; title: string; price: number; stock: number; sizes?: string[] }> = [];
  try {
    const { data: supaProds } = await supabaseServer
      .from('products')
      .select('id, title, price, stock, sizes_json');
    if (supaProds && supaProds.length > 0) {
      catalogProducts = supaProds.map((p: any) => ({
        id: String(p.id),
        title: String(p.title),
        price: Number(p.price ?? 0),
        stock: Number(p.stock ?? 0),
        sizes: Array.isArray(p.sizes_json) ? p.sizes_json.map(String) : undefined,
      }));
    }
  } catch {
    // fallback below
  }
  if (catalogProducts.length === 0) {
    const localRows = db.prepare('SELECT * FROM products').all() as unknown as ProductRow[];
    catalogProducts = localRows.map((p) => ({
      id: p.id,
      title: p.title,
      price: Number(p.price ?? 0),
      stock: Number(p.stock ?? 0),
      sizes: (() => {
        try {
          const parsed = JSON.parse(p.sizes_json || '[]');
          return Array.isArray(parsed) ? parsed.map(String) : undefined;
        } catch {
          return undefined;
        }
      })(),
    }));
  }

  const productById = new Map(catalogProducts.map((p) => [p.id, p]));
  const productByTitle = new Map(catalogProducts.map((p) => [p.title.trim().toLowerCase(), p]));
  const neededStockByProduct = new Map<string, number>();

  const sanitizedItems: Array<Record<string, any>> = [];
  let totalUnits = 0;

  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== 'object') {
      return res.status(400).json({ error: 'Invalid cart item payload.' });
    }
    const itemId = String(rawItem.id || '').trim();
    const explicitProductId = typeof rawItem.productId === 'string' ? rawItem.productId.trim() : '';
    const itemTitle = String(rawItem.title || '').trim();
    const qty = Math.round(Number(rawItem.quantity));
    if (!itemId || !Number.isFinite(qty) || qty <= 0 || qty > 20) {
      return res.status(400).json({ error: 'Each cart item quantity must be between 1 and 20.' });
    }
    totalUnits += qty;
    if (totalUnits > 50) {
      return res.status(400).json({ error: 'Order exceeds the maximum of 50 total units per checkout.' });
    }

    let trustedUnitPrice = 0;
    let trustedTitle = itemTitle;
    let resolvedProductId: string | undefined;
    let resolvedBundleItemIds: string[] | undefined;

    const matchedProduct = !READY_BASKET_CATALOG[itemId] && !itemId.startsWith('custom-')
      ? resolveCatalogProduct(itemId, explicitProductId, productById, catalogProducts)
      : undefined;

    if (matchedProduct) {
      resolvedProductId = matchedProduct.id;
      neededStockByProduct.set(
        matchedProduct.id,
        (neededStockByProduct.get(matchedProduct.id) || 0) + qty
      );
      trustedTitle = matchedProduct.title;
      const packSize = typeof rawItem.packSize === 'string' ? rawItem.packSize : '';
      const firstSize = matchedProduct.sizes?.[0] || 'Regular Family Bundle';
      const isLarge =
        (packSize.toLowerCase().includes('large') || packSize.toLowerCase().includes('family')) &&
        packSize !== firstSize;
      trustedUnitPrice = isLarge ? Math.round(matchedProduct.price * 1.45) : matchedProduct.price;
    } else if (READY_BASKET_CATALOG[itemId]) {
      const basketDef = READY_BASKET_CATALOG[itemId];
      trustedTitle = basketDef.title;
      trustedUnitPrice = basketDef.price;
      resolvedBundleItemIds = [...basketDef.bundleItemIds];
      for (const bid of resolvedBundleItemIds) {
        if (!productById.has(bid)) {
          return res.status(400).json({ error: `Basket ingredient (${bid}) is unavailable.` });
        }
        neededStockByProduct.set(bid, (neededStockByProduct.get(bid) || 0) + qty);
      }
    } else if (itemId.startsWith('custom-')) {
      const explicitBundleIds: string[] = Array.isArray(rawItem.bundleItemIds)
        ? rawItem.bundleItemIds.map((b: unknown) => String(b).trim()).filter(Boolean)
        : [];
      let pickedProducts: Array<{ id: string; title: string; price: number; stock: number }> = [];
      if (explicitBundleIds.length === 3 && explicitBundleIds.every((bid) => productById.has(bid))) {
        pickedProducts = explicitBundleIds.map((bid) => productById.get(bid)!);
      } else {
        const titlePart = itemTitle.includes(':') ? itemTitle.split(':').slice(1).join(':') : '';
        const names = titlePart
          .split('+')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        if (names.length === 3 && names.every((n) => productByTitle.has(n))) {
          pickedProducts = names.map((n) => productByTitle.get(n)!);
        } else {
          return res.status(400).json({ error: 'Custom herbal basket must contain 3 valid catalog products.' });
        }
      }
      const sum = pickedProducts.reduce((s, p) => s + p.price, 0);
      trustedUnitPrice = Math.round(sum * 0.8);
      resolvedBundleItemIds = pickedProducts.map((p) => p.id);
      for (const bid of resolvedBundleItemIds) {
        neededStockByProduct.set(bid, (neededStockByProduct.get(bid) || 0) + qty);
      }
    } else {
      return res.status(400).json({ error: `Unrecognized catalog item: ${itemTitle || itemId}.` });
    }

    const sanitizedEntry: Record<string, any> = {
      id: itemId,
      title: trustedTitle,
      price: trustedUnitPrice,
      image: normalizeAssetPath(rawItem.image, '/assets/extracted/best_1.png') || '/assets/extracted/best_1.png',
      quantity: qty,
      variant: typeof rawItem.variant === 'string' ? rawItem.variant : undefined,
      packSize: typeof rawItem.packSize === 'string' ? rawItem.packSize : undefined,
    };
    if (resolvedProductId) sanitizedEntry.productId = resolvedProductId;
    if (resolvedBundleItemIds) sanitizedEntry.bundleItemIds = resolvedBundleItemIds;
    sanitizedItems.push(sanitizedEntry);
  }

  for (const [prodId, neededQty] of neededStockByProduct.entries()) {
    const prod = productById.get(prodId);
    if (!prod || prod.stock <= 0) {
      return res.status(400).json({
        error: `${prod?.title || prodId} is currently out of stock.`,
      });
    }
    if (neededQty > prod.stock) {
      return res.status(400).json({
        error: `Only ${prod.stock} unit(s) of ${prod.title} remain in stock.`,
      });
    }
  }

  const subtotal = sanitizedItems.reduce((s, it) => s + Number(it.price) * Number(it.quantity), 0);

  // Authoritative shipping & tax settings
  let freeShipThreshold = 2000;
  let stdShippingFee = 200;
  let expShippingFee = 350;
  let taxRate = 0;

  try {
    const { data: sRow } = await supabaseServer.from('store_settings').select('*').eq('id', 1).maybeSingle();
    if (sRow) {
      freeShipThreshold = Number(sRow.free_shipping_threshold ?? 2000);
      stdShippingFee = Number(sRow.standard_shipping_fee ?? 200);
      expShippingFee = Number(sRow.express_shipping_fee ?? 350);
      taxRate = Number(sRow.tax_rate ?? 0);
    }
  } catch {
    const localSettings = db.prepare('SELECT * FROM store_settings WHERE id = 1').get() as any;
    if (localSettings) {
      freeShipThreshold = Number(localSettings.free_shipping_threshold ?? 2000);
      stdShippingFee = Number(localSettings.standard_shipping_fee ?? 200);
      expShippingFee = Number(localSettings.express_shipping_fee ?? 350);
      taxRate = Number(localSettings.tax_rate ?? 0);
    }
  }

  let discountAmount = 0;
  let freeShipByCoupon = false;
  let appliedCouponCode = '';
  if (couponCode) {
    let couponRecord: { code: string; type: string; value: number } | null = null;
    try {
      const { data: supaCoupon } = await supabaseServer
        .from('coupons')
        .select('code, type, value')
        .eq('code', couponCode)
        .eq('active', true)
        .maybeSingle();
      if (supaCoupon) couponRecord = supaCoupon;
    } catch {
      // fallback below
    }
    if (!couponRecord) {
      const localCoupon = db
        .prepare('SELECT code, type, value FROM coupons WHERE code = ? AND active = 1')
        .get(couponCode) as { code: string; type: string; value: number } | undefined;
      if (localCoupon) couponRecord = localCoupon;
    }

    if (couponRecord) {
      appliedCouponCode = couponRecord.code;
      if (couponRecord.type === 'percent') {
        discountAmount = Math.round((subtotal * Number(couponRecord.value)) / 100);
      } else if (couponRecord.type === 'flat') {
        discountAmount = Math.min(subtotal, Math.round(Number(couponRecord.value)));
      } else if (couponRecord.type === 'freeship') {
        freeShipByCoupon = true;
      }
    }
  }

  const shippingFee =
    shippingMethod === 'express'
      ? expShippingFee
      : subtotal >= freeShipThreshold || freeShipByCoupon
      ? 0
      : stdShippingFee;
  const taxAmount = Math.round(((subtotal - discountAmount) * Math.max(0, taxRate)) / 100);
  const total = Math.max(0, subtotal + shippingFee + taxAmount - discountAmount);

  const dupCheck = checkGuestDuplicate(user, phoneDigits, email, total);
  if (dupCheck.blocked) {
    return res.status(429).json({ error: dupCheck.error });
  }

  const createdAt = new Date().toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Save to Supabase Orders cleanly:
  // - With validAdmin (trusted service context), insert directly with CSPRNG trackingId.
  // - Otherwise call place_order(...) RPC so Postgres generates CSPRNG trackingId & enforces rules cleanly.
  const validAdmin = await getValidSupabaseAdmin();
  let supaError: { message: string; code?: string } | null = null;
  let finalCreatedAt = createdAt;
  let finalSubtotal = subtotal;
  let finalShippingFee = shippingFee;
  let finalTaxAmount = taxAmount;
  let finalDiscountAmount = discountAmount;
  let finalCouponCode = appliedCouponCode;
  let finalTotal = total;
  let finalItems = sanitizedItems;

  if (validAdmin) {
    const resInsert = await validAdmin.from('orders').insert({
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
      coupon_code: appliedCouponCode,
      total,
      items_json: sanitizedItems,
      status_step: 1,
    });
    supaError = resInsert.error;
  } else {
    const { client: supa } =
      user?.supaToken || user?.supaRefreshToken
        ? await getActiveSupabaseForUser(user)
        : { client: getSupabaseForRequest(null) };

    const rpcRes = await supa.rpc('place_order', {
      p_customer_name: customerName,
      p_phone: phone,
      p_email: email,
      p_shipping_address: shippingAddress,
      p_billing_address: billingAddress,
      p_shipping_method: shippingMethod,
      p_payment_method: paymentMethod,
      p_coupon_code: appliedCouponCode,
      p_items: sanitizedItems,
    });

    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const placed = rpcRes.data as Record<string, any>;
      if (typeof placed.trackingId === 'string' && placed.trackingId.trim()) {
        trackingId = placed.trackingId.trim().toUpperCase();
      }
      finalSubtotal = Number(placed.subtotal ?? subtotal);
      finalShippingFee = Number(placed.shippingFee ?? shippingFee);
      finalTaxAmount = Number(placed.taxAmount ?? taxAmount);
      finalDiscountAmount = Number(placed.discountAmount ?? discountAmount);
      finalCouponCode = String(placed.couponCode ?? appliedCouponCode);
      finalTotal = Number(placed.total ?? total);
      finalItems = Array.isArray(placed.items) ? placed.items : sanitizedItems;
      if (typeof placed.createdAt === 'string' && placed.createdAt) {
        finalCreatedAt = placed.createdAt;
      }
    } else if (rpcRes.error && rpcRes.error.code === 'PGRST202') {
      // Fallback if place_order RPC has not yet been applied on an older Supabase DB
      const ins = await supa.from('orders').insert({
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
        coupon_code: appliedCouponCode,
        total,
        items_json: sanitizedItems,
        status_step: 1,
      });
      supaError = ins.error;
    } else {
      supaError = rpcRes.error;
    }
  }

  if (supaError) {
    console.error('[Supabase order save error]', supaError);
    const isClientConstraint =
      supaError.code === 'P0001' ||
      supaError.code === '23514' ||
      supaError.message.toLowerCase().includes('stock') ||
      supaError.message.toLowerCase().includes('too many') ||
      supaError.message.toLowerCase().includes('duplicate');
    return res.status(isClientConstraint ? 400 : 502).json({
      error: isClientConstraint
        ? supaError.message
        : `Could not save order to database: ${supaError.message}`,
    });
  }

  recordGuestOrderSuccess(req, user, phoneDigits, email, finalTotal);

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
    finalSubtotal,
    finalShippingFee,
    finalTaxAmount,
    finalDiscountAmount,
    finalCouponCode,
    finalTotal,
    JSON.stringify(finalItems),
    1,
    finalCreatedAt
  );

  const decStock = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');
  for (const [prodId, neededQty] of neededStockByProduct.entries()) {
    decStock.run(neededQty, prodId);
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
        subtotal: finalSubtotal,
        shipping_fee: finalShippingFee,
        discount_amount: finalDiscountAmount,
        total: finalTotal,
        items_json: finalItems,
      },
      1
    );
  }

  const responsePayload = {
    trackingId,
    customerName,
    email,
    phone,
    address: shippingAddress,
    billingAddress,
    shippingMethod,
    paymentMethod,
    paymentStatus,
    subtotal: finalSubtotal,
    shippingFee: finalShippingFee,
    taxAmount: finalTaxAmount,
    discountAmount: finalDiscountAmount,
    couponCode: finalCouponCode,
    total: finalTotal,
    items: finalItems,
    createdAt: finalCreatedAt,
    statusStep: 1,
    emailSent: emailResult.sent,
    emailProvider: emailResult.provider || null,
    emailId: emailResult.emailId || null,
    emailError: emailResult.error || null,
    emailDraft: emailResult.emailDraft,
  };
  if (idemCacheKey) {
    orderIdempotencyCache.set(idemCacheKey, { payload: responsePayload, createdAt: Date.now() });
  }
  res.status(201).json(responsePayload);
});

router.get('/orders/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);
  if (user.supaId && hasAuthContext) {
    try {
      const { data: ordRes, error } = await supa
        .from('orders')
        .select('*')
        .eq('user_id', user.supaId)
        .order('id', { ascending: false });
      if (!error && Array.isArray(ordRes)) {
        return res.json({
          orders: ordRes.map((o: any) => ({
            trackingId: String(o.tracking_id),
            customerName: String(o.customer_name),
            email: String(o.email || ''),
            phone: String(o.phone),
            address: String(o.shipping_address),
            billingAddress: String(o.billing_address || o.shipping_address),
            shippingMethod: String(o.shipping_method || 'standard'),
            paymentMethod: String(o.payment_method || 'cod'),
            subtotal: Number(o.subtotal ?? o.total ?? 0),
            shippingFee: Number(o.shipping_fee ?? 0),
            taxAmount: Number(o.tax_amount ?? 0),
            discountAmount: Number(o.discount_amount ?? 0),
            couponCode: String(o.coupon_code || ''),
            total: Number(o.total),
            items: Array.isArray(o.items_json) ? o.items_json : JSON.parse(o.items_json || '[]'),
            statusStep: Number(o.status_step ?? 1),
            createdAt: new Date(o.created_at).toLocaleDateString('en-PK', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }),
          })),
        });
      }
    } catch {
      // fallback
    }
  }
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(user.id) as any[];
  res.json({
    orders: orders.map((o) => ({
      trackingId: o.tracking_id,
      customerName: o.customer_name,
      email: String(o.email || ''),
      phone: o.phone,
      address: o.shipping_address,
      billingAddress: String(o.billing_address || o.shipping_address),
      shippingMethod: String(o.shipping_method || 'standard'),
      paymentMethod: String(o.payment_method || 'cod'),
      subtotal: Number(o.subtotal ?? o.total ?? 0),
      shippingFee: Number(o.shipping_fee ?? 0),
      taxAmount: Number(o.tax_amount ?? 0),
      discountAmount: Number(o.discount_amount ?? 0),
      couponCode: String(o.coupon_code || ''),
      total: o.total,
      items: JSON.parse(o.items_json || '[]'),
      statusStep: o.status_step,
      createdAt: o.created_at,
    })),
  });
});

const publicEndpointWindows = new Map<string, number[]>();
const consultationDuplicateWindow = new Map<string, number>();

function checkSlidingRateLimit(bucketKey: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (publicEndpointWindows.size > 5000) {
    for (const [k, arr] of publicEndpointWindows.entries()) {
      const kept = arr.filter((ts) => ts >= cutoff);
      if (kept.length === 0) publicEndpointWindows.delete(k);
      else publicEndpointWindows.set(k, kept);
    }
  }
  const recent = (publicEndpointWindows.get(bucketKey) || []).filter((ts) => ts >= cutoff);
  if (recent.length >= limit) {
    publicEndpointWindows.set(bucketKey, recent);
    return false;
  }
  recent.push(now);
  publicEndpointWindows.set(bucketKey, recent);
  return true;
}

function isOrderVerifierMatch(orderPhone: string, orderEmail: string, verifierRaw: string): boolean {
  const verifierClean = verifierRaw.trim().toLowerCase();
  if (!verifierClean) return false;
  const orderEmailClean = String(orderEmail || '').trim().toLowerCase();
  if (orderEmailClean && verifierClean === orderEmailClean) {
    return true;
  }
  const verifierDigits = verifierRaw.replace(/\D/g, '');
  const orderDigits = String(orderPhone || '').replace(/\D/g, '');
  if (verifierDigits.length >= 7 && orderDigits) {
    if (orderDigits === verifierDigits) return true;
    if (orderDigits.length >= 10 && verifierDigits.length >= 10 && orderDigits.slice(-10) === verifierDigits.slice(-10)) {
      return true;
    }
  }
  return false;
}

function formatVerifiedOrderResponse(
  row: {
    tracking_id: string;
    customer_name: string;
    shipping_address: string;
    total: number;
    items_json: string | any[];
    status_step: number;
    created_at: string;
  },
  isOwnerOrAdmin: boolean
) {
  const firstName = String(row.customer_name || '').trim().split(/\s+/)[0] || '';
  const addrParts = String(row.shipping_address || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const maskedAddress =
    addrParts.length >= 2 ? addrParts.slice(-2).join(', ') : 'Protected Destination (Verified)';
  let parsedItems: any[] = [];
  if (Array.isArray(row.items_json)) {
    parsedItems = row.items_json;
  } else if (typeof row.items_json === 'string') {
    try {
      const arr = JSON.parse(row.items_json || '[]');
      if (Array.isArray(arr)) parsedItems = arr;
    } catch {
      parsedItems = [];
    }
  }

  return {
    trackingId: String(row.tracking_id),
    customerName: isOwnerOrAdmin
      ? String(row.customer_name)
      : firstName
      ? `${firstName} ***`
      : 'Verified Customer',
    address: isOwnerOrAdmin ? String(row.shipping_address) : maskedAddress,
    total: Number(row.total ?? 0),
    items: parsedItems,
    statusStep: Number(row.status_step ?? 1),
    createdAt: String(row.created_at || ''),
    verified: true,
  };
}

async function handleVerifiedOrderTrackLookup(req: Request, res: Response, rawTrackingId: string, verifierRaw: string) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const ipKey = getClientIpKey(req);
  if (!checkSlidingRateLimit(`track:${ipKey}`, 20, 10 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many tracking verification attempts. Please wait a few minutes and try again.',
    });
  }

  const rawId = rawTrackingId.trim().toUpperCase();
  const baseId = rawId.replace(/-[123]$/, '');
  const lookupIds = rawId === baseId ? [rawId] : [rawId, baseId];
  const verifier = verifierRaw.trim();
  const user = resolveSessionUser(req);

  if (!baseId) {
    return res.status(400).json({ error: 'Please provide a valid Tracking ID.' });
  }

  // Require either an authenticated user (owner/admin checked below) OR a non-empty verifier (phone or email)
  if (!user && !verifier) {
    return res.status(404).json({
      error: 'No matching verified order found. Enter your Tracking ID along with the phone number or email used at checkout.',
    });
  }

  const supa = getSupabaseForRequest(user?.supaToken);
  for (const candidateId of lookupIds) {
    try {
      const { data, error } = await supa.rpc('track_order', {
        p_tracking_id: candidateId,
        p_verifier: verifier || null,
      });
      if (!error && data) {
        return res.json(data);
      }
    } catch {
      // check trusted/local path below
    }
  }

  const validAdmin = await getValidSupabaseAdmin();
  if (validAdmin) {
    for (const candidateId of lookupIds) {
      try {
        const { data: ord } = await validAdmin
          .from('orders')
          .select('tracking_id, user_id, customer_name, email, phone, shipping_address, total, items_json, status_step, created_at')
          .ilike('tracking_id', candidateId)
          .maybeSingle();
        if (ord) {
          const isOwnerOrAdmin = Boolean(
            user && (user.role === 'admin' || (ord.user_id && user.supaId && String(ord.user_id) === String(user.supaId)))
          );
          if (!isOwnerOrAdmin && !isOrderVerifierMatch(String(ord.phone || ''), String(ord.email || ''), verifier)) {
            return res.status(404).json({
              error: 'No matching verified order found. Check your Tracking ID and phone number or email used at checkout.',
            });
          }
          return res.json(formatVerifiedOrderResponse(ord as any, isOwnerOrAdmin));
        }
      } catch {
        // continue to local fallback
      }
    }
  }

  let row:
    | {
        tracking_id: string;
        user_id: number | null;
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

  if (!row) {
    return res.status(404).json({
      error: 'No matching verified order found. Check your Tracking ID and phone number or email used at checkout.',
    });
  }

  const isOwnerOrAdmin = Boolean(
    user && (user.role === 'admin' || (row.user_id !== null && user.id === row.user_id))
  );
  if (!isOwnerOrAdmin && !isOrderVerifierMatch(row.phone, row.email, verifier)) {
    return res.status(404).json({
      error: 'No matching verified order found. Check your Tracking ID and phone number or email used at checkout.',
    });
  }

  return res.json(formatVerifiedOrderResponse(row, isOwnerOrAdmin));
}

router.post('/orders/track', async (req, res) => {
  const trackingId = typeof req.body?.trackingId === 'string' ? req.body.trackingId : '';
  const verifier = typeof req.body?.verifier === 'string' ? req.body.verifier : '';
  return handleVerifiedOrderTrackLookup(req, res, trackingId, verifier);
});

router.get('/orders/track/:trackingId', async (req, res) => {
  const trackingId = typeof req.params.trackingId === 'string' ? req.params.trackingId : '';
  const headerVerifier = typeof req.headers['x-order-verifier'] === 'string' ? req.headers['x-order-verifier'] : '';
  const queryVerifier = typeof req.query.verifier === 'string' ? req.query.verifier : '';
  return handleVerifiedOrderTrackLookup(req, res, trackingId, headerVerifier || queryVerifier);
});

router.post('/orders/track/message', async (req, res) => {
  const ipKey = getClientIpKey(req);
  if (!checkSlidingRateLimit(`track-msg:${ipKey}`, 5, 15 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many order support messages sent from this network. Please try again later.',
    });
  }

  const body = req.body || {};
  const user = resolveSessionUser(req);
  const trackingId = typeof body.trackingId === 'string' ? body.trackingId.trim().toUpperCase().replace(/-[123]$/, '') : '';
  const senderName = typeof body.senderName === 'string' ? body.senderName.trim().slice(0, 120) : '';
  const senderEmail = typeof body.senderEmail === 'string' ? body.senderEmail.trim().slice(0, 254) : '';
  const senderPhone = typeof body.senderPhone === 'string' ? body.senderPhone.trim().slice(0, 40) : '';
  const rawMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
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
  let isOwnerOrAdmin = false;

  if (trackingId) {
    const validAdmin = await getValidSupabaseAdmin();
    if (validAdmin) {
      try {
        const { data } = await validAdmin
          .from('orders')
          .select('*')
          .ilike('tracking_id', trackingId)
          .maybeSingle();
        if (data) orderRecord = data as Record<string, any>;
      } catch {
        // fallback below
      }
    }
    if (!orderRecord) {
      const local = db
        .prepare('SELECT * FROM orders WHERE UPPER(tracking_id) = ?')
        .get(trackingId) as Record<string, any> | undefined;
      if (local) orderRecord = local;
    }

    if (!orderRecord) {
      return res.status(404).json({
        error: 'Verification failed: No matching order found for that Tracking ID.',
      });
    }

    isOwnerOrAdmin = Boolean(
      user &&
        (user.role === 'admin' ||
          (orderRecord.user_id != null &&
            ((user.supaId && String(orderRecord.user_id) === String(user.supaId)) ||
              Number(orderRecord.user_id) === user.id)))
    );

    const verifiedByContact =
      isOrderVerifierMatch(String(orderRecord.phone || ''), String(orderRecord.email || ''), senderPhone) ||
      isOrderVerifierMatch(String(orderRecord.phone || ''), String(orderRecord.email || ''), senderEmail);

    if (!isOwnerOrAdmin && !verifiedByContact) {
      return res.status(404).json({
        error: 'Verification failed: enter the phone number or email address associated with this Tracking ID before messaging.',
      });
    }
  } else if (!senderPhone && !senderEmail) {
    return res.status(400).json({ error: 'Please provide your Tracking ID and phone or email.' });
  }

  const resolvedName =
    senderName ||
    (isOwnerOrAdmin ? String(orderRecord?.customer_name || 'Customer').trim() : 'Verified Customer');
  const resolvedPhone = senderPhone || (isOwnerOrAdmin ? String(orderRecord?.phone || 'N/A').trim() : 'Verified Phone');
  const resolvedCustomerEmail =
    senderEmail || (isOwnerOrAdmin ? String(orderRecord?.email || '').trim() : '');
  const resolvedAddress = isOwnerOrAdmin
    ? String(orderRecord?.shipping_address || '').trim()
    : '';
  const resolvedTotal = Number(orderRecord?.total ?? 0);
  const statusStep = Number(orderRecord?.status_step ?? 1);
  const statusLabel = (ORDER_STATUS_LABELS[statusStep] || ORDER_STATUS_LABELS[0]).label;

  let items: Array<Record<string, any>> = [];
  const rawItems = orderRecord?.items_json ?? [];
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

  const STORE_SUPPORT_EMAIL = getStoreSupportEmail(getAdminConfigRow());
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
  if (
    sendReceiptToCustomer &&
    isValidEmailAddress(resolvedCustomerEmail) &&
    resolvedCustomerEmail.toLowerCase() !== STORE_SUPPORT_EMAIL
  ) {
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
    recipients: isOwnerOrAdmin ? recipients : [STORE_SUPPORT_EMAIL],
    emailDraft,
  });
});

router.post('/newsletter', async (req, res) => {
  const ipKey = getClientIpKey(req);
  if (!checkSlidingRateLimit(`newsletter:${ipKey}`, 6, 15 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many newsletter signup attempts. Please try again in a few minutes.',
    });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || /[\r\n]/.test(email) || !isValidEmailAddress(email)) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }

  try {
    const supa = getSupabaseForRequest(null);
    await supa.from('newsletter').insert({ email });
  } catch {
    // duplicate or rate trigger ignored or handled locally
  }
  db.prepare('INSERT OR IGNORE INTO newsletter (email, created_at) VALUES (?, ?)').run(
    email,
    new Date().toISOString()
  );
  res.json({ ok: true });
});

router.post('/consultations', async (req, res) => {
  const ipKey = getClientIpKey(req);
  if (!checkSlidingRateLimit(`consult-ip:${ipKey}`, 4, 15 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many consultation requests from this network. Please wait a few minutes.',
    });
  }

  const body = req.body || {};
  const patientName = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const phoneDigits = phone.replace(/\D/g, '');
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const ageCity = typeof body.ageCity === 'string' ? body.ageCity.trim().slice(0, 120) : '';
  const concernArea = typeof body.concern === 'string' ? body.concern.trim() : '';
  const symptoms = typeof body.symptoms === 'string' ? body.symptoms.trim() : '';
  const combinedConcern = [concernArea ? `[${concernArea}]` : '', symptoms].filter(Boolean).join(' ').trim();

  if (!patientName || !phone || !combinedConcern) {
    return res.status(400).json({ error: 'Name, WhatsApp/Phone, and consultation details are required.' });
  }
  if (patientName.length < 2 || patientName.length > 120) {
    return res.status(400).json({ error: 'Name must be between 2 and 120 characters.' });
  }
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    return res.status(400).json({ error: 'Please provide a valid WhatsApp or phone number (7 to 15 digits).' });
  }
  if (combinedConcern.length < 4 || combinedConcern.length > 2000) {
    return res.status(400).json({ error: 'Consultation details must be between 4 and 2000 characters.' });
  }
  if (email && (email.length > 254 || !isValidEmailAddress(email))) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const now = Date.now();
  const sec60Ago = now - 60 * 1000;
  for (const [k, ts] of consultationDuplicateWindow.entries()) {
    if (ts < sec60Ago) consultationDuplicateWindow.delete(k);
  }
  const lastContactTs =
    consultationDuplicateWindow.get(`phone:${phoneDigits}`) ||
    (email ? consultationDuplicateWindow.get(`email:${email}`) : undefined);
  if (lastContactTs && lastContactTs >= sec60Ago) {
    return res.status(429).json({
      error: 'Please wait 60 seconds before sending another consultation request.',
    });
  }
  if (!checkSlidingRateLimit(`consult-phone:${phoneDigits}`, 2, 15 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many consultation requests sent for this phone number. Please wait 15 minutes.',
    });
  }
  if (email && !checkSlidingRateLimit(`consult-email:${email}`, 2, 15 * 60 * 1000)) {
    return res.status(429).json({
      error: 'Too many consultation requests sent for this email address. Please wait 15 minutes.',
    });
  }

  consultationDuplicateWindow.set(`phone:${phoneDigits}`, now);
  if (email) consultationDuplicateWindow.set(`email:${email}`, now);

  const user = resolveSessionUser(req);
  const createdAt = new Date().toISOString();
  const refId = `HKM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  try {
    const supa = getSupabaseForRequest(user?.supaToken);
    const { error: supaErr } = await supa.from('consultations').insert({
      user_id: user?.supaId || null,
      patient_name: patientName,
      phone,
      email,
      age_city: ageCity,
      concern: combinedConcern,
      status: 'pending',
    });
    if (supaErr && supaErr.message.toLowerCase().includes('wait')) {
      return res.status(429).json({ error: supaErr.message });
    }
  } catch {
    // fallback persists locally
  }

  db.prepare(
    'INSERT INTO consultations (user_id, patient_name, phone, email, age_city, concern, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(user ? user.id : null, patientName, phone, email, ageCity, combinedConcern, createdAt);

  // Best-effort notification to Hakeem support inbox
  try {
    const supportEmail = getStoreSupportEmail(getAdminConfigRow());
    await sendRawEmail({
      to: [supportEmail],
      replyTo: isValidEmailAddress(email) ? email : supportEmail,
      subject: `Karar Matab Hakeem Consultation (${refId}) — ${patientName}`,
      text: `Reference: ${refId}\nPatient: ${patientName}\nPhone: ${phone}\n${ageCity ? `Age / City: ${ageCity}\n` : ''}Details: ${combinedConcern}`,
      html: `<p><strong>Ref:</strong> ${escapeHtml(refId)}</p><p><strong>Patient:</strong> ${escapeHtml(patientName)}</p><p><strong>Phone:</strong> ${escapeHtml(phone)}</p><p><strong>Concern:</strong> ${escapeHtml(combinedConcern)}</p>`,
    });
  } catch {
    // ignore email notification failure
  }

  res.status(201).json({ ok: true, referenceId: refId });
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
          email: String(o.email || ''),
          phone: String(o.phone),
          address: String(o.shipping_address),
          billingAddress: String(o.billing_address || o.shipping_address),
          shippingMethod: String(o.shipping_method || 'standard'),
          paymentMethod: String(o.payment_method || 'cod'),
          subtotal: Number(o.subtotal ?? o.total ?? 0),
          shippingFee: Number(o.shipping_fee ?? 0),
          taxAmount: Number(o.tax_amount ?? 0),
          discountAmount: Number(o.discount_amount ?? 0),
          couponCode: String(o.coupon_code || ''),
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

router.put('/customer/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const cleanName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
  const cleanPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';
  if (!cleanName) {
    return res.status(400).json({ error: 'Name is required.' });
  }

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);
  if (user.supaId && hasAuthContext) {
    const { error } = await supa
      .from('users')
      .update({ name: cleanName, phone: cleanPhone })
      .eq('id', user.supaId);
    if (error) {
      return res.status(400).json({ error: error.message });
    }
  }

  try {
    db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(cleanName, cleanPhone, user.id);
  } catch {
    // ignore local mirror miss
  }

  res.json({ ok: true, name: cleanName, phone: cleanPhone });
});

router.put('/customer/addresses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const addrId = Number(req.params.id);
  if (!Number.isFinite(addrId) || addrId <= 0) {
    return res.status(400).json({ error: 'Invalid address ID.' });
  }
  const b = req.body || {};
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(user);
  if (user.supaId && hasAuthContext) {
    if (b.isDefault === true) {
      await supa.from('addresses').update({ is_default: false }).eq('user_id', user.supaId);
    }
    const updateFields: Record<string, any> = {};
    if (typeof b.label === 'string' && b.label.trim()) updateFields.label = b.label.trim().slice(0, 40);
    if (typeof b.fullName === 'string' && b.fullName.trim()) updateFields.full_name = b.fullName.trim().slice(0, 120);
    if (typeof b.phone === 'string' && b.phone.trim()) updateFields.phone = b.phone.trim().slice(0, 30);
    if (typeof b.email === 'string') updateFields.email = b.email.trim().slice(0, 120);
    if (typeof b.addressLine1 === 'string' && b.addressLine1.trim()) updateFields.address_line1 = b.addressLine1.trim().slice(0, 240);
    if (typeof b.addressLine2 === 'string') updateFields.address_line2 = b.addressLine2.trim().slice(0, 240);
    if (typeof b.city === 'string' && b.city.trim()) updateFields.city = b.city.trim().slice(0, 80);
    if (typeof b.province === 'string' && b.province.trim()) updateFields.province = b.province.trim().slice(0, 80);
    if (typeof b.postalCode === 'string') updateFields.postal_code = b.postalCode.trim().slice(0, 20);
    if (typeof b.country === 'string' && b.country.trim()) updateFields.country = b.country.trim().slice(0, 60);
    if (typeof b.isDefault === 'boolean') updateFields.is_default = b.isDefault;

    const { error } = await supa
      .from('addresses')
      .update(updateFields)
      .eq('id', addrId)
      .eq('user_id', user.supaId);
    if (error) return res.status(400).json({ error: error.message });
    return res.json({ ok: true, id: addrId });
  }

  if (b.isDefault === true) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
  }
  res.json({ ok: true, id: addrId });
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

router.get('/admin/customers', requireAdmin, async (req: AuthenticatedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const { client: supa } = await getActiveSupabaseForUser(req.user);

  const normEmail = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
  const normPhone = (v: unknown) => {
    const digits = typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\D/g, '') : '';
    return digits.length >= 7 ? digits.slice(-10) : '';
  };

  const aggregateCustomers = (userRows: any[], orderRows: any[], formatDates: boolean) => {
    const phoneOwnerCount = new Map<string, number>();
    for (const u of userRows) {
      const pk = normPhone(u.phone);
      if (pk) phoneOwnerCount.set(pk, (phoneOwnerCount.get(pk) || 0) + 1);
    }

    const statsByUserId = new Map<string, { seen: Set<string>; orderCount: number; totalSpent: number; lastOrderMs: number; lastOrderRaw: string }>();
    const byIdLookup = new Map<string, string>();
    const byEmailLookup = new Map<string, string>();
    const byUniquePhoneLookup = new Map<string, string>();

    for (const u of userRows) {
      const uid = String(u.id);
      byIdLookup.set(uid, uid);
      const em = normEmail(u.email);
      if (em && !byEmailLookup.has(em)) byEmailLookup.set(em, uid);
      const pk = normPhone(u.phone);
      if (pk && phoneOwnerCount.get(pk) === 1) byUniquePhoneLookup.set(pk, uid);
    }

    for (const o of orderRows) {
      const oid = String(o.tracking_id || o.id || '');
      let targetUid: string | undefined;
      if (o.user_id) {
        targetUid = byIdLookup.get(String(o.user_id));
      } else {
        const oem = normEmail(o.email);
        if (oem) {
          targetUid = byEmailLookup.get(oem);
        }
        if (!targetUid && !oem) {
          const opk = normPhone(o.phone);
          if (opk) targetUid = byUniquePhoneLookup.get(opk);
        }
      }
      if (!targetUid) continue;

      let stat = statsByUserId.get(targetUid);
      if (!stat) {
        stat = { seen: new Set<string>(), orderCount: 0, totalSpent: 0, lastOrderMs: 0, lastOrderRaw: '' };
        statsByUserId.set(targetUid, stat);
      }
      if (oid && stat.seen.has(oid)) continue;
      if (oid) stat.seen.add(oid);

      stat.orderCount += 1;
      stat.totalSpent += Number(o.total ?? o.total_amount ?? 0) || 0;
      const rawDate = String(o.created_at || '');
      const ms = rawDate ? new Date(rawDate).getTime() : 0;
      if (ms > stat.lastOrderMs || (!stat.lastOrderRaw && rawDate)) {
        stat.lastOrderMs = Number.isFinite(ms) ? ms : 0;
        stat.lastOrderRaw = rawDate;
      }
    }

    return userRows.map((u: any) => {
      const stat = statsByUserId.get(String(u.id));
      const formatDt = (raw: string) => {
        if (!raw) return '';
        if (!formatDates) return raw;
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return raw;
        return d.toLocaleDateString('en-PK', { month: 'short', day: 'numeric', year: 'numeric' });
      };
      return {
        id: String(u.id),
        name: String(u.name || 'Customer'),
        email: String(u.email || ''),
        phone: String(u.phone || ''),
        orderCount: stat?.orderCount ?? 0,
        totalSpent: stat?.totalSpent ?? 0,
        lastOrderAt: formatDt(stat?.lastOrderRaw || ''),
        createdAt: formatDt(String(u.created_at || '')),
      };
    });
  };

  try {
    const [usersRes, ordersRes] = await Promise.all([
      supa.from('users').select('id, name, email, phone, role, created_at').eq('role', 'customer').order('created_at', { ascending: false }),
      supa.from('orders').select('*'),
    ]);

    if (!usersRes.error && Array.isArray(usersRes.data)) {
      if (ordersRes.error) {
        console.warn('[Supabase admin/customers orders query error]', ordersRes.error);
      }
      const orderRows = !ordersRes.error && Array.isArray(ordersRes.data) ? ordersRes.data : [];
      const customers = aggregateCustomers(usersRes.data, orderRows, true);
      return res.json({
        customers,
        ordersCount: orderRows.length,
        ordersError: ordersRes.error ? String(ordersRes.error.message || 'Unable to load orders for customer totals.') : null,
      });
    }
  } catch (err) {
    console.warn('[Supabase admin/customers fallback]', err);
  }

  const localUsers = db.prepare("SELECT id, name, email, phone, created_at FROM users WHERE role = 'customer'").all() as any[];
  const localOrders = db.prepare('SELECT id, tracking_id, user_id, email, phone, total, created_at FROM orders').all() as any[];
  const customers = aggregateCustomers(localUsers, localOrders, false);
  res.json({
    customers,
    ordersCount: localOrders.length,
    ordersError: null,
  });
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
  const videoUrl = normalizeAssetPath(extractVideoUrlFromInput(p.videoUrl), '');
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
  const rating = 0;
  const reviewsCount = 0;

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
  const videoUrl =
    p.videoUrl !== undefined ? normalizeAssetPath(extractVideoUrlFromInput(p.videoUrl), '') : existingSupa.video_url;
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
      rating: 0,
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

// ---------- ADMIN PRODUCT IMAGE UPLOAD (SUPABASE STORAGE + LOCAL FALLBACK) ----------
const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

router.post('/admin/upload-image', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
  if (!dataUrl) {
    return res.status(400).json({ error: 'Image data is required.' });
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Invalid base64 image payload.' });
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_IMAGE_MIME[mimeType];
  if (!ext) {
    return res.status(400).json({ error: 'Unsupported image type. Use JPG, PNG, WebP, or GIF.' });
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image size must be under 5 MB.' });
  }

  const fileKey = `prod-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const storagePath = `products/${fileKey}`;

  // 1. Upload to Supabase Storage bucket 'product-images' when service role or authenticated admin JWT is active
  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (hasAuthContext) {
    try {
      const { error: uploadErr } = await supa.storage
        .from('product-images')
        .upload(storagePath, buffer, {
          contentType: mimeType,
          cacheControl: '3600',
          upsert: false,
        });

      if (!uploadErr) {
        const { data: pub } = supa.storage.from('product-images').getPublicUrl(storagePath);
        if (pub?.publicUrl) {
          return res.status(201).json({
            url: pub.publicUrl,
            storage: 'supabase',
            path: storagePath,
          });
        }
      } else {
        console.warn('[Supabase Storage upload fallback]', uploadErr.message);
      }
    } catch (err) {
      console.warn('[Supabase Storage upload exception]', err);
    }
  }

  // 2. Fallback to confined local /public/assets/uploads directory (for dev or before SQL bucket setup)
  try {
    const uploadsDir = path.resolve(process.cwd(), 'public', 'assets', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const targetPath = path.resolve(uploadsDir, fileKey);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload file path.' });
    }
    fs.writeFileSync(targetPath, buffer);
    return res.status(201).json({
      url: `/assets/uploads/${fileKey}`,
      storage: 'local',
      warning: 'Saved locally. Run supabase-schema.sql in Supabase SQL Editor to enable Supabase Storage bucket product-images.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to persist uploaded image.';
    return res.status(500).json({ error: msg });
  }
});

// ---------- ADMIN-ONLY VIDEO SHOWCASE ROUTES ----------
router.get('/admin/videos', requireAdmin, async (_req: AuthenticatedRequest, res) => {
  const productRows = db.prepare('SELECT id, title FROM products').all() as Array<{ id: string; title: string }>;
  const productTitleById = new Map(productRows.map((p) => [p.id, p.title]));
  const videos = await getSerializedVideos(productTitleById);
  res.json({ videos });
});

type ServerResolvedVideo = {
  kind: 'embed' | 'video' | 'external';
  platform: string;
  canonicalUrl: string;
  embedUrl?: string;
  streamUrl?: string;
  thumbnailUrl?: string;
  isVertical?: boolean;
  canIframe?: boolean;
};

const videoResolveCache = new Map<string, { expiresAt: number; data: ServerResolvedVideo }>();

function isDisallowedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isDisallowedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;
  const v4 = net.isIPv4(ip);
  if (v4) return isDisallowedIpv4(ip);
  if (!net.isIPv6(ip)) return true;

  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) return isDisallowedIpv4(mapped);
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      return isDisallowedIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
    }
    return true;
  }
  const firstHextet = parseInt(ip.split(':')[0] || '0', 16);
  if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

async function assertSafePublicExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    /^\d+$/.test(host) ||
    /^0x[0-9a-f]+$/i.test(host)
  ) {
    throw new Error('Private or local hostnames are not allowed.');
  }

  if (net.isIP(host)) {
    if (isDisallowedIpAddress(host)) {
      throw new Error('Private or loopback IP addresses are not allowed.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve video host.');
  }
  for (const rec of records) {
    if (isDisallowedIpAddress(rec.address)) {
      throw new Error('Target host resolves to a restricted network address.');
    }
  }
  return parsed;
}

function detectPlatformEmbedFromUrl(urlStr: string): ServerResolvedVideo | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    const label = (() => {
      const clean = host.replace(/^(www|m|web|clips)\./i, '');
      const base = clean.split('.')[0] || 'Video';
      return base.charAt(0).toUpperCase() + base.slice(1);
    })();

    if (host === 'dropbox.com' || host.endsWith('.dropbox.com') || host === 'dl.dropboxusercontent.com') {
      const rawUrl = new URL(urlStr);
      if (host !== 'dl.dropboxusercontent.com') {
        rawUrl.searchParams.delete('dl');
        rawUrl.searchParams.set('raw', '1');
      }
      return { kind: 'video', platform: 'Dropbox', canonicalUrl: urlStr, streamUrl: rawUrl.toString() };
    }
    if (/\.(mp4|webm|mov|m4v|ogv|ogg|3gp)(?:[?#].*)?$/i.test(pathname)) {
      return { kind: 'video', platform: 'Direct Video', canonicalUrl: urlStr, streamUrl: urlStr };
    }
    if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
      let id = '';
      if (host === 'youtu.be') id = pathname.replace(/^\/+/, '').split('/')[0] || '';
      else if (pathname.startsWith('/watch')) id = parsed.searchParams.get('v') || '';
      else id = pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]{6,})/)?.[1] || '';
      if (id) {
        return {
          kind: 'embed',
          platform: pathname.startsWith('/shorts/') ? 'YouTube Shorts' : 'YouTube',
          canonicalUrl: urlStr,
          embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
          thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          canIframe: true,
        };
      }
    }
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
      const m = pathname.match(/\/(\d+)(?:\/([a-zA-Z0-9]+))?/);
      if (m?.[1]) {
        return {
          kind: 'embed',
          platform: 'Vimeo',
          canonicalUrl: urlStr,
          embedUrl: `https://player.vimeo.com/video/${m[1]}${m[2] ? `?h=${m[2]}` : ''}`,
          canIframe: true,
        };
      }
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      const m = pathname.match(/\/@[^/]+\/(?:video|photo)\/(\d+)/) || pathname.match(/\/embed\/(?:v2\/)?(\d+)/);
      if (m?.[1]) {
        return {
          kind: 'embed',
          platform: 'TikTok',
          canonicalUrl: urlStr,
          embedUrl: `https://www.tiktok.com/embed/v2/${m[1]}`,
          isVertical: true,
          canIframe: true,
        };
      }
    }
    if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
      const m = pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/);
      if (m?.[2]) {
        const seg = m[1].toLowerCase() === 'p' ? 'p' : 'reel';
        return {
          kind: 'embed',
          platform: seg === 'reel' ? 'Instagram Reel' : 'Instagram',
          canonicalUrl: urlStr,
          embedUrl: `https://www.instagram.com/${seg}/${m[2]}/embed/`,
          isVertical: seg === 'reel',
          canIframe: true,
        };
      }
    }
    if (host === 'facebook.com' || host.endsWith('.facebook.com')) {
      if (pathname.includes('/videos/') || pathname.includes('/reel/') || pathname.startsWith('/watch')) {
        return {
          kind: 'embed',
          platform: pathname.includes('/reel/') ? 'Facebook Reel' : 'Facebook',
          canonicalUrl: urlStr,
          embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(urlStr)}&show_text=false&width=560`,
          isVertical: pathname.includes('/reel/'),
          canIframe: true,
        };
      }
    }
    if (host === 'dailymotion.com' || host.endsWith('.dailymotion.com') || host === 'dai.ly') {
      const m = host === 'dai.ly' ? pathname.match(/^\/([a-zA-Z0-9]+)/) : pathname.match(/^\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
      if (m?.[1]) {
        return {
          kind: 'embed',
          platform: 'Dailymotion',
          canonicalUrl: urlStr,
          embedUrl: `https://www.dailymotion.com/embed/video/${m[1]}`,
          canIframe: true,
        };
      }
    }
    if (host === 'drive.google.com') {
      const id = pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] || parsed.searchParams.get('id');
      if (id) {
        return {
          kind: 'embed',
          platform: 'Google Drive',
          canonicalUrl: urlStr,
          embedUrl: `https://drive.google.com/file/d/${id}/preview`,
          canIframe: true,
        };
      }
    }
    if (host === 'streamable.com' || host.endsWith('.streamable.com')) {
      const m = pathname.match(/^\/(?:e\/|o\/)?([a-zA-Z0-9]+)/);
      if (m?.[1]) {
        return {
          kind: 'embed',
          platform: 'Streamable',
          canonicalUrl: urlStr,
          embedUrl: `https://streamable.com/e/${m[1]}`,
          canIframe: true,
        };
      }
    }
    if (host === 'loom.com' || host.endsWith('.loom.com')) {
      const m = pathname.match(/^\/(?:share|embed)\/([a-zA-Z0-9]+)/);
      if (m?.[1]) {
        return {
          kind: 'embed',
          platform: 'Loom',
          canonicalUrl: urlStr,
          embedUrl: `https://www.loom.com/embed/${m[1]}`,
          canIframe: true,
        };
      }
    }
    if (host.startsWith('player.') || /\/embed(?:\/|$)/i.test(pathname) || /\/player(?:\/|$)/i.test(pathname)) {
      return { kind: 'embed', platform: label, canonicalUrl: urlStr, embedUrl: urlStr, canIframe: true };
    }
    return null;
  } catch {
    return null;
  }
}

function extractHtmlMetaContent(html: string, attrName: string, attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["']`, 'i');
  const raw = re1.exec(html)?.[1] || re2.exec(html)?.[1] || '';
  return raw.replace(/&amp;/gi, '&').trim();
}

function resolveSafeHttpUrlRelative(candidate: string, base: string): string {
  if (!candidate) return '';
  try {
    const resolved = new URL(candidate, base);
    if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
      return resolved.toString();
    }
  } catch {
    // ignore malformed meta URL
  }
  return '';
}

router.get('/videos/resolve', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkSlidingRateLimit(`video-resolve:${ip}`, 30, 60_000)) {
    return res.status(429).json({ error: 'Too many video resolve requests. Please wait a moment.' });
  }

  const rawInput = typeof req.query?.url === 'string' ? req.query.url : '';
  const cleaned = extractVideoUrlFromInput(rawInput);
  if (!cleaned) {
    return res.status(400).json({ error: 'A valid video URL is required.' });
  }

  if ((cleaned.startsWith('/') && !cleaned.startsWith('//')) || /^data:video\//i.test(cleaned)) {
    return res.json({
      kind: 'video',
      platform: 'Uploaded Video',
      canonicalUrl: cleaned,
      streamUrl: cleaned,
    });
  }

  const cached = videoResolveCache.get(cleaned);
  if (cached && cached.expiresAt > Date.now()) {
    return res.json(cached.data);
  }

  const directKnown = detectPlatformEmbedFromUrl(cleaned);
  if (directKnown) {
    videoResolveCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, data: directKnown });
    return res.json(directKnown);
  }

  try {
    let currentUrl = (await assertSafePublicExternalUrl(cleaned)).toString();
    let finalResponse: globalThis.Response | null = null;

    for (let hop = 0; hop < 4; hop++) {
      await assertSafePublicExternalUrl(currentUrl);
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KararMatabVideoPlayer/1.0)',
          Accept: 'text/html,application/xhtml+xml,video/*;q=0.9,*/*;q=0.8',
        },
      });

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) {
          finalResponse = resp;
          break;
        }
        const nextUrl = new URL(loc, currentUrl).toString();
        await assertSafePublicExternalUrl(nextUrl);
        currentUrl = nextUrl;

        const knownRedirect = detectPlatformEmbedFromUrl(currentUrl);
        if (knownRedirect) {
          if (videoResolveCache.size > 250) videoResolveCache.clear();
          videoResolveCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, data: knownRedirect });
          return res.json(knownRedirect);
        }
        continue;
      }

      finalResponse = resp;
      break;
    }

    if (!finalResponse) {
      return res.json({
        kind: 'external',
        platform: 'External Video',
        canonicalUrl: currentUrl,
        canIframe: false,
      } satisfies ServerResolvedVideo);
    }

    const postRedirectKnown = detectPlatformEmbedFromUrl(currentUrl);
    if (postRedirectKnown) {
      if (videoResolveCache.size > 250) videoResolveCache.clear();
      videoResolveCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, data: postRedirectKnown });
      return res.json(postRedirectKnown);
    }

    const parsedCurrent = new URL(currentUrl);
    const hostClean = parsedCurrent.hostname.replace(/^(www|m|web)\./i, '').split('.')[0] || 'Video';
    const platformLabel = hostClean.charAt(0).toUpperCase() + hostClean.slice(1);
    const contentType = (finalResponse.headers.get('content-type') || '').toLowerCase();

    if (contentType.startsWith('video/')) {
      const resolved: ServerResolvedVideo = {
        kind: 'video',
        platform: platformLabel,
        canonicalUrl: currentUrl,
        streamUrl: currentUrl,
      };
      if (videoResolveCache.size > 250) videoResolveCache.clear();
      videoResolveCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, data: resolved });
      return res.json(resolved);
    }

    const xFrame = (finalResponse.headers.get('x-frame-options') || '').toLowerCase();
    const csp = (finalResponse.headers.get('content-security-policy') || '').toLowerCase();
    const blocksIframe =
      xFrame.includes('deny') ||
      xFrame.includes('sameorigin') ||
      /frame-ancestors\s+[^;]*(?:'none'|'self')/i.test(csp);

    let html = '';
    if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
      const reader = finalResponse.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (total < 256 * 1024) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          chunks.push(value);
          total += value.byteLength;
        }
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        html = Buffer.concat(chunks).toString('utf8');
      }
    }

    const ogImage = resolveSafeHttpUrlRelative(
      extractHtmlMetaContent(html, 'property', 'og:image') ||
        extractHtmlMetaContent(html, 'name', 'twitter:image'),
      currentUrl
    );
    const ogVideoSecure = resolveSafeHttpUrlRelative(
      extractHtmlMetaContent(html, 'property', 'og:video:secure_url') ||
        extractHtmlMetaContent(html, 'property', 'og:video:url') ||
        extractHtmlMetaContent(html, 'property', 'og:video') ||
        extractHtmlMetaContent(html, 'name', 'twitter:player:stream'),
      currentUrl
    );
    const ogVideoType = extractHtmlMetaContent(html, 'property', 'og:video:type').toLowerCase();
    const twitterPlayer = resolveSafeHttpUrlRelative(
      extractHtmlMetaContent(html, 'name', 'twitter:player'),
      currentUrl
    );
    const inlineVideoSrcMatch = html.match(/<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/i);
    const inlineVideoSrc = resolveSafeHttpUrlRelative(inlineVideoSrcMatch?.[1] || '', currentUrl);

    let result: ServerResolvedVideo;
    const directCandidate =
      (ogVideoSecure && (!ogVideoType || ogVideoType.startsWith('video/') || /\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(ogVideoSecure))
        ? ogVideoSecure
        : '') || inlineVideoSrc;

    if (directCandidate) {
      result = {
        kind: 'video',
        platform: platformLabel,
        canonicalUrl: currentUrl,
        streamUrl: directCandidate,
        thumbnailUrl: ogImage || undefined,
      };
    } else if (twitterPlayer || ogVideoSecure) {
      result = {
        kind: 'embed',
        platform: platformLabel,
        canonicalUrl: currentUrl,
        embedUrl: twitterPlayer || ogVideoSecure,
        thumbnailUrl: ogImage || undefined,
        canIframe: true,
      };
    } else if (!blocksIframe) {
      result = {
        kind: 'embed',
        platform: platformLabel,
        canonicalUrl: currentUrl,
        embedUrl: currentUrl,
        thumbnailUrl: ogImage || undefined,
        canIframe: true,
      };
    } else {
      result = {
        kind: 'external',
        platform: platformLabel,
        canonicalUrl: currentUrl,
        thumbnailUrl: ogImage || undefined,
        canIframe: false,
      };
    }

    if (videoResolveCache.size > 250) videoResolveCache.clear();
    videoResolveCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, data: result });
    return res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to resolve video link.';
    const status = /not allowed|only http|credentials/i.test(message) ? 400 : 200;
    if (status === 400) {
      return res.status(400).json({ error: message });
    }
    return res.json({
      kind: 'external',
      platform: 'External Video',
      canonicalUrl: cleaned,
      canIframe: false,
    } satisfies ServerResolvedVideo);
  }
});

router.post('/admin/videos', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
  let videoUrl = extractVideoUrlFromInput(req.body?.videoUrl);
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

  // If uploaded as base64 data:video/..., try saving safely inside public/assets/uploads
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
      const targetPath = path.resolve(uploadsDir, filename);
      if (targetPath.startsWith(uploadsDir + path.sep)) {
        fs.writeFileSync(targetPath, Buffer.from(b64, 'base64'));
        videoUrl = `/assets/uploads/${filename}`;
      }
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
      const uploadsDir = path.resolve(process.cwd(), 'public', 'assets', 'uploads');
      const filePath = path.resolve(process.cwd(), 'public', existing.video_url.replace(/^\/+/, ''));
      if (filePath.startsWith(uploadsDir + path.sep) && fs.existsSync(filePath)) {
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

// ---------- ADMIN-ONLY CUSTOMER REVIEWS MODERATION ROUTES ----------
router.get('/admin/reviews', requireAdmin, async (req: AuthenticatedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const hiddenReviewIds = readHiddenReviewIds();
  const { client: supa } = await getActiveSupabaseForUser(req.user);

  try {
    const [reviewsRes, productsRes] = await Promise.all([
      supa.from('reviews').select('*').order('id', { ascending: false }).limit(200),
      supa.from('products').select('id, title'),
    ]);

    if (!reviewsRes.error && Array.isArray(reviewsRes.data)) {
      const titleById = new Map<string, string>(
        (productsRes.data || []).map((p: any) => [String(p.id), String(p.title)])
      );
      const fallbackRows = db.prepare('SELECT id, title FROM products').all() as Array<{ id: string; title: string }>;
      for (const p of fallbackRows) {
        if (!titleById.has(p.id)) titleById.set(p.id, p.title);
      }

      return res.json({
        reviews: reviewsRes.data.map((r: any) => ({
          id: Number(r.id),
          productId: String(r.product_id),
          productTitle: titleById.get(String(r.product_id)) || undefined,
          userName: String(r.user_name),
          rating: Number(r.rating),
          comment: String(r.comment),
          verified: Boolean(r.verified),
          isHidden: Boolean(r.is_hidden) || hiddenReviewIds.has(Number(r.id)),
          createdAt: String(r.created_at || ''),
        })),
      });
    }
  } catch (err) {
    console.warn('[Supabase /admin/reviews fallback]', err);
  }

  const localRows = db
    .prepare(
      `SELECT r.id, r.product_id, p.title as product_title, r.user_name, r.rating, r.comment, r.verified, r.created_at
       FROM reviews r
       LEFT JOIN products p ON p.id = r.product_id
       ORDER BY r.id DESC
       LIMIT 200`
    )
    .all() as any[];

  res.json({
    reviews: localRows.map((r) => ({
      id: Number(r.id),
      productId: String(r.product_id),
      productTitle: r.product_title || undefined,
      userName: String(r.user_name),
      rating: Number(r.rating),
      comment: String(r.comment),
      verified: Boolean(r.verified),
      isHidden: Boolean(r.is_hidden) || hiddenReviewIds.has(Number(r.id)),
      createdAt: String(r.created_at || ''),
    })),
  });
});

router.patch('/admin/reviews/:id/visibility', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const reviewId = Number(req.params.id);
  if (!Number.isFinite(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review ID.' });
  }
  const isHidden = Boolean(req.body?.isHidden);

  const hiddenIds = readHiddenReviewIds();
  if (isHidden) {
    hiddenIds.add(reviewId);
  } else {
    hiddenIds.delete(reviewId);
  }
  writeHiddenReviewIds(hiddenIds);
  db.prepare('UPDATE reviews SET is_hidden = ? WHERE id = ?').run(isHidden ? 1 : 0, reviewId);

  try {
    const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
    if (hasAuthContext) {
      const { error } = await supa
        .from('reviews')
        .update({ is_hidden: isHidden })
        .eq('id', reviewId);
      if (error && !/is_hidden|column/i.test(error.message || '')) {
        console.warn('[Supabase review visibility update]', error.message);
      }
    }
  } catch {
    // fallback hiddenIds store already persisted above
  }

  res.json({ ok: true, id: reviewId, isHidden });
});

router.patch('/admin/reviews/:id/verify', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const reviewId = Number(req.params.id);
  if (!Number.isFinite(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review ID.' });
  }
  const verified = Boolean(req.body?.verified);

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }

  const { error } = await supa
    .from('reviews')
    .update({ verified })
    .eq('id', reviewId);

  if (error) {
    const formatted = formatSupabaseWriteError('Failed to update review verification status', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  db.prepare('UPDATE reviews SET verified = ? WHERE id = ?').run(verified ? 1 : 0, reviewId);
  res.json({ ok: true, id: reviewId, verified });
});

router.delete('/admin/reviews/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const reviewId = Number(req.params.id);
  if (!Number.isFinite(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review ID.' });
  }

  const { client: supa, hasAuthContext } = await getActiveSupabaseForUser(req.user);
  if (!hasAuthContext) {
    return res.status(401).json({ error: await getMissingSupabaseAuthError(req.user?.email) });
  }

  const { error } = await supa.from('reviews').delete().eq('id', reviewId);
  if (error) {
    const formatted = formatSupabaseWriteError('Failed to delete review from Supabase', error);
    return res.status(formatted.status).json({ error: formatted.error });
  }

  const hiddenIds = readHiddenReviewIds();
  if (hiddenIds.delete(reviewId)) {
    writeHiddenReviewIds(hiddenIds);
  }
  db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
  res.json({ ok: true, id: reviewId });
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
    replyTo: getStoreSupportEmail(getAdminConfigRow()),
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

// ---------- AI ROUTES (SERVER-SIDE CHATGPT + GEMINI) ----------
function getAiStorefrontSystemInstruction(catalogRows: unknown[]): string {
  return `You are the Karar Matab Unani Herbal Care AI Assistant for an authentic Pakistani Unani & Herbal e-commerce store ("Karar Matab"), working just like ChatGPT with warm, clear, intelligent conversational helpfulness.

CRITICAL RULES:
1. Answer ONLY what the user actually asked — directly, accurately, and naturally. You can answer general wellness questions, greet warmly, and help with any Karar Matab store task.
2. Match the user's language automatically: if they write in Roman Urdu (e.g., "kya", "hai", "kitne ka hai", "batao", "sai", "karo"), reply in natural Roman Urdu; if in Urdu script, reply in Urdu; if in English, reply in clear, warm English.
3. Keep replies concise, well-structured, and easy to read (typically 2 to 5 clear sentences, plain text without cluttering stars).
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
}

async function loadAiCatalogRows() {
  const { data: supaRows } = await supabaseServer
    .from('products')
    .select('id, title, category, subcategory, brand, price, short_description, description, ingredients, stock');

  return supaRows && supaRows.length > 0
    ? supaRows
    : db
        .prepare(
          'SELECT id, title, category, subcategory, brand, price, short_description, description, ingredients, stock FROM products'
        )
        .all();
}

router.post('/ai/search', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkSlidingRateLimit(`ai:${ip}`, 35, 60_000)) {
    return res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
  }

  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 400) : '';
  if (!query) {
    return res.status(400).json({ error: 'Please enter a search query.' });
  }

  const openaiCfg = getOpenAIConfig();
  const ai = getGeminiClient();
  const rows = (await loadAiCatalogRows()) as BuiltInCatalogItem[];
  const systemPrompt =
    'You are a knowledgeable Unani Hikmat e-commerce search assistant for Karar Matab. Match the customer query (including symptoms, Roman Urdu, Urdu health goals, ingredients, or price intent) to the most relevant product IDs from the provided Catalog JSON. Always return valid JSON with keys: "matchedIds" (array of matching product IDs), "summary" (short 1-2 sentence recommendation matching user language), and "suggestedTerms" (up to 4 short related keywords).';
  const userPrompt = `Customer Query (may be English or Roman Urdu): "${query}"\n\nCatalog JSON:\n${JSON.stringify(rows)}`;

  if (openaiCfg) {
    try {
      const rawJson = await callOpenAIChatCompletion({
        jsonMode: true,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const parsed = JSON.parse(rawJson);
      return res.json({
        matchedIds: Array.isArray(parsed.matchedIds) ? parsed.matchedIds : [],
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        suggestedTerms: Array.isArray(parsed.suggestedTerms) ? parsed.suggestedTerms : [],
        provider: 'chatgpt',
      });
    } catch {
      // Fall through to Gemini or built-in engine
    }
  }

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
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
      return res.json({
        matchedIds: Array.isArray(parsed.matchedIds) ? parsed.matchedIds : [],
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        suggestedTerms: Array.isArray(parsed.suggestedTerms) ? parsed.suggestedTerms : [],
        provider: 'gemini',
      });
    } catch {
      // Fall through to built-in Karar Matab engine
    }
  }

  return res.json(builtInAiSearch(query, rows));
});

router.post('/ai/recommend', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkSlidingRateLimit(`ai:${ip}`, 35, 60_000)) {
    return res.status(429).json({ error: 'Too many AI requests. Please wait a moment.' });
  }

  const goal =
    typeof req.body?.goal === 'string'
      ? req.body.goal.trim().slice(0, 400)
      : 'Daily immunity, digestion & vitality';
  const viewedTitles = Array.isArray(req.body?.viewedTitles) ? req.body.viewedTitles.slice(0, 12) : [];
  const cartTitles = Array.isArray(req.body?.cartTitles) ? req.body.cartTitles.slice(0, 12) : [];

  const openaiCfg = getOpenAIConfig();
  const ai = getGeminiClient();
  const rows = (await loadAiCatalogRows()) as BuiltInCatalogItem[];
  const systemPrompt =
    'You are Karar Matab’s Unani AI Advisor. Recommend up to 4 complementary herbal products from Catalog that best suit the customer goal and browsing context. Always return valid JSON with keys: "recommendedIds" (array of product IDs) and "reason" (concise 1-sentence personalized Hikmat insight).';
  const userPrompt = `Customer wellness goal: "${goal}"\nRecently viewed: ${JSON.stringify(viewedTitles)}\nIn bag: ${JSON.stringify(cartTitles)}\n\nCatalog:\n${JSON.stringify(rows)}`;

  if (openaiCfg) {
    try {
      const rawJson = await callOpenAIChatCompletion({
        jsonMode: true,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const parsed = JSON.parse(rawJson);
      return res.json({
        recommendedIds: Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds : [],
        reason: typeof parsed.reason === 'string' ? parsed.reason : '',
        provider: 'chatgpt',
      });
    } catch {
      // Fall through to Gemini or built-in engine
    }
  }

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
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
      return res.json({
        recommendedIds: Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds : [],
        reason: typeof parsed.reason === 'string' ? parsed.reason : '',
        provider: 'gemini',
      });
    } catch {
      // Fall through to built-in Karar Matab engine
    }
  }

  return res.json(builtInAiRecommend({ goal, viewedTitles, cartTitles }, rows));
});

router.post('/ai/chat', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkSlidingRateLimit(`ai:${ip}`, 35, 60_000)) {
    return res.status(429).json({ error: 'Too many chat messages. Please wait a moment.' });
  }

  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
  if (!message) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }

  const openaiCfg = getOpenAIConfig();
  const ai = getGeminiClient();

  const rawHistory: unknown[] = Array.isArray(req.body?.history) ? req.body.history : [];
  const sanitizedHistory = rawHistory
    .slice(-12)
    .filter(
      (item): item is { sender: 'user' | 'bot'; text: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as { sender?: unknown }).sender === 'user' ||
          (item as { sender?: unknown }).sender === 'bot') &&
        typeof (item as { text?: unknown }).text === 'string' &&
        Boolean((item as { text: string }).text.trim())
    );

  const catalogRows = (await loadAiCatalogRows()) as BuiltInCatalogItem[];
  const systemInstruction = getAiStorefrontSystemInstruction(catalogRows);

  if (openaiCfg) {
    try {
      const reply = await callOpenAIChatCompletion({
        messages: [
          { role: 'system', content: systemInstruction },
          ...sanitizedHistory.map((item) => ({
            role: (item.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: item.text.trim().slice(0, 2000),
          })),
          { role: 'user', content: message },
        ],
      });
      return res.json({ reply, provider: 'chatgpt' });
    } catch {
      // Fall through to Gemini or built-in engine
    }
  }

  if (ai) {
    const geminiHistory = sanitizedHistory.map((item) => ({
      role: item.sender === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: item.text.trim().slice(0, 2000) }],
    }));

    try {
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: geminiHistory,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const response = await chat.sendMessage({ message });
      const reply = (response.text ?? '').trim();
      if (reply) {
        return res.json({ reply, provider: 'gemini' });
      }
    } catch {
      // Fall through to built-in Karar Matab engine
    }
  }

  return res.json(
    builtInAiChat({
      message,
      history: sanitizedHistory,
      products: catalogRows,
    })
  );
});

router.post('/ai/chat/stream', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkSlidingRateLimit(`ai:${ip}`, 35, 60_000)) {
    return res.status(429).json({ error: 'Too many chat messages. Please wait a moment.' });
  }

  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
  if (!message) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }

  const openaiCfg = getOpenAIConfig();
  const ai = getGeminiClient();

  const rawHistory: unknown[] = Array.isArray(req.body?.history) ? req.body.history : [];
  const sanitizedHistory = rawHistory
    .slice(-12)
    .filter(
      (item): item is { sender: 'user' | 'bot'; text: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as { sender?: unknown }).sender === 'user' ||
          (item as { sender?: unknown }).sender === 'bot') &&
        typeof (item as { text?: unknown }).text === 'string' &&
        Boolean((item as { text: string }).text.trim())
    );

  const catalogRows = (await loadAiCatalogRows()) as BuiltInCatalogItem[];
  const systemInstruction = getAiStorefrontSystemInstruction(catalogRows);

  const ac = new AbortController();
  req.on('close', () => ac.abort());

  let sseStarted = false;
  const startSse = () => {
    if (sseStarted) return;
    sseStarted = true;
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
  };

  const emitChunk = (payload: Record<string, unknown>) => {
    startSse();
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  if (openaiCfg) {
    try {
      await streamOpenAIChatCompletion({
        signal: ac.signal,
        messages: [
          { role: 'system', content: systemInstruction },
          ...sanitizedHistory.map((item) => ({
            role: (item.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: item.text.trim().slice(0, 2000),
          })),
          { role: 'user', content: message },
        ],
        onDelta: (delta) => emitChunk({ delta, provider: 'chatgpt' }),
      });
      emitChunk({ done: true, provider: 'chatgpt' });
      return res.end();
    } catch (err) {
      if (ac.signal.aborted) {
        return res.end();
      }
      if (sseStarted) {
        emitChunk({ error: formatGeminiApiError(err, 'ChatGPT stream failed.') });
        return res.end();
      }
    }
  }

  if (ai) {
    try {
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: sanitizedHistory.map((item) => ({
          role: item.sender === 'user' ? ('user' as const) : ('model' as const),
          parts: [{ text: item.text.trim().slice(0, 2000) }],
        })),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const stream = await chat.sendMessageStream({ message });
      for await (const chunk of stream) {
        if (ac.signal.aborted) break;
        const delta = chunk.text;
        if (delta) {
          emitChunk({ delta, provider: 'gemini' });
        }
      }
      if (!ac.signal.aborted && sseStarted) {
        emitChunk({ done: true, provider: 'gemini' });
        return res.end();
      }
    } catch {
      if (ac.signal.aborted) return res.end();
      if (sseStarted) {
        emitChunk({ error: 'AI response interrupted.' });
        return res.end();
      }
    }
  }

  // Self-contained Karar Matab AI fallback stream when external APIs are unconfigured/unavailable
  const builtIn = builtInAiChat({
    message,
    history: sanitizedHistory,
    products: catalogRows,
  });
  const tokens = builtIn.reply.split(/(\s+)/);
  for (const tok of tokens) {
    if (ac.signal.aborted) break;
    if (!tok) continue;
    emitChunk({ delta: tok, provider: 'karar-builtin' });
    await new Promise((r) => setTimeout(r, 12));
  }
  if (!ac.signal.aborted) {
    emitChunk({ done: true, provider: 'karar-builtin' });
  }
  return res.end();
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
