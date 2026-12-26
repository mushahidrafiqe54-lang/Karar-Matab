import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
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
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:')) {
    return true;
  }
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'data:';
  } catch {
    return false;
  }
}

export function serializeProduct(row: ProductRow) {
  const parseList = (raw: string | any[], fallback: string[]) => {
    if (Array.isArray(raw)) return raw;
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

interface DatabaseState {
  users: Array<{
    id: number;
    name: string;
    email: string;
    phone: string;
    password_hash: string;
    role: string;
    reset_token_hash?: string;
    reset_expires_at?: number;
    created_at: string;
  }>;
  sessions: Array<{
    token: string;
    user_id: number;
    role: string;
    expires_at: number;
  }>;
  admin_config: {
    id: number;
    admin_email: string;
    passcode_hash: string;
    claimed_at: string;
    reset_token_hash: string;
    reset_expires_at: number;
  };
  products: ProductRow[];
  homepage_sections: Array<{
    id: string;
    label: string;
    title: string;
    enabled: number;
    sort_order: number;
  }>;
  store_settings: {
    id: number;
    store_name: string;
    currency: string;
    tax_rate: number;
    free_shipping_threshold: number;
    standard_shipping_fee: number;
    express_shipping_fee: number;
    announcement_text: string;
    flash_sale_ends_at: string;
  };
  coupons: Array<{
    code: string;
    type: string;
    value: number;
    active: number;
  }>;
  addresses: Array<{
    id: number;
    user_id: number;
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
  orders: Array<{
    id: number;
    tracking_id: string;
    user_id: number | null;
    customer_name: string;
    email: string;
    phone: string;
    shipping_address: string;
    billing_address: string;
    shipping_method: string;
    payment_method: string;
    subtotal: number;
    shipping_fee: number;
    tax_amount: number;
    discount_amount: number;
    coupon_code: string;
    total: number;
    items_json: string;
    status_step: number;
    created_at: string;
  }>;
  reviews: Array<{
    id: number;
    product_id: string;
    user_name: string;
    rating: number;
    comment: string;
    verified: number;
    is_hidden?: number;
    created_at: string;
  }>;
  wishlist: Array<{
    user_id: number;
    product_id: string;
    created_at: string;
  }>;
  carts: Array<{
    session_key: string;
    items_json: string;
    updated_at: string;
  }>;
  newsletter: Array<{
    email: string;
    created_at: string;
  }>;
  videos: Array<{
    id: string;
    title: string;
    caption: string;
    video_url: string;
    thumbnail_url: string;
    product_id: string;
    created_at: string;
  }>;
  consultations: Array<{
    id: number;
    user_id: number | null;
    patient_name: string;
    phone: string;
    email: string;
    age_city: string;
    concern: string;
    status: string;
    created_at: string;
  }>;
}

const DEFAULT_STATE: DatabaseState = {
  users: [],
  sessions: [],
  admin_config: {
    id: 1,
    admin_email: '',
    passcode_hash: '',
    claimed_at: '',
    reset_token_hash: '',
    reset_expires_at: 0,
  },
  products: [],
  homepage_sections: [
    { id: 'hero', label: 'Hero Banner Slider', title: 'Hero Banner / Slider', enabled: 1, sort_order: 1 },
    { id: 'categories', label: 'Shop by Categories', title: 'Shop by Health Category', enabled: 1, sort_order: 2 },
    { id: 'todays_deals', label: "Today's Deals", title: "Today's Deals", enabled: 1, sort_order: 3 },
    { id: 'flash_sale', label: 'Flash Sale Countdown', title: 'Flash Sale Countdown', enabled: 1, sort_order: 4 },
    { id: 'custom_baskets', label: 'Custom Herbal Baskets', title: 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%', enabled: 1, sort_order: 5 },
    { id: 'buy_packs', label: 'Buy 5 & Buy Again', title: 'Buy 5 Save More & Buy Again', enabled: 1, sort_order: 6 },
    { id: 'bestsellers', label: 'Bestselling Products', title: 'Bestselling Herbal Products & Flash Offers', enabled: 1, sort_order: 7 },
    { id: 'featured_tabs', label: 'Featured / New / Trending / Offers', title: 'Curated Herbal Collections', enabled: 1, sort_order: 8 },
    { id: 'ai_recommended', label: 'AI Recommended Products', title: 'AI Recommended Remedies For You', enabled: 1, sort_order: 9 },
    { id: 'brands', label: 'Top Brands', title: 'Trusted Unani & Herbal Brands', enabled: 1, sort_order: 10 },
    { id: 'reviews', label: 'Customer Reviews', title: 'Verified Customer Reviews', enabled: 1, sort_order: 11 },
    { id: 'videos', label: 'Herbal Video Showcase', title: 'Karar Matab Video Showcase', enabled: 1, sort_order: 12 },
    { id: 'upcoming', label: 'Upcoming Formulations', title: 'Upcoming Herbal Formulations', enabled: 1, sort_order: 13 },
    { id: 'social', label: 'Instagram / Social Gallery', title: 'Karar Matab Community & Botanical Moments', enabled: 1, sort_order: 14 },
  ],
  store_settings: {
    id: 1,
    store_name: 'Karar Matab',
    currency: 'PKR',
    tax_rate: 0,
    free_shipping_threshold: 2000,
    standard_shipping_fee: 200,
    express_shipping_fee: 350,
    announcement_text: 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
    flash_sale_ends_at: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
  },
  coupons: [
    { code: 'HIKMAT10', type: 'percent', value: 10, active: 1 },
    { code: 'KARAR20', type: 'percent', value: 20, active: 1 },
    { code: 'KARAR200', type: 'flat', value: 200, active: 1 },
    { code: 'FREESHIP', type: 'freeship', value: 200, active: 1 },
  ],
  addresses: [],
  videos: [],
  consultations: [],
  orders: [],
  reviews: [],
  wishlist: [],
  carts: [],
  newsletter: [],
};

const SEED_PRODUCTS: ProductRow[] = [
  {
    id: 'best-1',
    title: 'Cough & Throat Care Herbs',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Respiratory Care',
    brand: 'Karar Matab Classical',
    sku: 'KM-BEST-001',
    barcode: '896400101001',
    product_type: 'physical',
    price: 899,
    original_price: 1000,
    stock: 34,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_1.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_1.png', '/assets/extracted/super_1.png', '/assets/extracted/best_6.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Soothing Unani herbal blend for dry cough, throat irritation, and clear breathing.',
    short_description: 'Natural herbal relief for cough and throat irritation.',
    ingredients: 'Mulethi, Banafsha, Tulsi, Unab, Black Pepper',
    specifications_json: JSON.stringify(['Category: Respiratory Care', 'Brand: Karar Matab Classical', '100% Pure Unani Botanicals (Zero Steroids)', 'Batch Tested & Sealed Fresh']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 1, is_new_arrival: 0, is_trending: 1, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'best-2',
    title: 'Digestive Plus Herbal Powder',
    subtitle: '',
    category: 'herbs',
    subcategory: 'Piles & Gut Care',
    brand: 'Karar Matab Classical',
    sku: 'KM-BEST-002',
    barcode: '896400101002',
    product_type: 'physical',
    price: 1349,
    original_price: 1500,
    stock: 28,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_2.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_2.png', '/assets/extracted/buy5_3.png', '/assets/extracted/buyagain_3.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Fast-acting Unani digestive powder for bloating, acidity, and sluggish metabolism.',
    short_description: 'Traditional churan blend for gut comfort and digestion.',
    ingredients: 'Saunf, Ajwain, Hing, Haritaki, Kala Namak',
    specifications_json: JSON.stringify(['Category: Piles & Gut Care', 'Brand: Karar Matab Classical', '100% Pure Unani Botanicals (Zero Steroids)', 'Batch Tested & Sealed Fresh']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 1, is_new_arrival: 0, is_trending: 1, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'best-3',
    title: 'Joint Care Herbal Capsule',
    subtitle: '',
    category: 'joint',
    subcategory: 'Mobility Capsules',
    brand: 'Tibb-e-Nabawi Reserve',
    sku: 'KM-BEST-003',
    barcode: '896400101003',
    product_type: 'variable',
    price: 799,
    original_price: 1000,
    stock: 6,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_3.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_3.png', '/assets/extracted/best_4.png', '/assets/extracted/super_3.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Standardized botanical capsules supporting knee mobility and morning joint flexibility.',
    short_description: 'Botanical capsules for knee & joint flexibility.',
    ingredients: 'Suranjan, Shallaki, Guggul, Ashwagandha',
    specifications_json: JSON.stringify(['Category: Mobility Capsules', 'Brand: Tibb-e-Nabawi Reserve', '100% Pure Unani Botanicals', 'Batch Tested']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 1, is_new_arrival: 0, is_trending: 0, is_special_offer: 1, is_flash_sale: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'best-4',
    title: 'Joint-Care Herbal Cream',
    subtitle: '',
    category: 'joint',
    subcategory: 'Topical Balms',
    brand: 'Unani Botanics',
    sku: 'KM-BEST-004',
    barcode: '896400101004',
    product_type: 'physical',
    price: 799,
    original_price: 1100,
    stock: 19,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_4.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_4.png', '/assets/extracted/best_3.png', '/assets/extracted/super_3.png']),
    video_url: '',
    cta_label: 'Buy Now',
    description: 'Deep-penetrating warming herbal topical cream for targeted muscle and joint relief.',
    short_description: 'Warming topical balm for joint and muscle comfort.',
    ingredients: 'Wintergreen Oil, Eucalyptus, Clove, Camphor',
    specifications_json: JSON.stringify(['Category: Topical Balms', 'Brand: Unani Botanics', 'Fast Absorption']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 1, is_new_arrival: 1, is_trending: 1, is_special_offer: 1, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'best-5',
    title: 'Anüt-Care Herbal Cream',
    subtitle: '',
    category: 'oils',
    subcategory: 'Skin & Tissue Balms',
    brand: 'Unani Botanics',
    sku: 'KM-BEST-005',
    barcode: '896400101005',
    product_type: 'physical',
    price: 949,
    original_price: 1100,
    stock: 5,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_5.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_5.png', '/assets/extracted/buyagain_1.png']),
    video_url: '',
    cta_label: 'Buy Now',
    description: 'Nourishing herbal skin and tissue care balm made with cold-pressed oils and beeswax.',
    short_description: 'Cold-pressed herbal nourishment balm.',
    ingredients: 'Kalonji Oil, Olive Oil, Beeswax, Turmeric',
    specifications_json: JSON.stringify(['Category: Skin & Tissue Balms', 'Brand: Unani Botanics']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 1, is_new_arrival: 1, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'best-6',
    title: 'Immunity Booster Herbal Drink',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Herbal Elixirs',
    brand: 'Karar Matab Classical',
    sku: 'KM-BEST-006',
    barcode: '896400101006',
    product_type: 'physical',
    price: 1199,
    original_price: 1500,
    stock: 42,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/best_6.png',
    gallery_json: JSON.stringify(['/assets/extracted/best_6.png', '/assets/extracted/super_1.png', '/assets/extracted/buyagain_2.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Daily antioxidant herbal concentrate formulated to fortify seasonal immunity and vitality.',
    short_description: 'Antioxidant Unani concentrate for daily vitality.',
    ingredients: 'Giloy, Amla, Tulsi, Ginger, Kashmiri Saffron',
    specifications_json: JSON.stringify(['Category: Herbal Elixirs', 'Brand: Karar Matab Classical']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 1, is_new_arrival: 0, is_trending: 1, is_special_offer: 1, is_flash_sale: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'super-1',
    title: 'Joshanda Herbal Syrup',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Syrups',
    brand: 'Karar Matab Classical',
    sku: 'KM-SUPER-001',
    barcode: '896400102001',
    product_type: 'physical',
    price: 749,
    original_price: 1499,
    stock: 22,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/super_1.png',
    gallery_json: JSON.stringify(['/assets/extracted/super_1.png', '/assets/extracted/best_1.png', '/assets/extracted/best_6.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Concentrated herbal elixir for seasonal immunity, respiratory relief, and throat comfort.',
    short_description: '50% OFF Seasonal Joshanda respiratory elixir.',
    ingredients: 'Unab, Sapistan, Gaozaban, Mulethi, Mint Extract',
    specifications_json: JSON.stringify(['Category: Syrups', 'Brand: Karar Matab Classical']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 0, is_new_arrival: 0, is_trending: 1, is_special_offer: 1, is_flash_sale: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'super-2',
    title: 'Pure Sidr & Herbal Majoon',
    subtitle: '',
    category: 'vitality',
    subcategory: 'Majoon & Honey',
    brand: 'Himalayan Jari Booti',
    sku: 'KM-SUPER-002',
    barcode: '896400102002',
    product_type: 'variable',
    price: 549,
    original_price: 1000,
    stock: 30,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/super_2.png',
    gallery_json: JSON.stringify(['/assets/extracted/super_2.png', '/assets/extracted/buyagain_2.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Raw forest honey infused with warming Unani botanicals for natural energy and gut balance.',
    short_description: 'Raw Sidr honey infused with ginger and kalonji.',
    ingredients: 'Pure Honey, Ginger Root, Cinnamon, Kalonji',
    specifications_json: JSON.stringify(['Category: Majoon & Honey', 'Brand: Himalayan Jari Booti']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 0, is_new_arrival: 1, is_trending: 1, is_special_offer: 1, is_flash_sale: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'super-3',
    title: 'Haldi & Saffron Balm Jar',
    subtitle: '',
    category: 'joint',
    subcategory: 'Pastes & Balms',
    brand: 'Himalayan Jari Booti',
    sku: 'KM-SUPER-003',
    barcode: '896400102003',
    product_type: 'physical',
    price: 1199,
    original_price: 1999,
    stock: 15,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/super_3.png',
    gallery_json: JSON.stringify(['/assets/extracted/super_3.png', '/assets/extracted/best_3.png']),
    video_url: '',
    cta_label: 'Buy Now',
    description: 'Golden turmeric and saffron-enriched herbal paste supporting joint mobility and recovery.',
    short_description: 'Turmeric curcumin & saffron joint recovery paste.',
    ingredients: 'Turmeric Curcumin, Kashmiri Saffron, Suranjan Shirin',
    specifications_json: JSON.stringify(['Category: Pastes & Balms', 'Brand: Himalayan Jari Booti']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 1, is_trending: 0, is_special_offer: 1, is_flash_sale: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'bundle-1',
    title: 'Immunity & Digestion Trio Pack',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Wellness Bundles',
    brand: 'Karar Matab Classical',
    sku: 'KM-BND-001',
    barcode: '896400103001',
    product_type: 'variable',
    price: 1999,
    original_price: 2800,
    stock: 18,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/bundle_1.png',
    gallery_json: JSON.stringify(['/assets/extracted/bundle_1.png', '/assets/extracted/bundle_2.png', '/assets/extracted/bundle_3.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Four-jar traditional Unani wellness bundle combining digestive majoon, herbal churan, and immunity tonic.',
    short_description: '4-jar Unani digestive & immunity combo pack.',
    ingredients: 'Amla, Haritaki, Behera, Black Seed, Wild Honey',
    specifications_json: JSON.stringify(['Category: Wellness Bundles', 'Brand: Karar Matab Classical']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 0, is_new_arrival: 0, is_trending: 0, is_special_offer: 1, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'bundle-2',
    title: 'Daily Vitality Herbal Combo',
    subtitle: '',
    category: 'vitality',
    subcategory: 'Wellness Bundles',
    brand: 'Tibb-e-Nabawi Reserve',
    sku: 'KM-BND-002',
    barcode: '896400103002',
    product_type: 'variable',
    price: 1999,
    original_price: 2750,
    stock: 22,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/bundle_2.png',
    gallery_json: JSON.stringify(['/assets/extracted/bundle_2.png', '/assets/extracted/bundle_1.png', '/assets/extracted/super_1.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Complete restorative blend crafted for daily energy, stamina, and seasonal resilience.',
    short_description: 'Comprehensive daily stamina & wellness combo.',
    ingredients: 'Ashwagandha, Safed Musli, Saffron, Raw Sidr Honey',
    specifications_json: JSON.stringify(['Category: Wellness Bundles', 'Brand: Tibb-e-Nabawi Reserve']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 0, is_new_arrival: 0, is_trending: 1, is_special_offer: 1, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'bundle-3',
    title: 'Family Care Herbal Set',
    subtitle: '',
    category: 'herbs',
    subcategory: 'Family Bundles',
    brand: 'Karar Matab Classical',
    sku: 'KM-BND-003',
    barcode: '896400103003',
    product_type: 'physical',
    price: 1999,
    original_price: 2650,
    stock: 14,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/bundle_3.png',
    gallery_json: JSON.stringify(['/assets/extracted/bundle_3.png', '/assets/extracted/bundle_1.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Essential household Unani remedies for throat comfort, digestion, and restorative rest.',
    short_description: 'Complete household Unani wellness pack.',
    ingredients: 'Mulethi, Banafsha, Ajwain, Cardamom, Pure Ghee',
    specifications_json: JSON.stringify(['Category: Family Bundles', 'Brand: Karar Matab Classical']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 0, is_trending: 0, is_special_offer: 1, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buy5-1',
    title: 'Majoon-e-Shabab Pack',
    subtitle: '',
    category: 'vitality',
    subcategory: 'Classical Majoon',
    brand: 'Tibb-e-Nabawi Reserve',
    sku: 'KM-B5-001',
    barcode: '896400104001',
    product_type: 'physical',
    price: 1000,
    original_price: 1250,
    stock: 25,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buy5_1.png',
    gallery_json: JSON.stringify(['/assets/extracted/buy5_1.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Classical Unani vitality preserve prepared in small batches.',
    short_description: 'Small-batch classical vitality preserve.',
    ingredients: 'Salep Orchid, Pistachio, Almond, Saffron',
    specifications_json: JSON.stringify(['Category: Classical Majoon']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 1, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buy5-2',
    title: 'Khamira Gaozaban',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Khamira Tonics',
    brand: 'Karar Matab Classical',
    sku: 'KM-B5-002',
    barcode: '896400104002',
    product_type: 'physical',
    price: 1000,
    original_price: 1200,
    stock: 31,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buy5_2.png',
    gallery_json: JSON.stringify(['/assets/extracted/buy5_2.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Traditional brain and heart tonic for calm focus and stamina.',
    short_description: 'Traditional focus & heart tonic.',
    ingredients: 'Gaozaban, Behman Surkh, Sandalwood, Silver Leaf',
    specifications_json: JSON.stringify(['Category: Khamira Tonics']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 0, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buy5-3',
    title: 'Jawarish Kamooni',
    subtitle: '',
    category: 'herbs',
    subcategory: 'Digestive Tonics',
    brand: 'Karar Matab Classical',
    sku: 'KM-B5-003',
    barcode: '896400104003',
    product_type: 'physical',
    price: 1000,
    original_price: 1200,
    stock: 27,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buy5_3.png',
    gallery_json: JSON.stringify(['/assets/extracted/buy5_3.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Time-tested Unani digestive support after heavy meals.',
    short_description: 'Digestive paste with cumin and ginger.',
    ingredients: 'Cumin, Black Pepper, Ginger, Borax',
    specifications_json: JSON.stringify(['Category: Digestive Tonics']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 0, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buy5-4',
    title: 'Halwa-e-Gheekwar',
    subtitle: '',
    category: 'joint',
    subcategory: 'Warming Tonics',
    brand: 'Himalayan Jari Booti',
    sku: 'KM-B5-004',
    barcode: '896400104004',
    product_type: 'physical',
    price: 1000,
    original_price: 1250,
    stock: 4,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buy5_4.png',
    gallery_json: JSON.stringify(['/assets/extracted/buy5_4.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Warming aloe-based joint and back comfort formulation.',
    short_description: 'Aloe vera warming winter joint tonic.',
    ingredients: 'Aloe Vera Pulp, Desi Ghee, Whole Wheat, Nutmeg',
    specifications_json: JSON.stringify(['Category: Warming Tonics']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 1, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buyagain-1',
    title: 'Aloe & Honey Elixir Duo',
    subtitle: '',
    category: 'oils',
    subcategory: 'Herbal Oils & Elixirs',
    brand: 'Unani Botanics',
    sku: 'KM-BA-001',
    barcode: '896400105001',
    product_type: 'physical',
    price: 1000,
    original_price: 1300,
    stock: 21,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buyagain_1.png',
    gallery_json: JSON.stringify(['/assets/extracted/buyagain_1.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Twin-bottle cold-pressed botanical and honey wellness refill.',
    short_description: 'Twin cold-pressed botanical elixir.',
    ingredients: 'Aloe Extract, Wildflower Honey, Fennel',
    specifications_json: JSON.stringify(['Category: Herbal Oils & Elixirs']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 1, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buyagain-2',
    title: 'Pure Sidr Honey Jar',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Raw Honey',
    brand: 'Himalayan Jari Booti',
    sku: 'KM-BA-002',
    barcode: '896400105002',
    product_type: 'physical',
    price: 1000,
    original_price: 1350,
    stock: 36,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buyagain_2.png',
    gallery_json: JSON.stringify(['/assets/extracted/buyagain_2.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Unfiltered raw Sidr honey harvested for daily immunity.',
    short_description: '100% raw unfiltered forest Sidr honey.',
    ingredients: '100% Pure Raw Sidr Honey',
    specifications_json: JSON.stringify(['Category: Raw Honey']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 1, is_bestseller: 0, is_new_arrival: 0, is_trending: 1, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buyagain-3',
    title: 'Digestive Churan Refill',
    subtitle: '',
    category: 'herbs',
    subcategory: 'Digestive Powders',
    brand: 'Karar Matab Classical',
    sku: 'KM-BA-003',
    barcode: '896400105003',
    product_type: 'physical',
    price: 1000,
    original_price: 1200,
    stock: 24,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buyagain_3.png',
    gallery_json: JSON.stringify(['/assets/extracted/buyagain_3.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Aromatic carminative spice blend for light, comfortable digestion.',
    short_description: 'Carminative spice blend for digestion.',
    ingredients: 'Black Salt, Mint, Anardana, Dry Ginger',
    specifications_json: JSON.stringify(['Category: Digestive Powders']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 0, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'buyagain-4',
    title: 'Herbal Detox Paste',
    subtitle: '',
    category: 'immunity',
    subcategory: 'Blood Purifiers',
    brand: 'Unani Botanics',
    sku: 'KM-BA-004',
    barcode: '896400105004',
    product_type: 'digital',
    price: 1000,
    original_price: 1250,
    stock: 19,
    low_stock_threshold: 8,
    rating: 0,
    reviews_count: 0,
    image: '/assets/extracted/buyagain_4.png',
    gallery_json: JSON.stringify(['/assets/extracted/buyagain_4.png']),
    video_url: '',
    cta_label: 'Add to Cart',
    description: 'Gentle blood-purifying Unani herbal paste with neem and chirayta (includes Mizaj Diet PDF Guide).',
    short_description: 'Blood-purifying herbal paste + wellness guide.',
    ingredients: 'Neem Leaf, Chirayta, Shahtra, Unab',
    specifications_json: JSON.stringify(['Category: Blood Purifiers']),
    sizes_json: JSON.stringify(['Regular Family Bundle', 'Large Value Bundle']),
    colors_json: JSON.stringify(['Natural Botanical', 'Classical Glass Jar']),
    related_ids_json: '[]',
    is_featured: 0, is_bestseller: 0, is_new_arrival: 1, is_trending: 0, is_special_offer: 0, is_flash_sale: 0,
    created_at: new Date().toISOString(),
  },
];

class UniversalDatabase {
  private state: DatabaseState;
  private autoIds = {
    users: 1,
    addresses: 1,
    orders: 1,
    reviews: 1,
    consultations: 1,
  };

  private videosFilePath = path.resolve(process.cwd(), 'data', 'videos.json');

  constructor() {
    this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    this.state.products = JSON.parse(JSON.stringify(SEED_PRODUCTS));
    this.recalculateAllProductRatings();
    this.loadVideosFromDisk();
  }

  private recalculateAllProductRatings() {
    for (const p of this.state.products) {
      const matched = this.state.reviews.filter((r) => r.product_id === p.id);
      p.reviews_count = matched.length;
      p.rating = matched.length
        ? Math.round((matched.reduce((s, r) => s + r.rating, 0) / matched.length) * 10) / 10
        : 0;
    }
  }

  private loadVideosFromDisk() {
    try {
      if (fs.existsSync(this.videosFilePath)) {
        const raw = fs.readFileSync(this.videosFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.state.videos = parsed;
        }
      }
    } catch {
      // Ignore read errors in read-only environments
    }
  }

  private saveVideosToDisk() {
    try {
      const dir = path.dirname(this.videosFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.videosFilePath, JSON.stringify(this.state.videos, null, 2), 'utf8');
    } catch {
      // Ignore write errors in read-only environments
    }
  }

  exec(sql: string) {
    // No-op for DDL/PRAGMA/Transactions in serverless
  }

  prepare(sql: string) {
    const trimmed = sql.trim();
    return {
      run: (...params: any[]) => this.executeRun(trimmed, params),
      get: (...params: any[]) => this.executeGet(trimmed, params),
      all: (...params: any[]) => this.executeAll(trimmed, params),
    };
  }

  private executeRun(sql: string, params: any[]): { lastInsertRowid: number; changes: number } {
    const lower = sql.toLowerCase();

    // SESSIONS
    if (lower.startsWith('insert into sessions')) {
      const [token, user_id, role, expires_at] = params;
      this.state.sessions.push({ token, user_id: Number(user_id), role: String(role), expires_at: Number(expires_at) });
      return { lastInsertRowid: 1, changes: 1 };
    }
    if (lower.startsWith('delete from sessions')) {
      const token = params[0];
      const len = this.state.sessions.length;
      this.state.sessions = this.state.sessions.filter((s) => s.token !== token);
      return { lastInsertRowid: 0, changes: len - this.state.sessions.length };
    }

    // USERS
    if (lower.startsWith('insert into users')) {
      const [name, email, phone, password_hash, role, created_at] = params;
      const id = this.autoIds.users++;
      this.state.users.push({
        id,
        name: String(name),
        email: String(email).toLowerCase(),
        phone: String(phone || ''),
        password_hash: String(password_hash),
        role: String(role || 'customer'),
        created_at: String(created_at || new Date().toISOString()),
      });
      return { lastInsertRowid: id, changes: 1 };
    }
    if (lower.includes('update users set password_hash = ?, role = \'admin\' where id = ?')) {
      const [hash, id] = params;
      const u = this.state.users.find((user) => user.id === Number(id));
      if (u) {
        u.password_hash = String(hash);
        u.role = 'admin';
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.includes('update users set reset_token_hash = ?, reset_expires_at = ? where email = ?')) {
      const [hash, exp, email] = params;
      const normalized = String(email).toLowerCase();
      const u = this.state.users.find((user) => user.email === normalized);
      if (u) {
        u.reset_token_hash = String(hash);
        u.reset_expires_at = Number(exp);
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.includes('update users set password_hash = ?, reset_token_hash = ?, reset_expires_at = 0 where email = ?')) {
      const [hash, clearToken, email] = params;
      const u = this.state.users.find((user) => user.email === String(email).toLowerCase());
      if (u) {
        u.password_hash = String(hash);
        u.reset_token_hash = String(clearToken || '');
        u.reset_expires_at = 0;
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.includes('update users set password_hash = ? where email = ?')) {
      const [hash, email] = params;
      const u = this.state.users.find((user) => user.email === String(email).toLowerCase());
      if (u) {
        u.password_hash = String(hash);
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }

    // ADMIN_CONFIG
    if (lower.includes('admin_config') && (lower.startsWith('insert or replace') || lower.startsWith('insert into'))) {
      const [email, hash, claimed_at] = params;
      this.state.admin_config = {
        id: 1,
        admin_email: String(email).toLowerCase(),
        passcode_hash: String(hash),
        claimed_at: String(claimed_at || new Date().toISOString()),
        reset_token_hash: '',
        reset_expires_at: 0,
      };
      return { lastInsertRowid: 1, changes: 1 };
    }
    if (lower.includes('update admin_config set reset_token_hash = ?, reset_expires_at = ?')) {
      const [hash, exp] = params;
      this.state.admin_config.reset_token_hash = String(hash);
      this.state.admin_config.reset_expires_at = Number(exp);
      return { lastInsertRowid: 0, changes: 1 };
    }
    if (lower.includes('update admin_config set passcode_hash = ?, reset_token_hash = "", reset_expires_at = 0')) {
      const [hash] = params;
      this.state.admin_config.passcode_hash = String(hash);
      this.state.admin_config.reset_token_hash = '';
      this.state.admin_config.reset_expires_at = 0;
      return { lastInsertRowid: 0, changes: 1 };
    }

    // REVIEWS
    if (lower.startsWith('insert into reviews')) {
      const hasVerifiedParam = params.length >= 6;
      const product_id = params[0];
      const user_name = params[1];
      const rating = params[2];
      const comment = params[3];
      const verified = hasVerifiedParam ? params[4] : 0;
      const created_at = hasVerifiedParam ? params[5] : params[4];
      const id = this.autoIds.reviews++;
      this.state.reviews.unshift({
        id,
        product_id: String(product_id),
        user_name: String(user_name),
        rating: Number(rating),
        comment: String(comment),
        verified: Number(verified) ? 1 : 0,
        is_hidden: 0,
        created_at: String(created_at || ''),
      });
      return { lastInsertRowid: id, changes: 1 };
    }
    if (lower.startsWith('update reviews set is_hidden = ? where id = ?')) {
      const [isHidden, id] = params;
      const rev = this.state.reviews.find((r) => r.id === Number(id));
      if (rev) {
        rev.is_hidden = Number(isHidden) ? 1 : 0;
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.startsWith('update reviews set verified = ? where id = ?')) {
      const [verified, id] = params;
      const rev = this.state.reviews.find((r) => r.id === Number(id));
      if (rev) {
        rev.verified = Number(verified) ? 1 : 0;
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.startsWith('delete from reviews where id = ?')) {
      const id = Number(params[0]);
      const len = this.state.reviews.length;
      this.state.reviews = this.state.reviews.filter((r) => r.id !== id);
      return { lastInsertRowid: 0, changes: len - this.state.reviews.length };
    }

    // STORE_SETTINGS
    if (lower.startsWith('update store_settings')) {
      const [store_name, currency, tax_rate, free_shipping_threshold, standard_shipping_fee, express_shipping_fee, announcement_text, flash_sale_ends_at] = params;
      this.state.store_settings = {
        id: 1,
        store_name: String(store_name),
        currency: String(currency),
        tax_rate: Number(tax_rate),
        free_shipping_threshold: Number(free_shipping_threshold),
        standard_shipping_fee: Number(standard_shipping_fee),
        express_shipping_fee: Number(express_shipping_fee),
        announcement_text: String(announcement_text),
        flash_sale_ends_at: String(flash_sale_ends_at),
      };
      return { lastInsertRowid: 0, changes: 1 };
    }

    // CARTS
    if (lower.includes('into carts')) {
      const [session_key, items_json, updated_at] = params;
      const existing = this.state.carts.find((c) => c.session_key === session_key);
      if (existing) {
        existing.items_json = String(items_json);
        existing.updated_at = String(updated_at);
      } else {
        this.state.carts.push({ session_key: String(session_key), items_json: String(items_json), updated_at: String(updated_at) });
      }
      return { lastInsertRowid: 1, changes: 1 };
    }

    // ORDERS
    if (lower.startsWith('insert into orders')) {
      const [
        tracking_id, user_id, customer_name, email, phone, shipping_address, billing_address,
        shipping_method, payment_method, subtotal, shipping_fee, tax_amount, discount_amount,
        coupon_code, total, items_json, status_step, created_at,
      ] = params;
      const id = this.autoIds.orders++;
      this.state.orders.unshift({
        id,
        tracking_id: String(tracking_id),
        user_id: user_id ? Number(user_id) : null,
        customer_name: String(customer_name),
        email: String(email || ''),
        phone: String(phone),
        shipping_address: String(shipping_address),
        billing_address: String(billing_address || shipping_address),
        shipping_method: String(shipping_method || 'standard'),
        payment_method: String(payment_method || 'cod'),
        subtotal: Number(subtotal),
        shipping_fee: Number(shipping_fee),
        tax_amount: Number(tax_amount),
        discount_amount: Number(discount_amount),
        coupon_code: String(coupon_code || ''),
        total: Number(total),
        items_json: String(items_json),
        status_step: Number(status_step || 1),
        created_at: String(created_at),
      });
      return { lastInsertRowid: id, changes: 1 };
    }
    if (
      lower.startsWith('update orders set status_step = ? where tracking_id = ?') ||
      lower.startsWith('update orders set status_step = ? where upper(tracking_id) = ?')
    ) {
      const [step, tracking_id] = params;
      const ord = this.state.orders.find((o) => o.tracking_id.toUpperCase() === String(tracking_id).toUpperCase());
      if (ord) {
        ord.status_step = Number(step);
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }

    // PRODUCTS
    if (lower.includes('update products set stock = max(0, stock - ?) where id = ?')) {
      const [qty, id] = params;
      const p = this.state.products.find((prod) => prod.id === id);
      if (p) {
        p.stock = Math.max(0, p.stock - Number(qty));
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.includes('update products set rating = ?, reviews_count = reviews_count + 1 where id = ?')) {
      const [rating, id] = params;
      const p = this.state.products.find((prod) => prod.id === id);
      if (p) {
        p.rating = Number(rating);
        p.reviews_count += 1;
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.startsWith('insert into products') || lower.startsWith('insert or replace into products')) {
      const p: ProductRow = {
        id: String(params[0]),
        title: String(params[1]),
        subtitle: String(params[2] || ''),
        category: String(params[3]),
        subcategory: String(params[4] || ''),
        brand: String(params[5] || 'Karar Matab Classical'),
        sku: String(params[6] || ''),
        barcode: String(params[7] || ''),
        product_type: String(params[8] || 'physical'),
        price: Number(params[9]),
        original_price: params[10] ? Number(params[10]) : null,
        stock: Number(params[11] ?? 20),
        low_stock_threshold: Number(params[12] ?? 8),
        rating: Number(params[13] ?? 0),
        reviews_count: Number(params[14] ?? 0),
        image: String(params[15]),
        gallery_json: String(params[16]),
        video_url: String(params[17] || ''),
        cta_label: String(params[18] || 'Add to Cart'),
        description: String(params[19] || ''),
        short_description: String(params[20] || ''),
        ingredients: String(params[21] || ''),
        specifications_json: String(params[22] || '[]'),
        sizes_json: String(params[23] || '[]'),
        colors_json: String(params[24] || '[]'),
        related_ids_json: String(params[25] || '[]'),
        is_featured: Number(params[26] || 0),
        is_bestseller: Number(params[27] || 0),
        is_new_arrival: Number(params[28] || 0),
        is_trending: Number(params[29] || 0),
        is_special_offer: Number(params[30] || 0),
        is_flash_sale: Number(params[31] || 0),
        created_at: String(params[32] || new Date().toISOString()),
      };
      const existingIdx = this.state.products.findIndex((prod) => prod.id === p.id);
      if (existingIdx >= 0) {
        this.state.products[existingIdx] = p;
      } else {
        this.state.products.push(p);
      }
      return { lastInsertRowid: 1, changes: 1 };
    }
    if (lower.startsWith('update products set')) {
      const id = params[params.length - 1];
      const p = this.state.products.find((prod) => prod.id === id);
      if (p) {
        p.title = String(params[0]);
        p.category = String(params[1]);
        p.subcategory = String(params[2]);
        p.brand = String(params[3]);
        p.sku = String(params[4]);
        p.barcode = String(params[5]);
        p.product_type = String(params[6]);
        p.price = Number(params[7]);
        p.original_price = params[8] ? Number(params[8]) : null;
        p.stock = Number(params[9]);
        p.low_stock_threshold = Number(params[10]);
        p.image = String(params[11]);
        p.gallery_json = String(params[12]);
        p.video_url = String(params[13] || '');
        p.description = String(params[14]);
        p.short_description = String(params[15]);
        p.ingredients = String(params[16]);
        p.sizes_json = String(params[17]);
        p.colors_json = String(params[18]);
        p.is_featured = Number(params[19]);
        p.is_bestseller = Number(params[20]);
        p.is_new_arrival = Number(params[21]);
        p.is_trending = Number(params[22]);
        p.is_special_offer = Number(params[23]);
        p.is_flash_sale = Number(params[24]);
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }
    if (lower.startsWith('delete from products where id = ?')) {
      const id = params[0];
      const len = this.state.products.length;
      this.state.products = this.state.products.filter((p) => p.id !== id);
      return { lastInsertRowid: 0, changes: len - this.state.products.length };
    }

    // SECTIONS
    if (lower.startsWith('update homepage_sections set title = ?, enabled = ?, sort_order = ? where id = ?')) {
      const [title, enabled, sort_order, id] = params;
      const s = this.state.homepage_sections.find((sec) => sec.id === id);
      if (s) {
        s.title = String(title);
        s.enabled = Number(enabled);
        s.sort_order = Number(sort_order);
        return { lastInsertRowid: 0, changes: 1 };
      }
      return { lastInsertRowid: 0, changes: 0 };
    }

    // COUPONS
    if (lower.includes('into coupons')) {
      const [code, type, value] = params;
      const upperCode = String(code).toUpperCase();
      const existing = this.state.coupons.find((c) => c.code === upperCode);
      if (existing) {
        existing.type = String(type);
        existing.value = Number(value);
        existing.active = 1;
      } else {
        this.state.coupons.push({ code: upperCode, type: String(type), value: Number(value), active: 1 });
      }
      return { lastInsertRowid: 1, changes: 1 };
    }
    if (lower.startsWith('delete from coupons where code = ?')) {
      const code = String(params[0]).toUpperCase();
      const len = this.state.coupons.length;
      this.state.coupons = this.state.coupons.filter((c) => c.code !== code);
      return { lastInsertRowid: 0, changes: len - this.state.coupons.length };
    }

    // ADDRESSES
    if (lower.startsWith('update addresses set is_default = 0 where user_id = ?')) {
      const userId = Number(params[0]);
      for (const a of this.state.addresses) {
        if (a.user_id === userId) a.is_default = 0;
      }
      return { lastInsertRowid: 0, changes: 1 };
    }
    if (lower.startsWith('insert into addresses')) {
      const [userId, label, fullName, phone, email, addr1, addr2, city, province, postalCode, country, isDefault] = params;
      const id = this.autoIds.addresses++;
      this.state.addresses.push({
        id,
        user_id: Number(userId),
        label: String(label || 'Home'),
        full_name: String(fullName),
        phone: String(phone),
        email: String(email || ''),
        address_line1: String(addr1),
        address_line2: String(addr2 || ''),
        city: String(city),
        province: String(province || 'Punjab'),
        postal_code: String(postalCode || ''),
        country: String(country || 'Pakistan'),
        is_default: Number(isDefault || 0),
      });
      return { lastInsertRowid: id, changes: 1 };
    }
    if (lower.startsWith('delete from addresses where id = ? and user_id = ?')) {
      const [id, userId] = params;
      const len = this.state.addresses.length;
      this.state.addresses = this.state.addresses.filter((a) => !(a.id === Number(id) && a.user_id === Number(userId)));
      return { lastInsertRowid: 0, changes: len - this.state.addresses.length };
    }

    // WISHLIST
    if (lower.startsWith('delete from wishlist where user_id = ? and product_id = ?')) {
      const [userId, productId] = params;
      const len = this.state.wishlist.length;
      this.state.wishlist = this.state.wishlist.filter((w) => !(w.user_id === Number(userId) && w.product_id === String(productId)));
      return { lastInsertRowid: 0, changes: len - this.state.wishlist.length };
    }
    if (lower.startsWith('insert into wishlist')) {
      const [userId, productId, createdAt] = params;
      this.state.wishlist.push({ user_id: Number(userId), product_id: String(productId), created_at: String(createdAt) });
      return { lastInsertRowid: 1, changes: 1 };
    }

    // NEWSLETTER
    if (lower.includes('newsletter')) {
      const [email, createdAt] = params;
      const em = String(email).toLowerCase();
      if (!this.state.newsletter.some((n) => n.email === em)) {
        this.state.newsletter.push({ email: em, created_at: String(createdAt) });
      }
      return { lastInsertRowid: 1, changes: 1 };
    }

    // VIDEOS
    if (lower.startsWith('insert into videos') || lower.startsWith('insert or replace into videos')) {
      const [id, title, caption, video_url, thumbnail_url, product_id, created_at] = params;
      const cleanId = String(id);
      this.state.videos = this.state.videos.filter((v) => v.id !== cleanId);
      this.state.videos.unshift({
        id: cleanId,
        title: String(title),
        caption: String(caption || ''),
        video_url: String(video_url),
        thumbnail_url: String(thumbnail_url || ''),
        product_id: String(product_id || ''),
        created_at: String(created_at || new Date().toISOString()),
      });
      this.saveVideosToDisk();
      return { lastInsertRowid: 1, changes: 1 };
    }
    if (lower.startsWith('delete from videos where id = ?')) {
      const id = String(params[0]);
      const len = this.state.videos.length;
      this.state.videos = this.state.videos.filter((v) => v.id !== id);
      if (this.state.videos.length !== len) {
        this.saveVideosToDisk();
      }
      return { lastInsertRowid: 0, changes: len - this.state.videos.length };
    }

    // CONSULTATIONS
    if (lower.startsWith('insert into consultations')) {
      const [user_id, patient_name, phone, email, age_city, concern, created_at] = params;
      const id = this.autoIds.consultations++;
      this.state.consultations.unshift({
        id,
        user_id: user_id ? Number(user_id) : null,
        patient_name: String(patient_name),
        phone: String(phone),
        email: String(email || ''),
        age_city: String(age_city || ''),
        concern: String(concern),
        status: 'pending',
        created_at: String(created_at || new Date().toISOString()),
      });
      return { lastInsertRowid: id, changes: 1 };
    }

    return { lastInsertRowid: 1, changes: 1 };
  }

  private executeGet(sql: string, params: any[]): any {
    const lower = sql.toLowerCase();

    // SESSIONS
    if (lower.includes('from sessions s') && lower.includes('join users u on u.id = s.user_id where s.token = ?')) {
      const token = params[0];
      const s = this.state.sessions.find((sess) => sess.token === token);
      if (!s) return undefined;
      const u = this.state.users.find((user) => user.id === s.user_id);
      if (!u) return undefined;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        expires_at: s.expires_at,
      };
    }

    // USERS
    if (lower.startsWith('select id from users where email = ?')) {
      const email = String(params[0]).toLowerCase();
      const u = this.state.users.find((user) => user.email === email);
      return u ? { id: u.id } : undefined;
    }
    if (lower.includes('from users where email = ?')) {
      const email = String(params[0]).toLowerCase();
      const u = this.state.users.find((user) => user.email === email);
      return u ? { ...u } : undefined;
    }

    // ADMIN_CONFIG
    if (lower.includes('admin_config where id = 1') || lower.includes('from admin_config')) {
      return { ...this.state.admin_config };
    }

    // STORE_SETTINGS
    if (lower.includes('from store_settings where id = 1') || lower.includes('from store_settings')) {
      return { ...this.state.store_settings };
    }

    // PRODUCTS
    if (lower.startsWith('select * from products where id = ?')) {
      const id = params[0];
      const p = this.state.products.find((prod) => prod.id === id);
      return p ? { ...p } : undefined;
    }

    // VIDEOS
    if (lower.startsWith('select * from videos where id = ?')) {
      const id = String(params[0]);
      const v = this.state.videos.find((vid) => vid.id === id);
      return v ? { ...v } : undefined;
    }

    // COUPONS
    if (lower.includes('from coupons where code = ? and active = 1')) {
      const code = String(params[0]).toUpperCase();
      const c = this.state.coupons.find((cp) => cp.code === code && cp.active === 1);
      return c ? { ...c } : undefined;
    }

    // CARTS
    if (lower.includes('from carts where session_key = ?')) {
      const key = params[0];
      const c = this.state.carts.find((cart) => cart.session_key === key);
      return c ? { items_json: c.items_json } : undefined;
    }

    // ORDERS
    if (lower.includes('from orders where upper(tracking_id) = ?') || lower.includes('from orders where tracking_id = ?')) {
      const tracking = String(params[0]).toUpperCase();
      const o = this.state.orders.find((ord) => ord.tracking_id.toUpperCase() === tracking);
      return o ? { ...o } : undefined;
    }

    // WISHLIST
    if (lower.includes('from wishlist where user_id = ? and product_id = ?')) {
      const [userId, productId] = params;
      const w = this.state.wishlist.find((item) => item.user_id === Number(userId) && item.product_id === String(productId));
      return w ? { product_id: w.product_id } : undefined;
    }

    // COUNTS
    if (lower.includes('select count(*) as c from users where role = \'customer\'')) {
      const count = this.state.users.filter((u) => u.role === 'customer').length;
      return { c: count };
    }
    if (lower.includes('select count(*) as c from newsletter')) {
      return { c: this.state.newsletter.length };
    }
    if (lower.includes('select count(*) as c from homepage_sections')) {
      return { c: this.state.homepage_sections.length };
    }
    if (lower.includes('select count(*) as c from coupons')) {
      return { c: this.state.coupons.length };
    }
    if (lower.includes('select count(*) as c from products')) {
      return { c: this.state.products.length };
    }
    if (lower.includes('select count(*) as c from reviews')) {
      return { c: this.state.reviews.length };
    }
    if (lower.includes('select count(*) as c from orders')) {
      return { c: this.state.orders.length };
    }

    // REVIEWS STATS
    if (lower.includes('select avg(rating) as avgr, count(*) as cnt from reviews where product_id = ?')) {
      const pid = params[0];
      const matched = this.state.reviews.filter((r) => r.product_id === pid);
      if (matched.length === 0) return { avgR: 0, cnt: 0 };
      const avg = matched.reduce((s, r) => s + r.rating, 0) / matched.length;
      return { avgR: avg, cnt: matched.length };
    }

    return undefined;
  }

  private executeAll(sql: string, params: any[]): any[] {
    const lower = sql.toLowerCase();

    // PRAGMA
    if (lower.includes('pragma table_info(admin_config)')) {
      return [
        { name: 'id' },
        { name: 'admin_email' },
        { name: 'passcode_hash' },
        { name: 'claimed_at' },
        { name: 'reset_token_hash' },
        { name: 'reset_expires_at' },
      ];
    }

    // PRODUCTS
    if (lower.includes('from products')) {
      if (lower.includes('order by stock asc')) {
        return [...this.state.products].sort((a, b) => a.stock - b.stock);
      }
      return [...this.state.products];
    }

    // SECTIONS
    if (lower.includes('from homepage_sections')) {
      return [...this.state.homepage_sections].sort((a, b) => a.sort_order - b.sort_order);
    }

    // COUPONS
    if (lower.includes('from coupons')) {
      if (lower.includes('active = 1')) {
        return this.state.coupons.filter((c) => c.active === 1);
      }
      return [...this.state.coupons].sort((a, b) => a.code.localeCompare(b.code));
    }

    // REVIEWS
    if (lower.includes('from reviews')) {
      return this.state.reviews.map((r) => {
        const p = this.state.products.find((prod) => prod.id === r.product_id);
        return {
          id: r.id,
          product_id: r.product_id,
          product_title: p ? p.title : null,
          user_name: r.user_name,
          rating: r.rating,
          comment: r.comment,
          verified: r.verified,
          is_hidden: r.is_hidden ? 1 : 0,
          created_at: r.created_at,
        };
      });
    }

    // ORDERS
    if (lower.includes('from orders')) {
      if (lower.includes('where user_id = ?')) {
        const userId = Number(params[0]);
        return this.state.orders.filter((o) => o.user_id === userId);
      }
      return [...this.state.orders];
    }

    // ADDRESSES
    if (lower.includes('from addresses where user_id = ?')) {
      const userId = Number(params[0]);
      return this.state.addresses
        .filter((a) => a.user_id === userId)
        .sort((a, b) => b.is_default - a.is_default || b.id - a.id);
    }

    // WISHLIST
    if (lower.includes('from wishlist where user_id = ?')) {
      const userId = Number(params[0]);
      return this.state.wishlist.filter((w) => w.user_id === userId);
    }

    // VIDEOS
    if (lower.includes('from videos')) {
      return [...this.state.videos];
    }

    // CONSULTATIONS
    if (lower.includes('from consultations')) {
      return [...this.state.consultations];
    }

    return [];
  }
}

export const db = new UniversalDatabase();

export function seedDatabaseIfEmpty() {
  // Database initializes with full seed catalog and settings automatically
}
