-- ==============================================================================
-- KARAR MATAB UNANI HERBAL CARE — SUPABASE PRODUCTION SQL SCHEMA & MIGRATION
-- Version: 7.0 (Privacy-Gated Order Tracking, CSPRNG Tracking IDs, Zero Fake Ratings,
--               High-Entropy Cart Tokens, Anti-Spam Trigger Rate Limits, Locked Sessions
--               & Admin Config, Trusted Service-Role / Auth-UUID Admin Setup)
-- Safe & Repeatable Migration: Run in Supabase Dashboard -> SQL Editor -> Run
-- ==============================================================================

-- 1. EXTENSIONS & BASE SCHEMA PRIVILEGES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- ==============================================================================
-- 2. ALL 15 CORE TABLES (NON-DESTRUCTIVE IF NOT EXISTS)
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

-- Table 2: SESSIONS (Locked down to service_role & SQL Editor only — zero client/anon/authenticated access)
CREATE TABLE IF NOT EXISTS public.sessions (
  token TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL DEFAULT '',
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 3: ADMIN CONFIG (Locked down to service_role & SQL Editor only — zero client/authenticated access)
CREATE TABLE IF NOT EXISTS public.admin_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL DEFAULT '',
  passcode_hash TEXT NOT NULL DEFAULT '',
  claimed_at TEXT NOT NULL DEFAULT '',
  reset_token_hash TEXT NOT NULL DEFAULT '',
  reset_expires_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 4: PRODUCTS (Ratings & counts calculated strictly from genuine reviews — default 0.0 / 0)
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
  rating NUMERIC(3, 1) NOT NULL DEFAULT 0.0 CHECK (rating >= 0 AND rating <= 5),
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
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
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

-- Table 14: STORE VIDEOS (Admin Herbal Video Showcase)
CREATE TABLE IF NOT EXISTS public.store_videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 15: HAKEEM CONSULTATIONS
CREATE TABLE IF NOT EXISTS public.consultations (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  age_city TEXT NOT NULL DEFAULT '',
  concern TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 3. REPEATABLE BACKWARD-COMPATIBLE COLUMN MIGRATIONS (ALL 15 TABLES)
-- ==============================================================================
DO $$
BEGIN
  -- 1. users: drop deprecated custom password_hash column & add missing profile fields
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash') THEN
    ALTER TABLE public.users DROP COLUMN password_hash;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'name') THEN
    ALTER TABLE public.users ADD COLUMN name TEXT NOT NULL DEFAULT 'Customer';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'phone') THEN
    ALTER TABLE public.users ADD COLUMN phone TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role') THEN
    ALTER TABLE public.users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'created_at') THEN
    ALTER TABLE public.users ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'updated_at') THEN
    ALTER TABLE public.users ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 2. sessions: add token_hash & lifecycle columns
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'token_hash') THEN
    ALTER TABLE public.sessions ADD COLUMN token_hash TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'role') THEN
    ALTER TABLE public.sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'expires_at') THEN
    ALTER TABLE public.sessions ADD COLUMN expires_at BIGINT NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'created_at') THEN
    ALTER TABLE public.sessions ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 3. admin_config: ensure admin_user_id exists & drop any legacy email default cleanly
  ALTER TABLE public.admin_config ALTER COLUMN admin_email SET DEFAULT '';
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'admin_user_id') THEN
    ALTER TABLE public.admin_config ADD COLUMN admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'passcode_hash') THEN
    ALTER TABLE public.admin_config ADD COLUMN passcode_hash TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'claimed_at') THEN
    ALTER TABLE public.admin_config ADD COLUMN claimed_at TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'reset_token_hash') THEN
    ALTER TABLE public.admin_config ADD COLUMN reset_token_hash TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'reset_expires_at') THEN
    ALTER TABLE public.admin_config ADD COLUMN reset_expires_at BIGINT NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_config' AND column_name = 'updated_at') THEN
    ALTER TABLE public.admin_config ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 4. products: full column audit & reset rating default from fake 4.8 to 0.0
  ALTER TABLE public.products ALTER COLUMN rating SET DEFAULT 0.0;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'subtitle') THEN
    ALTER TABLE public.products ADD COLUMN subtitle TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'subcategory') THEN
    ALTER TABLE public.products ADD COLUMN subcategory TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'brand') THEN
    ALTER TABLE public.products ADD COLUMN brand TEXT NOT NULL DEFAULT 'Karar Matab Classical';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'sku') THEN
    ALTER TABLE public.products ADD COLUMN sku TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'barcode') THEN
    ALTER TABLE public.products ADD COLUMN barcode TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'product_type') THEN
    ALTER TABLE public.products ADD COLUMN product_type TEXT NOT NULL DEFAULT 'physical';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'original_price') THEN
    ALTER TABLE public.products ADD COLUMN original_price NUMERIC(10, 2);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'stock') THEN
    ALTER TABLE public.products ADD COLUMN stock INTEGER NOT NULL DEFAULT 25 CHECK (stock >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'low_stock_threshold') THEN
    ALTER TABLE public.products ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 8 CHECK (low_stock_threshold >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'reviews_count') THEN
    ALTER TABLE public.products ADD COLUMN reviews_count INTEGER NOT NULL DEFAULT 0 CHECK (reviews_count >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'gallery_json') THEN
    ALTER TABLE public.products ADD COLUMN gallery_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'video_url') THEN
    ALTER TABLE public.products ADD COLUMN video_url TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'cta_label') THEN
    ALTER TABLE public.products ADD COLUMN cta_label TEXT NOT NULL DEFAULT 'Add to Cart';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'short_description') THEN
    ALTER TABLE public.products ADD COLUMN short_description TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'ingredients') THEN
    ALTER TABLE public.products ADD COLUMN ingredients TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'specifications_json') THEN
    ALTER TABLE public.products ADD COLUMN specifications_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'sizes_json') THEN
    ALTER TABLE public.products ADD COLUMN sizes_json JSONB NOT NULL DEFAULT '["Regular Family Bundle", "Large Value Bundle"]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'colors_json') THEN
    ALTER TABLE public.products ADD COLUMN colors_json JSONB NOT NULL DEFAULT '["Natural Botanical", "Classical Glass Jar"]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'related_ids_json') THEN
    ALTER TABLE public.products ADD COLUMN related_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_featured') THEN
    ALTER TABLE public.products ADD COLUMN is_featured BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_bestseller') THEN
    ALTER TABLE public.products ADD COLUMN is_bestseller BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_new_arrival') THEN
    ALTER TABLE public.products ADD COLUMN is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_trending') THEN
    ALTER TABLE public.products ADD COLUMN is_trending BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_special_offer') THEN
    ALTER TABLE public.products ADD COLUMN is_special_offer BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_flash_sale') THEN
    ALTER TABLE public.products ADD COLUMN is_flash_sale BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'created_at') THEN
    ALTER TABLE public.products ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'updated_at') THEN
    ALTER TABLE public.products ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 5. homepage_sections
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'homepage_sections' AND column_name = 'enabled') THEN
    ALTER TABLE public.homepage_sections ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'homepage_sections' AND column_name = 'sort_order') THEN
    ALTER TABLE public.homepage_sections ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'homepage_sections' AND column_name = 'updated_at') THEN
    ALTER TABLE public.homepage_sections ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 6. store_settings
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'tax_rate') THEN
    ALTER TABLE public.store_settings ADD COLUMN tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'free_shipping_threshold') THEN
    ALTER TABLE public.store_settings ADD COLUMN free_shipping_threshold NUMERIC(10, 2) NOT NULL DEFAULT 2000 CHECK (free_shipping_threshold >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'standard_shipping_fee') THEN
    ALTER TABLE public.store_settings ADD COLUMN standard_shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 200 CHECK (standard_shipping_fee >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'express_shipping_fee') THEN
    ALTER TABLE public.store_settings ADD COLUMN express_shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 350 CHECK (express_shipping_fee >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'announcement_text') THEN
    ALTER TABLE public.store_settings ADD COLUMN announcement_text TEXT NOT NULL DEFAULT 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'flash_sale_ends_at') THEN
    ALTER TABLE public.store_settings ADD COLUMN flash_sale_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '36 hours');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'updated_at') THEN
    ALTER TABLE public.store_settings ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 7. coupons
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'coupons' AND column_name = 'active') THEN
    ALTER TABLE public.coupons ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'coupons' AND column_name = 'created_at') THEN
    ALTER TABLE public.coupons ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 8. addresses
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'email') THEN
    ALTER TABLE public.addresses ADD COLUMN email TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'address_line2') THEN
    ALTER TABLE public.addresses ADD COLUMN address_line2 TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'province') THEN
    ALTER TABLE public.addresses ADD COLUMN province TEXT NOT NULL DEFAULT 'Punjab';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'postal_code') THEN
    ALTER TABLE public.addresses ADD COLUMN postal_code TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'country') THEN
    ALTER TABLE public.addresses ADD COLUMN country TEXT NOT NULL DEFAULT 'Pakistan';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'is_default') THEN
    ALTER TABLE public.addresses ADD COLUMN is_default BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'updated_at') THEN
    ALTER TABLE public.addresses ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 9. orders
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'user_id') THEN
    ALTER TABLE public.orders ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'email') THEN
    ALTER TABLE public.orders ADD COLUMN email TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'billing_address') THEN
    ALTER TABLE public.orders ADD COLUMN billing_address TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipping_method') THEN
    ALTER TABLE public.orders ADD COLUMN shipping_method TEXT NOT NULL DEFAULT 'standard';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'payment_method') THEN
    ALTER TABLE public.orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cod';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'subtotal') THEN
    ALTER TABLE public.orders ADD COLUMN subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipping_fee') THEN
    ALTER TABLE public.orders ADD COLUMN shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'tax_amount') THEN
    ALTER TABLE public.orders ADD COLUMN tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'discount_amount') THEN
    ALTER TABLE public.orders ADD COLUMN discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'coupon_code') THEN
    ALTER TABLE public.orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'items_json') THEN
    ALTER TABLE public.orders ADD COLUMN items_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'status_step') THEN
    ALTER TABLE public.orders ADD COLUMN status_step INTEGER NOT NULL DEFAULT 1 CHECK (status_step >= 0 AND status_step <= 3);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'updated_at') THEN
    ALTER TABLE public.orders ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 10. reviews
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'user_id') THEN
    ALTER TABLE public.reviews ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'verified') THEN
    ALTER TABLE public.reviews ADD COLUMN verified BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'is_hidden') THEN
    ALTER TABLE public.reviews ADD COLUMN is_hidden BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'created_at') THEN
    ALTER TABLE public.reviews ADD COLUMN created_at TEXT NOT NULL DEFAULT TO_CHAR(NOW(), 'Mon DD, YYYY');
  END IF;

  -- 11. wishlist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wishlist' AND column_name = 'created_at') THEN
    ALTER TABLE public.wishlist ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 12. carts
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'user_id') THEN
    ALTER TABLE public.carts ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'items_json') THEN
    ALTER TABLE public.carts ADD COLUMN items_json JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'updated_at') THEN
    ALTER TABLE public.carts ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 13. newsletter
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'newsletter' AND column_name = 'created_at') THEN
    ALTER TABLE public.newsletter ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 14. store_videos
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_videos' AND column_name = 'caption') THEN
    ALTER TABLE public.store_videos ADD COLUMN caption TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_videos' AND column_name = 'thumbnail_url') THEN
    ALTER TABLE public.store_videos ADD COLUMN thumbnail_url TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_videos' AND column_name = 'product_id') THEN
    ALTER TABLE public.store_videos ADD COLUMN product_id TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_videos' AND column_name = 'created_at') THEN
    ALTER TABLE public.store_videos ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;

  -- 15. consultations
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'consultations' AND column_name = 'user_id') THEN
    ALTER TABLE public.consultations ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'consultations' AND column_name = 'email') THEN
    ALTER TABLE public.consultations ADD COLUMN email TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'consultations' AND column_name = 'age_city') THEN
    ALTER TABLE public.consultations ADD COLUMN age_city TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'consultations' AND column_name = 'status') THEN
    ALTER TABLE public.consultations ADD COLUMN status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'completed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'consultations' AND column_name = 'created_at') THEN
    ALTER TABLE public.consultations ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
