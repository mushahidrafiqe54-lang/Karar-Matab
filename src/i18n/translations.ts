import { LanguageCode, StoreSettings } from '../types/store';

export const CURRENCY_RATES: Record<StoreSettings['currency'], { symbol: string; rate: number }> = {
  PKR: { symbol: 'Rs.', rate: 1 },
  USD: { symbol: '$', rate: 0.0036 },
  AED: { symbol: 'AED', rate: 0.0132 },
};

export function formatCurrency(amountPkr: number, currency: StoreSettings['currency'] = 'PKR'): string {
  const cfg = CURRENCY_RATES[currency] || CURRENCY_RATES.PKR;
  const converted = amountPkr * cfg.rate;
  if (currency === 'PKR') {
    return `${cfg.symbol} ${Math.round(converted).toLocaleString()}`;
  }
  return `${cfg.symbol} ${converted.toFixed(2)}`;
}

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    announcementPrefix: string;
    searchPlaceholder: string;
    trackPackage: string;
    account: string;
    admin: string;
    shopAll: string;
    shopByCategory: string;
    todaysDeals: string;
    flashSale: string;
    featuredProducts: string;
    bestsellers: string;
    newArrivals: string;
    trendingNow: string;
    specialOffers: string;
    customBasketTitle: string;
    aiRecommended: string;
    topBrands: string;
    customerReviews: string;
    upcomingTitle: string;
    socialTitle: string;
    addToCart: string;
    buyNow: string;
    aiSearch: string;
    voiceSearch: string;
    backToHome: string;
  }
> = {
  en: {
    announcementPrefix: 'Free Delivery Over Rs. 2000 | 100% Pure Unani Herbal Care',
    searchPlaceholder: 'Search herbal remedies, ask AI, or use voice...',
    trackPackage: 'Track My Package',
    account: 'Account',
    admin: 'Admin',
    shopAll: 'Shop & Filters',
    shopByCategory: 'Shop by Health Category',
    todaysDeals: "Today's Deals",
    flashSale: 'Flash Sale Countdown',
    featuredProducts: 'Featured Herbal Remedies',
    bestsellers: 'Bestselling Herbal Products & Flash Offers',
    newArrivals: 'New Arrivals',
    trendingNow: 'Trending Remedies',
    specialOffers: 'Special Offers',
    customBasketTitle: 'Build Your Custom Herbal Basket — Pick Any 3 & Save 20%',
    aiRecommended: 'AI Recommended Remedies For You',
    topBrands: 'Trusted Unani & Herbal Brands',
    customerReviews: 'Verified Customer Reviews',
    upcomingTitle: 'Upcoming Herbal Formulations',
    socialTitle: 'Karar Matab Community & Botanical Moments',
    addToCart: 'Add to Cart',
    buyNow: 'Buy Now',
    aiSearch: 'AI Search',
    voiceSearch: 'Voice Search',
    backToHome: 'Back to Home',
  },
  ur: {
    announcementPrefix: '2000 روپے سے زائد خریداری پر مفت ڈیلیوری | 100% خالص یونانی جڑی بوٹیاں',
    searchPlaceholder: 'یونانی دوائیں تلاش کریں یا آواز / AI سے پوچھیں...',
    trackPackage: 'آرڈر چیک آؤٹ / ٹریک',
    account: 'میرا اکاؤنٹ',
    admin: 'ایڈمن پینل',
    shopAll: 'تمام مصنوعات',
    shopByCategory: 'صحت کے زمرے کے مطابق خریداری',
    todaysDeals: 'آج کی خاص پیشکشیں',
    flashSale: 'فلیش سیل کاؤنٹ ڈاؤن',
    featuredProducts: 'منتخب خالص یونانی ادویات',
    bestsellers: 'سب سے زیادہ فروخت ہونے والی مصنوعات',
    newArrivals: 'نئی مصنوعات',
    trendingNow: 'مقبول ترین جڑی بوٹیاں',
    specialOffers: 'خصوصی رعایتیں',
    customBasketTitle: 'اپنی پسند کی 3 اشیاء چنیں اور 20% بچت کریں',
    aiRecommended: 'AI کی تجویز کردہ یونانی دوائیں',
    topBrands: 'مستند یونانی برانڈز',
    customerReviews: 'صارفین کے تاثرات',
    upcomingTitle: 'آنے والی نئی یونانی فارمولیشنز',
    socialTitle: 'قرار مطب کمیونٹی اور سوشل گیلری',
    addToCart: 'کارٹ میں شامل کریں',
    buyNow: 'ابھی خریدیں',
    aiSearch: 'AI تلاش',
    voiceSearch: 'وائس سرچ',
    backToHome: 'واپس ہوم پیج',
  },
};
