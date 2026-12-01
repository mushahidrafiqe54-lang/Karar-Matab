import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = process.env.VERCEL ? '/tmp' : path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'karar-matab.db');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    admin_email TEXT NOT NULL DEFAULT 'abdullahwev6@email.com',
    passcode_hash TEXT NOT NULL DEFAULT '',
    claimed_at TEXT NOT NULL DEFAULT '',
    reset_token_hash TEXT NOT NULL DEFAULT '',
    reset_expires_at INTEGER NOT NULL DEFAULT 0
  );
`);

// Safe column migration for pre-existing databases
const adminCols = (
  db.prepare('PRAGMA table_info(admin_config)').all() as Array<{ name: string }>
).map((c) => c.name);
if (!adminCols.includes('admin_email')) {
  db.exec("ALTER TABLE admin_config ADD COLUMN admin_email TEXT NOT NULL DEFAULT 'abdullahwev6@email.com';");
}
if (!adminCols.includes('reset_token_hash')) {
  db.exec("ALTER TABLE admin_config ADD COLUMN reset_token_hash TEXT NOT NULL DEFAULT '';");
}
if (!adminCols.includes('reset_expires_at')) {
  db.exec('ALTER TABLE admin_config ADD COLUMN reset_expires_at INTEGER NOT NULL DEFAULT 0;');
}

db.exec(`

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT 'Karar Matab Classical',
    sku TEXT NOT NULL DEFAULT '',
    barcode TEXT NOT NULL DEFAULT '',
    product_type TEXT NOT NULL DEFAULT 'physical',
    price REAL NOT NULL,
    original_price REAL,
    stock INTEGER NOT NULL DEFAULT 25,
    low_stock_threshold INTEGER NOT NULL DEFAULT 8,
    rating REAL NOT NULL DEFAULT 4.8,
    reviews_count INTEGER NOT NULL DEFAULT 0,
    image TEXT NOT NULL,
    gallery_json TEXT NOT NULL DEFAULT '[]',
    video_url TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT 'Add to Cart',
    description TEXT NOT NULL DEFAULT '',
    short_description TEXT NOT NULL DEFAULT '',
    ingredients TEXT NOT NULL DEFAULT '',
    specifications_json TEXT NOT NULL DEFAULT '[]',
    sizes_json TEXT NOT NULL DEFAULT '["Regular Family Bundle","Large Value Bundle"]',
    colors_json TEXT NOT NULL DEFAULT '["Natural Botanical","Classical Glass Jar"]',
    related_ids_json TEXT NOT NULL DEFAULT '[]',
    is_featured INTEGER NOT NULL DEFAULT 0,
    is_bestseller INTEGER NOT NULL DEFAULT 0,
    is_new_arrival INTEGER NOT NULL DEFAULT 0,
    is_trending INTEGER NOT NULL DEFAULT 0,
    is_special_offer INTEGER NOT NULL DEFAULT 0,
    is_flash_sale INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS homepage_sections (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    title TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS store_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    store_name TEXT NOT NULL DEFAULT 'Karar Matab',
    currency TEXT NOT NULL DEFAULT 'PKR',
    tax_rate REAL NOT NULL DEFAULT 0,
    free_shipping_threshold REAL NOT NULL DEFAULT 2000,
    standard_shipping_fee REAL NOT NULL DEFAULT 200,
    express_shipping_fee REAL NOT NULL DEFAULT 350,
    announcement_text TEXT NOT NULL DEFAULT 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
    flash_sale_ends_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    value REAL NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT 'Home',
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    address_line1 TEXT NOT NULL,
    address_line2 TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL,
    province TEXT NOT NULL DEFAULT 'Punjab',
    postal_code TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT 'Pakistan',
    is_default INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_id TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    billing_address TEXT NOT NULL,
    shipping_method TEXT NOT NULL DEFAULT 'standard',
    payment_method TEXT NOT NULL DEFAULT 'cod',
    subtotal REAL NOT NULL,
    shipping_fee REAL NOT NULL,
    tax_amount REAL NOT NULL DEFAULT 0,
    discount_amount REAL NOT NULL DEFAULT 0,
    coupon_code TEXT NOT NULL DEFAULT '',
    total REAL NOT NULL,
    items_json TEXT NOT NULL,
    status_step INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wishlist (
    user_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, product_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS carts (
    session_key TEXT PRIMARY KEY,
    items_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS newsletter (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );
`);

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function isSafeAssetOrHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface ProductRow {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  subcategory: string;
  brand: string;
  sku: string;
  barcode: string;
  product_type: string;
  price: number;
  original_price: number | null;
  stock: number;
  low_stock_threshold: number;
  rating: number;
  reviews_count: number;
  image: string;
  gallery_json: string;
  video_url: string;
  cta_label: string;
  description: string;
  short_description: string;
  ingredients: string;
  specifications_json: string;
  sizes_json: string;
  colors_json: string;
  related_ids_json: string;
  is_featured: number;
  is_bestseller: number;
  is_new_arrival: number;
  is_trending: number;
  is_special_offer: number;
  is_flash_sale: number;
  created_at: string;
}

export function serializeProduct(row: ProductRow) {
  const parseList = (raw: string, fallback: string[]) => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  };

  const gallery = parseList(row.gallery_json, []);
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle || undefined,
    category: row.category,
    subcategory: row.subcategory,
    brand: row.brand,
    sku: row.sku,
    barcode: row.barcode,
    productType: row.product_type,
    price: row.price,
    originalPrice: row.original_price ?? undefined,
    stock: row.stock,
    lowStockThreshold: row.low_stock_threshold,
    rating: row.rating,
    reviews: row.reviews_count,
    image: row.image,
    gallery: gallery.length > 0 ? gallery : [row.image],
    videoUrl: row.video_url || undefined,
    ctaLabel: (row.cta_label === 'Buy Now' ? 'Buy Now' : 'Add to Cart') as 'Add to Cart' | 'Buy Now',
    description: row.description,
    shortDescription: row.short_description,
    ingredients: row.ingredients,
    specifications: parseList(row.specifications_json, [
      '100% Pure Unani Botanicals',
      'Lab Tested for Purity & Potency',
      'Sealed Amber Glass / Food-Grade Packaging',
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
    createdAt: row.created_at,
  };
}

export function seedDatabaseIfEmpty() {
  const existingSettings = db.prepare('SELECT id FROM store_settings WHERE id = 1').get();
  if (!existingSettings) {
    const endsAt = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO store_settings (
        id, store_name, currency, tax_rate, free_shipping_threshold,
        standard_shipping_fee, express_shipping_fee, announcement_text, flash_sale_ends_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Karar Matab',
      'PKR',
      0,
      2000,
      200,
      350,
      'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
      endsAt
    );
  }

  const couponsCount = (db.prepare('SELECT COUNT(*) as c FROM coupons').get() as { c: number }).c;
  if (couponsCount === 0) {
    const insertCoupon = db.prepare(
      'INSERT INTO coupons (code, type, value, active) VALUES (?, ?, ?, 1)'
    );
    insertCoupon.run('HIKMAT10', 'percent', 10);
    insertCoupon.run('KARAR200', 'flat', 200);
    insertCoupon.run('FREESHIP', 'freeship', 200);
  }

  const sectionsCount = (db.prepare('SELECT COUNT(*) as c FROM homepage_sections').get() as { c: number }).c;
  if (sectionsCount === 0) {
    const insertSection = db.prepare(
      'INSERT INTO homepage_sections (id, label, title, enabled, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    const defaults = [
      ['hero', 'Hero Banner Slider', 'Hero Banner / Slider', 1, 1],
      ['categories', 'Shop by Categories', 'Shop by Health Category', 1, 2],
      ['todays_deals', "Today's Deals", "Today's Deals", 1, 3],
      ['flash_sale', 'Flash Sale Countdown', 'Flash Sale Countdown', 1, 4],
      ['custom_baskets', 'Custom Herbal Baskets', 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%', 1, 5],
      ['buy_packs', 'Buy 5 & Buy Again', 'Buy 5 Save More & Buy Again', 1, 6],
      ['bestsellers', 'Bestselling Products', 'Bestselling Herbal Products & Flash Offers', 1, 7],
      ['featured_tabs', 'Featured / New / Trending / Offers', 'Curated Herbal Collections', 1, 8],
      ['ai_recommended', 'AI Recommended Products', 'AI Recommended Remedies For You', 1, 9],
      ['brands', 'Top Brands', 'Trusted Unani & Herbal Brands', 1, 10],
      ['reviews', 'Customer Reviews', 'Verified Customer Reviews', 1, 11],
      ['upcoming', 'Upcoming Formulations', 'Upcoming Herbal Formulations', 1, 12],
      ['social', 'Instagram / Social Gallery', 'Karar Matab Community & Botanical Moments', 1, 13],
    ] as const;
    for (const [id, label, title, enabled, order] of defaults) {
      insertSection.run(id, label, title, enabled, order);
    }
  }

  const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (prodCount === 0) {
    const now = new Date().toISOString();
    const insertProd = db.prepare(`
      INSERT INTO products (
        id, title, subtitle, category, subcategory, brand, sku, barcode, product_type,
        price, original_price, stock, low_stock_threshold, rating, reviews_count,
        image, gallery_json, video_url, cta_label, description, short_description,
        ingredients, specifications_json, sizes_json, colors_json, related_ids_json,
        is_featured, is_bestseller, is_new_arrival, is_trending, is_special_offer, is_flash_sale, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedProducts = [
      // Bestsellers
      {
        id: 'best-1',
        title: 'Cough & Throat Care Herbs',
        category: 'immunity',
        subcategory: 'Respiratory Care',
        brand: 'Karar Matab Classical',
        sku: 'KM-BEST-001',
        barcode: '896400101001',
        productType: 'physical',
        price: 899,
        originalPrice: 1000,
        stock: 34,
        rating: 4.5,
        reviews: 500,
        image: '/assets/extracted/best_1.png',
        gallery: ['/assets/extracted/best_1.png', '/assets/extracted/super_1.png', '/assets/extracted/best_6.png'],
        ctaLabel: 'Add to Cart',
        description: 'Soothing Unani herbal blend for dry cough, throat irritation, and clear breathing.',
        shortDescription: 'Natural herbal relief for cough and throat irritation.',
        ingredients: 'Mulethi, Banafsha, Tulsi, Unab, Black Pepper',
        isFeatured: 1, isBestseller: 1, isNewArrival: 0, isTrending: 1, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'best-2',
        title: 'Digestive Plus Herbal Powder',
        category: 'herbs',
        subcategory: 'Piles & Gut Care',
        brand: 'Karar Matab Classical',
        sku: 'KM-BEST-002',
        barcode: '896400101002',
        productType: 'physical',
        price: 1349,
        originalPrice: 1500,
        stock: 28,
        rating: 4.5,
        reviews: 627,
        image: '/assets/extracted/best_2.png',
        gallery: ['/assets/extracted/best_2.png', '/assets/extracted/buy5_3.png', '/assets/extracted/buyagain_3.png'],
        ctaLabel: 'Add to Cart',
        description: 'Fast-acting Unani digestive powder for bloating, acidity, and sluggish metabolism.',
        shortDescription: 'Traditional churan blend for gut comfort and digestion.',
        ingredients: 'Saunf, Ajwain, Hing, Haritaki, Kala Namak',
        isFeatured: 1, isBestseller: 1, isNewArrival: 0, isTrending: 1, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'best-3',
        title: 'Joint Care Herbal Capsule',
        category: 'joint',
        subcategory: 'Mobility Capsules',
        brand: 'Tibb-e-Nabawi Reserve',
        sku: 'KM-BEST-003',
        barcode: '896400101003',
        productType: 'variable',
        price: 799,
        originalPrice: 1000,
        stock: 6,
        rating: 4.5,
        reviews: 567,
        image: '/assets/extracted/best_3.png',
        gallery: ['/assets/extracted/best_3.png', '/assets/extracted/best_4.png', '/assets/extracted/super_3.png'],
        ctaLabel: 'Add to Cart',
        description: 'Standardized botanical capsules supporting knee mobility and morning joint flexibility.',
        shortDescription: 'Botanical capsules for knee & joint flexibility.',
        ingredients: 'Suranjan, Shallaki, Guggul, Ashwagandha',
        isFeatured: 1, isBestseller: 1, isNewArrival: 0, isTrending: 0, isSpecialOffer: 1, isFlashSale: 1,
      },
      {
        id: 'best-4',
        title: 'Joint-Care Herbal Cream',
        category: 'joint',
        subcategory: 'Topical Balms',
        brand: 'Unani Botanics',
        sku: 'KM-BEST-004',
        barcode: '896400101004',
        productType: 'physical',
        price: 799,
        originalPrice: 1100,
        stock: 19,
        rating: 4.5,
        reviews: 589,
        image: '/assets/extracted/best_4.png',
        gallery: ['/assets/extracted/best_4.png', '/assets/extracted/best_3.png', '/assets/extracted/super_3.png'],
        ctaLabel: 'Buy Now',
        description: 'Deep-penetrating warming herbal topical cream for targeted muscle and joint relief.',
        shortDescription: 'Warming topical balm for joint and muscle comfort.',
        ingredients: 'Wintergreen Oil, Eucalyptus, Clove, Camphor',
        isFeatured: 0, isBestseller: 1, isNewArrival: 1, isTrending: 1, isSpecialOffer: 1, isFlashSale: 0,
      },
      {
        id: 'best-5',
        title: 'Anüt-Care Herbal Cream',
        category: 'oils',
        subcategory: 'Skin & Tissue Balms',
        brand: 'Unani Botanics',
        sku: 'KM-BEST-005',
        barcode: '896400101005',
        productType: 'physical',
        price: 949,
        originalPrice: 1100,
        stock: 5,
        rating: 4.5,
        reviews: 215,
        image: '/assets/extracted/best_5.png',
        gallery: ['/assets/extracted/best_5.png', '/assets/extracted/buyagain_1.png'],
        ctaLabel: 'Buy Now',
        description: 'Nourishing herbal skin and tissue care balm made with cold-pressed oils and beeswax.',
        shortDescription: 'Cold-pressed herbal nourishment balm.',
        ingredients: 'Kalonji Oil, Olive Oil, Beeswax, Turmeric',
        isFeatured: 0, isBestseller: 1, isNewArrival: 1, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'best-6',
        title: 'Immunity Booster Herbal Drink',
        category: 'immunity',
        subcategory: 'Herbal Elixirs',
        brand: 'Karar Matab Classical',
        sku: 'KM-BEST-006',
        barcode: '896400101006',
        productType: 'physical',
        price: 1199,
        originalPrice: 1500,
        stock: 42,
        rating: 4.5,
        reviews: 920,
        image: '/assets/extracted/best_6.png',
        gallery: ['/assets/extracted/best_6.png', '/assets/extracted/super_1.png', '/assets/extracted/buyagain_2.png'],
        ctaLabel: 'Add to Cart',
        description: 'Daily antioxidant herbal concentrate formulated to fortify seasonal immunity and vitality.',
        shortDescription: 'Antioxidant Unani concentrate for daily vitality.',
        ingredients: 'Giloy, Amla, Tulsi, Ginger, Kashmiri Saffron',
        isFeatured: 1, isBestseller: 1, isNewArrival: 0, isTrending: 1, isSpecialOffer: 1, isFlashSale: 1,
      },
      // Super Deals / Flash Sale
      {
        id: 'super-1',
        title: 'Joshanda Herbal Syrup',
        category: 'immunity',
        subcategory: 'Syrups',
        brand: 'Karar Matab Classical',
        sku: 'KM-SUPER-001',
        barcode: '896400102001',
        productType: 'physical',
        price: 749,
        originalPrice: 1499,
        stock: 22,
        rating: 4.8,
        reviews: 410,
        image: '/assets/extracted/super_1.png',
        gallery: ['/assets/extracted/super_1.png', '/assets/extracted/best_1.png', '/assets/extracted/best_6.png'],
        ctaLabel: 'Add to Cart',
        description: 'Concentrated herbal elixir for seasonal immunity, respiratory relief, and throat comfort.',
        shortDescription: '50% OFF Seasonal Joshanda respiratory elixir.',
        ingredients: 'Unab, Sapistan, Gaozaban, Mulethi, Mint Extract',
        isFeatured: 1, isBestseller: 0, isNewArrival: 0, isTrending: 1, isSpecialOffer: 1, isFlashSale: 1,
      },
      {
        id: 'super-2',
        title: 'Pure Sidr & Herbal Majoon',
        category: 'vitality',
        subcategory: 'Majoon & Honey',
        brand: 'Himalayan Jari Booti',
        sku: 'KM-SUPER-002',
        barcode: '896400102002',
        productType: 'variable',
        price: 549,
        originalPrice: 1000,
        stock: 30,
        rating: 4.9,
        reviews: 328,
        image: '/assets/extracted/super_2.png',
        gallery: ['/assets/extracted/super_2.png', '/assets/extracted/buyagain_2.png'],
        ctaLabel: 'Add to Cart',
        description: 'Raw forest honey infused with warming Unani botanicals for natural energy and gut balance.',
        shortDescription: 'Raw Sidr honey infused with ginger and kalonji.',
        ingredients: 'Pure Honey, Ginger Root, Cinnamon, Kalonji',
        isFeatured: 1, isBestseller: 0, isNewArrival: 1, isTrending: 1, isSpecialOffer: 1, isFlashSale: 1,
      },
      {
        id: 'super-3',
        title: 'Haldi & Saffron Balm Jar',
        category: 'joint',
        subcategory: 'Pastes & Balms',
        brand: 'Himalayan Jari Booti',
        sku: 'KM-SUPER-003',
        barcode: '896400102003',
        productType: 'physical',
        price: 1199,
        originalPrice: 1999,
        stock: 15,
        rating: 4.7,
        reviews: 276,
        image: '/assets/extracted/super_3.png',
        gallery: ['/assets/extracted/super_3.png', '/assets/extracted/best_3.png'],
        ctaLabel: 'Buy Now',
        description: 'Golden turmeric and saffron-enriched herbal paste supporting joint mobility and recovery.',
        shortDescription: 'Turmeric curcumin & saffron joint recovery paste.',
        ingredients: 'Turmeric Curcumin, Kashmiri Saffron, Suranjan Shirin',
        isFeatured: 0, isBestseller: 0, isNewArrival: 1, isTrending: 0, isSpecialOffer: 1, isFlashSale: 1,
      },
      // Bundle Deals
      {
        id: 'bundle-1',
        title: 'Immunity & Digestion Trio Pack',
        category: 'immunity',
        subcategory: 'Wellness Bundles',
        brand: 'Karar Matab Classical',
        sku: 'KM-BND-001',
        barcode: '896400103001',
        productType: 'variable',
        price: 1999,
        originalPrice: 2800,
        stock: 18,
        rating: 5.0,
        reviews: 184,
        image: '/assets/extracted/bundle_1.png',
        gallery: ['/assets/extracted/bundle_1.png', '/assets/extracted/bundle_2.png', '/assets/extracted/bundle_3.png'],
        ctaLabel: 'Add to Cart',
        description: 'Four-jar traditional Unani wellness bundle combining digestive majoon, herbal churan, and immunity tonic.',
        shortDescription: '4-jar Unani digestive & immunity combo pack.',
        ingredients: 'Amla, Haritaki, Behera, Black Seed, Wild Honey',
        isFeatured: 1, isBestseller: 0, isNewArrival: 0, isTrending: 0, isSpecialOffer: 1, isFlashSale: 0,
      },
      {
        id: 'bundle-2',
        title: 'Daily Vitality Herbal Combo',
        category: 'vitality',
        subcategory: 'Wellness Bundles',
        brand: 'Tibb-e-Nabawi Reserve',
        sku: 'KM-BND-002',
        barcode: '896400103002',
        productType: 'variable',
        price: 1999,
        originalPrice: 2750,
        stock: 22,
        rating: 4.9,
        reviews: 212,
        image: '/assets/extracted/bundle_2.png',
        gallery: ['/assets/extracted/bundle_2.png', '/assets/extracted/bundle_1.png', '/assets/extracted/super_1.png'],
        ctaLabel: 'Add to Cart',
        description: 'Complete restorative blend crafted for daily energy, stamina, and seasonal resilience.',
        shortDescription: 'Comprehensive daily stamina & wellness combo.',
        ingredients: 'Ashwagandha, Safed Musli, Saffron, Raw Sidr Honey',
        isFeatured: 1, isBestseller: 0, isNewArrival: 0, isTrending: 1, isSpecialOffer: 1, isFlashSale: 0,
      },
      {
        id: 'bundle-3',
        title: 'Family Care Herbal Set',
        category: 'herbs',
        subcategory: 'Family Bundles',
        brand: 'Karar Matab Classical',
        sku: 'KM-BND-003',
        barcode: '896400103003',
        productType: 'physical',
        price: 1999,
        originalPrice: 2650,
        stock: 14,
        rating: 4.8,
        reviews: 159,
        image: '/assets/extracted/bundle_3.png',
        gallery: ['/assets/extracted/bundle_3.png', '/assets/extracted/bundle_1.png'],
        ctaLabel: 'Add to Cart',
        description: 'Essential household Unani remedies for throat comfort, digestion, and restorative rest.',
        shortDescription: 'Complete household Unani wellness pack.',
        ingredients: 'Mulethi, Banafsha, Ajwain, Cardamom, Pure Ghee',
        isFeatured: 0, isBestseller: 0, isNewArrival: 0, isTrending: 0, isSpecialOffer: 1, isFlashSale: 0,
      },
      // Buy 5 items
      {
        id: 'buy5-1',
        title: 'Majoon-e-Shabab Pack',
        category: 'vitality',
        subcategory: 'Classical Majoon',
        brand: 'Tibb-e-Nabawi Reserve',
        sku: 'KM-B5-001',
        barcode: '896400104001',
        productType: 'physical',
        price: 1000,
        originalPrice: 1250,
        stock: 25,
        rating: 4.7,
        reviews: 145,
        image: '/assets/extracted/buy5_1.png',
        gallery: ['/assets/extracted/buy5_1.png'],
        ctaLabel: 'Add to Cart',
        description: 'Classical Unani vitality preserve prepared in small batches.',
        shortDescription: 'Small-batch classical vitality preserve.',
        ingredients: 'Salep Orchid, Pistachio, Almond, Saffron',
        isFeatured: 0, isBestseller: 0, isNewArrival: 1, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buy5-2',
        title: 'Khamira Gaozaban',
        category: 'immunity',
        subcategory: 'Khamira Tonics',
        brand: 'Karar Matab Classical',
        sku: 'KM-B5-002',
        barcode: '896400104002',
        productType: 'physical',
        price: 1000,
        originalPrice: 1200,
        stock: 31,
        rating: 4.8,
        reviews: 198,
        image: '/assets/extracted/buy5_2.png',
        gallery: ['/assets/extracted/buy5_2.png'],
        ctaLabel: 'Add to Cart',
        description: 'Traditional brain and heart tonic for calm focus and stamina.',
        shortDescription: 'Traditional focus & heart tonic.',
        ingredients: 'Gaozaban, Behman Surkh, Sandalwood, Silver Leaf',
        isFeatured: 0, isBestseller: 0, isNewArrival: 0, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buy5-3',
        title: 'Jawarish Kamooni',
        category: 'herbs',
        subcategory: 'Digestive Tonics',
        brand: 'Karar Matab Classical',
        sku: 'KM-B5-003',
        barcode: '896400104003',
        productType: 'physical',
        price: 1000,
        originalPrice: 1200,
        stock: 27,
        rating: 4.6,
        reviews: 162,
        image: '/assets/extracted/buy5_3.png',
        gallery: ['/assets/extracted/buy5_3.png'],
        ctaLabel: 'Add to Cart',
        description: 'Time-tested Unani digestive support after heavy meals.',
        shortDescription: 'Digestive paste with cumin and ginger.',
        ingredients: 'Cumin, Black Pepper, Ginger, Borax',
        isFeatured: 0, isBestseller: 0, isNewArrival: 0, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buy5-4',
        title: 'Halwa-e-Gheekwar',
        category: 'joint',
        subcategory: 'Warming Tonics',
        brand: 'Himalayan Jari Booti',
        sku: 'KM-B5-004',
        barcode: '896400104004',
        productType: 'physical',
        price: 1000,
        originalPrice: 1250,
        stock: 4,
        rating: 4.8,
        reviews: 134,
        image: '/assets/extracted/buy5_4.png',
        gallery: ['/assets/extracted/buy5_4.png'],
        ctaLabel: 'Add to Cart',
        description: 'Warming aloe-based joint and back comfort formulation.',
        shortDescription: 'Aloe vera warming winter joint tonic.',
        ingredients: 'Aloe Vera Pulp, Desi Ghee, Whole Wheat, Nutmeg',
        isFeatured: 0, isBestseller: 0, isNewArrival: 1, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      // Buy Again items
      {
        id: 'buyagain-1',
        title: 'Aloe & Honey Elixir Duo',
        category: 'oils',
        subcategory: 'Herbal Oils & Elixirs',
        brand: 'Unani Botanics',
        sku: 'KM-BA-001',
        barcode: '896400105001',
        productType: 'physical',
        price: 1000,
        originalPrice: 1300,
        stock: 21,
        rating: 4.9,
        reviews: 215,
        image: '/assets/extracted/buyagain_1.png',
        gallery: ['/assets/extracted/buyagain_1.png'],
        ctaLabel: 'Add to Cart',
        description: 'Twin-bottle cold-pressed botanical and honey wellness refill.',
        shortDescription: 'Twin cold-pressed botanical elixir.',
        ingredients: 'Aloe Extract, Wildflower Honey, Fennel',
        isFeatured: 0, isBestseller: 0, isNewArrival: 1, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buyagain-2',
        title: 'Pure Sidr Honey Jar',
        category: 'immunity',
        subcategory: 'Raw Honey',
        brand: 'Himalayan Jari Booti',
        sku: 'KM-BA-002',
        barcode: '896400105002',
        productType: 'physical',
        price: 1000,
        originalPrice: 1350,
        stock: 36,
        rating: 4.9,
        reviews: 310,
        image: '/assets/extracted/buyagain_2.png',
        gallery: ['/assets/extracted/buyagain_2.png'],
        ctaLabel: 'Add to Cart',
        description: 'Unfiltered raw Sidr honey harvested for daily immunity.',
        shortDescription: '100% raw unfiltered forest Sidr honey.',
        ingredients: '100% Pure Raw Sidr Honey',
        isFeatured: 1, isBestseller: 0, isNewArrival: 0, isTrending: 1, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buyagain-3',
        title: 'Digestive Churan Refill',
        category: 'herbs',
        subcategory: 'Digestive Powders',
        brand: 'Karar Matab Classical',
        sku: 'KM-BA-003',
        barcode: '896400105003',
        productType: 'physical',
        price: 1000,
        originalPrice: 1200,
        stock: 24,
        rating: 4.7,
        reviews: 174,
        image: '/assets/extracted/buyagain_3.png',
        gallery: ['/assets/extracted/buyagain_3.png'],
        ctaLabel: 'Add to Cart',
        description: 'Aromatic carminative spice blend for light, comfortable digestion.',
        shortDescription: 'Carminative spice blend for digestion.',
        ingredients: 'Black Salt, Mint, Anardana, Dry Ginger',
        isFeatured: 0, isBestseller: 0, isNewArrival: 0, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
      {
        id: 'buyagain-4',
        title: 'Herbal Detox Paste',
        category: 'immunity',
        subcategory: 'Blood Purifiers',
        brand: 'Unani Botanics',
        sku: 'KM-BA-004',
        barcode: '896400105004',
        productType: 'digital',
        price: 1000,
        originalPrice: 1250,
        stock: 19,
        rating: 4.8,
        reviews: 190,
        image: '/assets/extracted/buyagain_4.png',
        gallery: ['/assets/extracted/buyagain_4.png'],
        ctaLabel: 'Add to Cart',
        description: 'Gentle blood-purifying Unani herbal paste with neem and chirayta (includes Mizaj Diet PDF Guide).',
        shortDescription: 'Blood-purifying herbal paste + wellness guide.',
        ingredients: 'Neem Leaf, Chirayta, Shahtra, Unab',
        isFeatured: 0, isBestseller: 0, isNewArrival: 1, isTrending: 0, isSpecialOffer: 0, isFlashSale: 0,
      },
    ];

    for (const p of seedProducts) {
      insertProd.run(
        p.id,
        p.title,
        '',
        p.category,
        p.subcategory,
        p.brand,
        p.sku,
        p.barcode,
        p.productType,
        p.price,
        p.originalPrice ?? null,
        p.stock,
        8,
        p.rating,
        p.reviews,
        p.image,
        JSON.stringify(p.gallery),
        '',
        p.ctaLabel,
        p.description,
        p.shortDescription,
        p.ingredients,
        JSON.stringify([
          `Category: ${p.subcategory}`,
          `Brand: ${p.brand}`,
          '100% Pure Unani Botanicals (Zero Steroids)',
          'Batch Tested & Sealed Fresh',
        ]),
        JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
        JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
        JSON.stringify([]),
        p.isFeatured,
        p.isBestseller,
        p.isNewArrival,
        p.isTrending,
        p.isSpecialOffer,
        p.isFlashSale,
        now
      );
    }
  }

  const revCount = (db.prepare('SELECT COUNT(*) as c FROM reviews').get() as { c: number }).c;
  if (revCount === 0) {
    const insertRev = db.prepare(
      'INSERT INTO reviews (product_id, user_name, rating, comment, verified, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    );
    insertRev.run('super-1', 'Hafiz Usman', 5, 'Joshanda syrup worked wonderfully for seasonal throat soreness within 2 days.', 'Nov 28, 2026');
    insertRev.run('best-2', 'Ayesha Siddiqui', 5, 'Digestive Plus powder relieved post-meal bloating without any harsh side effects.', 'Nov 27, 2026');
    insertRev.run('best-3', 'Tariq Mahmood', 5, 'My parents use Joint Care capsules daily—great flexibility and fast COD delivery.', 'Nov 25, 2026');
    insertRev.run('super-2', 'Sanaullah Khan', 5, 'Pure Sidr & Herbal Majoon tastes authentic and boosts morning stamina.', 'Nov 24, 2026');
  }

  const ordersCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  if (ordersCount === 0) {
    db.prepare(`
      INSERT INTO orders (
        tracking_id, user_id, customer_name, email, phone, shipping_address, billing_address,
        shipping_method, payment_method, subtotal, shipping_fee, tax_amount, discount_amount,
        coupon_code, total, items_json, status_step, created_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'KM-10428',
      'Usman Tariq',
      'usman@example.com',
      '0321-5550192',
      '42-C Model Town, Lahore, Punjab',
      '42-C Model Town, Lahore, Punjab',
      'standard',
      'cod',
      2999,
      0,
      0,
      0,
      '',
      2999,
      JSON.stringify([
        {
          id: 'bundle-1',
          title: 'Immunity & Digestion Trio Pack',
          price: 1999,
          image: '/assets/extracted/bundle_1.png',
          quantity: 1,
        },
        {
          id: 'buy5-1',
          title: 'Majoon-e-Shabab Pack',
          price: 1000,
          image: '/assets/extracted/buy5_1.png',
          quantity: 1,
        },
      ]),
      2,
      'Nov 29, 2026'
    );
  }
}
