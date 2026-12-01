import crypto from 'node:crypto';

class MemoryStatement {
  constructor(private db: MemoryDB, private sql: string) {}

  run(...params: any[]): { lastInsertRowid: number; changes: number } {
    return this.db.executeRun(this.sql, params);
  }

  get(...params: any[]): any {
    const rows = this.db.executeAll(this.sql, params);
    return rows[0] || undefined;
  }

  all(...params: any[]): any[] {
    return this.db.executeAll(this.sql, params);
  }
}

class MemoryDB {
  private tables: Record<string, any[]> = {
    users: [],
    sessions: [],
    admin_config: [],
    products: [],
    homepage_sections: [],
    store_settings: [],
    coupons: [],
    addresses: [],
    orders: [],
    reviews: [],
    wishlist: [],
    carts: [],
    newsletter: [],
  };
  private autoIncrement: Record<string, number> = {
    users: 1,
    addresses: 1,
    orders: 1,
    reviews: 1,
  };

  exec(sql: string) {
    if (sql.includes('BEGIN') || sql.includes('COMMIT') || sql.includes('ROLLBACK') || sql.includes('PRAGMA')) {
      return;
    }
    const createMatch = sql.match(/CREATE TABLE IF NOT EXISTS\s+(\w+)/i);
    if (createMatch) {
      const tableName = createMatch[1].toLowerCase();
      if (!this.tables[tableName]) {
        this.tables[tableName] = [];
      }
    }
  }

  prepare(sql: string): MemoryStatement {
    return new MemoryStatement(this, sql.trim());
  }

