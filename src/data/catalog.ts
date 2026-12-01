export interface ProductItem {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviews: number;
  image: string;
  ctaLabel?: 'Add to Cart' | 'Buy Now';
  description: string;
  ingredients: string;
}

export interface CategoryItem {
  id: string;
  label: string;
  image: string;
  filterKey: string;
}

export interface BasketItem {
  id: string;
  title: string;
  price: number;
  image: string;
  defaultItems: string[];
}

export interface UpcomingItem {
  id: string;
  title: string;
  image: string;
  eta: string;
  description: string;
}

export interface NavItemConfig {
  id: string;
  label: string;
  tag?: string;
  tagColor?: string;
  isDropdown?: boolean;
  isHighlight?: boolean;
  row: 1 | 2;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'all-categories', label: 'All Categories', isDropdown: true, row: 1 },
  { id: 'herbal-remedies', label: 'Herbal Remedies', tag: '[HOT]', tagColor: 'text-[#F87171]', row: 1 },
  { id: 'jari-bootiyan', label: 'Jari Bootiyan', tag: '[NEW]', tagColor: 'text-[#86EFAC]', row: 1 },
  { id: 'custom-baskets', label: 'Custom Baskets [BUILD YOURS]', isHighlight: true, row: 1 },
  { id: 'combo-deals', label: 'Combo Deals', tag: '[SAVE 30%]', tagColor: 'text-[#86EFAC]', row: 1 },
  { id: 'hakeem-consult', label: 'Hakeem Consult', tag: '[FREE]', tagColor: 'text-[#86EFAC]', row: 2 },
  { id: 'blog', label: 'Blog', row: 2 },
];

export const HERO_SLIDES = [
  {
    id: 'slide-1',
    titleLine1: 'Pure Hikmat,',
    titleLine2: 'Proven Relief',
    line2Yellow: true,
    badgeTop: 'FLAT',
    badgeValue: '25%',
    badgeBottom: 'OFF',
    primaryCta: 'Shop Herbal Deals →',
    secondaryCta: 'Book Your Remedy Today!',
    secondaryAction: 'consult' as const,
    image: '/assets/extracted/hero_slide_1.png',
  },
  {
    id: 'slide-2',
    titleLine1: '100% Pure Unani,',
    titleLine2: 'Daily Vitality',
    line2Yellow: true,
    badgeTop: 'SAVE',
    badgeValue: '30%',
    badgeBottom: 'NOW',
    primaryCta: 'Shop Herbal Deals →',
    secondaryCta: 'Book Your Remedy Today!',
    secondaryAction: 'consult' as const,
    image: '/assets/extracted/hero_slide_2.png',
  },
  {
    id: 'slide-3',
    titleLine1: 'Traditional Herbs,',
    titleLine2: 'Modern Care',
    line2Yellow: true,
    badgeTop: 'FREE',
    badgeValue: 'COD',
    badgeBottom: '2000+',
    primaryCta: 'Shop Herbal Deals →',
    secondaryCta: 'Book Your Remedy Today!',
    secondaryAction: 'consult' as const,
    image: '/assets/extracted/hero_slide_3.png',
  },
];

export const HEALTH_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat-plan',
    label: 'Piles & Gut Care',
    image: '/assets/extracted/cat_1_plan.png',
    filterKey: 'herbs',
  },
  {
    id: 'cat-joint',
    label: 'Joint & Pain Relief',
    image: '/assets/extracted/cat_2_joint.png',
    filterKey: 'joint',
  },
  {
    id: 'cat-mens',
    label: "Men's Vitality",
    image: '/assets/extracted/cat_3_mens.png',
    filterKey: 'vitality',
  },
  {
    id: 'cat-immunity',
    label: 'Immunity & Stamina',
    image: '/assets/extracted/cat_4_immunity.png',
    filterKey: 'immunity',
  },
  {
    id: 'cat-hair',
    label: 'Pure Raw Herbs',
    image: '/assets/extracted/cat_5_hair.png',
    filterKey: 'herbs',
  },
  {
    id: 'cat-oils',
    label: 'Herbal Oils',
    image: '/assets/extracted/cat_6_oils.png',
    filterKey: 'oils',
  },
];

export const BUNDLE_DEALS: ProductItem[] = [
  {
    id: 'bundle-1',
    title: 'Immunity & Digestion Trio Pack',
    category: 'immunity',
    price: 1999,
    originalPrice: 2800,
    rating: 5,
    reviews: 184,
    image: '/assets/extracted/bundle_1.png',
    description: 'Four-jar traditional Unani wellness bundle combining digestive majoon, herbal churan, and immunity tonic.',
    ingredients: 'Amla, Haritaki, Behera, Black Seed, Wild Honey',
  },
  {
    id: 'bundle-2',
    title: 'Daily Vitality Herbal Combo',
    category: 'vitality',
    price: 1999,
    originalPrice: 2750,
    rating: 5,
    reviews: 212,
    image: '/assets/extracted/bundle_2.png',
    description: 'Complete restorative blend crafted for daily energy, stamina, and seasonal resilience.',
    ingredients: 'Ashwagandha, Safed Musli, Saffron, Raw Sidr Honey',
  },
  {
    id: 'bundle-3',
    title: 'Family Care Herbal Set',
    category: 'herbs',
    price: 1999,
    originalPrice: 2650,
    rating: 5,
    reviews: 159,
    image: '/assets/extracted/bundle_3.png',
    description: 'Essential household Unani remedies for throat comfort, digestion, and restorative rest.',
    ingredients: 'Mulethi, Banafsha, Ajwain, Cardamom, Pure Ghee',
  },
];

