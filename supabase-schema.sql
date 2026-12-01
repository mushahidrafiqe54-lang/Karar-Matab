-- ==============================================================================
-- KARAR MATAB UNANI HERBAL CARE — SUPABASE ENTERPRISE PRODUCTION SQL SCHEMA
-- Version: 3.1 (Audited, Hardened Security, Zero Privilege Escalation, Strict RLS)
-- Run this complete script in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. ALL 13 CORE TABLES
-- ==============================================================================

-- Table 1: USERS (Synced exclusively with Supabase auth.users — zero password_hash column)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 2: SESSIONS (Strictly locked to owner/admin; Supabase Auth handles active JWTs)
CREATE TABLE IF NOT EXISTS public.sessions (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 3: ADMIN CONFIG (Protected single-row store admin metadata)
CREATE TABLE IF NOT EXISTS public.admin_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  admin_email TEXT NOT NULL DEFAULT 'abdullahwev6@email.com',
  passcode_hash TEXT NOT NULL DEFAULT '',
  claimed_at TEXT NOT NULL DEFAULT '',
  reset_token_hash TEXT NOT NULL DEFAULT '',
  reset_expires_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 4: PRODUCTS
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  subcategory TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT 'Karar Matab Classical',
  sku TEXT NOT NULL DEFAULT '',
  barcode TEXT NOT NULL DEFAULT '',
  product_type TEXT NOT NULL DEFAULT 'physical',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  original_price NUMERIC(10, 2),
  stock INTEGER NOT NULL DEFAULT 25 CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 8 CHECK (low_stock_threshold >= 0),
  rating NUMERIC(3, 1) NOT NULL DEFAULT 4.8 CHECK (rating >= 0 AND rating <= 5),
  reviews_count INTEGER NOT NULL DEFAULT 0 CHECK (reviews_count >= 0),
  image TEXT NOT NULL,
  gallery_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT 'Add to Cart',
  description TEXT NOT NULL DEFAULT '',
  short_description TEXT NOT NULL DEFAULT '',
  ingredients TEXT NOT NULL DEFAULT '',
  specifications_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sizes_json JSONB NOT NULL DEFAULT '["Regular Family Bundle", "Large Value Bundle"]'::jsonb,
  colors_json JSONB NOT NULL DEFAULT '["Natural Botanical", "Classical Glass Jar"]'::jsonb,
  related_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  is_special_offer BOOLEAN NOT NULL DEFAULT FALSE,
  is_flash_sale BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 5: HOMEPAGE SECTIONS
CREATE TABLE IF NOT EXISTS public.homepage_sections (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  title TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 6: STORE SETTINGS
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'Karar Matab',
  currency TEXT NOT NULL DEFAULT 'PKR',
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  free_shipping_threshold NUMERIC(10, 2) NOT NULL DEFAULT 2000 CHECK (free_shipping_threshold >= 0),
  standard_shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 200 CHECK (standard_shipping_fee >= 0),
  express_shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 350 CHECK (express_shipping_fee >= 0),
  announcement_text TEXT NOT NULL DEFAULT 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
  flash_sale_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '36 hours'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 7: COUPONS
CREATE TABLE IF NOT EXISTS public.coupons (
  code TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'percent' CHECK (type IN ('percent', 'flat', 'freeship')),
  value NUMERIC(10, 2) NOT NULL DEFAULT 10 CHECK (value >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 8: ADDRESSES
CREATE TABLE IF NOT EXISTS public.addresses (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 9: ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGSERIAL PRIMARY KEY,
  tracking_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  billing_address TEXT NOT NULL,
  shipping_method TEXT NOT NULL DEFAULT 'standard',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  coupon_code TEXT NOT NULL DEFAULT '',
  total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status_step INTEGER NOT NULL DEFAULT 1 CHECK (status_step >= 0 AND status_step <= 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 10: REVIEWS
CREATE TABLE IF NOT EXISTS public.reviews (
  id BIGSERIAL PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TEXT NOT NULL DEFAULT TO_CHAR(NOW(), 'Mon DD, YYYY')
);

-- Table 11: WISHLIST
CREATE TABLE IF NOT EXISTS public.wishlist (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

-- Table 12: CARTS
CREATE TABLE IF NOT EXISTS public.carts (
  session_key TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 13: NEWSLETTER
CREATE TABLE IF NOT EXISTS public.newsletter (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 3. BACKWARD-COMPATIBLE MIGRATION SAFETY (Updates pre-existing tables safely)
-- ==============================================================================
DO $$
BEGIN
  -- Remove deprecated custom password_hash column if migrating from older schema
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash') THEN
    ALTER TABLE public.users DROP COLUMN password_hash;
  END IF;

  -- users: ensure required columns exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role') THEN
    ALTER TABLE public.users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'phone') THEN
    ALTER TABLE public.users ADD COLUMN phone TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'updated_at') THEN
    ALTER TABLE public.users ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- orders: ensure user_id & financial columns exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id') THEN
    ALTER TABLE public.orders ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'email') THEN
    ALTER TABLE public.orders ADD COLUMN email TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'billing_address') THEN
    ALTER TABLE public.orders ADD COLUMN billing_address TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'coupon_code') THEN
    ALTER TABLE public.orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'updated_at') THEN
    ALTER TABLE public.orders ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- reviews: ensure user_id & verified exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'user_id') THEN
    ALTER TABLE public.reviews ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'verified') THEN
    ALTER TABLE public.reviews ADD COLUMN verified BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;

  -- carts: ensure user_id & updated_at exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'user_id') THEN
    ALTER TABLE public.carts ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'updated_at') THEN
    ALTER TABLE public.carts ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- products: ensure extended columns exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'updated_at') THEN
    ALTER TABLE public.products ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'low_stock_threshold') THEN
    ALTER TABLE public.products ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 8;
  END IF;