END $$;

-- ==============================================================================
-- 4. PERFORMANCE & ANTI-SPAM INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_is_featured ON public.products(is_featured);
CREATE INDEX IF NOT EXISTS idx_products_is_bestseller ON public.products(is_bestseller);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_id ON public.orders(tracking_id);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_upper ON public.orders(UPPER(TRIM(tracking_id)));
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_guest_phone_time ON public.orders ((REGEXP_REPLACE(phone, '\D', '', 'g')), created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON public.reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON public.addresses(user_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_user_id ON public.wishlist(user_id);
CREATE INDEX IF NOT EXISTS idx_carts_user_id ON public.carts(user_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON public.sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_newsletter_created_at ON public.newsletter(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_videos_created_at ON public.store_videos(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_user_id ON public.consultations(user_id);
CREATE INDEX IF NOT EXISTS idx_consultations_status ON public.consultations(status);
CREATE INDEX IF NOT EXISTS idx_consultations_created_at ON public.consultations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_phone_time ON public.consultations ((REGEXP_REPLACE(phone, '\D', '', 'g')), created_at DESC);

-- ==============================================================================
-- 5. HARDENED SECURITY FUNCTIONS & TRIGGERS
-- ==============================================================================

-- A. Trusted Backend / Migration Context Check
-- Inside SECURITY DEFINER triggers owned by postgres, PostgreSQL sets current_user = 'postgres'
-- even for anon/authenticated PostgREST calls. Inspect JWT claims & session_user instead.
CREATE OR REPLACE FUNCTION public.is_trusted_service_context()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claims_raw TEXT;
  v_jwt_role TEXT;
BEGIN
  v_claims_raw := NULLIF(TRIM(COALESCE(current_setting('request.jwt.claims', true), '')), '');
  v_jwt_role := NULLIF(TRIM(COALESCE(current_setting('request.jwt.claim.role', true), '')), '');

  IF v_jwt_role IS NULL AND v_claims_raw IS NOT NULL THEN
    BEGIN
      v_jwt_role := NULLIF(TRIM(COALESCE((v_claims_raw::jsonb)->>'role', '')), '');
    EXCEPTION WHEN others THEN
      v_jwt_role := NULL;
    END;
  END IF;

  IF v_jwt_role = 'service_role' THEN
    RETURN TRUE;
  END IF;

  IF v_jwt_role IS NULL
     AND session_user IN ('postgres', 'supabase_admin')
     AND current_user IN ('postgres', 'supabase_admin') THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_trusted_service_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_trusted_service_context() TO service_role;

-- B. Auto-update updated_at timestamp across mutable tables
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

REVOKE ALL ON FUNCTION public.handle_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_admin_config_updated_at ON public.admin_config;
CREATE TRIGGER trg_admin_config_updated_at BEFORE UPDATE ON public.admin_config FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_homepage_sections_updated_at ON public.homepage_sections;
CREATE TRIGGER trg_homepage_sections_updated_at BEFORE UPDATE ON public.homepage_sections FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_store_settings_updated_at ON public.store_settings;
CREATE TRIGGER trg_store_settings_updated_at BEFORE UPDATE ON public.store_settings FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_addresses_updated_at ON public.addresses;
CREATE TRIGGER trg_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_carts_updated_at ON public.carts;
CREATE TRIGGER trg_carts_updated_at BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

-- C. Strict Admin Verification (Database-backed role check only; zero metadata/email spoofing)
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

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- D. Prevent Customer Privilege Escalation on Profile Inserts & Updates (Zero self-promotion bypasses)
CREATE OR REPLACE FUNCTION public.prevent_user_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_trusted_service_context() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role <> 'customer' AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Access Denied: Cannot self-assign admin role.';
    END IF;
    RETURN NEW;
  END IF;

  IF (OLD.role IS DISTINCT FROM NEW.role) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: You cannot elevate your own permissions.';
  END IF;
  IF (OLD.id IS DISTINCT FROM NEW.id) THEN
    RAISE EXCEPTION 'Access Denied: User identifier cannot be altered.';
  END IF;
  IF (LOWER(TRIM(OLD.email)) IS DISTINCT FROM LOWER(TRIM(NEW.email))) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: Primary account email must be updated through authentication.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_user_role_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.users;
DROP TRIGGER IF EXISTS trg_prevent_role_escalation_update ON public.users;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE PROCEDURE public.prevent_user_role_escalation();

-- D2. Protect admin_config against any unauthorized client-context write
CREATE OR REPLACE FUNCTION public.protect_admin_config_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Access Denied: admin_config can only be modified via a trusted server-side process or SQL Editor.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.protect_admin_config_write() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_admin_config ON public.admin_config;
CREATE TRIGGER trg_protect_admin_config
  BEFORE INSERT OR UPDATE OR DELETE ON public.admin_config
  FOR EACH ROW EXECUTE PROCEDURE public.protect_admin_config_write();

-- D3. Protect sessions against unauthorized client mutations & compute SHA-256 token_hash
CREATE OR REPLACE FUNCTION public.protect_sessions_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Access Denied: session records can only be managed by trusted backend processes.';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND COALESCE(NEW.token, '') <> '' THEN
    NEW.token_hash := ENCODE(digest(NEW.token, 'sha256'), 'hex');
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.protect_sessions_write() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_sessions_write ON public.sessions;
CREATE TRIGGER trg_protect_sessions_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.sessions
  FOR EACH ROW EXECUTE PROCEDURE public.protect_sessions_write();

-- D4. Prevent synthetic rating/reviews_count manipulation on products (calculated strictly from reviews)
CREATE OR REPLACE FUNCTION public.protect_product_rating_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(current_setting('km.recalc_rating', true), '') = '1' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.rating := COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM public.reviews r WHERE r.product_id = NEW.id), 0.0);
    NEW.reviews_count := COALESCE((SELECT COUNT(*)::integer FROM public.reviews r WHERE r.product_id = NEW.id), 0);
  ELSE
    NEW.rating := OLD.rating;
    NEW.reviews_count := OLD.reviews_count;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_product_rating_stats() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_product_rating_stats ON public.products;
CREATE TRIGGER trg_protect_product_rating_stats
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE PROCEDURE public.protect_product_rating_stats();

-- E. Auto-sync auth.users -> public.users
-- Strictly assigns 'customer' on signup and preserves existing role (NEVER auto-promotes to admin)
CREATE OR REPLACE FUNCTION public.sync_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_email TEXT;
BEGIN
  v_email := LOWER(TRIM(COALESCE(NEW.email, '')));
  IF v_email = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.users (id, email, name, phone, role)
  VALUES (
    NEW.id,
    v_email,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''), split_part(v_email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    'customer'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = COALESCE(NULLIF(EXCLUDED.name, ''), public.users.name),
    phone = COALESCE(NULLIF(EXCLUDED.phone, ''), public.users.phone),
    role = public.users.role;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_auth_user() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'auth' AND tablename = 'users') THEN
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    DROP TRIGGER IF EXISTS on_auth_user_synced ON auth.users;
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT OR UPDATE OF email, email_confirmed_at, raw_user_meta_data ON auth.users
      FOR EACH ROW EXECUTE PROCEDURE public.sync_auth_user();
  END IF;
END $$;

-- F. Trusted One-Time Administrator Setup RPC (Service Role / SQL Editor + Explicit User UUID ONLY)
-- Drop insecure legacy 1-argument self-claim signature so authenticated clients can never call it
DROP FUNCTION IF EXISTS public.claim_admin_portal(TEXT);
DROP FUNCTION IF EXISTS public.claim_admin_portal(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.claim_admin_portal(p_admin_user_id UUID, p_passcode_hash TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth RECORD;
  v_cfg RECORD;
  v_email TEXT;
  v_clean_hash TEXT;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Access Denied: Administrator setup requires a trusted server-side service role or Supabase SQL Editor.';
  END IF;

  IF p_admin_user_id IS NULL THEN
    RAISE EXCEPTION 'A valid Supabase Auth user UUID is required to designate the administrator.';
  END IF;

  PERFORM pg_advisory_xact_lock(940160901);

  SELECT id, email, email_confirmed_at, raw_user_meta_data
  INTO v_auth
  FROM auth.users
  WHERE id = p_admin_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supabase Auth user UUID "%" was not found.', p_admin_user_id;
  END IF;

  v_email := LOWER(TRIM(COALESCE(v_auth.email, '')));
  IF v_email = '' OR v_auth.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Target Supabase Auth user (%) must have a confirmed email address before becoming administrator.', p_admin_user_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.users WHERE role = 'admin' AND id <> p_admin_user_id) THEN
    RAISE EXCEPTION 'Admin portal already has an assigned administrator.';
  END IF;

  SELECT admin_user_id, admin_email, passcode_hash, claimed_at
  INTO v_cfg
  FROM public.admin_config
  WHERE id = 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_cfg.admin_user_id IS NOT NULL AND v_cfg.admin_user_id <> p_admin_user_id THEN
      RAISE EXCEPTION 'Admin portal is already bound to another administrator UUID.';
    END IF;
    IF COALESCE(TRIM(v_cfg.passcode_hash), '') <> '' OR COALESCE(TRIM(v_cfg.claimed_at), '') <> '' THEN
      IF LOWER(TRIM(COALESCE(v_cfg.admin_email, ''))) <> '' AND LOWER(TRIM(v_cfg.admin_email)) <> v_email THEN
        RAISE EXCEPTION 'Admin portal is already claimed by another administrator.';
      END IF;
    ELSIF COALESCE(TRIM(v_cfg.admin_email), '') <> '' AND LOWER(TRIM(v_cfg.admin_email)) <> v_email THEN
      RAISE EXCEPTION 'Target user email does not match pre-configured administrator email.';
    END IF;
  END IF;

  INSERT INTO public.users (id, email, name, phone, role)
  VALUES (
    p_admin_user_id,
    v_email,
    COALESCE(NULLIF(TRIM(v_auth.raw_user_meta_data->>'name'), ''), 'Karar Matab Admin'),
    COALESCE(v_auth.raw_user_meta_data->>'phone', ''),
    'admin'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    role = 'admin';

  v_clean_hash := TRIM(COALESCE(p_passcode_hash, ''));

  INSERT INTO public.admin_config (id, admin_user_id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at)
  VALUES (1, p_admin_user_id, v_email, v_clean_hash, NOW()::text, '', 0)
  ON CONFLICT (id) DO UPDATE SET
    admin_user_id = p_admin_user_id,
    admin_email = v_email,
    passcode_hash = CASE WHEN v_clean_hash <> '' THEN v_clean_hash ELSE public.admin_config.passcode_hash END,
    claimed_at = CASE WHEN public.admin_config.claimed_at = '' THEN NOW()::text ELSE public.admin_config.claimed_at END,
    reset_token_hash = '',
    reset_expires_at = 0;

  RETURN jsonb_build_object(
    'ok', true,
    'admin_user_id', p_admin_user_id,
    'admin_email', v_email,
    'role', 'admin'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_admin_portal(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_admin_portal(UUID, TEXT) TO service_role;

-- G. Catalog Product Resolver Helper (Internal to SECURITY DEFINER triggers & service_role)
CREATE OR REPLACE FUNCTION public.resolve_catalog_product_id(p_raw_id TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id
  FROM public.products p
  WHERE p.id = TRIM(COALESCE(p_raw_id, ''))
     OR TRIM(COALESCE(p_raw_id, '')) LIKE (p.id || '-%')
  ORDER BY CASE WHEN p.id = TRIM(COALESCE(p_raw_id, '')) THEN 0 ELSE 1 END, LENGTH(p.id) DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_catalog_product_id(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_catalog_product_id(TEXT) TO service_role;

-- G2. Cryptographically Secure, Unpredictable Order Tracking ID Generator (64-bit random hex)
CREATE OR REPLACE FUNCTION public.generate_tracking_id()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_candidate TEXT;
BEGIN
  LOOP
    v_candidate := 'KM-' || UPPER(ENCODE(gen_random_bytes(8), 'hex'));
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.orders o WHERE UPPER(TRIM(o.tracking_id)) = v_candidate
    );
  END LOOP;
  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_tracking_id() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_tracking_id() TO service_role;

-- H. Authoritative Order Validation, Guest Anti-Spam, CSPRNG Tracking ID, Bundle Resolution & Inventory Check
CREATE OR REPLACE FUNCTION public.sanitize_order_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_item JSONB;
  v_clean_items JSONB := '[]'::jsonb;
  v_id TEXT;
  v_raw_pid TEXT;
  v_resolved_pid TEXT;
  v_title TEXT;
  v_qty_raw TEXT;
  v_qty INTEGER;
  v_total_units INTEGER := 0;
  v_pack TEXT;
  v_first_size TEXT;
  v_unit_price NUMERIC(10, 2);
  v_prod RECORD;
  v_bundle_sum NUMERIC(10, 2);
  v_bid TEXT;
  v_resolved_bid TEXT;
  v_bundle_ids TEXT[];
  v_title_after_colon TEXT;
  v_bname TEXT;
  v_needed_stock JSONB := '{}'::jsonb;
  v_cur_need INTEGER;
  v_stock_key TEXT;
  v_stock_req INTEGER;
  v_subtotal NUMERIC(10, 2) := 0;
  v_discount NUMERIC(10, 2) := 0;
  v_shipping_fee NUMERIC(10, 2) := 0;
  v_tax_amount NUMERIC(10, 2) := 0;
  v_total NUMERIC(10, 2) := 0;
  v_free_ship BOOLEAN := FALSE;
  v_coupon RECORD;
  v_settings RECORD;
  v_clean_coupon TEXT;
  v_phone_digits TEXT;
  v_clean_email TEXT;
  v_recent_guest_15m INTEGER := 0;
  v_recent_guest_24h INTEGER := 0;
  v_recent_global_5m INTEGER := 0;
  v_dup_found BOOLEAN := FALSE;
BEGIN
  -- Trusted backend/migration SQL direct inserts preserve explicit server-generated values (with valid tracking_id)
  -- Calls originating from place_order(...) ALWAYS run full price, bundle, stock, and CSPRNG tracking validation
  IF public.is_trusted_service_context()
     AND COALESCE(current_setting('km.from_place_order', true), '') <> '1' THEN
    NEW.tracking_id := UPPER(TRIM(COALESCE(NEW.tracking_id, '')));
    IF NEW.tracking_id = '' OR NEW.tracking_id !~ '^KM-[A-F0-9]{12,32}$' THEN
      NEW.tracking_id := public.generate_tracking_id();
    END IF;
    RETURN NEW;
  END IF;

  -- 1. Validate Customer & Delivery Fields (blocks synthetic junk inputs)
  NEW.customer_name := TRIM(COALESCE(NEW.customer_name, ''));
  NEW.phone := TRIM(COALESCE(NEW.phone, ''));
  NEW.shipping_address := TRIM(COALESCE(NEW.shipping_address, ''));
  NEW.email := TRIM(COALESCE(NEW.email, ''));

  IF LENGTH(NEW.customer_name) < 2 OR LENGTH(NEW.customer_name) > 120 THEN
    RAISE EXCEPTION 'Please enter a valid customer name (2 to 120 characters).';
  END IF;

  v_phone_digits := REGEXP_REPLACE(NEW.phone, '\D', '', 'g');
  IF LENGTH(v_phone_digits) < 7 OR LENGTH(v_phone_digits) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid phone or WhatsApp number.';
  END IF;

  IF LENGTH(NEW.shipping_address) < 8 OR LENGTH(NEW.shipping_address) > 400 THEN
    RAISE EXCEPTION 'Please enter a complete street delivery address.';
  END IF;

  v_clean_email := LOWER(NEW.email);
  IF LENGTH(v_clean_email) > 254 OR (v_clean_email <> '' AND v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN
    RAISE EXCEPTION 'Please enter a valid email address.';
  END IF;

  IF NEW.items_json IS NULL OR jsonb_typeof(NEW.items_json) <> 'array' THEN
    RAISE EXCEPTION 'Order must include a valid items list.';
  END IF;

  IF jsonb_array_length(NEW.items_json) < 1 OR jsonb_array_length(NEW.items_json) > 25 THEN
    RAISE EXCEPTION 'Order must contain between 1 and 25 distinct line items.';
  END IF;

  -- 2. Guest Checkout Anti-Spam & Velocity Guards (serialized via advisory lock against concurrent burst bypass)
  IF auth.uid() IS NULL THEN
    PERFORM pg_advisory_xact_lock(940160904);

    SELECT COUNT(*)::INTEGER
    INTO v_recent_global_5m
    FROM public.orders o
    WHERE o.user_id IS NULL
      AND o.created_at > NOW() - INTERVAL '5 minutes';

    IF v_recent_global_5m >= 20 THEN
      RAISE EXCEPTION 'Guest checkout is temporarily busy. Please sign in or try again in a few minutes.';
    END IF;

    SELECT
      COUNT(*) FILTER (WHERE o.created_at > NOW() - INTERVAL '15 minutes')::INTEGER,
      COUNT(*) FILTER (WHERE o.created_at > NOW() - INTERVAL '24 hours')::INTEGER
    INTO v_recent_guest_15m, v_recent_guest_24h
    FROM public.orders o
    WHERE (
      REGEXP_REPLACE(o.phone, '\D', '', 'g') = v_phone_digits
      OR (v_clean_email <> '' AND LOWER(TRIM(o.email)) = v_clean_email)
    );

    IF v_recent_guest_15m >= 3 THEN
      RAISE EXCEPTION 'Too many orders placed recently with this phone or email. Please wait 15 minutes before ordering again.';
    END IF;
    IF v_recent_guest_24h >= 6 THEN
      RAISE EXCEPTION 'Daily guest order limit reached for this phone/email. Please sign in to manage your orders.';
    END IF;

    NEW.user_id := NULL;
    NEW.status_step := 1;
  ELSIF NOT public.is_admin() THEN
    -- Force owner and initial workflow stage for non-admin authenticated inserts
    NEW.user_id := auth.uid();
    NEW.status_step := 1;
  END IF;

  -- NEVER allow customers or guests to choose their own tracking ID — always generate CSPRNG tracking ID
  NEW.tracking_id := public.generate_tracking_id();

  NEW.billing_address := COALESCE(NULLIF(TRIM(NEW.billing_address), ''), NEW.shipping_address);
  NEW.shipping_method := CASE WHEN LOWER(TRIM(COALESCE(NEW.shipping_method, ''))) = 'express' THEN 'express' ELSE 'standard' END;
  NEW.payment_method := COALESCE(NULLIF(LOWER(TRIM(NEW.payment_method)), ''), 'cod');

  -- 3. Authoritatively compute item prices, resolve bundles/variants, and accumulate required stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.items_json)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'Invalid order item structure.';
    END IF;

    v_id := TRIM(COALESCE(v_item->>'id', ''));
    v_raw_pid := TRIM(COALESCE(v_item->>'productId', ''));
    v_title := TRIM(COALESCE(v_item->>'title', ''));
    v_qty_raw := TRIM(COALESCE(v_item->>'quantity', ''));
    IF v_id = '' OR v_qty_raw !~ '^\d+$' THEN
      RAISE EXCEPTION 'Invalid product identifier or quantity in order.';
    END IF;

    v_qty := v_qty_raw::INTEGER;
    IF v_qty < 1 OR v_qty > 20 THEN
      RAISE EXCEPTION 'Item quantity must be between 1 and 20 per line.';
    END IF;
    v_total_units := v_total_units + v_qty;
    IF v_total_units > 50 THEN
      RAISE EXCEPTION 'Maximum 50 total units allowed per checkout order.';
    END IF;

    v_bundle_ids := NULL;
    v_resolved_pid := NULL;

    IF v_id IN ('basket-cough', 'basket-immunity', 'basket-vitality') THEN
      IF v_id = 'basket-cough' THEN
        v_title := 'Coughs & Piles Care Basket (3 Items)';
        v_unit_price := 2999;
        v_bundle_ids := ARRAY['best-1', 'best-2', 'super-1'];
      ELSIF v_id = 'basket-immunity' THEN
        v_title := 'Congrats Careen Immunity Basket (3 Items)';
        v_unit_price := 3199;
        v_bundle_ids := ARRAY['best-6', 'super-2', 'best-1'];
      ELSE
        v_title := 'Men''s Vitality & Stamina Basket (3 Items)';
        v_unit_price := 2999;
        v_bundle_ids := ARRAY['best-3', 'best-4', 'super-3'];
      END IF;

      FOREACH v_bid IN ARRAY v_bundle_ids
      LOOP
        SELECT id INTO v_prod FROM public.products WHERE id = v_bid LIMIT 1;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Bundle component product "%" is currently unavailable.', v_bid;
        END IF;
        v_cur_need := COALESCE((v_needed_stock->>v_bid)::INTEGER, 0);
        v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_bid], to_jsonb(v_cur_need + v_qty), true);
      END LOOP;

    ELSIF v_id LIKE 'custom-%' THEN
      v_bundle_sum := 0;
      v_bundle_ids := ARRAY[]::TEXT[];

      IF jsonb_typeof(v_item->'bundleItemIds') = 'array' AND jsonb_array_length(v_item->'bundleItemIds') = 3 THEN
        FOR v_bid IN SELECT jsonb_array_elements_text(v_item->'bundleItemIds')
        LOOP
          v_resolved_bid := public.resolve_catalog_product_id(v_bid);
          IF v_resolved_bid IS NULL THEN
            RAISE EXCEPTION 'Invalid product "%" in custom herbal basket.', v_bid;
          END IF;
          SELECT id, price, title INTO v_prod FROM public.products WHERE id = v_resolved_bid LIMIT 1;
          v_bundle_sum := v_bundle_sum + v_prod.price;
          v_bundle_ids := array_append(v_bundle_ids, v_prod.id);
          v_cur_need := COALESCE((v_needed_stock->>v_prod.id)::INTEGER, 0);
          v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_prod.id], to_jsonb(v_cur_need + v_qty), true);
        END LOOP;
      ELSIF POSITION(':' IN v_title) > 0 THEN
        v_title_after_colon := SUBSTRING(v_title FROM POSITION(':' IN v_title) + 1);
        FOR v_bname IN SELECT TRIM(part) FROM unnest(STRING_TO_ARRAY(v_title_after_colon, '+')) AS part
        LOOP
          IF v_bname <> '' THEN
            SELECT id, price INTO v_prod FROM public.products WHERE LOWER(TRIM(title)) = LOWER(v_bname) LIMIT 1;
            IF NOT FOUND THEN
              RAISE EXCEPTION 'Unrecognized remedy "%" in custom herbal basket.', v_bname;
            END IF;
            v_bundle_sum := v_bundle_sum + v_prod.price;
            v_bundle_ids := array_append(v_bundle_ids, v_prod.id);
            v_cur_need := COALESCE((v_needed_stock->>v_prod.id)::INTEGER, 0);
            v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_prod.id], to_jsonb(v_cur_need + v_qty), true);
          END IF;
        END LOOP;
      END IF;

      IF array_length(v_bundle_ids, 1) IS NULL OR array_length(v_bundle_ids, 1) <> 3 THEN
        RAISE EXCEPTION 'Custom herbal basket must contain 3 valid catalog remedies.';
      END IF;
      v_unit_price := ROUND(v_bundle_sum * 0.8, 0);

    ELSE
      -- Match direct product ID, explicit productId field, or QuickView composite ID (e.g. best-1-Regular...)
      v_resolved_pid := public.resolve_catalog_product_id(COALESCE(NULLIF(v_raw_pid, ''), v_id));
      IF v_resolved_pid IS NULL THEN
        RAISE EXCEPTION 'Unrecognized catalog item: %.', v_id;
      END IF;

      SELECT id, title, price, stock, sizes_json
      INTO v_prod
      FROM public.products
      WHERE id = v_resolved_pid
      LIMIT 1;

      v_title := v_prod.title;
      v_pack := LOWER(COALESCE(v_item->>'packSize', ''));
      v_first_size := COALESCE(v_prod.sizes_json->>0, 'Regular Family Bundle');
      IF (v_pack LIKE '%large%' OR v_pack LIKE '%family%')
         AND COALESCE(v_item->>'packSize', '') <> v_first_size THEN
        v_unit_price := ROUND(v_prod.price * 1.45, 0);
      ELSE
        v_unit_price := v_prod.price;
      END IF;

      v_cur_need := COALESCE((v_needed_stock->>v_prod.id)::INTEGER, 0);
      v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_prod.id], to_jsonb(v_cur_need + v_qty), true);
    END IF;

    v_subtotal := v_subtotal + (v_unit_price * v_qty);
    v_clean_items := v_clean_items || jsonb_build_array(
      jsonb_strip_nulls(
        jsonb_build_object(
          'id', v_id,
          'productId', v_resolved_pid,
          'title', v_title,
          'price', v_unit_price,
          'quantity', v_qty,
          'image', COALESCE(NULLIF(TRIM(v_item->>'image'), ''), '/assets/extracted/best_1.png'),
          'variant', NULLIF(TRIM(COALESCE(v_item->>'variant', '')), ''),
          'packSize', NULLIF(TRIM(COALESCE(v_item->>'packSize', '')), ''),
          'bundleItemIds', CASE WHEN v_bundle_ids IS NOT NULL THEN to_jsonb(v_bundle_ids) ELSE NULL END
        )
      )
    );
  END LOOP;

  -- 4. Atomic Cumulative Inventory Verification across all direct products & baskets
  FOR v_stock_key, v_stock_req IN
    SELECT key, value::INTEGER
    FROM jsonb_each_text(v_needed_stock)
    ORDER BY key ASC
  LOOP
    SELECT id, title, stock
    INTO v_prod
    FROM public.products
    WHERE id = v_stock_key
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product "%" no longer exists in catalog.', v_stock_key;
    END IF;

    IF v_prod.stock < v_stock_req THEN
      RAISE EXCEPTION 'Only % unit(s) of % remain in stock (requested % including baskets).', v_prod.stock, v_prod.title, v_stock_req;
    END IF;
  END LOOP;

  -- 5. Apply active coupon from authoritative table
  v_clean_coupon := UPPER(TRIM(COALESCE(NEW.coupon_code, '')));
  NEW.coupon_code := '';
  IF v_clean_coupon <> '' THEN
    SELECT code, type, value
    INTO v_coupon
    FROM public.coupons
    WHERE UPPER(TRIM(code)) = v_clean_coupon
      AND active = TRUE
    LIMIT 1;

    IF FOUND THEN
      NEW.coupon_code := v_coupon.code;
      IF v_coupon.type = 'percent' THEN
        v_discount := ROUND((v_subtotal * v_coupon.value) / 100.0, 0);
      ELSIF v_coupon.type = 'flat' THEN
        v_discount := LEAST(v_subtotal, ROUND(v_coupon.value, 0));
      ELSIF v_coupon.type = 'freeship' THEN
        v_free_ship := TRUE;
      END IF;
    END IF;
  END IF;

  -- 6. Compute shipping and tax from authoritative store_settings
  SELECT tax_rate, free_shipping_threshold, standard_shipping_fee, express_shipping_fee
  INTO v_settings
  FROM public.store_settings
  WHERE id = 1;

  IF NOT FOUND THEN
    v_shipping_fee := CASE
      WHEN NEW.shipping_method = 'express' THEN CASE WHEN v_free_ship THEN 0 ELSE 350 END
      WHEN v_subtotal >= 2000 OR v_free_ship THEN 0
      ELSE 200
    END;
    v_tax_amount := 0;
  ELSE
    v_shipping_fee := CASE
      WHEN NEW.shipping_method = 'express' THEN CASE WHEN v_free_ship THEN 0 ELSE v_settings.express_shipping_fee END
      WHEN v_subtotal >= v_settings.free_shipping_threshold OR v_free_ship THEN 0
      ELSE v_settings.standard_shipping_fee
    END;
    v_tax_amount := ROUND((GREATEST(0, v_subtotal - v_discount) * GREATEST(0, v_settings.tax_rate)) / 100.0, 0);
  END IF;

  v_total := GREATEST(0, v_subtotal + v_shipping_fee + v_tax_amount - v_discount);
  IF v_subtotal <= 0 OR v_total <= 0 THEN
    RAISE EXCEPTION 'Order total must be greater than zero.';
  END IF;

  -- 7. Guest duplicate-order cooldown (60 seconds for identical phone/email & total)
  IF auth.uid() IS NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.created_at > NOW() - INTERVAL '60 seconds'
        AND ABS(o.total - v_total) < 1
        AND (
          REGEXP_REPLACE(o.phone, '\D', '', 'g') = v_phone_digits
          OR (v_clean_email <> '' AND LOWER(TRIM(o.email)) = v_clean_email)
        )
    ) INTO v_dup_found;

    IF v_dup_found THEN
      RAISE EXCEPTION 'Duplicate order detected. Please wait 60 seconds before placing an identical order.';
    END IF;
  END IF;

  NEW.items_json := v_clean_items;
  NEW.subtotal := v_subtotal;
  NEW.discount_amount := v_discount;
  NEW.shipping_fee := v_shipping_fee;
  NEW.tax_amount := v_tax_amount;
  NEW.total := v_total;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_order_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sanitize_order_insert ON public.orders;
