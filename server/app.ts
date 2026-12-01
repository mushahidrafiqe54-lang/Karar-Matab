import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  db,
  seedDatabaseIfEmpty,
  serializeProduct,
  hashSecret,
  verifySecret,
  isSafeAssetOrHttpUrl,
  type ProductRow,
} from './db';
import { supabaseServer } from './supabase';

seedDatabaseIfEmpty();

const app = express();

// CORS Headers
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Normalize request URL for Vercel Serverless environments
app.use((req, _res, next) => {
  const matched = req.headers['x-matched-path'];
  if (typeof matched === 'string' && matched.length > 0) {
    req.url = matched;
  }
  next();
});

// Body Parser with safe fallback for pre-parsed Vercel serverless requests
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    return next();
  }
  express.json({ limit: '4mb' })(req, res, next);
});

interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function resolveSessionUser(req: Request): AuthUser | null {
  const token = getBearerToken(req);
  if (!token) return null;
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

function createSession(userId: number, role: 'customer' | 'admin', rememberMe = false): string {
  const token = crypto.randomBytes(32).toString('hex');
  const ttlMs = rememberMe ? 14 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  db.prepare('INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    role,
    expiresAt
  );
  return token;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin authorization required.' });
  }
  req.user = user;
  next();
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

const router = express.Router();

// ---------- AUTH ROUTES ----------
router.post('/auth/register', async (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !email.trim() ||
    password.length < 6
  ) {
    return res.status(400).json({ error: 'Name, valid email, and password (6+ chars) are required.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  // Attempt Supabase Auth registration
  try {
    await supabaseServer.auth.signUp({
      email: normalizedEmail,
      password: password.trim(),
      options: {
        data: {
          name: name.trim(),
          phone: typeof phone === 'string' ? phone.trim() : '',
          role: 'customer',
        },
      },
    });
  } catch (err) {
    console.warn('[Supabase Auth register notice]', err);
  }

  const passwordHash = hashSecret(password);
  const now = new Date().toISOString();
  const result = db
    .prepare(
      'INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      name.trim(),
      normalizedEmail,
      typeof phone === 'string' ? phone.trim() : '',
      passwordHash,
      'customer',
      now
    );

  const userId = Number(result.lastInsertRowid);
  const token = createSession(userId, 'customer');
  res.json({
    id: userId,
    name: name.trim(),
    email: normalizedEmail,
    phone: typeof phone === 'string' ? phone.trim() : '',
    role: 'customer',
    token,
  });
});

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = email.trim().toLowerCase();

  // Check local database first
  const user = db
    .prepare('SELECT id, name, email, phone, password_hash, role FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | (AuthUser & { password_hash: string })
    | undefined;

  let authenticated = false;
  let userRole: 'customer' | 'admin' = 'customer';
  let userId = user ? user.id : 1;
  let userName = user ? user.name : 'Customer';
  let userPhone = user ? user.phone : '';

  if (user && verifySecret(password, user.password_hash)) {
    authenticated = true;
    userRole = user.role === 'admin' ? 'admin' : 'customer';
  } else {
    // Attempt Supabase Auth verification
    try {
      const supaRes = await supabaseServer.auth.signInWithPassword({
        email: normalizedEmail,
        password: password.trim(),
      });
      if (supaRes.data?.user) {
        authenticated = true;
        const meta = supaRes.data.user.user_metadata || {};
        userName = meta.name || normalizedEmail.split('@')[0];
        userPhone = meta.phone || '';
        userRole = normalizedEmail === 'abdullahwev6@email.com' ? 'admin' : 'customer';
        
        if (!user) {
          const insertRes = db
            .prepare('INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run(userName, normalizedEmail, userPhone, hashSecret(password), userRole, new Date().toISOString());
          userId = Number(insertRes.lastInsertRowid);
        }
      }
    } catch {
      // Supabase verification failed
    }
  }

  if (!authenticated) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = createSession(userId, userRole);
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
  res.json({ user: req.user });
});

router.post('/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

router.get('/auth/admin-status', (_req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const row = getAdminConfigRow();
  if (envPass) {
    return res.json({ configured: true, viaEnv: true });
  }
  res.json({ configured: Boolean(row?.passcode_hash), viaEnv: false });
});

router.post('/auth/admin-claim', (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return res.status(403).json({ error: 'Admin passcode is managed via server environment.' });
  }
  const existing = getAdminConfigRow();
  if (existing?.passcode_hash) {
    return res.status(409).json({ error: 'Admin portal has already been initialized. Please sign in.' });
  }

  const { email, password, rememberMe } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const expectedEmail = getExpectedAdminEmail(existing);

  if (!normalizedEmail || normalizedEmail !== expectedEmail) {
    return res.status(400).json({
      error: 'Please enter the authorized Karar Matab admin email address (Abdullahwev6@email.com).',
    });
  }
  if (typeof password !== 'string' || password.trim().length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const hash = hashSecret(password.trim());
  const now = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO admin_config (id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at) VALUES (1, ?, ?, ?, "", 0)'
  ).run(normalizedEmail, hash, now);

  let adminUser = db
    .prepare('SELECT id, name, email, phone FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; email: string; phone: string } | undefined;

  if (!adminUser) {
    const resInsert = db
      .prepare(
        'INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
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

  const token = createSession(adminUser.id, 'admin', Boolean(rememberMe));
  res.json({ ...adminUser, role: 'admin', token });
});

router.post('/auth/admin-login', (req, res) => {
  const { email, password, rememberMe } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail || typeof password !== 'string' || !password.trim()) {
    return res.status(400).json({ error: 'Email address and password are required.' });
  }

  const row = getAdminConfigRow();
  const expectedEmail = getExpectedAdminEmail(row);
  if (normalizedEmail !== expectedEmail) {
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  let authorized = false;

  if (envPass) {
    const a = Buffer.from(password.trim());
    const b = Buffer.from(envPass);
    authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else {
    if (!row?.passcode_hash) {
      return res.status(400).json({ error: 'Admin password not yet initialized.' });
    }
    authorized = verifySecret(password.trim(), row.passcode_hash);
  }

  if (!authorized) {
    return res.status(401).json({ error: 'Invalid admin email address or password.' });
  }

  const now = new Date().toISOString();
  let adminUser = db
    .prepare('SELECT id, name, email, phone FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; name: string; email: string; phone: string } | undefined;

  if (!adminUser) {
    const resInsert = db
      .prepare(
        'INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run('Karar Matab Admin', normalizedEmail, '+92 300 0485271', hashSecret(password.trim()), 'admin', now);
    adminUser = {
      id: Number(resInsert.lastInsertRowid),
      name: 'Karar Matab Admin',
      email: normalizedEmail,
      phone: '+92 300 0485271',
    };
  }

  const token = createSession(adminUser.id, 'admin', Boolean(rememberMe));
  res.json({ ...adminUser, role: 'admin', token });
});

router.post('/auth/admin-forgot', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();
  const expectedEmail = getExpectedAdminEmail(row);

  if (!email || email !== expectedEmail) {
    return res.status(404).json({ error: 'No admin portal account found for that email address.' });
  }

  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.json({
      viaEnv: true,
      message: 'Admin password is managed via server secrets. Update ADMIN_PASSCODE in Settings > Secrets.',
    });
  }

  if (!row?.passcode_hash) {
    return res.json({
      viaEnv: false,
      unclaimed: true,
      message: 'Your admin account is not claimed yet. Sign in on the main form with your desired password to set it.',
    });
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
    message: 'A 6-digit verification code has been issued to the server administrator log (valid for 15 minutes).',
  });
});

router.post('/auth/admin-reset', (req, res) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.status(403).json({ error: 'Password is managed via server environment.' });
  }
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const row = getAdminConfigRow();
  const expectedEmail = getExpectedAdminEmail(row);

  if (!row || normalizedEmail !== expectedEmail) {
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

// ---------- PUBLIC STOREFRONT ROUTES ----------
router.get('/storefront', (_req, res) => {
  const productRows = db.prepare('SELECT * FROM products ORDER BY rowid ASC').all() as unknown as ProductRow[];
  const products = productRows.map(serializeProduct);

  const sectionRows = db
    .prepare('SELECT id, label, title, enabled, sort_order FROM homepage_sections ORDER BY sort_order ASC')
    .all() as Array<{ id: string; label: string; title: string; enabled: number; sort_order: number }>;

  const settingsRow = (db.prepare('SELECT * FROM store_settings WHERE id = 1').get() || {
    store_name: 'Karar Matab',
    currency: 'PKR',
    tax_rate: 0,
    free_shipping_threshold: 2000,
    standard_shipping_fee: 200,
    express_shipping_fee: 350,
    announcement_text: 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
    flash_sale_ends_at: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
  }) as {
    store_name: string;
    currency: string;
    tax_rate: number;
    free_shipping_threshold: number;
    standard_shipping_fee: number;
    express_shipping_fee: number;
    announcement_text: string;
    flash_sale_ends_at: string;
  };

  const couponRows = db.prepare('SELECT code, type, value, active FROM coupons WHERE active = 1').all() as Array<{
    code: string;
    type: string;
    value: number;
    active: number;
  }>;

  const reviewRows = db
    .prepare(
      `SELECT r.id, r.product_id, p.title as product_title, r.user_name, r.rating, r.comment, r.verified, r.created_at
       FROM reviews r
       LEFT JOIN products p ON p.id = r.product_id
       ORDER BY r.id DESC
       LIMIT 30`
    )
    .all() as Array<{
    id: number;
    product_id: string;
    product_title: string | null;
    user_name: string;
    rating: number;
    comment: string;
    verified: number;
    created_at: string;
  }>;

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
  });
});

router.post('/reviews', (req, res) => {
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
  const numericRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const createdAt = new Date().toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const info = db
    .prepare(
      'INSERT INTO reviews (product_id, user_name, rating, comment, verified, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    )
    .run(productId.trim(), userName.trim(), numericRating, comment.trim(), createdAt);

  const stats = db
    .prepare('SELECT AVG(rating) as avgR, COUNT(*) as cnt FROM reviews WHERE product_id = ?')
    .get(productId.trim()) as { avgR: number; cnt: number } | undefined;

  if (stats && stats.cnt > 0) {
    db.prepare(
      'UPDATE products SET rating = ?, reviews_count = reviews_count + 1 WHERE id = ?'
    ).run(Number(stats.avgR.toFixed(1)), productId.trim());
  }

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    productId: productId.trim(),
    userName: userName.trim(),
    rating: numericRating,
    comment: comment.trim(),
    verified: true,
    createdAt,
  });
});

router.post('/coupons/validate', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code) return res.status(400).json({ error: 'Coupon code required.' });
  const row = db
    .prepare('SELECT code, type, value, active FROM coupons WHERE code = ? AND active = 1')
    .get(code) as { code: string; type: string; value: number; active: number } | undefined;
  if (!row) {
    return res.status(404).json({ error: 'Invalid or expired coupon code.' });
  }
  res.json({ code: row.code, type: row.type, value: row.value, active: true });
});

router.get('/cart/:sessionKey', (req, res) => {
  const key = req.params.sessionKey?.trim();
  if (!key) return res.json({ items: [] });
  const row = db.prepare('SELECT items_json FROM carts WHERE session_key = ?').get(key) as
    | { items_json: string }
    | undefined;
  try {
    res.json({ items: row ? JSON.parse(row.items_json) : [] });
  } catch {
    res.json({ items: [] });
  }
});

router.put('/cart/:sessionKey', (req, res) => {
  const key = req.params.sessionKey?.trim();
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!key) return res.status(400).json({ error: 'Invalid cart session key.' });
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

  // Sync with Supabase Orders
  try {
    await supabaseServer.from('orders').insert({
      tracking_id: trackingId,
      customer_name: customerName,
      email: typeof body.email === 'string' ? body.email.trim() : '',
      phone,
      shipping_address: shippingAddress,
      billing_address: billingAddress,
      shipping_method: typeof body.shippingMethod === 'string' ? body.shippingMethod : 'standard',
      payment_method: typeof body.paymentMethod === 'string' ? body.paymentMethod : 'cod',
      subtotal,
      shipping_fee: shippingFee,
      tax_amount: taxAmount,
      discount_amount: discountAmount,
      coupon_code: typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '',
      total,
      items_json: items,
      status_step: 1,
    });
  } catch (err) {
    console.warn('[Supabase order sync notice]', err);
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
    typeof body.email === 'string' ? body.email.trim() : '',
    phone,
    shippingAddress,
    billingAddress,
    typeof body.shippingMethod === 'string' ? body.shippingMethod : 'standard',
    typeof body.paymentMethod === 'string' ? body.paymentMethod : 'cod',
    subtotal,
    shippingFee,
    taxAmount,
    discountAmount,
    typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '',
    total,
    JSON.stringify(items),
    1,
    createdAt
  );

  const decStock = db.prepare(
    'UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?'
  );
  for (const item of items) {
    const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
    const baseId = typeof item.id === 'string' ? item.id.split('-').slice(0, 2).join('-') : '';
    if (typeof item.id === 'string') {
      decStock.run(qty, item.id);
      if (baseId) decStock.run(qty, baseId);
    }
  }

  res.status(201).json({
    trackingId,
    customerName,
    phone,
    address: shippingAddress,
    billingAddress,
    paymentMethod: body.paymentMethod || 'cod',
    subtotal,
    shippingFee,
    taxAmount,
    discountAmount,
    total,
    items,
    createdAt,
    statusStep: 1,
  });
});

router.get('/orders/track/:trackingId', async (req, res) => {
  const trackingId = req.params.trackingId.trim().toUpperCase();
  let row = db.prepare('SELECT * FROM orders WHERE UPPER(tracking_id) = ?').get(trackingId) as
    | {
        tracking_id: string;
        customer_name: string;
        shipping_address: string;
        total: number;
        items_json: string;
        status_step: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    try {
      const { data } = await supabaseServer
        .from('orders')
        .select('*')
        .ilike('tracking_id', trackingId)
        .single();
      if (data) {
        row = {
          tracking_id: data.tracking_id,
          customer_name: data.customer_name,
          shipping_address: data.shipping_address,
          total: Number(data.total),
          items_json: typeof data.items_json === 'string' ? data.items_json : JSON.stringify(data.items_json || []),
          status_step: Number(data.status_step || 1),
          created_at: data.created_at ? new Date(data.created_at).toLocaleDateString('en-PK', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent',
        };
      }
    } catch {
      // Fallback
    }
  }

  if (!row) return res.status(404).json({ error: 'Order not found.' });
  res.json({
    trackingId: row.tracking_id,
    customerName: row.customer_name,
    address: row.shipping_address,
    total: row.total,
    items: typeof row.items_json === 'string' ? JSON.parse(row.items_json || '[]') : row.items_json,
    statusStep: row.status_step,
    createdAt: row.created_at,
  });
});

router.post('/newsletter', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  db.prepare('INSERT OR IGNORE INTO newsletter (email, created_at) VALUES (?, ?)').run(
    email,
    new Date().toISOString()
  );
  res.json({ ok: true });
});

// ---------- CUSTOMER DASHBOARD ROUTES ----------
router.get('/customer/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
    .all(userId) as Array<{
    id: number;
    label: string;
    full_name: string;
    phone: string;
    email: string;
    address_line1: string;
    address_line2: string;
    city: string;
    province: string;
    postal_code: string;
    country: string;
    is_default: number;
  }>;

  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
    .all(userId) as Array<{
    id: number;
    tracking_id: string;
    customer_name: string;
    phone: string;
    shipping_address: string;
    total: number;
    items_json: string;
    status_step: number;
    created_at: string;
  }>;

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

router.post('/customer/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const b = req.body || {};
  if (!b.fullName || !b.phone || !b.addressLine1 || !b.city) {
    return res.status(400).json({ error: 'Full name, phone, address line 1, and city are required.' });
  }
  if (b.isDefault) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
  }
  const info = db
    .prepare(`
      INSERT INTO addresses (
        user_id, label, full_name, phone, email, address_line1, address_line2,
        city, province, postal_code, country, is_default
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      String(b.label || 'Home'),
      String(b.fullName),
      String(b.phone),
      String(b.email || req.user!.email),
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

router.delete('/customer/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ ok: true });
});

router.post('/customer/wishlist/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const productId = req.params.productId;
  const exists = db
    .prepare('SELECT product_id FROM wishlist WHERE user_id = ? AND product_id = ?')
    .get(userId, productId);
  if (exists) {
    db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(userId, productId);
    return res.json({ saved: false });
  }
  db.prepare('INSERT INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)').run(
    userId,
    productId,
    new Date().toISOString()
  );
  res.json({ saved: true });
});

// ---------- ADMIN DASHBOARD ROUTES ----------
router.get('/admin/overview', requireAdmin, (_req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as Array<{
    id: number;
    tracking_id: string;
    customer_name: string;
    phone: string;
    shipping_address: string;
    payment_method: string;
    total: number;
    items_json: string;
    status_step: number;
    created_at: string;
  }>;

  const products = db.prepare('SELECT * FROM products ORDER BY stock ASC').all() as unknown as ProductRow[];
  const lowStock = products.filter((p) => p.stock <= p.low_stock_threshold).map(serializeProduct);
  const totalRevenue = orders.reduce((s, o) => s + o.total, 0);
  const customersCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }
  ).c;
  const newsletterCount = (
    db.prepare('SELECT COUNT(*) as c FROM newsletter').get() as { c: number }
  ).c;
  const coupons = db.prepare('SELECT code, type, value, active FROM coupons ORDER BY code ASC').all() as Array<{
    code: string;
    type: string;
    value: number;
    active: number;
  }>;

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

router.post('/admin/products', requireAdmin, (req, res) => {
  const p = req.body || {};
  if (!p.title || !p.category || Number(p.price) <= 0) {
    return res.status(400).json({ error: 'Product title, category, and positive price are required.' });
  }
  const image = typeof p.image === 'string' && isSafeAssetOrHttpUrl(p.image) ? p.image.trim() : '/assets/extracted/best_1.png';
  const videoUrl = typeof p.videoUrl === 'string' && isSafeAssetOrHttpUrl(p.videoUrl) ? p.videoUrl.trim() : '';
  const id =
    typeof p.id === 'string' && p.id.trim()
      ? p.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')
      : `km-${Date.now()}`;

  db.prepare(`
    INSERT INTO products (
      id, title, subtitle, category, subcategory, brand, sku, barcode, product_type,
      price, original_price, stock, low_stock_threshold, rating, reviews_count,
      image, gallery_json, video_url, cta_label, description, short_description,
      ingredients, specifications_json, sizes_json, colors_json, related_ids_json,
      is_featured, is_bestseller, is_new_arrival, is_trending, is_special_offer, is_flash_sale, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(p.title).trim(),
    String(p.subtitle || ''),
    String(p.category).trim(),
    String(p.subcategory || 'Unani Remedies'),
    String(p.brand || 'Karar Matab Classical'),
    String(p.sku || `KM-${id.toUpperCase()}`),
    String(p.barcode || `8964${Math.floor(10000000 + Math.random() * 89999999)}`),
    String(p.productType || 'physical'),
    Number(p.price),
    p.originalPrice ? Number(p.originalPrice) : null,
    Math.max(0, Math.round(Number(p.stock ?? 20))),
    Math.max(1, Math.round(Number(p.lowStockThreshold ?? 8))),
    Number(p.rating ?? 4.8),
    Number(p.reviews ?? 0),
    image || '/assets/extracted/best_1.png',
    JSON.stringify(Array.isArray(p.gallery) && p.gallery.length ? p.gallery.filter(isSafeAssetOrHttpUrl) : [image || '/assets/extracted/best_1.png']),
    videoUrl,
    p.ctaLabel === 'Buy Now' ? 'Buy Now' : 'Add to Cart',
    String(p.description || ''),
    String(p.shortDescription || ''),
    String(p.ingredients || 'Pure Unani Botanicals'),
    JSON.stringify(Array.isArray(p.specifications) ? p.specifications : []),
    JSON.stringify(Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ['Regular Family Bundle', 'Large Value Bundle']),
    JSON.stringify(Array.isArray(p.colors) && p.colors.length ? p.colors : ['Natural Botanical', 'Classical Glass Jar']),
    JSON.stringify(Array.isArray(p.relatedIds) ? p.relatedIds : []),
    p.isFeatured ? 1 : 0,
    p.isBestseller ? 1 : 0,
    p.isNewArrival ? 1 : 0,
    p.isTrending ? 1 : 0,
    p.isSpecialOffer ? 1 : 0,
    p.isFlashSale ? 1 : 0,
    new Date().toISOString()
  );

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as unknown as ProductRow;
  res.status(201).json(serializeProduct(created));
});

router.put('/admin/products/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as unknown as ProductRow | undefined;
  if (!existing) return res.status(404).json({ error: 'Product not found.' });
  const p = req.body || {};

  const image = typeof p.image === 'string' && isSafeAssetOrHttpUrl(p.image) ? p.image.trim() : existing.image;
  const videoUrl = typeof p.videoUrl === 'string' && isSafeAssetOrHttpUrl(p.videoUrl) ? p.videoUrl.trim() : existing.video_url;

  db.prepare(`
    UPDATE products SET
      title = ?, category = ?, subcategory = ?, brand = ?, sku = ?, barcode = ?, product_type = ?,
      price = ?, original_price = ?, stock = ?, low_stock_threshold = ?,
      image = ?, gallery_json = ?, video_url = ?, description = ?, short_description = ?, ingredients = ?,
      sizes_json = ?, colors_json = ?,
      is_featured = ?, is_bestseller = ?, is_new_arrival = ?, is_trending = ?, is_special_offer = ?, is_flash_sale = ?
    WHERE id = ?
  `).run(
    String(p.title ?? existing.title).trim(),
    String(p.category ?? existing.category),
    String(p.subcategory ?? existing.subcategory),
    String(p.brand ?? existing.brand),
    String(p.sku ?? existing.sku),
    String(p.barcode ?? existing.barcode),
    String(p.productType ?? existing.product_type),
    Number(p.price ?? existing.price),
    p.originalPrice !== undefined ? (p.originalPrice ? Number(p.originalPrice) : null) : existing.original_price,
    p.stock !== undefined ? Math.max(0, Math.round(Number(p.stock))) : existing.stock,
    p.lowStockThreshold !== undefined ? Math.max(1, Math.round(Number(p.lowStockThreshold))) : existing.low_stock_threshold,
    image,
    p.gallery ? JSON.stringify(p.gallery.filter(isSafeAssetOrHttpUrl)) : existing.gallery_json,
    videoUrl,
    String(p.description ?? existing.description),
    String(p.shortDescription ?? existing.short_description),
    String(p.ingredients ?? existing.ingredients),
    p.sizes ? JSON.stringify(p.sizes) : existing.sizes_json,
    p.colors ? JSON.stringify(p.colors) : existing.colors_json,
    p.isFeatured !== undefined ? (p.isFeatured ? 1 : 0) : existing.is_featured,
    p.isBestseller !== undefined ? (p.isBestseller ? 1 : 0) : existing.is_bestseller,
    p.isNewArrival !== undefined ? (p.isNewArrival ? 1 : 0) : existing.is_new_arrival,
    p.isTrending !== undefined ? (p.isTrending ? 1 : 0) : existing.is_trending,
    p.isSpecialOffer !== undefined ? (p.isSpecialOffer ? 1 : 0) : existing.is_special_offer,
    p.isFlashSale !== undefined ? (p.isFlashSale ? 1 : 0) : existing.is_flash_sale,
    id
  );

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as unknown as ProductRow;
  res.json(serializeProduct(updated));
});