END $$;

-- ==============================================================================
-- 4. PERFORMANCE INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_is_featured ON public.products(is_featured);
CREATE INDEX IF NOT EXISTS idx_products_is_bestseller ON public.products(is_bestseller);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_id ON public.orders(tracking_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON public.reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON public.addresses(user_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_user_id ON public.wishlist(user_id);
CREATE INDEX IF NOT EXISTS idx_carts_user_id ON public.carts(user_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);

-- ==============================================================================
-- 5. HARDENED SECURITY FUNCTIONS & TRIGGERS (Fixed search_path = public, pg_temp)
-- ==============================================================================

-- A. Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_addresses_updated_at ON public.addresses;
CREATE TRIGGER trg_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_carts_updated_at ON public.carts;
CREATE TRIGGER trg_carts_updated_at BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

-- B. Strict Admin Verification (Zero SQL injection, no client header/JWT metadata spoofing)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- C. Prevent Customer Privilege Escalation on Profile Updates
CREATE OR REPLACE FUNCTION public.prevent_user_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF (OLD.role IS DISTINCT FROM NEW.role) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: You cannot elevate your own permissions.';
  END IF;
  IF (OLD.id IS DISTINCT FROM NEW.id) THEN
    RAISE EXCEPTION 'Access Denied: User identifier cannot be altered.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.users;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE PROCEDURE public.prevent_user_role_escalation();

-- D. Auto-sync auth.users -> public.users (Strictly ignores client-supplied role metadata)
CREATE OR REPLACE FUNCTION public.sync_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, phone, role)
  VALUES (
    NEW.id,
    LOWER(TRIM(NEW.email)),
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    CASE
      WHEN LOWER(TRIM(NEW.email)) IN ('abdullahwev6@email.com', 'abdullahwev6@gmail.com') THEN 'admin'
      ELSE 'customer'
    END
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = COALESCE(NULLIF(EXCLUDED.name, ''), public.users.name),
    phone = COALESCE(NULLIF(EXCLUDED.phone, ''), public.users.phone),
    role = CASE
      WHEN LOWER(TRIM(EXCLUDED.email)) IN ('abdullahwev6@email.com', 'abdullahwev6@gmail.com') THEN 'admin'
      ELSE public.users.role
    END;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'auth' AND tablename = 'users') THEN
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE PROCEDURE public.sync_auth_user();
  END IF;
END $$;

-- E. Sanitize Checkout Order Inserts (Prevents spoofing user_id or status_step)
CREATE OR REPLACE FUNCTION public.sanitize_order_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  NEW.user_id := auth.uid();
  NEW.status_step := 1;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sanitize_order_insert ON public.orders;
CREATE TRIGGER trg_sanitize_order_insert
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_order_insert();

-- F. Secure Review Submission Trigger (Prevents users falsely marking reviews as verified)
CREATE OR REPLACE FUNCTION public.sanitize_review_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Preserve verified status for trusted SQL seed / service_role / verified admin actions
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  NEW.user_id := auth.uid();

  IF auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.user_id = auth.uid()
      AND o.items_json::text LIKE ('%' || NEW.product_id || '%')
  ) THEN
    NEW.verified := true;
  ELSE
    NEW.verified := false;
  END IF;

  NEW.created_at := TO_CHAR(NOW(), 'Mon DD, YYYY');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sanitize_review ON public.reviews;
CREATE TRIGGER trg_sanitize_review
  BEFORE INSERT ON public.reviews
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_review_submission();

-- G. Auto-recalculate Product Average Rating & Review Count
CREATE OR REPLACE FUNCTION public.recalculate_product_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  target_id TEXT;
BEGIN
  target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.product_id ELSE NEW.product_id END;
  UPDATE public.products
  SET
    rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM public.reviews WHERE product_id = target_id), 4.8),
    reviews_count = (SELECT COUNT(*)::integer FROM public.reviews WHERE product_id = target_id)
  WHERE id = target_id;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recalculate_rating ON public.reviews;
CREATE TRIGGER trg_recalculate_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE PROCEDURE public.recalculate_product_rating();

