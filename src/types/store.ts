export type ProductType = 'simple' | 'variable' | 'digital' | 'physical';

export interface StoreProduct {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  subcategory: string;
  brand: string;
  sku: string;
  barcode: string;
  productType: ProductType;
  price: number; // Sale / active price in PKR
  originalPrice?: number; // Regular price in PKR
  stock: number;
  lowStockThreshold: number;
  rating: number;
  reviews: number;
  image: string;
  gallery: string[];
  videoUrl?: string;
  ctaLabel?: 'Add to Cart' | 'Buy Now';
  description: string;
  shortDescription: string;
  ingredients: string;
  specifications: string[];
  sizes: string[];
  colors: string[];
  relatedIds: string[];
  isFeatured: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isTrending: boolean;
  isSpecialOffer: boolean;
  isFlashSale: boolean;
  createdAt?: string;
}

export interface HomepageSectionConfig {
  id: string;
  label: string;
  title: string;
  enabled: boolean;
  sortOrder: number;
}

export interface StoreSettings {
  storeName: string;
  currency: 'PKR' | 'USD' | 'AED';
  taxRate: number;
  freeShippingThreshold: number;
  standardShippingFee: number;
  expressShippingFee: number;
  announcementText: string;
  flashSaleEndsAt: string;
}

export interface CouponRecord {
  code: string;
  type: 'percent' | 'flat' | 'freeship';
  value: number;
  active: boolean;
}

export interface CustomerReview {
  id: number;
  productId: string;
  productTitle?: string;
  userName: string;
  rating: number;
  comment: string;
  verified: boolean;
  isHidden?: boolean;
  createdAt: string;
}

export interface SavedAddress {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface UserSession {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  token: string;
  avatarUrl?: string;
  city?: string;
  memberSince?: string;
  wellnessInterests?: string[];
  provider?: 'google' | 'email' | 'apple' | 'phone';
}

export interface StoreVideo {
  id: string;
  title: string;
  caption?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  productId?: string;
  productTitle?: string;
  createdAt: string;
}

export type LanguageCode = 'en' | 'ur';
export type ThemeMode = 'light' | 'dark';