CREATE TRIGGER trg_sanitize_order_insert
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_order_insert();

-- I. Atomic Product Stock Deduction (Handles single items, composite variants, preset baskets & custom baskets)
CREATE OR REPLACE FUNCTION public.decrement_stock_on_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item JSONB;
  v_id TEXT;
  v_raw_pid TEXT;
  v_resolved_pid TEXT;
  v_qty_raw TEXT;
  v_qty INTEGER;
  v_bid TEXT;
  v_resolved_bid TEXT;
  v_preset_ids TEXT[];
  v_needed_stock JSONB := '{}'::jsonb;
  v_cur_need INTEGER;
  v_stock_key TEXT;
  v_stock_req INTEGER;
BEGIN
  IF NEW.items_json IS NULL OR jsonb_typeof(NEW.items_json) <> 'array' THEN
    RETURN NEW;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.items_json)
  LOOP
    v_id := TRIM(COALESCE(v_item->>'id', ''));
    v_raw_pid := TRIM(COALESCE(v_item->>'productId', ''));
    v_qty_raw := TRIM(COALESCE(v_item->>'quantity', '1'));
    v_qty := CASE WHEN v_qty_raw ~ '^\d+$' THEN GREATEST(1, v_qty_raw::INTEGER) ELSE 1 END;

    IF jsonb_typeof(v_item->'bundleItemIds') = 'array' AND jsonb_array_length(v_item->'bundleItemIds') > 0 THEN
      FOR v_bid IN SELECT jsonb_array_elements_text(v_item->'bundleItemIds')
      LOOP
        v_resolved_bid := public.resolve_catalog_product_id(v_bid);
        IF v_resolved_bid IS NOT NULL THEN
          v_cur_need := COALESCE((v_needed_stock->>v_resolved_bid)::INTEGER, 0);
          v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_resolved_bid], to_jsonb(v_cur_need + v_qty), true);
        END IF;
      END LOOP;
    ELSIF v_id = 'basket-cough' THEN
      v_preset_ids := ARRAY['best-1', 'best-2', 'super-1'];
      FOREACH v_bid IN ARRAY v_preset_ids
      LOOP
        v_cur_need := COALESCE((v_needed_stock->>v_bid)::INTEGER, 0);
        v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_bid], to_jsonb(v_cur_need + v_qty), true);
      END LOOP;
    ELSIF v_id = 'basket-immunity' THEN
      v_preset_ids := ARRAY['best-6', 'super-2', 'best-1'];
      FOREACH v_bid IN ARRAY v_preset_ids
      LOOP
        v_cur_need := COALESCE((v_needed_stock->>v_bid)::INTEGER, 0);
        v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_bid], to_jsonb(v_cur_need + v_qty), true);
      END LOOP;
    ELSIF v_id = 'basket-vitality' THEN
      v_preset_ids := ARRAY['best-3', 'best-4', 'super-3'];
      FOREACH v_bid IN ARRAY v_preset_ids
      LOOP
        v_cur_need := COALESCE((v_needed_stock->>v_bid)::INTEGER, 0);
        v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_bid], to_jsonb(v_cur_need + v_qty), true);
      END LOOP;
    ELSE
      v_resolved_pid := public.resolve_catalog_product_id(COALESCE(NULLIF(v_raw_pid, ''), v_id));
      IF v_resolved_pid IS NOT NULL THEN
        v_cur_need := COALESCE((v_needed_stock->>v_resolved_pid)::INTEGER, 0);
        v_needed_stock := jsonb_set(v_needed_stock, ARRAY[v_resolved_pid], to_jsonb(v_cur_need + v_qty), true);
      END IF;
    END IF;
  END LOOP;

  -- Lock and deduct in sorted product ID order to prevent deadlocks
  FOR v_stock_key, v_stock_req IN
    SELECT key, value::INTEGER
    FROM jsonb_each_text(v_needed_stock)
    ORDER BY key ASC
  LOOP
    UPDATE public.products
    SET stock = stock - v_stock_req
    WHERE id = v_stock_key
      AND stock >= v_stock_req;

    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.products WHERE id = v_stock_key) THEN
        RAISE EXCEPTION 'Insufficient stock for product % (needed % unit(s)).', v_stock_key, v_stock_req;
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_stock_on_order() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_decrement_stock ON public.orders;
CREATE TRIGGER trg_orders_decrement_stock
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE PROCEDURE public.decrement_stock_on_order();

