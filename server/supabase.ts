import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function cleanEnv(val?: string): string {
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

export const supabaseUrl =
  cleanEnv(process.env.SUPABASE_URL) ||
  cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
  cleanEnv(process.env.VITE_SUPABASE_URL) ||
  'https://ybmatmeuphniqvaksemz.supabase.co';

export const supabaseAnonKey =
  cleanEnv(process.env.SUPABASE_ANON_KEY) ||
  cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  cleanEnv(process.env.VITE_SUPABASE_ANON_KEY) ||
  'sb_publishable_GNYdNZLUgEPaO5YLaRcggA_7bSjhoSe';

const supabaseServiceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);

export const supabaseServer: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const supabaseAdmin: SupabaseClient | null = supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

let cachedAdminCheck: { checkedAt: number; ok: boolean; error?: string } | null = null;

export async function checkSupabaseAdminHealth(): Promise<{ ok: boolean; error?: string }> {
  if (!supabaseAdmin) return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY not configured' };
  if (cachedAdminCheck && Date.now() - cachedAdminCheck.checkedAt < 60_000) {
    return { ok: cachedAdminCheck.ok, error: cachedAdminCheck.error };
  }
  try {
    const { error } = await supabaseAdmin.from('products').select('id').limit(1);
    const ok = !error;
    cachedAdminCheck = { checkedAt: Date.now(), ok, error: error?.message };
    return { ok, error: error?.message };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Service key check failed';
    cachedAdminCheck = { checkedAt: Date.now(), ok: false, error: msg };
    return { ok: false, error: msg };
  }
}

export async function getValidSupabaseAdmin(): Promise<SupabaseClient | null> {
  if (!supabaseAdmin) return null;
  const status = await checkSupabaseAdminHealth();
  return status.ok ? supabaseAdmin : null;
}

export function getSupabaseForRequest(accessToken?: string | null, cartSessionKey?: string): SupabaseClient {
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (cartSessionKey) {
    headers['x-cart-session'] = cartSessionKey;
  }
  if (Object.keys(headers).length === 0) {
    return supabaseServer;
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers },
  });
}