  executeRun(sql: string, params: any[]): { lastInsertRowid: number; changes: number } {
    const upper = sql.toUpperCase();
    if (upper.startsWith('INSERT')) {
      const match = sql.match(/INSERT\s+(?:OR\s+\w+\s+)?INTO\s+(\w+)\s*\(([^)]+)\)/i);
      if (match) {
        const tableName = match[1].toLowerCase();
        const cols = match[2].split(',').map((c) => c.trim().toLowerCase());
        const row: any = {};
        cols.forEach((col, idx) => {
          row[col] = params[idx];
        });
        if (!this.tables[tableName]) this.tables[tableName] = [];

        let newId = 1;
        if (['users', 'addresses', 'orders', 'reviews'].includes(tableName)) {
          newId = this.autoIncrement[tableName]++;
          row.id = newId;
        }
        this.tables[tableName].push(row);
        return { lastInsertRowid: newId, changes: 1 };
      }
    } else if (upper.startsWith('UPDATE')) {
      const match = sql.match(/UPDATE\s+(\w+)\s+SET\s+(.*?)(?:\s+WHERE\s+(.*))?$/is);
      if (match) {
        const tableName = match[1].toLowerCase();
        const setClause = match[2];
        const whereClause = match[3];
        const table = this.tables[tableName] || [];
        let changes = 0;

        const setAssignments = setClause.split(',').map((s) => s.trim());
        const setCols: { col: string; op?: string; val?: any }[] = [];
        let paramIdx = 0;
        for (const sa of setAssignments) {
          const parts = sa.split('=');
          const col = parts[0].trim().toLowerCase();
          const expr = parts[1] ? parts[1].trim() : '';
          if (expr === '?') {
            setCols.push({ col, val: params[paramIdx++] });
          } else if (expr.includes('+ ?')) {
            setCols.push({ col, op: '+', val: params[paramIdx++] });
          } else if (expr.includes('- ?')) {
            setCols.push({ col, op: '-', val: params[paramIdx++] });
          } else {
            setCols.push({ col, val: expr });
          }
        }

        for (const row of table) {
          let matchWhere = true;
          if (whereClause) {
            if (whereClause.includes('id = ?')) {
              const targetId = params[params.length - 1];
              matchWhere = row.id === targetId;
            } else if (whereClause.includes('tracking_id = ?')) {
              const targetId = params[params.length - 1];
              matchWhere = row.tracking_id === targetId;
            } else if (whereClause.includes('email = ?')) {
              const targetEmail = params[params.length - 1];
              matchWhere = row.email === targetEmail;
            }
          }
          if (matchWhere) {
            for (const sc of setCols) {
              if (sc.op === '+') {
                row[sc.col] = (row[sc.col] || 0) + Number(sc.val);
              } else if (sc.op === '-') {
                row[sc.col] = Math.max(0, (row[sc.col] || 0) - Number(sc.val));
              } else {
                row[sc.col] = sc.val;
              }
            }
            changes++;
          }
        }
        return { lastInsertRowid: 0, changes };
      }
    } else if (upper.startsWith('DELETE')) {
      const match = sql.match(/DELETE\s+FROM\s+(\w+)(?:\s+WHERE\s+(.*))?/is);
      if (match) {
        const tableName = match[1].toLowerCase();
        const whereClause = match[2];
        const table = this.tables[tableName] || [];
        const initialLen = table.length;
        if (!whereClause) {
          this.tables[tableName] = [];
          return { lastInsertRowid: 0, changes: initialLen };
        }
        this.tables[tableName] = table.filter((row: any) => {
          if (whereClause.includes('token = ?')) return row.token !== params[0];
          if (whereClause.includes('user_id = ? AND product_id = ?')) return !(row.user_id === params[0] && row.product_id === params[1]);
          if (whereClause.includes('id = ?')) return row.id !== params[0];
          if (whereClause.includes('code = ?')) return row.code !== params[0];
          return true;
        });
        return { lastInsertRowid: 0, changes: initialLen - this.tables[tableName].length };
      }
    }
    return { lastInsertRowid: 1, changes: 1 };
  }

  executeAll(sql: string, params: any[]): any[] {
    const upper = sql.toUpperCase();
    const fromMatch = sql.match(/FROM\s+(\w+)/i);
    if (!fromMatch) return [];
    const tableName = fromMatch[1].toLowerCase();
    let rows = [...(this.tables[tableName] || [])];

    if (upper.includes('JOIN PRODUCTS')) {
      rows = rows.map((r) => {
        const p = (this.tables['products'] || []).find((prod: any) => prod.id === r.product_id);
        return {
          ...r,
          product_title: p ? p.title : null,
        };
      });
    } else if (upper.includes('JOIN USERS')) {
      rows = rows.map((r) => {
        const u = (this.tables['users'] || []).find((usr: any) => usr.id === r.user_id);
        return {
          ...r,
          user_name: u ? u.name : '',
          email: u ? u.email : '',
          phone: u ? u.phone : '',
          role: u ? u.role : '',
        };
      });
    }

    if (upper.includes('WHERE')) {
      if (upper.includes('EMAIL = ?')) {
        const val = params[0];
        rows = rows.filter((r) => r.email === val);
      } else if (upper.includes('TOKEN = ?')) {
        const val = params[0];
        rows = rows.filter((r) => r.token === val);
      } else if (upper.includes('ID = 1') || upper.includes('ID = ?')) {
        if (upper.includes('ID = ?')) {
          const val = params[0];
          rows = rows.filter((r) => r.id === val || r.code === val);
        } else {
          rows = rows.filter((r) => r.id === 1);
        }
      } else if (upper.includes('USER_ID = ?')) {
        const val = params[0];
        rows = rows.filter((r) => r.user_id === val);
      } else if (upper.includes('TRACKING_ID = ?') || upper.includes('UPPER(TRACKING_ID) = ?')) {
        const val = String(params[0]).toUpperCase();
        rows = rows.filter((r) => String(r.tracking_id).toUpperCase() === val);
      } else if (upper.includes('ACTIVE = 1')) {
        rows = rows.filter((r) => r.active === 1);
      } else if (upper.includes('CODE = ?')) {
        const val = params[0];
        rows = rows.filter((r) => r.code === val);
      }
    }

    if (upper.includes('ORDER BY')) {
      if (upper.includes('SORT_ORDER ASC')) {
        rows.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      } else if (upper.includes('STOCK ASC')) {
        rows.sort((a, b) => (a.stock || 0) - (b.stock || 0));
      } else if (upper.includes('ID DESC') || upper.includes('ROWID DESC')) {
        rows.reverse();
      }
    }

    if (upper.includes('LIMIT')) {
      const match = sql.match(/LIMIT\s+(\d+)/i);
      if (match) {
        const limit = Number(match[1]);
        rows = rows.slice(0, limit);
      }
    }

    if (upper.includes('COUNT(*)')) {
      return [{ c: rows.length }];
    }
    if (upper.includes('AVG(RATING)')) {
      const sum = rows.reduce((acc, r) => acc + (r.rating || 0), 0);
      return [{ avgR: rows.length > 0 ? sum / rows.length : 0, cnt: rows.length }];
    }

    return rows;
  }
}

export const db = new MemoryDB();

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
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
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