-- J. Secure Review Submission Trigger (Exact JSONB + Basket verified-buyer match, blocks self-verification)
CREATE OR REPLACE FUNCTION public.sanitize_review_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_trusted_service_context() OR (auth.uid() IS NOT NULL AND public.is_admin()) THEN
    RETURN NEW;
  END IF;

  NEW.user_name := TRIM(COALESCE(NEW.user_name, ''));
  NEW.comment := TRIM(COALESCE(NEW.comment, ''));

  IF LENGTH(NEW.user_name) < 2 OR LENGTH(NEW.user_name) > 80 THEN
    RAISE EXCEPTION 'Reviewer name must be between 2 and 80 characters.';
  END IF;

  IF LENGTH(NEW.comment) < 4 OR LENGTH(NEW.comment) > 1500 THEN
    RAISE EXCEPTION 'Review comment must be between 4 and 1500 characters.';
  END IF;

  NEW.user_id := auth.uid();
  NEW.rating := LEAST(5, GREATEST(1, COALESCE(NEW.rating, 5)));

  -- Verify exact product_id inside authenticated customer's past orders (direct, variant, or herbal basket)
  IF auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.user_id = auth.uid()
      AND jsonb_typeof(o.items_json) = 'array'
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(o.items_json) AS elem
        WHERE elem->>'id' = NEW.product_id
           OR elem->>'productId' = NEW.product_id
           OR (jsonb_typeof(elem->'bundleItemIds') = 'array' AND elem->'bundleItemIds' ? NEW.product_id)
      )
  ) THEN
    NEW.verified := TRUE;
  ELSE
    NEW.verified := FALSE;
  END IF;

  NEW.created_at := TO_CHAR(NOW(), 'Mon DD, YYYY');
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_review_submission() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sanitize_review ON public.reviews;
CREATE TRIGGER trg_sanitize_review
  BEFORE INSERT ON public.reviews
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_review_submission();

