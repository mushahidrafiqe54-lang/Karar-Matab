import { createClient } from '@supabase/supabase-js';
import type {
  StoreProduct,
  HomepageSectionConfig,
  StoreSettings,
  CouponRecord,
  CustomerReview,
  StoreVideo,
} from '../types/store';

const supabaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  'https://ybmatmeuphniqvaksemz.supabase.co';

const supabaseAnonKey =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  'sb_publishable_GNYdNZLUgEPaO5YLaRcggA_7bSjhoSe';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Supabase Customer Authentication Helpers
 */
export async function supabaseSignUp(name: string, email: string, password: string, phone = '') {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password: password.trim(),
    options: {
      data: {
        name: name.trim(),
        phone: phone.trim(),
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function supabaseSignIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password: password.trim(),
  });
  if (error) throw error;
  return data;
}

export async function supabaseSignOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function supabaseGetSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

export async function supabaseGetGoogleOAuthUrl(redirectTo: string): Promise<string> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw error;
  if (!data?.url) {
    throw new Error('Could not generate Google sign-in URL.');
  }
  return data.url;
}

export async function supabaseResetPassword(email: string) {
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });
  if (error) throw error;
}

export async function supabaseUpdatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({
    password: newPassword.trim(),
  });
  if (error) throw error;
}

function mapSupabaseProduct(row: Record<string, any>): StoreProduct {
  const parseArr = (val: unknown, fallback: string[]): string[] => {
    if (Array.isArray(val)) return val.map(String);
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed.map(String) : fallback;
      } catch {
        return fallback;
      }
    }
    return fallback;
  };
  const image = String(row.image || '/assets/extracted/best_1.png');
  const gallery = parseArr(row.gallery_json, []);

  return {
    id: String(row.id),
    title: String(row.title || ''),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    category: String(row.category || 'herbs'),
    subcategory: String(row.subcategory || 'Unani Remedies'),
    brand: String(row.brand || 'Karar Matab Classical'),
    sku: String(row.sku || ''),
    barcode: String(row.barcode || ''),
    productType: (row.product_type || 'physical') as StoreProduct['productType'],
    price: Number(row.price ?? 0),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    stock: Number(row.stock ?? 0),
    lowStockThreshold: Number(row.low_stock_threshold ?? 8),
    rating: Number(row.rating ?? 0),
    reviews: Number(row.reviews_count ?? 0),
    image,
    gallery: gallery.length > 0 ? gallery : [image],
    videoUrl: row.video_url ? String(row.video_url) : undefined,
    ctaLabel: row.cta_label === 'Buy Now' ? 'Buy Now' : 'Add to Cart',
    description: String(row.description || ''),
    shortDescription: String(row.short_description || ''),
    ingredients: String(row.ingredients || ''),
    specifications: parseArr(row.specifications_json, []),
    sizes: parseArr(row.sizes_json, ['Regular Family Bundle', 'Large Value Bundle']),
    colors: parseArr(row.colors_json, ['Natural Botanical', 'Classical Glass Jar']),
    relatedIds: parseArr(row.related_ids_json, []),
    isFeatured: Boolean(row.is_featured),
    isBestseller: Boolean(row.is_bestseller),
    isNewArrival: Boolean(row.is_new_arrival),
    isTrending: Boolean(row.is_trending),
    isSpecialOffer: Boolean(row.is_special_offer),
    isFlashSale: Boolean(row.is_flash_sale),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

/**
 * Supabase Storefront Direct Read Helper (CamelCase Storefront Payload)
 */
export async function supabaseFetchStorefront(): Promise<{
  products: StoreProduct[];
  sections: HomepageSectionConfig[];
  settings: StoreSettings | null;
  coupons: CouponRecord[];
  reviews: CustomerReview[];
  videos: StoreVideo[];
} | null> {
  try {
    const [productsRes, sectionsRes, settingsRes, couponsRes, reviewsRes, videosRes] = await Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: true }),
      supabase.from('homepage_sections').select('*').order('sort_order', { ascending: true }),
      supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('coupons').select('*').eq('active', true),
      supabase.from('reviews').select('*').order('id', { ascending: false }).limit(30),
      supabase
        .from('store_videos')
        .select('id, title, caption, video_url, thumbnail_url, product_id, created_at')
        .order('created_at', { ascending: false }),
    ]);

    if (productsRes.data && productsRes.data.length > 0) {
      const products = productsRes.data.map(mapSupabaseProduct);
      const titleMap = new Map(products.map((p) => [p.id, p.title]));

      const sections: HomepageSectionConfig[] = (sectionsRes.data || []).map((s: any) => ({
        id: String(s.id),
        label: String(s.label),
        title: String(s.title),
        enabled: Boolean(s.enabled),
        sortOrder: Number(s.sort_order ?? 0),
      }));

      const sRow = settingsRes.data;
      const settings: StoreSettings | null = sRow
        ? {
            storeName: String(sRow.store_name || 'Karar Matab'),
            currency: (sRow.currency || 'PKR') as StoreSettings['currency'],
            taxRate: Number(sRow.tax_rate ?? 0),
            freeShippingThreshold: Number(sRow.free_shipping_threshold ?? 2000),
            standardShippingFee: Number(sRow.standard_shipping_fee ?? 200),
            expressShippingFee: Number(sRow.express_shipping_fee ?? 350),
            announcementText: String(sRow.announcement_text || ''),
            flashSaleEndsAt: String(sRow.flash_sale_ends_at || ''),
          }
        : null;

      const coupons: CouponRecord[] = (couponsRes.data || []).map((c: any) => ({
        code: String(c.code),
        type: (c.type || 'percent') as CouponRecord['type'],
        value: Number(c.value ?? 0),
        active: Boolean(c.active),
      }));

      const reviews: CustomerReview[] = (reviewsRes.data || [])
        .filter((r: any) => !Boolean(r.is_hidden))
        .map((r: any) => ({
          id: Number(r.id),
          productId: String(r.product_id),
          productTitle: titleMap.get(String(r.product_id)),
          userName: String(r.user_name),
          rating: Number(r.rating),
          comment: String(r.comment),
          verified: Boolean(r.verified),
          createdAt: String(r.created_at),
        }));

      const videos: StoreVideo[] =
        !videosRes.error && Array.isArray(videosRes.data)
          ? videosRes.data.map((v: any) => ({
              id: String(v.id),
              title: String(v.title),
              caption: v.caption ? String(v.caption) : undefined,
              videoUrl: String(v.video_url),
              thumbnailUrl: v.thumbnail_url ? String(v.thumbnail_url) : undefined,
              productId: v.product_id ? String(v.product_id) : undefined,
              productTitle: v.product_id ? titleMap.get(String(v.product_id)) : undefined,
              createdAt: String(v.created_at || ''),
            }))
          : [];

      return { products, sections, settings, coupons, reviews, videos };
    }
    return null;
  } catch (err) {
    console.warn('[Supabase Storefront fallback]', err);
    return null;
  }
}