-- H. Dedicated Server-Side Secure Order Tracking Function (No direct table SELECT for guests)
CREATE OR REPLACE FUNCTION public.track_order(p_tracking_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order RECORD;
  v_clean_id TEXT;
BEGIN
  v_clean_id := UPPER(TRIM(COALESCE(p_tracking_id, '')));
  IF v_clean_id = '' THEN
    RETURN NULL;
  END IF;

  SELECT
    tracking_id,
    customer_name,
    shipping_address,
    total,
    items_json,
    status_step,
    created_at
  INTO v_order
  FROM public.orders
  WHERE UPPER(TRIM(tracking_id)) = v_clean_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Returns sanitized tracking progress only (omits phone, email, user_id, and payment details)
  RETURN jsonb_build_object(
    'trackingId', v_order.tracking_id,
    'customerName', v_order.customer_name,
    'address', v_order.shipping_address,
    'total', v_order.total,
    'items', v_order.items_json,
    'statusStep', v_order.status_step,
    'createdAt', TO_CHAR(v_order.created_at, 'Mon DD, YYYY')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.track_order(TEXT) TO anon, authenticated;

-- I. Helper to read/sync guest or authenticated cart securely by session key
CREATE OR REPLACE FUNCTION public.get_cart_session_header()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    NULLIF(TRIM((NULLIF(current_setting('request.headers', true), '')::jsonb)->>'x-cart-session'), ''),
    '__unmatched_cart_session__'
  );
$$;

-- J. Public-safe check if an Admin account has already been configured (returns boolean only)
CREATE OR REPLACE FUNCTION public.get_admin_status()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    EXISTS (SELECT 1 FROM public.users WHERE role = 'admin')
    OR EXISTS (SELECT 1 FROM public.admin_config WHERE id = 1 AND COALESCE(passcode_hash, '') <> '')
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_status() TO anon, authenticated;

-- K. Automatically decrement product stock in Supabase whenever an order is placed
CREATE OR REPLACE FUNCTION public.decrement_stock_on_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item JSONB;
  v_id TEXT;
  v_qty INTEGER;
BEGIN
  IF NEW.items_json IS NULL OR jsonb_typeof(NEW.items_json) <> 'array' THEN
    RETURN NEW;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.items_json)
  LOOP
    v_id := COALESCE(v_item->>'id', '');
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INTEGER, 1));
    IF v_id <> '' THEN
      UPDATE public.products
      SET stock = GREATEST(0, stock - v_qty)
      WHERE id = v_id;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_decrement_stock ON public.orders;
CREATE TRIGGER trg_orders_decrement_stock
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE PROCEDURE public.decrement_stock_on_order();