-- K. Auto-recalculate Product Average Rating & Review Count (Zero fake fallback rating)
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
  PERFORM set_config('km.recalc_rating', '1', true);
  UPDATE public.products
  SET
    rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM public.reviews WHERE product_id = target_id), 0.0),
    reviews_count = (SELECT COUNT(*)::integer FROM public.reviews WHERE product_id = target_id)
  WHERE id = target_id;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_product_rating() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_recalculate_rating ON public.reviews;
CREATE TRIGGER trg_recalculate_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE PROCEDURE public.recalculate_product_rating();

-- L. Sanitize Newsletter Subscriptions (Email validation + anti-spam velocity cap)
CREATE OR REPLACE FUNCTION public.sanitize_newsletter_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_recent_5m INTEGER := 0;
  v_recent_1h INTEGER := 0;
BEGIN
  IF public.is_trusted_service_context() THEN
    NEW.email := LOWER(TRIM(COALESCE(NEW.email, '')));
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(940160902);

  NEW.email := LOWER(TRIM(COALESCE(NEW.email, '')));
  IF LENGTH(NEW.email) < 5 OR LENGTH(NEW.email) > 254 OR NEW.email ~ '[\r\n]' OR NEW.email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please enter a valid email address.';
  END IF;

  -- Ignore harmless repeat subscriptions cleanly without inflating burst counters
  IF EXISTS (SELECT 1 FROM public.newsletter n WHERE LOWER(TRIM(n.email)) = NEW.email) THEN
    RETURN NULL;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE n.created_at > NOW() - INTERVAL '5 minutes')::INTEGER,
    COUNT(*) FILTER (WHERE n.created_at > NOW() - INTERVAL '1 hour')::INTEGER
  INTO v_recent_5m, v_recent_1h
  FROM public.newsletter n;

  IF v_recent_5m >= 15 OR v_recent_1h >= 60 THEN
    RAISE EXCEPTION 'Newsletter signups are temporarily busy. Please try again in a few minutes.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_newsletter_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sanitize_newsletter ON public.newsletter;