router.delete('/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/admin/products/bulk-import', requireAdmin, (req, res) => {
  const items = Array.isArray(req.body?.products) ? req.body.products : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'Provide a non-empty products array.' });
  }
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO products (
      id, title, subtitle, category, subcategory, brand, sku, barcode, product_type,
      price, original_price, stock, low_stock_threshold, rating, reviews_count,
      image, gallery_json, video_url, cta_label, description, short_description,
      ingredients, specifications_json, sizes_json, colors_json, related_ids_json,
      is_featured, is_bestseller, is_new_arrival, is_trending, is_special_offer, is_flash_sale, created_at
    ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 8, 4.8, 0, ?, ?, '', 'Add to Cart', ?, ?, ?, '[]', '["Regular Family Bundle","Large Value Bundle"]', '["Natural Botanical","Classical Glass Jar"]', '[]', ?, ?, ?, ?, ?, ?, ?)
  `);

  let imported = 0;
  const now = new Date().toISOString();
  for (const item of items) {
    if (!item.title || !Number(item.price)) continue;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `imp-${Date.now()}-${imported}`;
    const img =
      typeof item.image === 'string' && isSafeAssetOrHttpUrl(item.image)
        ? item.image.trim()
        : '/assets/extracted/best_1.png';
    stmt.run(
      id,
      String(item.title).trim(),
      String(item.category || 'herbs'),
      String(item.subcategory || 'Unani Remedies'),
      String(item.brand || 'Karar Matab Classical'),
      String(item.sku || `KM-${id.toUpperCase()}`),
      String(item.barcode || `8964${Math.floor(10000000 + Math.random() * 89999999)}`),
      String(item.productType || 'physical'),
      Number(item.price),
      item.originalPrice ? Number(item.originalPrice) : null,
      Math.max(0, Math.round(Number(item.stock ?? 20))),
      img,
      JSON.stringify([img]),
      String(item.description || ''),
      String(item.shortDescription || ''),
      String(item.ingredients || 'Natural Unani Herbs'),
      item.isFeatured ? 1 : 0,
      item.isBestseller ? 1 : 0,
      item.isNewArrival ? 1 : 0,
      item.isTrending ? 1 : 0,
      item.isSpecialOffer ? 1 : 0,
      item.isFlashSale ? 1 : 0,
      now
    );
    imported++;
  }

  res.json({ imported });
});

router.get('/admin/products/export', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY rowid ASC').all() as unknown as ProductRow[];
  res.json({ products: rows.map(serializeProduct) });
});

router.put('/admin/orders/:trackingId/status', requireAdmin, (req, res) => {
  const step = Math.min(3, Math.max(0, Math.round(Number(req.body?.statusStep))));
  db.prepare('UPDATE orders SET status_step = ? WHERE tracking_id = ?').run(
    step,
    req.params.trackingId
  );
  res.json({ ok: true, statusStep: step });
});

router.put('/admin/sections', requireAdmin, (req, res) => {
  const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];
  const stmt = db.prepare(
    'UPDATE homepage_sections SET title = ?, enabled = ?, sort_order = ? WHERE id = ?'
  );
  for (const s of sections) {
    stmt.run(String(s.title), s.enabled ? 1 : 0, Number(s.sortOrder) || 0, String(s.id));
  }
  res.json({ ok: true });
});

router.put('/admin/settings', requireAdmin, (req, res) => {
  const s = req.body || {};
  db.prepare(`
    UPDATE store_settings SET
      store_name = ?, currency = ?, tax_rate = ?, free_shipping_threshold = ?,
      standard_shipping_fee = ?, express_shipping_fee = ?, announcement_text = ?,
      flash_sale_ends_at = ?
    WHERE id = 1
  `).run(
    String(s.storeName || 'Karar Matab'),
    ['PKR', 'USD', 'AED'].includes(s.currency) ? s.currency : 'PKR',
    Math.max(0, Number(s.taxRate) || 0),
    Math.max(0, Number(s.freeShippingThreshold) || 2000),
    Math.max(0, Number(s.standardShippingFee) || 200),
    Math.max(0, Number(s.expressShippingFee) || 350),
    String(s.announcementText || 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care'),
    String(s.flashSaleEndsAt || new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString())
  );
  res.json({ ok: true });
});

router.post('/admin/coupons', requireAdmin, (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const type = ['percent', 'flat', 'freeship'].includes(req.body?.type) ? req.body.type : 'percent';
  const value = Math.max(0, Number(req.body?.value) || 10);
  if (!code) return res.status(400).json({ error: 'Coupon code is required.' });
  db.prepare('INSERT OR REPLACE INTO coupons (code, type, value, active) VALUES (?, ?, ?, 1)').run(
    code,
    type,
    value
  );
  res.json({ code, type, value, active: true });
});

router.delete('/admin/coupons/:code', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM coupons WHERE code = ?').run(req.params.code.toUpperCase());
  res.json({ ok: true });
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

  const rows = db.prepare('SELECT id, title, category, subcategory, brand, price, description, ingredients FROM products').all() as Array<{
    id: string;
    title: string;
    category: string;
    subcategory: string;
    brand: string;
    price: number;
    description: string;
    ingredients: string;
  }>;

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

  const rows = db.prepare('SELECT id, title, category, price, ingredients, short_description FROM products').all();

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

// Mount router on BOTH '/api' AND '/' so requests work with or without prefix
app.use('/api', router);
app.use(router);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', store: 'Karar Matab' });
});

// Centralized error handler to prevent unhandled crashes
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

export default app;
