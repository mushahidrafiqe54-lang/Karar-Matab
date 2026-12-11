# Security Summary

This audit hardened **Karar Matab Unani Herbal Care** across the Version 7.0 Supabase SQL migration (`/supabase-schema.sql`), the Express backend (`/server/app.ts` and `/server/db.ts`), and the React frontend (`/src/`), preserving all 15 database tables, custom herbal basket functionality, existing user accounts, and live storefront data.

| Area | Hardening Applied |
| :--- | :--- |
| **Order Tracking Privacy** | Replaced unauthenticated 1-argument `track_order(TEXT)` with verified `track_order(p_tracking_id TEXT, p_verifier TEXT DEFAULT NULL)` in SQL and updated `/api/orders/track`, `/api/orders/track/:trackingId`, and `/api/orders/track/message`. Non-owner lookups now require matching order phone digits or checkout email (`404` / `NULL` otherwise) and mask guest full name and street address. |
| **Unpredictable Tracking IDs** | Replaced sequential `KM-10001`-style order numbers with server-generated 64-bit CSPRNG IDs (`KM-` + 16 hex characters via `gen_random_bytes(8)` in SQL and `crypto.randomBytes(8)` in Express). Trigger `sanitize_order_insert()` overwrites any client-supplied tracking ID. |
| **Genuine Product Ratings** | Removed all seeded `4.8` placeholder ratings and review counts (`128`–`500`) across SQL, server seed/serializers, and client catalog/UI. Added trigger `protect_product_rating_stats()` so `products.rating` and `reviews_count` default to `0.0` / `0` and update strictly from verified rows in `public.reviews`. |
| **High-Entropy Guest Carts** | Upgraded guest cart tokens in `src/App.tsx` to `km_` + 48 hex chars via `window.crypto.getRandomValues` (automatically rotating short legacy keys) and enforced `^[A-Za-z0-9_-]{32,128}$` + max 50 items across SQL triggers/RLS (`carts`) and Express `/api/cart/:sessionKey`. |
| **Anti-Spam Rate Limits** | Added advisory-lock-serialized SQL triggers (`sanitize_order_insert`, `sanitize_newsletter_insert`, `sanitize_consultation_insert`) plus Express sliding-window IP/contact rate limits and strict input validation on checkout, tracking, order messaging, newsletter, and Hakeem consultation endpoints. |
| **Session Secret & DB Token Protection** | Stripped `supaToken` and `supaRefreshToken` from client-facing `km.` JWT payloads (moved to server-only bounded session vault keyed by opaque `sid`), stored SHA-256 token digests in local/Postgres `sessions` (`token_hash` trigger), and locked `public.sessions` and `public.admin_config` strictly to `service_role`. |
| **Least-Privilege Schema & Admin Setup** | Revoked `PUBLIC`, `anon`, and `authenticated` table/sequence privileges before granting narrow role-based permissions, preserved explicit `UUID`-based service-role admin provisioning (`claim_admin_portal(UUID, TEXT)`), added missing column migrations across all 15 tables, and placed guest `orders` writes behind `place_order(...)` RPC so `anon` never gets `SELECT` on `orders`. |

---

## PoC Verification

All checks below were executed after the final code changes (`compile_applet` + `lint_applet` passed with 0 errors):

1. **Guest Cart Entropy & Size Bounds (`GET/PUT /api/cart/:sessionKey`)**
   - Sent a short predictable token (`GET /api/cart/km-short123`) -> returned `400 Bad Request`.
   - Sent a CSPRNG 51-char token (`km_<48 hex>`) -> `PUT` and `GET` returned `200 OK`; submitting 51 line items returned `400 Bad Request`.
2. **Order Tracking Verification & PII Masking (`GET/POST /api/orders/track`, `POST /api/orders/track/message`)**
   - Unverified `GET /api/orders/track/<trackingId>` returned `404`.
   - Wrong phone verifier on `POST /api/orders/track` and `POST /api/orders/track/message` returned `404`.
   - Matching checkout phone returned `200 OK` with `verified: true`, masked guest surname (`Salman ***`), and masked street address (`Model Town, Lahore`).
3. **Anti-Spam Rate Limiting (`POST /api/newsletter`, `POST /api/consultations`)**
   - Malformed email on `/api/newsletter` returned `400`; repeated bursts triggered `429 Too Many Requests`.
   - Rapid bursts on `/api/consultations` triggered `429 Too Many Requests`.
4. **Genuine Ratings & Zero Fake Seed Stats**
   - Inspected all 20 seeded products in local `server/db.ts`: every product starts at `rating: 0` and `reviews_count: 0`. Verified `supabase-schema.sql` recalculates existing products atomically from `public.reviews`.
5. **Session Token Redaction, Hashing & Revocation (`POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`)**
   - Decoded issued `km.` token payload -> confirmed `supaToken` and `supaRefreshToken` are absent.
   - Queried `sessions` -> confirmed raw bearer tokens are absent and only SHA-256 digests are persisted.
   - Logged out via `/api/auth/logout` -> subsequent `/api/auth/me` with the revoked token returned `401`.
6. **Static SQL & Client Bundle Audit**
   - Confirmed `Version: 7.0` in `/supabase-schema.sql`, `DROP FUNCTION IF EXISTS public.track_order(TEXT);`, `place_order` RPC, `gen_random_bytes(8)` CSPRNG tracking IDs, `service_role`-only grants/policies on `admin_config` and `sessions`, sequence privilege revocations, all 15 tables with RLS enabled, and zero `service_role` or `supaToken` references in `src/`.

> **Note on Remote Supabase Execution:** Local TypeScript builds, static SQL audits, and Express backend runtime tests are verified here. Running `/supabase-schema.sql` (Version 7.0) inside your remote Supabase project (`Dashboard -> SQL Editor`) is required to apply the updated triggers, RPCs, ratings recalculation, and policies to live Postgres.