CREATE TRIGGER trg_sanitize_newsletter
  BEFORE INSERT ON public.newsletter
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_newsletter_insert();

-- L2. Sanitize Hakeem Consultations (Input validation + per-contact/global anti-spam rate limiting)
CREATE OR REPLACE FUNCTION public.sanitize_consultation_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_phone_digits TEXT;
  v_clean_email TEXT;
  v_recent_global_5m INTEGER := 0;
  v_recent_contact_15m INTEGER := 0;
  v_recent_contact_24h INTEGER := 0;
  v_cooldown BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() OR (auth.uid() IS NOT NULL AND public.is_admin()) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(940160903);

  NEW.patient_name := TRIM(COALESCE(NEW.patient_name, ''));
  NEW.phone := TRIM(COALESCE(NEW.phone, ''));
  NEW.email := TRIM(COALESCE(NEW.email, ''));
  NEW.age_city := LEFT(TRIM(COALESCE(NEW.age_city, '')), 120);
  NEW.concern := TRIM(COALESCE(NEW.concern, ''));

  v_phone_digits := REGEXP_REPLACE(NEW.phone, '\D', '', 'g');
  v_clean_email := LOWER(NEW.email);

  IF LENGTH(NEW.patient_name) < 2 OR LENGTH(NEW.patient_name) > 120 THEN
    RAISE EXCEPTION 'Patient name must be between 2 and 120 characters.';
  END IF;
  IF LENGTH(v_phone_digits) < 7 OR LENGTH(v_phone_digits) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid phone or WhatsApp number.';
  END IF;
  IF LENGTH(NEW.concern) < 4 OR LENGTH(NEW.concern) > 2000 THEN
    RAISE EXCEPTION 'Consultation concern must be between 4 and 2000 characters.';
  END IF;
  IF LENGTH(v_clean_email) > 254 OR (v_clean_email <> '' AND v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN
    RAISE EXCEPTION 'Please enter a valid email address.';
  END IF;

  IF auth.uid() IS NULL THEN
    SELECT COUNT(*)::INTEGER
    INTO v_recent_global_5m
    FROM public.consultations c
    WHERE c.user_id IS NULL
      AND c.created_at > NOW() - INTERVAL '5 minutes';

    IF v_recent_global_5m >= 15 THEN
      RAISE EXCEPTION 'Consultation submissions are temporarily busy. Please try again in a few minutes.';
    END IF;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE c.created_at > NOW() - INTERVAL '15 minutes')::INTEGER,
    COUNT(*) FILTER (WHERE c.created_at > NOW() - INTERVAL '24 hours')::INTEGER,
    BOOL_OR(c.created_at > NOW() - INTERVAL '60 seconds')
  INTO v_recent_contact_15m, v_recent_contact_24h, v_cooldown
  FROM public.consultations c
  WHERE (
    REGEXP_REPLACE(c.phone, '\D', '', 'g') = v_phone_digits
    OR (v_clean_email <> '' AND LOWER(TRIM(c.email)) = v_clean_email)
  );

  IF COALESCE(v_cooldown, FALSE) THEN
    RAISE EXCEPTION 'Please wait 60 seconds before sending another consultation request.';
  END IF;
  IF v_recent_contact_15m >= 2 THEN
    RAISE EXCEPTION 'Too many consultation requests sent recently. Please wait 15 minutes.';
  END IF;
  IF v_recent_contact_24h >= 5 THEN
    RAISE EXCEPTION 'Daily consultation submission limit reached for this phone or email.';
  END IF;

  NEW.user_id := auth.uid();
  NEW.status := 'pending';
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_consultation_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sanitize_consultation ON public.consultations;
CREATE TRIGGER trg_sanitize_consultation
  BEFORE INSERT ON public.consultations
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_consultation_insert();