export const SUPER_DEALS: ProductItem[] = [
  {
    id: 'super-1',
    title: 'Joshanda Herbal Syrup',
    category: 'immunity',
    price: 749,
    originalPrice: 1499,
    rating: 4.8,
    reviews: 410,
    image: '/assets/extracted/super_1.png',
    description: 'Concentrated herbal elixir for seasonal immunity, respiratory relief, and throat comfort.',
    ingredients: 'Unab, Sapistan, Gaozaban, Mulethi, Mint Extract',
  },
  {
    id: 'super-2',
    title: 'Pure Sidr & Herbal Majoon',
    category: 'vitality',
    price: 549,
    originalPrice: 1000,
    rating: 4.9,
    reviews: 328,
    image: '/assets/extracted/super_2.png',
    description: 'Raw forest honey infused with warming Unani botanicals for natural energy and gut balance.',
    ingredients: 'Pure Honey, Ginger Root, Cinnamon, Kalonji',
  },
  {
    id: 'super-3',
    title: 'Haldi & Saffron Balm Jar',
    category: 'joint',
    price: 1199,
    originalPrice: 1999,
    rating: 4.7,
    reviews: 276,
    image: '/assets/extracted/super_3.png',
    description: 'Golden turmeric and saffron-enriched herbal paste supporting joint mobility and recovery.',
    ingredients: 'Turmeric Curcumin, Kashmiri Saffron, Suranjan Shirin',
  },
];

export const CUSTOM_BASKETS: BasketItem[] = [
  {
    id: 'basket-cough',
    title: 'Coughs & Piles Care Basket (3 Items)',
    price: 2999,
    image: '/assets/extracted/basket_1.png',
    defaultItems: ['best-1', 'best-2', 'super-1'],
  },
  {
    id: 'basket-immunity',
    title: 'Congrats Careen Immunity Basket (3 Items)',
    price: 3199,
    image: '/assets/extracted/basket_2.png',
    defaultItems: ['best-6', 'super-2', 'best-1'],
  },
  {
    id: 'basket-vitality',
    title: "Men's Vitality & Stamina Basket (3 Items)",
    price: 2999,
    image: '/assets/extracted/basket_3.png',
    defaultItems: ['best-3', 'best-4', 'super-3'],
  },
];

export const BUY_5_ITEMS: ProductItem[] = [
  {
    id: 'buy5-1',
    title: 'Majoon-e-Shabab Pack',
    category: 'vitality',
    price: 1000,
    rating: 4.7,
    reviews: 145,
    image: '/assets/extracted/buy5_1.png',
    description: 'Classical Unani vitality preserve prepared in small batches.',
    ingredients: 'Salep Orchid, Pistachio, Almond, Saffron',
  },
  {
    id: 'buy5-2',
    title: 'Khamira Gaozaban',
    category: 'immunity',
    price: 1000,
    rating: 4.8,
    reviews: 198,
    image: '/assets/extracted/buy5_2.png',
    description: 'Traditional brain and heart tonic for calm focus and stamina.',
    ingredients: 'Gaozaban, Behman Surkh, Sandalwood, Silver Leaf',
  },
  {
    id: 'buy5-3',
    title: 'Jawarish Kamooni',
    category: 'herbs',
    price: 1000,
    rating: 4.6,
    reviews: 162,
    image: '/assets/extracted/buy5_3.png',
    description: 'Time-tested Unani digestive support after heavy meals.',
    ingredients: 'Cumin, Black Pepper, Ginger, Borax',
  },
  {
    id: 'buy5-4',
    title: 'Halwa-e-Gheekwar',
    category: 'joint',
    price: 1000,
    rating: 4.8,
    reviews: 134,
    image: '/assets/extracted/buy5_4.png',
    description: 'Warming aloe-based joint and back comfort formulation.',
    ingredients: 'Aloe Vera Pulp, Desi Ghee, Whole Wheat, Nutmeg',
  },
];

