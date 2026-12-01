import { createClient } from '@supabase/supabase-js';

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
        role: email.trim().toLowerCase() === 'abdullahwev6@email.com' ? 'admin' : 'customer',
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

/**
 * Supabase Storefront Direct Read Helper
 */
export async function supabaseFetchStorefront() {
  try {
    const [productsRes, sectionsRes, settingsRes, couponsRes, reviewsRes] = await Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: true }),
      supabase.from('homepage_sections').select('*').order('sort_order', { ascending: true }),
      supabase.from('store_settings').select('*').eq('id', 1).single(),
      supabase.from('coupons').select('*').eq('active', true),
      supabase.from('reviews').select('*').order('id', { ascending: false }).limit(30),
    ]);

    if (productsRes.data && productsRes.data.length > 0) {
      return {
        products: productsRes.data,
        sections: sectionsRes.data || [],
        settings: settingsRes.data || null,
        coupons: couponsRes.data || [],
        reviews: reviewsRes.data || [],
      };
    }
    return null;
  } catch (err) {
    console.warn('[Supabase Storefront fallback to API]', err);
    return null;
  }
}