-- L3. Authoritative Guest/Customer Order Placement RPC (Returns server-generated CSPRNG trackingId safely without exposing orders SELECT to anon)
DROP FUNCTION IF EXISTS public.place_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB);
CREATE OR REPLACE FUNCTION public.place_order(
  p_customer_name TEXT,
  p_phone TEXT,
  p_email TEXT DEFAULT '',
  p_shipping_address TEXT DEFAULT '',
  p_billing_address TEXT DEFAULT '',
  p_shipping_method TEXT DEFAULT 'standard',
  p_payment_method TEXT DEFAULT 'cod',
  p_coupon_code TEXT DEFAULT '',
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  PERFORM set_config('km.from_place_order', '1', true);

  INSERT INTO public.orders (
    tracking_id,
    user_id,
    customer_name,
    email,
    phone,
    shipping_address,
    billing_address,
    shipping_method,
    payment_method,
    coupon_code,
    items_json,
    status_step
  )
  VALUES (
    '',
    auth.uid(),
    COALESCE(p_customer_name, ''),
    COALESCE(p_email, ''),
    COALESCE(p_phone, ''),
    COALESCE(p_shipping_address, ''),
    COALESCE(p_billing_address, ''),
    COALESCE(p_shipping_method, 'standard'),
    COALESCE(p_payment_method, 'cod'),
    COALESCE(p_coupon_code, ''),
    COALESCE(p_items, '[]'::jsonb),
    1
  )
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'trackingId', v_order.tracking_id,
    'customerName', v_order.customer_name,
    'email', v_order.email,
    'phone', v_order.phone,
    'address', v_order.shipping_address,
    'billingAddress', v_order.billing_address,
    'paymentMethod', v_order.payment_method,
    'subtotal', v_order.subtotal,
    'shippingFee', v_order.shipping_fee,
    'taxAmount', v_order.tax_amount,
    'discountAmount', v_order.discount_amount,
    'couponCode', v_order.coupon_code,
    'total', v_order.total,
    'items', v_order.items_json,
    'statusStep', v_order.status_step,
    'createdAt', TO_CHAR(v_order.created_at, 'Mon DD, YYYY')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated, service_role;

-- M. Strict Privacy-Gated Order Tracking RPC
-- Anonymous / non-owner callers MUST provide matching order phone digits or email (p_verifier).
-- Unverified callers receive NULL (zero customer names, addresses, prices, or purchased items leaked).
DROP FUNCTION IF EXISTS public.track_order(TEXT);
DROP FUNCTION IF EXISTS public.track_order(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.track_order(p_tracking_id TEXT, p_verifier TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order RECORD;
  v_clean_id TEXT;
  v_is_owner_or_admin BOOLEAN := FALSE;
  v_verifier_clean TEXT;
  v_verifier_digits TEXT;
  v_order_digits TEXT;
  v_email_match BOOLEAN := FALSE;
  v_phone_match BOOLEAN := FALSE;
  v_first_name TEXT;
  v_masked_name TEXT;
  v_addr_parts TEXT[];
  v_masked_address TEXT;
BEGIN
  v_clean_id := REGEXP_REPLACE(UPPER(TRIM(COALESCE(p_tracking_id, ''))), '-[123]$', '');
  IF v_clean_id = '' OR v_clean_id !~ '^KM-[A-Z0-9-]+$' THEN
    RETURN NULL;
  END IF;

  SELECT
    tracking_id,
    user_id,
    customer_name,
    email,
    phone,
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

  v_is_owner_or_admin := (
    auth.uid() IS NOT NULL AND (v_order.user_id = auth.uid() OR public.is_admin())
  );

  IF NOT v_is_owner_or_admin THEN
    v_verifier_clean := LOWER(TRIM(COALESCE(p_verifier, '')));
    v_verifier_digits := REGEXP_REPLACE(COALESCE(p_verifier, ''), '\D', '', 'g');
    v_order_digits := REGEXP_REPLACE(COALESCE(v_order.phone, ''), '\D', '', 'g');

    v_email_match := (
      v_verifier_clean <> ''
      AND COALESCE(TRIM(v_order.email), '') <> ''
      AND LOWER(TRIM(v_order.email)) = v_verifier_clean
    );

    v_phone_match := (
      LENGTH(v_verifier_digits) >= 7
      AND v_order_digits <> ''
      AND (
        v_order_digits = v_verifier_digits
        OR (
          LENGTH(v_order_digits) >= 10
          AND LENGTH(v_verifier_digits) >= 10
          AND RIGHT(v_order_digits, 10) = RIGHT(v_verifier_digits, 10)
        )
      )
    );

    IF NOT (v_email_match OR v_phone_match) THEN
      RETURN NULL;
    END IF;
  END IF;

  IF v_is_owner_or_admin THEN
    v_masked_name := v_order.customer_name;
    v_masked_address := v_order.shipping_address;
  ELSE
    v_first_name := SPLIT_PART(TRIM(v_order.customer_name), ' ', 1);
    v_masked_name := CASE
      WHEN v_first_name <> '' THEN v_first_name || ' ***'
      ELSE 'Verified Customer'
    END;

    v_addr_parts := STRING_TO_ARRAY(TRIM(v_order.shipping_address), ',');
    v_masked_address := CASE
      WHEN ARRAY_LENGTH(v_addr_parts, 1) >= 2 THEN TRIM(v_addr_parts[ARRAY_LENGTH(v_addr_parts, 1) - 1]) || ', ' || TRIM(v_addr_parts[ARRAY_LENGTH(v_addr_parts, 1)])
      ELSE 'Protected Destination (Verified)'
    END;
  END IF;

  RETURN jsonb_build_object(
    'trackingId', v_order.tracking_id,
    'customerName', v_masked_name,
    'address', v_masked_address,
    'total', v_order.total,
    'items', v_order.items_json,
    'statusStep', v_order.status_step,
    'createdAt', TO_CHAR(v_order.created_at, 'Mon DD, YYYY'),
    'verified', TRUE
  );
END;
$$;

REVOKE ALL ON FUNCTION public.track_order(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_order(TEXT, TEXT) TO anon, authenticated, service_role;

-- N. High-Entropy Guest Cart Session Validation (32+ char URL-safe random tokens only)
CREATE OR REPLACE FUNCTION public.get_cart_session_header()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN TRIM(COALESCE((NULLIF(current_setting('request.headers', true), '')::jsonb)->>'x-cart-session', '')) ~ '^[A-Za-z0-9_-]{32,128}$'
    THEN TRIM((NULLIF(current_setting('request.headers', true), '')::jsonb)->>'x-cart-session')
    ELSE '__unmatched_cart_session__'
  END;
$$;

REVOKE ALL ON FUNCTION public.get_cart_session_header() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_cart_session_header() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sanitize_cart_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_trusted_service_context() THEN
    RETURN NEW;
  END IF;

  NEW.session_key := TRIM(COALESCE(NEW.session_key, ''));
  IF NEW.session_key !~ '^[A-Za-z0-9_-]{32,128}$' THEN
    RAISE EXCEPTION 'Invalid cart session token: high-entropy token (32+ characters) required.';
  END IF;

  IF NEW.items_json IS NULL OR jsonb_typeof(NEW.items_json) <> 'array' OR jsonb_array_length(NEW.items_json) > 50 THEN
    RAISE EXCEPTION 'Cart items payload must be a JSON array with at most 50 entries.';
  END IF;

  IF auth.uid() IS NULL THEN
    NEW.user_id := NULL;
  ELSIF NOT public.is_admin() THEN
    NEW.user_id := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_cart_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sanitize_cart ON public.carts;
CREATE TRIGGER trg_sanitize_cart
  BEFORE INSERT OR UPDATE ON public.carts
  FOR EACH ROW EXECUTE PROCEDURE public.sanitize_cart_mutation();

-- O. Public-safe boolean check for whether an Admin account has already been configured
-- Returns ONLY a boolean (never exposes admin emails, UUIDs, or hashes)
CREATE OR REPLACE FUNCTION public.get_admin_status()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    EXISTS (SELECT 1 FROM public.users WHERE role = 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.admin_config
      WHERE id = 1
        AND (COALESCE(passcode_hash, '') <> '' OR admin_user_id IS NOT NULL)
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_admin_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_status() TO anon, authenticated, service_role;

-- ==============================================================================
-- 6. AUDITED TABLE GRANTS & ROW LEVEL SECURITY (RLS) POLICIES ACROSS ALL 15 TABLES
-- ==============================================================================

-- Least-privilege table & sequence privileges before RLS evaluation
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.admin_config, public.sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

GRANT SELECT ON public.products, public.homepage_sections, public.store_settings, public.coupons, public.reviews, public.store_videos TO anon, authenticated;
GRANT INSERT ON public.orders, public.reviews, public.newsletter, public.consultations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.carts TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.users, public.addresses, public.wishlist, public.orders, public.consultations TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products, public.homepage_sections, public.store_settings, public.coupons, public.reviews, public.store_videos TO authenticated;
GRANT SELECT, DELETE ON public.newsletter TO authenticated;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.orders_id_seq, public.reviews_id_seq, public.consultations_id_seq TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.addresses_id_seq TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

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
ALTER TABLE public.store_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- 1. USERS: No anon access; No self-insert; Own profile read/update only; Admin full management
  DROP POLICY IF EXISTS "Users view own profile" ON public.users;
  CREATE POLICY "Users view own profile" ON public.users
    FOR SELECT TO authenticated
    USING (auth.uid() = id OR public.is_admin());

  DROP POLICY IF EXISTS "Users update own profile" ON public.users;
  CREATE POLICY "Users update own profile" ON public.users
    FOR UPDATE TO authenticated
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

  DROP POLICY IF EXISTS "Admin insert users" ON public.users;
  CREATE POLICY "Admin insert users" ON public.users
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete users" ON public.users;
  CREATE POLICY "Admin delete users" ON public.users
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 2. SESSIONS: Strictly service_role / SQL Editor only (never expose session tokens to anon or authenticated clients)
  DROP POLICY IF EXISTS "Users manage own sessions" ON public.sessions;
  DROP POLICY IF EXISTS "Users view own sessions" ON public.sessions;
  DROP POLICY IF EXISTS "Users delete own sessions" ON public.sessions;
  DROP POLICY IF EXISTS "Admin manage sessions" ON public.sessions;
  DROP POLICY IF EXISTS "Service role manage sessions" ON public.sessions;
  CREATE POLICY "Service role manage sessions" ON public.sessions
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

  -- 3. ADMIN CONFIG: Strictly trusted service_role / SQL Editor only (zero anon/authenticated access)
  DROP POLICY IF EXISTS "Admin manage admin_config" ON public.admin_config;
  DROP POLICY IF EXISTS "Service role manage admin_config" ON public.admin_config;
  CREATE POLICY "Service role manage admin_config" ON public.admin_config
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

  -- 4. PRODUCTS: Public catalog read; Verified Admin writes only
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

  -- 5. HOMEPAGE SECTIONS: Public read; Verified Admin writes only
  DROP POLICY IF EXISTS "Public read homepage_sections" ON public.homepage_sections;
  CREATE POLICY "Public read homepage_sections" ON public.homepage_sections
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin manage homepage_sections" ON public.homepage_sections;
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

  -- 6. STORE SETTINGS: Public read; Verified Admin writes only
  DROP POLICY IF EXISTS "Public read store_settings" ON public.store_settings;
  CREATE POLICY "Public read store_settings" ON public.store_settings
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin manage store_settings" ON public.store_settings;
  DROP POLICY IF EXISTS "Admin insert store_settings" ON public.store_settings;
  CREATE POLICY "Admin insert store_settings" ON public.store_settings
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin update store_settings" ON public.store_settings;
  CREATE POLICY "Admin update store_settings" ON public.store_settings
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete store_settings" ON public.store_settings;
  CREATE POLICY "Admin delete store_settings" ON public.store_settings
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 7. COUPONS: Public reads active coupons only (split anon vs authenticated so anon never invokes is_admin); Admin manages all
  DROP POLICY IF EXISTS "Public read active coupons" ON public.coupons;
  DROP POLICY IF EXISTS "Anon read active coupons" ON public.coupons;
  CREATE POLICY "Anon read active coupons" ON public.coupons
    FOR SELECT TO anon
    USING (active = true);

  DROP POLICY IF EXISTS "Authenticated read coupons" ON public.coupons;
  CREATE POLICY "Authenticated read coupons" ON public.coupons
    FOR SELECT TO authenticated
    USING (active = true OR public.is_admin());

  DROP POLICY IF EXISTS "Admin manage coupons" ON public.coupons;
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

  -- 8. ADDRESSES: Strictly owner or Admin
  DROP POLICY IF EXISTS "Users manage own addresses" ON public.addresses;
  CREATE POLICY "Users manage own addresses" ON public.addresses
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  -- 9. ORDERS: Zero anon SELECT (use track_order RPC); Trigger validates/anti-spams; Split anon/auth INSERT; Owner/Admin SELECT only
  DROP POLICY IF EXISTS "Public checkout insert orders" ON public.orders;
  DROP POLICY IF EXISTS "Anon checkout insert orders" ON public.orders;
  CREATE POLICY "Anon checkout insert orders" ON public.orders
    FOR INSERT TO anon
    WITH CHECK (auth.uid() IS NULL AND user_id IS NULL);

  DROP POLICY IF EXISTS "Authenticated checkout insert orders" ON public.orders;
  CREATE POLICY "Authenticated checkout insert orders" ON public.orders
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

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

  -- 10. REVIEWS: Public read; Trigger verifies ownership & buyer status; Split anon/auth INSERT; Admin moderates
  DROP POLICY IF EXISTS "Public read reviews" ON public.reviews;
  CREATE POLICY "Public read reviews" ON public.reviews
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Users insert reviews" ON public.reviews;
  DROP POLICY IF EXISTS "Anon insert reviews" ON public.reviews;
  CREATE POLICY "Anon insert reviews" ON public.reviews
    FOR INSERT TO anon
    WITH CHECK (auth.uid() IS NULL AND user_id IS NULL);

  DROP POLICY IF EXISTS "Authenticated insert reviews" ON public.reviews;
  CREATE POLICY "Authenticated insert reviews" ON public.reviews
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

  DROP POLICY IF EXISTS "Admin update reviews" ON public.reviews;
  CREATE POLICY "Admin update reviews" ON public.reviews
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete reviews" ON public.reviews;
  CREATE POLICY "Admin delete reviews" ON public.reviews
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 11. WISHLIST: Strictly owner or Admin
  DROP POLICY IF EXISTS "Users manage own wishlist" ON public.wishlist;
  CREATE POLICY "Users manage own wishlist" ON public.wishlist
    FOR ALL TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

  -- 12. CARTS: Strictly scoped to authenticated owner or 32+ char high-entropy guest x-cart-session header
  DROP POLICY IF EXISTS "Users manage own cart" ON public.carts;
  DROP POLICY IF EXISTS "Authenticated manage own cart" ON public.carts;
  CREATE POLICY "Authenticated manage own cart" ON public.carts
    FOR ALL TO authenticated
    USING (
      auth.uid() = user_id
      OR (
        user_id IS NULL
        AND session_key <> '__unmatched_cart_session__'
        AND session_key = public.get_cart_session_header()
      )
      OR public.is_admin()
    )
    WITH CHECK (
      (
        auth.uid() = user_id
        AND session_key ~ '^[A-Za-z0-9_-]{32,128}$'
      )
      OR public.is_admin()
    );

  DROP POLICY IF EXISTS "Guest manage own session cart" ON public.carts;
  CREATE POLICY "Guest manage own session cart" ON public.carts
    FOR ALL TO anon
    USING (
      user_id IS NULL
      AND session_key <> '__unmatched_cart_session__'
      AND session_key = public.get_cart_session_header()
    )
    WITH CHECK (
      user_id IS NULL
      AND session_key <> '__unmatched_cart_session__'
      AND session_key = public.get_cart_session_header()
    );

  -- 13. NEWSLETTER: Valid email insert only; Admin-only read/delete
  DROP POLICY IF EXISTS "Public subscribe newsletter" ON public.newsletter;
  CREATE POLICY "Public subscribe newsletter" ON public.newsletter
    FOR INSERT TO anon, authenticated
    WITH CHECK (email IS NOT NULL AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

  DROP POLICY IF EXISTS "Admin read newsletter" ON public.newsletter;
  CREATE POLICY "Admin read newsletter" ON public.newsletter
    FOR SELECT TO authenticated
    USING (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete newsletter" ON public.newsletter;
  CREATE POLICY "Admin delete newsletter" ON public.newsletter
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 14. STORE VIDEOS: Public showcase read; Admin writes only
  DROP POLICY IF EXISTS "Public read store_videos" ON public.store_videos;
  CREATE POLICY "Public read store_videos" ON public.store_videos
    FOR SELECT TO anon, authenticated
    USING (true);

  DROP POLICY IF EXISTS "Admin insert store_videos" ON public.store_videos;
  CREATE POLICY "Admin insert store_videos" ON public.store_videos
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin update store_videos" ON public.store_videos;
  CREATE POLICY "Admin update store_videos" ON public.store_videos
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete store_videos" ON public.store_videos;
  CREATE POLICY "Admin delete store_videos" ON public.store_videos
    FOR DELETE TO authenticated
    USING (public.is_admin());

  -- 15. CONSULTATIONS: Split anon/auth INSERT (trigger locks status='pending'); Owner & Admin read; Admin update/delete
  DROP POLICY IF EXISTS "Public submit consultations" ON public.consultations;
  DROP POLICY IF EXISTS "Anon submit consultations" ON public.consultations;
  CREATE POLICY "Anon submit consultations" ON public.consultations
    FOR INSERT TO anon
    WITH CHECK (
      COALESCE(TRIM(patient_name), '') <> ''
      AND LENGTH(REGEXP_REPLACE(COALESCE(phone, ''), '\D', '', 'g')) >= 7
      AND COALESCE(TRIM(concern), '') <> ''
      AND auth.uid() IS NULL
      AND user_id IS NULL
    );

  DROP POLICY IF EXISTS "Authenticated submit consultations" ON public.consultations;
  CREATE POLICY "Authenticated submit consultations" ON public.consultations
    FOR INSERT TO authenticated
    WITH CHECK (
      COALESCE(TRIM(patient_name), '') <> ''
      AND LENGTH(REGEXP_REPLACE(COALESCE(phone, ''), '\D', '', 'g')) >= 7
      AND COALESCE(TRIM(concern), '') <> ''
      AND (user_id = auth.uid() OR public.is_admin())
    );

  DROP POLICY IF EXISTS "Users or admin read consultations" ON public.consultations;
  CREATE POLICY "Users or admin read consultations" ON public.consultations
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

  DROP POLICY IF EXISTS "Admin update consultations" ON public.consultations;
  CREATE POLICY "Admin update consultations" ON public.consultations
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Admin delete consultations" ON public.consultations;
  CREATE POLICY "Admin delete consultations" ON public.consultations
    FOR DELETE TO authenticated
    USING (public.is_admin());
END $$;

-- ==============================================================================
-- 6B. SUPABASE STORAGE BUCKET & RLS POLICIES (PRODUCT IMAGES)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

DO $$
BEGIN
  DROP POLICY IF EXISTS "Public read product-images" ON storage.objects;
  CREATE POLICY "Public read product-images" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id = 'product-images');

  DROP POLICY IF EXISTS "Admin upload product-images" ON storage.objects;
  CREATE POLICY "Admin upload product-images" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

  DROP POLICY IF EXISTS "Admin update product-images" ON storage.objects;
  CREATE POLICY "Admin update product-images" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'product-images' AND public.is_admin())
    WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

  DROP POLICY IF EXISTS "Admin delete product-images" ON storage.objects;
  CREATE POLICY "Admin delete product-images" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'product-images' AND public.is_admin());
END $$;

-- ==============================================================================
-- 7. NON-DESTRUCTIVE IDEMPOTENT SEEDING & DEMO CLEANUP (PRESERVES ALL LIVE DATA)
-- ==============================================================================

-- Initialize empty admin_config row only if absent (never overwrites existing claimed config)
INSERT INTO public.admin_config (id, admin_user_id, admin_email, passcode_hash, claimed_at, reset_token_hash, reset_expires_at)
VALUES (1, NULL, '', '', '', '', 0)
ON CONFLICT (id) DO NOTHING;

-- Backfill admin_user_id non-destructively if an existing administrator already exists
UPDATE public.admin_config ac
SET admin_user_id = u.id,
    admin_email = LOWER(TRIM(u.email))
FROM public.users u
WHERE ac.id = 1
  AND ac.admin_user_id IS NULL
  AND u.role = 'admin';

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
  ('KARAR20', 'percent', 20, true),
  ('KARAR200', 'flat', 200, true),
  ('FREESHIP', 'freeship', 200, true)
ON CONFLICT (code) DO NOTHING;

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
  ('videos', 'Herbal Video Showcase', 'Karar Matab Video Showcase', true, 12),
  ('upcoming', 'Upcoming Formulations', 'Upcoming Herbal Formulations', true, 13),
  ('social', 'Instagram / Social Gallery', 'Karar Matab Community & Botanical Moments', true, 14)
ON CONFLICT (id) DO NOTHING;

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
    899, 1000, 34, 8, 0.0, 0,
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
    1349, 1500, 28, 8, 0.0, 0,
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
    799, 1000, 6, 8, 0.0, 0,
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
    799, 1100, 19, 8, 0.0, 0,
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
    949, 1100, 5, 8, 0.0, 0,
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
    1199, 1500, 42, 8, 0.0, 0,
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
    749, 1499, 22, 8, 0.0, 0,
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
    549, 1000, 30, 8, 0.0, 0,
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
    1199, 1999, 15, 8, 0.0, 0,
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
    1999, 2800, 18, 8, 0.0, 0,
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
    1999, 2750, 22, 8, 0.0, 0,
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
    1999, 2650, 14, 8, 0.0, 0,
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
    1000, 1250, 25, 8, 0.0, 0,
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
    1000, 1200, 31, 8, 0.0, 0,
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
    1000, 1200, 27, 8, 0.0, 0,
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
    1000, 1250, 4, 8, 0.0, 0,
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
    1000, 1300, 21, 8, 0.0, 0,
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
    1000, 1350, 36, 8, 0.0, 0,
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
    1000, 1200, 24, 8, 0.0, 0,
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
    1000, 1250, 19, 8, 0.0, 0,
    '/assets/extracted/buyagain_4.png', '["/assets/extracted/buyagain_4.png"]'::jsonb, '', 'Add to Cart',
    'Gentle blood-purifying Unani herbal paste with neem and chirayta (includes Mizaj Diet PDF Guide).',
    'Blood-purifying herbal paste + wellness guide.',
    'Neem Leaf, Chirayta, Shahtra, Unab',
    '["Category: Blood Purifiers"]'::jsonb,
    '["Regular Family Bundle", "Large Value Bundle"]'::jsonb, '["Natural Botanical", "Classical Glass Jar"]'::jsonb, '[]'::jsonb,
    false, false, true, false, false, false
  )
ON CONFLICT (id) DO NOTHING;

-- Remove only legacy unowned synthetic demo seed testimonials (zero real reviews touched)
DELETE FROM public.reviews
WHERE user_id IS NULL
  AND (
    (id = 1 AND user_name = 'Hafiz Usman' AND comment = 'Joshanda syrup worked wonderfully for seasonal throat soreness within 2 days.')
    OR (id = 2 AND user_name = 'Ayesha Siddiqui' AND comment = 'Digestive Plus powder relieved post-meal bloating without any harsh side effects.')
    OR (id = 3 AND user_name = 'Tariq Mahmood' AND comment = 'My parents use Joint Care capsules daily—great flexibility and fast COD delivery.')
    OR (id = 4 AND user_name = 'Sanaullah Khan' AND comment = 'Pure Sidr & Herbal Majoon tastes authentic and boosts morning stamina.')
  );

-- Recalculate ALL products' ratings & review counts strictly from genuine rows in public.reviews
-- Eliminates any legacy seeded fake ratings (e.g. 4.8 / 500) while preserving real review stats
DO $$
BEGIN
  PERFORM set_config('km.recalc_rating', '1', true);
  UPDATE public.products p
  SET
    rating = COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM public.reviews r WHERE r.product_id = p.id), 0.0),
    reviews_count = COALESCE((SELECT COUNT(*)::integer FROM public.reviews r WHERE r.product_id = p.id), 0);
END $$;

SELECT setval(pg_get_serial_sequence('public.addresses', 'id'), COALESCE(max(id), 0) + 1, false) FROM public.addresses;
SELECT setval(pg_get_serial_sequence('public.orders', 'id'), COALESCE(max(id), 0) + 1, false) FROM public.orders;
SELECT setval(pg_get_serial_sequence('public.reviews', 'id'), COALESCE(max(id), 0) + 1, false) FROM public.reviews;
SELECT setval(pg_get_serial_sequence('public.consultations', 'id'), COALESCE(max(id), 0) + 1, false) FROM public.consultations;

-- ==============================================================================
-- 8. ENABLE SUPABASE REALTIME FOR LIVE ADMIN -> STOREFRONT UPDATES
-- ==============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['products', 'homepage_sections', 'store_settings', 'coupons', 'reviews', 'store_videos']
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
-- END OF SCRIPT — KARAR MATAB SUPABASE SCHEMA AUDITED & READY
-- ==============================================================================