-- ==============================================================================
-- 6. AUDITED ROW LEVEL SECURITY (RLS) POLICIES (Explicit anon & authenticated)
-- ==============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- 1. USERS: No anon access; No public INSERT; Users read/update own profile only; Admins read/manage all
  DROP POLICY IF EXISTS "Users view own profile" ON public.users;
  CREATE POLICY "Users view own profile" ON public.users
    FOR SELECT TO authenticated
    USING (auth.uid() = id OR public.is_admin());

  DROP POLICY IF EXISTS "Users update own profile" ON public.users;
  CREATE POLICY "Users update own profile" ON public.users
    FOR UPDATE TO authenticated
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

  -- 2. SESSIONS: Restricted strictly to authenticated owner or Admin (zero anon access)
  DROP POLICY IF EXISTS "Users manage own sessions" ON public.sessions;
  CREATE POLICY "Users manage own sessions" ON public.sessions
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  -- 3. ADMIN CONFIG: Strictly restricted to Admin
  DROP POLICY IF EXISTS "Admin manage admin_config" ON public.admin_config;
  CREATE POLICY "Admin manage admin_config" ON public.admin_config
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  -- 4. PRODUCTS: Public read; Only verified Admin writes
  DROP POLICY IF EXISTS "Public read products" ON public.products;
  CREATE POLICY "Public read products" ON public.products
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin insert products" ON public.products;
  CREATE POLICY "Admin insert products" ON public.products
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin update products" ON public.products;
  CREATE POLICY "Admin update products" ON public.products
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete products" ON public.products;
  CREATE POLICY "Admin delete products" ON public.products
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 5. HOMEPAGE SECTIONS: Public read; Admin write
  DROP POLICY IF EXISTS "Public read homepage_sections" ON public.homepage_sections;
  CREATE POLICY "Public read homepage_sections" ON public.homepage_sections
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin insert homepage_sections" ON public.homepage_sections;
  CREATE POLICY "Admin insert homepage_sections" ON public.homepage_sections
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin update homepage_sections" ON public.homepage_sections;
  CREATE POLICY "Admin update homepage_sections" ON public.homepage_sections
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete homepage_sections" ON public.homepage_sections;
  CREATE POLICY "Admin delete homepage_sections" ON public.homepage_sections
    FOR DELETE TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Admin manage homepage_sections" ON public.homepage_sections;

  -- 6. STORE SETTINGS: Public read; Admin write
  DROP POLICY IF EXISTS "Public read store_settings" ON public.store_settings;
  CREATE POLICY "Public read store_settings" ON public.store_settings
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin update store_settings" ON public.store_settings;
  CREATE POLICY "Admin update store_settings" ON public.store_settings
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin insert store_settings" ON public.store_settings;
  CREATE POLICY "Admin insert store_settings" ON public.store_settings
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin manage store_settings" ON public.store_settings;

  -- 7. COUPONS: Public reads active coupons only; Admin manages all
  DROP POLICY IF EXISTS "Public read active coupons" ON public.coupons;
  CREATE POLICY "Public read active coupons" ON public.coupons
    FOR SELECT TO anon, authenticated
    USING (active = true OR public.is_admin());

  DROP POLICY IF EXISTS "Admin insert coupons" ON public.coupons;
  CREATE POLICY "Admin insert coupons" ON public.coupons
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin update coupons" ON public.coupons;
  CREATE POLICY "Admin update coupons" ON public.coupons
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete coupons" ON public.coupons;
  CREATE POLICY "Admin delete coupons" ON public.coupons
    FOR DELETE TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Admin manage coupons" ON public.coupons;

  -- 8. ADDRESSES: Strictly scoped to authenticated owner or Admin
  DROP POLICY IF EXISTS "Users manage own addresses" ON public.addresses;
  CREATE POLICY "Users manage own addresses" ON public.addresses
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  -- 9. ORDERS: Guest/Auth checkout allowed; Zero anon SELECT; Authenticated reads own only; Admin reads/updates all
  DROP POLICY IF EXISTS "Public checkout insert orders" ON public.orders;
  CREATE POLICY "Public checkout insert orders" ON public.orders
    FOR INSERT TO anon, authenticated
    WITH CHECK (
      (auth.uid() IS NULL AND user_id IS NULL)
      OR (auth.uid() IS NOT NULL AND (user_id IS NULL OR user_id = auth.uid()))
    );

  DROP POLICY IF EXISTS "Users view own orders or admin" ON public.orders;
  CREATE POLICY "Users view own orders or admin" ON public.orders
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

  DROP POLICY IF EXISTS "Admin update orders" ON public.orders;
  CREATE POLICY "Admin update orders" ON public.orders
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete orders" ON public.orders;
  CREATE POLICY "Admin delete orders" ON public.orders
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 10. REVIEWS: Public read; Authenticated/Guest insert (verified enforced by trigger); Admin delete
  DROP POLICY IF EXISTS "Public read reviews" ON public.reviews;
  CREATE POLICY "Public read reviews" ON public.reviews
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Users insert reviews" ON public.reviews;
  CREATE POLICY "Users insert reviews" ON public.reviews
    FOR INSERT TO anon, authenticated
    WITH CHECK (
      (auth.uid() IS NULL AND user_id IS NULL)
      OR (auth.uid() IS NOT NULL AND (user_id IS NULL OR user_id = auth.uid()))
    );

  DROP POLICY IF EXISTS "Admin update reviews" ON public.reviews;
  CREATE POLICY "Admin update reviews" ON public.reviews
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete reviews" ON public.reviews;
  CREATE POLICY "Admin delete reviews" ON public.reviews
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 11. WISHLIST: Strictly authenticated user's own items
  DROP POLICY IF EXISTS "Users manage own wishlist" ON public.wishlist;
  CREATE POLICY "Users manage own wishlist" ON public.wishlist
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  -- 12. CARTS: Strictly scoped to cart owner (auth.uid() for users, x-cart-session header for guests)
  DROP POLICY IF EXISTS "Users manage own cart" ON public.carts;
  DROP POLICY IF EXISTS "Authenticated manage own cart" ON public.carts;
  CREATE POLICY "Authenticated manage own cart" ON public.carts
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  DROP POLICY IF EXISTS "Guest manage own session cart" ON public.carts;
  CREATE POLICY "Guest manage own session cart" ON public.carts
    FOR ALL TO anon
    USING (user_id IS NULL AND session_key = public.get_cart_session_header())
    WITH CHECK (user_id IS NULL AND session_key = public.get_cart_session_header());

  -- 13. NEWSLETTER: Anyone can subscribe; Only Admin can view or delete subscriber emails
  DROP POLICY IF EXISTS "Public subscribe newsletter" ON public.newsletter;
  CREATE POLICY "Public subscribe newsletter" ON public.newsletter
    FOR INSERT TO anon, authenticated
    WITH CHECK (email IS NOT NULL AND POSITION('@' IN email) > 1);

  DROP POLICY IF EXISTS "Admin read newsletter" ON public.newsletter;
  CREATE POLICY "Admin read newsletter" ON public.newsletter
    FOR SELECT TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete newsletter" ON public.newsletter;
  CREATE POLICY "Admin delete newsletter" ON public.newsletter
    FOR DELETE TO authenticated
    USING (public.is_admin());
END $$;

-- ==============================================================================
-- 7. COMPLETE SEED DATA (IDEMPOTENT UPSERT — ALL PRODUCTS, SECTIONS, COUPONS, REVIEWS)
-- ==============================================================================

INSERT INTO public.admin_config (id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at)
VALUES (1, 'abdullahwev6@email.com', '', '', '', 0)
ON CONFLICT (id) DO UPDATE SET admin_email = EXCLUDED.admin_email;

-- Ensure pre-existing Auth admin account is promoted in public.users
INSERT INTO public.users (id, email, name, phone, role)
SELECT
  au.id,
  LOWER(TRIM(au.email)),
  COALESCE(NULLIF(TRIM(au.raw_user_meta_data->>'name'), ''), 'Karar Matab Admin'),
  COALESCE(au.raw_user_meta_data->>'phone', ''),
  'admin'