export const BUY_AGAIN_ITEMS: ProductItem[] = [
  {
    id: 'buyagain-1',
    title: 'Aloe & Honey Elixir Duo',
    category: 'oils',
    price: 1000,
    rating: 4.9,
    reviews: 215,
    image: '/assets/extracted/buyagain_1.png',
    description: 'Twin-bottle cold-pressed botanical and honey wellness refill.',
    ingredients: 'Aloe Extract, Wildflower Honey, Fennel',
  },
  {
    id: 'buyagain-2',
    title: 'Pure Sidr Honey Jar',
    category: 'immunity',
    price: 1000,
    rating: 4.9,
    reviews: 310,
    image: '/assets/extracted/buyagain_2.png',
    description: 'Unfiltered raw Sidr honey harvested for daily immunity.',
    ingredients: '100% Pure Raw Sidr Honey',
  },
  {
    id: 'buyagain-3',
    title: 'Digestive Churan Refill',
    category: 'herbs',
    price: 1000,
    rating: 4.7,
    reviews: 174,
    image: '/assets/extracted/buyagain_3.png',
    description: 'Aromatic carminative spice blend for light, comfortable digestion.',
    ingredients: 'Black Salt, Mint, Anardana, Dry Ginger',
  },
  {
    id: 'buyagain-4',
    title: 'Herbal Detox Paste',
    category: 'immunity',
    price: 1000,
    rating: 4.8,
    reviews: 190,
    image: '/assets/extracted/buyagain_4.png',
    description: 'Gentle blood-purifying Unani herbal paste with neem and chirayta.',
    ingredients: 'Neem Leaf, Chirayta, Shahtra, Unab',
  },
];

export const BESTSELLERS: ProductItem[] = [
  {
    id: 'best-1',
    title: 'Cough & Throat Care Herbs',
    category: 'immunity',
    price: 899,
    originalPrice: 1000,
    rating: 4.5,
    reviews: 500,
    image: '/assets/extracted/best_1.png',
    ctaLabel: 'Add to Cart',
    description: 'Soothing Unani herbal blend for dry cough, throat irritation, and clear breathing.',
    ingredients: 'Mulethi, Banafsha, Tulsi, Unab, Black Pepper',
  },
  {
    id: 'best-2',
    title: 'Digestive Plus Herbal Powder',
    category: 'herbs',
    price: 1349,
    originalPrice: 1500,
    rating: 4.5,
    reviews: 627,
    image: '/assets/extracted/best_2.png',
    ctaLabel: 'Add to Cart',
    description: 'Fast-acting Unani digestive powder for bloating, acidity, and sluggish metabolism.',
    ingredients: 'Saunf, Ajwain, Hing, Haritaki, Kala Namak',
  },
  {
    id: 'best-3',
    title: 'Joint Care Herbal Capsule',
    category: 'joint',
    price: 799,
    originalPrice: 1000,
    rating: 4.5,
    reviews: 567,
    image: '/assets/extracted/best_3.png',
    ctaLabel: 'Add to Cart',
    description: 'Standardized botanical capsules supporting knee mobility and morning joint flexibility.',
    ingredients: 'Suranjan, Shallaki, Guggul, Ashwagandha',
  },
  {
    id: 'best-4',
    title: 'Joint-Care Herbal Cream',
    category: 'joint',
    price: 799,
    originalPrice: 1100,
    rating: 4.5,
    reviews: 589,
    image: '/assets/extracted/best_4.png',
    ctaLabel: 'Buy Now',
    description: 'Deep-penetrating warming herbal topical cream for targeted muscle and joint relief.',
    ingredients: 'Wintergreen Oil, Eucalyptus, Clove, Camphor',
  },
  {
    id: 'best-5',
    title: 'Anüt-Care Herbal Cream',
    category: 'oils',
    price: 949,
    originalPrice: 1100,
    rating: 4.5,
    reviews: 215,
    image: '/assets/extracted/best_5.png',
    ctaLabel: 'Buy Now',
    description: 'Nourishing herbal skin and tissue care balm made with cold-pressed oils and beeswax.',
    ingredients: 'Kalonji Oil, Olive Oil, Beeswax, Turmeric',
  },
  {
    id: 'best-6',
    title: 'Immunity Booster Herbal Drink',
    category: 'immunity',
    price: 1199,
    originalPrice: 1500,
    rating: 4.5,
    reviews: 920,
    image: '/assets/extracted/best_6.png',
    ctaLabel: 'Add to Cart',
    description: 'Daily antioxidant herbal concentrate formulated to fortify seasonal immunity and vitality.',
    ingredients: 'Giloy, Amla, Tulsi, Ginger, Kashmiri Saffron',
  },
];

export const UPCOMING_FORMULATIONS: UpcomingItem[] = [
  {
    id: 'up-1',
    title: 'Advanced Immunity Herb',
    image: '/assets/extracted/upcoming_1.png',
    eta: 'Launching Next Month',
    description: 'Triple-fermented Unani immunity preserve enriched with Giloy and Black Seed.',
  },
  {
    id: 'up-2',
    title: 'Herbal Super Comfort Capsule',
    image: '/assets/extracted/upcoming_2.png',
    eta: 'Launching in 3 Weeks',
    description: 'Gentle plant-cellulose capsules for digestive calm and restful sleep.',
  },
  {
    id: 'up-3',
    title: 'Pure Herbal Gold Blend',
    image: '/assets/extracted/upcoming_3.png',
    eta: 'Limited Reserve Batch',
    description: 'Royal saffron, shilajit, and organic Sidr honey restorative formulation.',
  },
];

export const ALL_PRODUCTS: ProductItem[] = [
  ...BESTSELLERS,
  ...SUPER_DEALS,
  ...BUNDLE_DEALS,
  ...BUY_5_ITEMS,
  ...BUY_AGAIN_ITEMS,
];