FROM auth.users au
WHERE LOWER(TRIM(au.email)) IN ('abdullahwev6@email.com', 'abdullahwev6@gmail.com')
ON CONFLICT (id) DO UPDATE SET role = 'admin';

INSERT INTO public.store_settings (id, store_name, currency, tax_rate, free_shipping_threshold, standard_shipping_fee, express_shipping_fee, announcement_text, flash_sale_ends_at)
VALUES (
  1,
  'Karar Matab',
  'PKR',
  0,
  2000,
  200,
  350,
  'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
  NOW() + INTERVAL '36 hours'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.coupons (code, type, value, active)
VALUES
  ('HIKMAT10', 'percent', 10, true),
  ('KARAR200', 'flat', 200, true),
  ('FREESHIP', 'freeship', 200, true)
ON CONFLICT (code) DO UPDATE SET active = EXCLUDED.active, value = EXCLUDED.value;

INSERT INTO public.homepage_sections (id, label, title, enabled, sort_order)
VALUES
  ('hero', 'Hero Banner Slider', 'Hero Banner / Slider', true, 1),
  ('categories', 'Shop by Categories', 'Shop by Health Category', true, 2),
  ('todays_deals', 'Today''s Deals', 'Today''s Deals', true, 3),
  ('flash_sale', 'Flash Sale Countdown', 'Flash Sale Countdown', true, 4),
  ('custom_baskets', 'Custom Herbal Baskets', 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%', true, 5),
  ('buy_packs', 'Buy 5 & Buy Again', 'Buy 5 Save More & Buy Again', true, 6),
  ('bestsellers', 'Bestselling Products', 'Bestselling Herbal Products & Flash Offers', true, 7),
  ('featured_tabs', 'Featured / New / Trending / Offers', 'Curated Herbal Collections', true, 8),
  ('ai_recommended', 'AI Recommended Products', 'AI Recommended Remedies For You', true, 9),
  ('brands', 'Top Brands', 'Trusted Unani & Herbal Brands', true, 10),
  ('reviews', 'Customer Reviews', 'Verified Customer Reviews', true, 11),
  ('upcoming', 'Upcoming Formulations', 'Upcoming Herbal Formulations', true, 12),
  ('social', 'Instagram / Social Gallery', 'Karar Matab Community & Botanical Moments', true, 13)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, sort_order = EXCLUDED.sort_order;

INSERT INTO public.products (
  id, title, subtitle, category, subcategory, brand, sku, barcode, product_type,
  price, original_price, stock, low_stock_threshold, rating, reviews_count,
  image, gallery_json, video_url, cta_label, description, short_description,
  ingredients, specifications_json, sizes_json, colors_json, related_ids_json,
  is_featured, is_bestseller, is_new_arrival, is_trending, is_special_offer, is_flash_sale
) VALUES
  (
    'best-1', 'Cough & Throat Care Herbs', '', 'immunity', 'Respiratory Care',
    'Karar Matab Classical', 'KM-BEST-001', '896400101001', 'physical',
    899, 1000, 34, 8, 4.5, 500,
    '/assets/extracted/best_1.png', '["/assets/extracted/best_1.png", "/assets/extracted/super_1.png", "/assets/extracted/best_6.png"]'::jsonb, '', 'Add to Cart',
    'Soothing Unani herbal blend for dry cough, throat irritation, and clear breathing.',
    'Natural herbal relief for cough and throat irritation.',
    'Mulethi, Banafsha, Tulsi, Unab, Black Pepper',
    '["Category: Respiratory Care", "Brand: Karar Matab Classical", "100% Pure Unani Botanicals", "Batch Tested & Sealed Fresh"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, true, false, true, false, false
  ),
  (
    'best-2', 'Digestive Plus Herbal Powder', '', 'herbs', 'Piles & Gut Care',
    'Karar Matab Classical', 'KM-BEST-002', '896400101002', 'physical',
    1349, 1500, 28, 8, 4.5, 627,
    '/assets/extracted/best_2.png', '["/assets/extracted/best_2.png", "/assets/extracted/buy5_3.png", "/assets/extracted/buyagain_3.png"]'::jsonb, '', 'Add to Cart',
    'Fast-acting Unani digestive powder for bloating, acidity, and sluggish metabolism.',
    'Traditional churan blend for gut comfort and digestion.',
    'Saunf, Ajwain, Hing, Haritaki, Kala Namak',
    '["Category: Piles & Gut Care", "Brand: Karar Matab Classical", "100% Pure Unani Botanicals", "Batch Tested & Sealed Fresh"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, true, false, true, false, false
  ),
  (
    'best-3', 'Joint Care Herbal Capsule', '', 'joint', 'Mobility Capsules',
    'Tibb-e-Nabawi Reserve', 'KM-BEST-003', '896400101003', 'variable',
    799, 1000, 6, 8, 4.5, 567,
    '/assets/extracted/best_3.png', '["/assets/extracted/best_3.png", "/assets/extracted/best_4.png", "/assets/extracted/super_3.png"]'::jsonb, '', 'Add to Cart',
    'Standardized botanical capsules supporting knee mobility and morning joint flexibility.',
    'Botanical capsules for knee & joint flexibility.',
    'Suranjan, Shallaki, Guggul, Ashwagandha',
    '["Category: Mobility Capsules", "Brand: Tibb-e-Nabawi Reserve", "100% Pure Unani Botanicals"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, true, false, false, true, true
  ),
  (
    'best-4', 'Joint-Care Herbal Cream', '', 'joint', 'Topical Balms',
    'Unani Botanics', 'KM-BEST-004', '896400101004', 'physical',
    799, 1100, 19, 8, 4.5, 589,
    '/assets/extracted/best_4.png', '["/assets/extracted/best_4.png", "/assets/extracted/best_3.png", "/assets/extracted/super_3.png"]'::jsonb, '', 'Buy Now',
    'Deep-penetrating warming herbal topical cream for targeted muscle and joint relief.',
    'Warming topical balm for joint and muscle comfort.',
    'Wintergreen Oil, Eucalyptus, Clove, Camphor',
    '["Category: Topical Balms", "Brand: Unani Botanics"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, true, true, true, true, false
  ),
  (
    'best-5', 'Anüt-Care Herbal Cream', '', 'oils', 'Skin & Tissue Balms',
    'Unani Botanics', 'KM-BEST-005', '896400101005', 'physical',
    949, 1100, 5, 8, 4.5, 215,
    '/assets/extracted/best_5.png', '["/assets/extracted/best_5.png", "/assets/extracted/buyagain_1.png"]'::jsonb, '', 'Buy Now',
    'Nourishing herbal skin and tissue care balm made with cold-pressed oils and beeswax.',
    'Cold-pressed herbal nourishment balm.',
    'Kalonji Oil, Olive Oil, Beeswax, Turmeric',
    '["Category: Skin & Tissue Balms", "Brand: Unani Botanics"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, true, true, false, false, false
  ),
  (
    'best-6', 'Immunity Booster Herbal Drink', '', 'immunity', 'Herbal Elixirs',
    'Karar Matab Classical', 'KM-BEST-006', '896400101006', 'physical',
    1199, 1500, 42, 8, 4.5, 920,
    '/assets/extracted/best_6.png', '["/assets/extracted/best_6.png", "/assets/extracted/super_1.png", "/assets/extracted/buyagain_2.png"]'::jsonb, '', 'Add to Cart',
    'Daily antioxidant herbal concentrate formulated to fortify seasonal immunity and vitality.',
    'Antioxidant Unani concentrate for daily vitality.',
    'Giloy, Amla, Tulsi, Ginger, Kashmiri Saffron',
    '["Category: Herbal Elixirs", "Brand: Karar Matab Classical"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, true, false, true, true, true
  ),
  (
    'super-1', 'Joshanda Herbal Syrup', '', 'immunity', 'Syrups',
    'Karar Matab Classical', 'KM-SUPER-001', '896400102001', 'physical',
    749, 1499, 22, 8, 4.8, 410,
    '/assets/extracted/super_1.png', '["/assets/extracted/super_1.png", "/assets/extracted/best_1.png", "/assets/extracted/best_6.png"]'::jsonb, '', 'Add to Cart',
    'Concentrated herbal elixir for seasonal immunity, respiratory relief, and throat comfort.',
    '50% OFF Seasonal Joshanda respiratory elixir.',
    'Unab, Sapistan, Gaozaban, Mulethi, Mint Extract',
    '["Category: Syrups", "Brand: Karar Matab Classical"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, false, false, true, true, true
  ),
  (
    'super-2', 'Pure Sidr & Herbal Majoon', '', 'vitality', 'Majoon & Honey',
    'Himalayan Jari Booti', 'KM-SUPER-002', '896400102002', 'variable',
    549, 1000, 30, 8, 4.9, 328,
    '/assets/extracted/super_2.png', '["/assets/extracted/super_2.png", "/assets/extracted/buyagain_2.png"]'::jsonb, '', 'Add to Cart',
    'Raw forest honey infused with warming Unani botanicals for natural energy and gut balance.',
    'Raw Sidr honey infused with ginger and kalonji.',
    'Pure Honey, Ginger Root, Cinnamon, Kalonji',
    '["Category: Majoon & Honey", "Brand: Himalayan Jari Booti"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, false, true, true, true, true
  ),
  (
    'super-3', 'Haldi & Saffron Balm Jar', '', 'joint', 'Pastes & Balms',
    'Himalayan Jari Booti', 'KM-SUPER-003', '896400102003', 'physical',
    1199, 1999, 15, 8, 4.7, 276,
    '/assets/extracted/super_3.png', '["/assets/extracted/super_3.png", "/assets/extracted/best_3.png"]'::jsonb, '', 'Buy Now',
    'Golden turmeric and saffron-enriched herbal paste supporting joint mobility and recovery.',
    'Turmeric curcumin & saffron joint recovery paste.',
    'Turmeric Curcumin, Kashmiri Saffron, Suranjan Shirin',
    '["Category: Pastes & Balms", "Brand: Himalayan Jari Booti"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, true, true
  ),
  (
    'bundle-1', 'Immunity & Digestion Trio Pack', '', 'immunity', 'Wellness Bundles',
    'Karar Matab Classical', 'KM-BND-001', '896400103001', 'variable',
    1999, 2800, 18, 8, 5.0, 184,
    '/assets/extracted/bundle_1.png', '["/assets/extracted/bundle_1.png", "/assets/extracted/bundle_2.png", "/assets/extracted/bundle_3.png"]'::jsonb, '', 'Add to Cart',
    'Four-jar traditional Unani wellness bundle combining digestive majoon, herbal churan, and immunity tonic.',
    '4-jar Unani digestive & immunity combo pack.',
    'Amla, Haritaki, Behera, Black Seed, Wild Honey',
    '["Category: Wellness Bundles", "Brand: Karar Matab Classical"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, false, false, false, true, false
  ),
  (
    'bundle-2', 'Daily Vitality Herbal Combo', '', 'vitality', 'Wellness Bundles',
    'Tibb-e-Nabawi Reserve', 'KM-BND-002', '896400103002', 'variable',
    1999, 2750, 22, 8, 4.9, 212,
    '/assets/extracted/bundle_2.png', '["/assets/extracted/bundle_2.png", "/assets/extracted/bundle_1.png", "/assets/extracted/super_1.png"]'::jsonb, '', 'Add to Cart',
    'Complete restorative blend crafted for daily energy, stamina, and seasonal resilience.',
    'Comprehensive daily stamina & wellness combo.',
    'Ashwagandha, Safed Musli, Saffron, Raw Sidr Honey',
    '["Category: Wellness Bundles", "Brand: Tibb-e-Nabawi Reserve"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, false, false, true, true, false
  ),
  (
    'bundle-3', 'Family Care Herbal Set', '', 'herbs', 'Family Bundles',
    'Karar Matab Classical', 'KM-BND-003', '896400103003', 'physical',
    1999, 2650, 14, 8, 4.8, 159,
    '/assets/extracted/bundle_3.png', '["/assets/extracted/bundle_3.png", "/assets/extracted/bundle_1.png"]'::jsonb, '', 'Add to Cart',
    'Essential household Unani remedies for throat comfort, digestion, and restorative rest.',
    'Complete household Unani wellness pack.',
    'Mulethi, Banafsha, Ajwain, Cardamom, Pure Ghee',
    '["Category: Family Bundles", "Brand: Karar Matab Classical"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, false, false, true, false
  ),
  (
    'buy5-1', 'Majoon-e-Shabab Pack', '', 'vitality', 'Classical Majoon',
    'Tibb-e-Nabawi Reserve', 'KM-B5-001', '896400104001', 'physical',
    1000, 1250, 25, 8, 4.7, 145,
    '/assets/extracted/buy5_1.png', '["/assets/extracted/buy5_1.png"]'::jsonb, '', 'Add to Cart',
    'Classical Unani vitality preserve prepared in small batches.',
    'Small-batch classical vitality preserve.',
    'Salep Orchid, Pistachio, Almond, Saffron',
    '["Category: Classical Majoon"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, false, false
  ),
  (
    'buy5-2', 'Khamira Gaozaban', '', 'immunity', 'Khamira Tonics',
    'Karar Matab Classical', 'KM-B5-002', '896400104002', 'physical',
    1000, 1200, 31, 8, 4.8, 198,
    '/assets/extracted/buy5_2.png', '["/assets/extracted/buy5_2.png"]'::jsonb, '', 'Add to Cart',
    'Traditional brain and heart tonic for calm focus and stamina.',
    'Traditional focus & heart tonic.',
    'Gaozaban, Behman Surkh, Sandalwood, Silver Leaf',
    '["Category: Khamira Tonics"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, false, false, false, false
  ),
  (
    'buy5-3', 'Jawarish Kamooni', '', 'herbs', 'Digestive Tonics',
    'Karar Matab Classical', 'KM-B5-003', '896400104003', 'physical',
    1000, 1200, 27, 8, 4.6, 162,
    '/assets/extracted/buy5_3.png', '["/assets/extracted/buy5_3.png"]'::jsonb, '', 'Add to Cart',
    'Time-tested Unani digestive support after heavy meals.',
    'Digestive paste with cumin and ginger.',
    'Cumin, Black Pepper, Ginger, Borax',
    '["Category: Digestive Tonics"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, false, false, false, false
  ),
  (
    'buy5-4', 'Halwa-e-Gheekwar', '', 'joint', 'Warming Tonics',
    'Himalayan Jari Booti', 'KM-B5-004', '896400104004', 'physical',
    1000, 1250, 4, 8, 4.8, 134,
    '/assets/extracted/buy5_4.png', '["/assets/extracted/buy5_4.png"]'::jsonb, '', 'Add to Cart',
    'Warming aloe-based joint and back comfort formulation.',
    'Aloe vera warming winter joint tonic.',
    'Aloe Vera Pulp, Desi Ghee, Whole Wheat, Nutmeg',
    '["Category: Warming Tonics"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, false, false
  ),
  (
    'buyagain-1', 'Aloe & Honey Elixir Duo', '', 'oils', 'Herbal Oils & Elixirs',
    'Unani Botanics', 'KM-BA-001', '896400105001', 'physical',
    1000, 1300, 21, 8, 4.9, 215,
    '/assets/extracted/buyagain_1.png', '["/assets/extracted/buyagain_1.png"]'::jsonb, '', 'Add to Cart',
    'Twin-bottle cold-pressed botanical and honey wellness refill.',
    'Twin cold-pressed botanical elixir.',
    'Aloe Extract, Wildflower Honey, Fennel',
    '["Category: Herbal Oils & Elixirs"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, false, false
  ),
  (
    'buyagain-2', 'Pure Sidr Honey Jar', '', 'immunity', 'Raw Honey',
    'Himalayan Jari Booti', 'KM-BA-002', '896400105002', 'physical',
    1000, 1350, 36, 8, 4.9, 310,
    '/assets/extracted/buyagain_2.png', '["/assets/extracted/buyagain_2.png"]'::jsonb, '', 'Add to Cart',
    'Unfiltered raw Sidr honey harvested for daily immunity.',
    '100% raw unfiltered forest Sidr honey.',
    '100% Pure Raw Sidr Honey',
    '["Category: Raw Honey"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    true, false, false, true, false, false
  ),
  (
    'buyagain-3', 'Digestive Churan Refill', '', 'herbs', 'Digestive Powders',
    'Karar Matab Classical', 'KM-BA-003', '896400105003', 'physical',
    1000, 1200, 24, 8, 4.7, 174,
    '/assets/extracted/buyagain_3.png', '["/assets/extracted/buyagain_3.png"]'::jsonb, '', 'Add to Cart',
    'Aromatic carminative spice blend for light, comfortable digestion.',
    'Carminative spice blend for digestion.',
    'Black Salt, Mint, Anardana, Dry Ginger',
    '["Category: Digestive Powders"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, false, false, false, false
  ),
  (
    'buyagain-4', 'Herbal Detox Paste', '', 'immunity', 'Blood Purifiers',
    'Unani Botanics', 'KM-BA-004', '896400105004', 'digital',
    1000, 1250, 19, 8, 4.8, 190,
    '/assets/extracted/buyagain_4.png', '["/assets/extracted/buyagain_4.png"]'::jsonb, '', 'Add to Cart',
    'Gentle blood-purifying Unani herbal paste with neem and chirayta (includes Mizaj Diet PDF Guide).',
    'Blood-purifying herbal paste + wellness guide.',
    'Neem Leaf, Chirayta, Shahtra, Unab',
    '["Category: Blood Purifiers"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, false, false
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  price = EXCLUDED.price,
  original_price = EXCLUDED.original_price,
  stock = EXCLUDED.stock,
  rating = EXCLUDED.rating,
  reviews_count = EXCLUDED.reviews_count,
  image = EXCLUDED.image,
  is_featured = EXCLUDED.is_featured,
  is_bestseller = EXCLUDED.is_bestseller,
  is_new_arrival = EXCLUDED.is_new_arrival,
  is_trending = EXCLUDED.is_trending,
  is_special_offer = EXCLUDED.is_special_offer,
  is_flash_sale = EXCLUDED.is_flash_sale;

INSERT INTO public.orders (
  tracking_id, user_id, customer_name, email, phone, shipping_address, billing_address,
  shipping_method, payment_method, subtotal, shipping_fee, tax_amount, discount_amount,
  coupon_code, total, items_json, status_step
) VALUES (
  'KM-10428',
  NULL,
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
  '[{"id":"bundle-1","title":"Immunity & Digestion Trio Pack","price":1999,"image":"/assets/extracted/bundle_1.png","quantity":1},{"id":"buy5-1","title":"Majoon-e-Shabab Pack","price":1000,"image":"/assets/extracted/buy5_1.png","quantity":1}]'::jsonb,
  2
)
ON CONFLICT (tracking_id) DO NOTHING;

INSERT INTO public.reviews (id, product_id, user_name, rating, comment, verified, created_at)
VALUES
  (1, 'super-1', 'Hafiz Usman', 5, 'Joshanda syrup worked wonderfully for seasonal throat soreness within 2 days.', true, 'Nov 28, 2026'),
  (2, 'best-2', 'Ayesha Siddiqui', 5, 'Digestive Plus powder relieved post-meal bloating without any harsh side effects.', true, 'Nov 27, 2026'),
  (3, 'best-3', 'Tariq Mahmood', 5, 'My parents use Joint Care capsules daily—great flexibility and fast COD delivery.', true, 'Nov 25, 2026'),
  (4, 'super-2', 'Sanaullah Khan', 5, 'Pure Sidr & Herbal Majoon tastes authentic and boosts morning stamina.', true, 'Nov 24, 2026')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.addresses', 'id'), COALESCE(max(id), 1)) FROM public.addresses;
SELECT setval(pg_get_serial_sequence('public.orders', 'id'), COALESCE(max(id), 1)) FROM public.orders;
SELECT setval(pg_get_serial_sequence('public.reviews', 'id'), COALESCE(max(id), 1)) FROM public.reviews;

-- ==============================================================================
-- 8. ENABLE SUPABASE REALTIME FOR LIVE ADMIN -> STOREFRONT UPDATES
-- ==============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['products', 'homepage_sections', 'store_settings', 'coupons', 'reviews']
    LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END LOOP;
  END IF;
END $$;

-- ==============================================================================
-- END OF SCRIPT — KARAR MATAB SUPABASE SCHEMA READY
-- ==============================================================================
