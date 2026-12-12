export interface BuiltInCatalogItem {
  id: string;
  title: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  price: number;
  short_description?: string;
  description?: string;
  ingredients?: string;
  stock?: number;
}

type LangMode = 'ur-script' | 'roman-urdu' | 'en';

const ROMAN_URDU_MARKERS = new Set([
  'hai',
  'hain',
  'haan',
  'han',
  'kya',
  'kia',
  'kaise',
  'kesa',
  'kesi',
  'kitne',
  'kitnay',
  'kitni',
  'kitna',
  'batao',
  'bata',
  'bataye',
  'bataen',
  'chahiye',
  'chahye',
  'chahie',
  'mujhe',
  'mujhy',
  'mjhe',
  'hamare',
  'hamary',
  'aap',
  'ap',
  'tum',
  'salam',
  'assalam',
  'aoa',
  'shukriya',
  'meharbani',
  'dard',
  'jodon',
  'joron',
  'ghutne',
  'kamar',
  'pait',
  'pet',
  'hazma',
  'qabz',
  'kabz',
  'bawaseer',
  'khansi',
  'nazla',
  'zukam',
  'gala',
  'taqat',
  'kamzori',
  'thakan',
  'balon',
  'baal',
  'sasta',
  'qeemat',
  'kimat',
  'mangwana',
  'bhejo',
  'karo',
  'krna',
  'karna',
  'theek',
  'acha',
  'sai',
  'sahi',
  'nahi',
  'nai',
  'mera',
  'meri',
  'mere',
  'iska',
  'iski',
  'iske',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'par',
  'mein',
  'ma',
  'wala',
  'wali',
  'walay',
  'milega',
  'milay',
  'milta',
  'chalta',
  'lagta',
  'fayda',
  'faida',
  'fayde',
  'nuskha',
  'ilaaj',
  'ilaj',
  'dawai',
  'dawa',
  'shifa',
]);

export function detectLanguageMode(text: string): LangMode {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur-script';
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  let hits = 0;
  for (const tok of tokens) {
    if (ROMAN_URDU_MARKERS.has(tok)) hits++;
  }
  if (hits >= 1) return 'roman-urdu';
  return 'en';
}

interface SymptomGroup {
  triggers: string[];
  boostKeywords: string[];
  categories: string[];
  labelEn: string;
  labelRoman: string;
}

const SYMPTOM_GROUPS: SymptomGroup[] = [
  {
    triggers: [
      'joint',
      'pain',
      'ache',
      'knee',
      'back',
      'arthritis',
      'muscle',
      'swelling',
      'balm',
      'cream',
      'dard',
      'jodon',
      'joron',
      'ghutne',
      'kamar',
      'pathon',
      'sojan',
      'gathiya',
    ],
    boostKeywords: ['joint', 'balm', 'cream', 'suranjan', 'haldi', 'shallaki', 'guggul', 'halwa'],
    categories: ['joint'],
    labelEn: 'Joint & Pain Relief',
    labelRoman: 'Jodon aur Dard se Aaram',
  },
  {
    triggers: [
      'stomach',
      'digestion',
      'digest',
      'gas',
      'acidity',
      'bloat',
      'constipation',
      'gut',
      'churan',
      'jawarish',
      'pait',
      'pet',
      'hazma',
      'tezaab',
      'tezabiyat',
      'qabz',
      'kabz',
      'maida',
      'aphara',
    ],
    boostKeywords: ['digestive', 'churan', 'jawarish', 'kamooni', 'saunf', 'ajwain', 'haritaki', 'trio'],
    categories: ['herbs'],
    labelEn: 'Digestion & Stomach Care',
    labelRoman: 'Maida aur Hazma Care',
  },
  {
    triggers: ['piles', 'bawaseer', 'hemorrhoid', 'fissure', 'bleeding'],
    boostKeywords: ['piles', 'gut', 'detox', 'churan', 'neem', 'haritaki'],
    categories: ['herbs', 'immunity'],
    labelEn: 'Piles & Gut Care',
    labelRoman: 'Bawaseer aur Gut Care',
  },
  {
    triggers: [
      'vitality',
      'stamina',
      'energy',
      'strength',
      'weakness',
      'fatigue',
      'men',
      'male',
      'shilajit',
      'salajeet',
      'majoon',
      'taqat',
      'kamzori',
      'thakan',
      'susti',
      'mardana',
    ],
    boostKeywords: ['vitality', 'stamina', 'majoon', 'shilajit', 'ashwagandha', 'safed musli', 'saffron', 'shabab'],
    categories: ['vitality'],
    labelEn: 'Vitality & Stamina',
    labelRoman: 'Taqat aur Stamina',
  },
  {
    triggers: [
      'immunity',
      'immune',
      'cough',
      'throat',
      'cold',
      'flu',
      'fever',
      'chest',
      'detox',
      'joshanda',
      'honey',
      'sidr',
      'khamira',
      'gaozaban',
      'khansi',
      'gala',
      'nazla',
      'zukam',
      'bukhar',
      'shahad',
    ],
    boostKeywords: ['immunity', 'joshanda', 'cough', 'throat', 'sidr', 'honey', 'khamira', 'gaozaban', 'detox', 'trio'],
    categories: ['immunity'],
    labelEn: 'Immunity, Cough & Seasonal Care',
    labelRoman: 'Immunity aur Khansi/Nazla Care',
  },
  {
    triggers: ['oil', 'oils', 'massage', 'skin', 'hair', 'aloe', 'elixir', 'tail', 'tel', 'maalish', 'jild', 'baal', 'balon'],
    boostKeywords: ['oil', 'aloe', 'elixir', 'honey', 'balm'],
    categories: ['oils'],
    labelEn: 'Herbal Oils & Skin/Hair Elixirs',
    labelRoman: 'Khaalis Herbal Oils aur Elixirs',
  },
];

function tokenize(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function extractMaxPriceConstraint(text: string): number | null {
  const m1 = text.match(/(?:under|below|less\s+than|max|upto|up\s+to|within)\s*(?:rs\.?|pkr)?\s*(\d{3,6})/i);
  if (m1?.[1]) return Number(m1[1]);
  const m2 = text.match(/(?:rs\.?|pkr)?\s*(\d{3,6})\s*(?:se\s*kam|ke\s*andar|tak|tk|under|below)/i);
  if (m2?.[1]) return Number(m2[1]);
  return null;
}

function scoreCatalogProducts(
  queryText: string,
  products: BuiltInCatalogItem[],
  excludeTitles: string[] = []
): {
  scored: Array<{ item: BuiltInCatalogItem; score: number }>;
  matchedGroups: SymptomGroup[];
  maxPrice: number | null;
} {
  const lowerQuery = queryText.toLowerCase();
  const queryTokens = tokenize(queryText);
  const maxPrice = extractMaxPriceConstraint(queryText);
  const excludeSet = new Set(excludeTitles.map((t) => String(t).toLowerCase().trim()));

  const matchedGroups = SYMPTOM_GROUPS.filter((g) =>
    g.triggers.some((tr) => lowerQuery.includes(tr))
  );

  const expandedTokens = new Set<string>(queryTokens);
  for (const g of matchedGroups) {
    for (const kw of g.boostKeywords) {
      expandedTokens.add(kw);
    }
  }

  const isCheapIntent = /\b(cheap|budget|affordable|low\s*price|sasta|sasti|kam\s*qeemat)\b/i.test(lowerQuery);

  const scored = products
    .filter((p) => !excludeSet.has(p.title.toLowerCase().trim()))
    .map((item) => {
      const title = (item.title || '').toLowerCase();
      const cat = (item.category || '').toLowerCase();
      const sub = (item.subcategory || '').toLowerCase();
      const ing = (item.ingredients || '').toLowerCase();
      const desc = `${item.short_description || ''} ${item.description || ''}`.toLowerCase();

      if (maxPrice !== null && Number(item.price) > maxPrice) {
        return { item, score: -1 };
      }

      let score = 0;

      // Exact phrase or strong title match
      if (lowerQuery.length >= 3 && title.includes(lowerQuery)) {
        score += 40;
      }

      for (const tok of queryTokens) {
        if (tok.length < 3 && !['pk', 'uv'].includes(tok)) continue;
        if (title.includes(tok)) score += 14;
        if (ing.includes(tok)) score += 9;
        if (cat.includes(tok) || sub.includes(tok)) score += 8;
        if (desc.includes(tok)) score += 5;
      }

      for (const g of matchedGroups) {
        if (g.categories.includes(cat)) score += 12;
        for (const kw of g.boostKeywords) {
          if (title.includes(kw)) score += 7;
          if (ing.includes(kw)) score += 4;
          if (desc.includes(kw)) score += 2;
        }
      }

      for (const exp of expandedTokens) {
        if (title.includes(exp)) score += 3;
      }

      if (isCheapIntent && Number(item.price) <= 1300) {
        score += 6;
      }
      if ((item.stock ?? 10) > 0 && score > 0) {
        score += 1;
      }

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.price - b.item.price);

  return { scored, matchedGroups, maxPrice };
}

export function builtInAiSearch(query: string, products: BuiltInCatalogItem[]) {
  const lang = detectLanguageMode(query);
  const { scored, matchedGroups, maxPrice } = scoreCatalogProducts(query, products);
  const top = scored.slice(0, 8);
  const matchedIds = top.map((s) => s.item.id);

  const terms = new Set<string>();
  for (const g of matchedGroups) {
    terms.add(g.labelEn.split('&')[0].trim());
  }
  for (const entry of top.slice(0, 3)) {
    const firstWord = entry.item.title.split(' ').slice(0, 2).join(' ');
    if (firstWord) terms.add(firstWord);
  }
  if (terms.size === 0) {
    terms.add('Joshanda');
    terms.add('Sidr Honey');
    terms.add('Joint Care');
  }

  let summary = '';
  if (top.length > 0) {
    const topNames = top
      .slice(0, 3)
      .map((s) => s.item.title)
      .join(', ');
    if (lang === 'roman-urdu') {
      summary = `Aap ki search "${query}" ke mutabiq yeh khalis Unani remedies sab se behtar hain: ${topNames}.`;
    } else if (lang === 'ur-script') {
      summary = `آپ کی تلاش "${query}" کے مطابق یہ خالص یونانی مصنوعات بہترین ہیں: ${topNames}۔`;
    } else {
      summary = `Found ${top.length} authentic Unani ${top.length === 1 ? 'remedy' : 'remedies'} matching "${query}", featuring ${topNames}.`;
    }
  } else {
    const priceNote = maxPrice ? ` under Rs. ${maxPrice}` : '';
    if (lang === 'roman-urdu') {
      summary = `Is search${priceNote} ke mutabiq exact match nahi mila, lekin aap hamari Immunity, Digestion ya Joint Care categories dekh sakte hain.`;
    } else {
      summary = `No exact catalog match was found for "${query}"${priceNote}. Try searching by herb or goal like Joshanda, Sidr Honey, Joint Care, or Digestive.`;
    }
  }

  return {
    matchedIds,
    summary,
    suggestedTerms: Array.from(terms).slice(0, 4),
    provider: 'karar-builtin',
  };
}

export function builtInAiRecommend(
  params: { goal: string; viewedTitles?: unknown[]; cartTitles?: unknown[] },
  products: BuiltInCatalogItem[]
) {
  const goal = (params.goal || 'Daily immunity, digestion & vitality').trim();
  const cartTitles = Array.isArray(params.cartTitles)
    ? params.cartTitles.map((x) => String(x))
    : [];

  const { scored, matchedGroups } = scoreCatalogProducts(goal, products, cartTitles);
  let picks = scored.slice(0, 4).map((s) => s.item);

  if (picks.length < 4) {
    const pickedIds = new Set(picks.map((p) => p.id));
    const cartSet = new Set(cartTitles.map((c) => c.toLowerCase().trim()));
    for (const prod of products) {
      if (picks.length >= 4) break;
      if (!pickedIds.has(prod.id) && !cartSet.has(prod.title.toLowerCase().trim())) {
        picks.push(prod);
        pickedIds.add(prod.id);
      }
    }
  }

  const lang = detectLanguageMode(goal);
  const groupLabel = matchedGroups[0]?.labelEn || 'overall Unani wellness';
  const reason =
    lang === 'roman-urdu'
      ? `Aap ke "${goal}" goal ke mutabiq yeh khalis Unani nuskhe daily sehat aur tawanai ke liye select kiye gaye hain.`
      : `Selected pure Unani formulations tailored for ${groupLabel.toLowerCase()} with complementary botanical balance.`;

  return {
    recommendedIds: picks.map((p) => p.id),
    reason,
    provider: 'karar-builtin',
  };
}

function findProductFromContext(
  message: string,
  history: Array<{ sender: 'user' | 'bot'; text: string }>,
  products: BuiltInCatalogItem[]
): BuiltInCatalogItem | null {
  const lower = message.toLowerCase();
  // 1. Direct or partial product match in current message
  for (const p of products) {
    const titleLower = p.title.toLowerCase();
    if (lower.includes(titleLower)) return p;
  }

  // Meaningful words in product titles (>= 4 chars)
  const msgWords = tokenize(message).filter((w) => w.length >= 4);
  if (msgWords.length > 0) {
    let best: { item: BuiltInCatalogItem; hits: number } | null = null;
    for (const p of products) {
      const titleWords = tokenize(p.title);
      let hits = 0;
      for (const mw of msgWords) {
        if (titleWords.some((tw) => tw.includes(mw) || mw.includes(tw))) hits++;
      }
      if (hits > 0 && (!best || hits > best.hits)) {
        best = { item: p, hits };
      }
    }
    if (best) return best.item;
  }

  // 2. If user uses pronoun/follow-up ("iska", "iski", "its price", "how to use"), check recent history
  const isFollowUp = /\b(it|its|this|that|price|cost|qeemat|kimat|ingredients|benefits|fayde|stock|use|dosage|iska|iski|iske)\b/i.test(
    lower
  );
  if (isFollowUp && history.length > 0) {
    for (let i = history.length - 1; i >= 0; i--) {
      const hLower = history[i].text.toLowerCase();
      for (const p of products) {
        if (hLower.includes(p.title.toLowerCase())) {
          return p;
        }
      }
    }
  }

  return null;
}

export function builtInAiChat(params: {
  message: string;
  history: Array<{ sender: 'user' | 'bot'; text: string }>;
  products: BuiltInCatalogItem[];
}): { reply: string; provider: 'karar-builtin' } {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();
  const lang = detectLanguageMode(msg);
  const products = params.products;

  // 1. Greetings
  if (
    /^(?:hi+|hello+|hey+|aoa|salam|assalam(?:\s*o\s*alaikum)?|slm|good\s*(?:morning|afternoon|evening)|kya\s*haal\s*hai|how\s*are\s*you)[!.\s?]*$/i.test(
      lower
    )
  ) {
    if (lang === 'roman-urdu' || /\b(?:aoa|salam|assalam|slm)\b/i.test(lower)) {
      return {
        reply:
          'Wa Alaikum Assalam! Karar Matab mein khush aamdeed. Main aap ko khalis Unani remedies, prices, custom herbal basket, ya order tracking mein madad kar sakta hoon — batayein kis cheez ke liye mashwara chahiye?',
        provider: 'karar-builtin',
      };
    }
    if (lang === 'ur-script') {
      return {
        reply:
          'وعلیکم السلام! قرار مطب میں خوش آمدید۔ میں خالص یونانی ادویات، قیمتوں، کسٹم ہربل باسکٹ اور آرڈر ٹریکنگ میں آپ کی مدد کر سکتا ہوں۔ آپ کس مسئلے یا پراڈکٹ کے بارے میں جاننا چاہتے ہیں؟',
        provider: 'karar-builtin',
      };
    }
    return {
      reply:
        'Hello and welcome to Karar Matab! I can help you choose pure Unani herbal remedies, check exact product prices and ingredients, build a custom 3-item basket, or guide you on delivery and order tracking. What can I help you find today?',
      provider: 'karar-builtin',
    };
  }

  // 2. Gratitude / Closing
  if (/^(?:thanks?|thank\s*you|shukriya|jazakallah|thx|ok|okay|theek\s*hai|bye|allah\s*hafiz)[!.\s]*$/i.test(lower)) {
    return {
      reply:
        lang === 'roman-urdu' || /\b(?:shukriya|jazakallah|allah\s*hafiz|theek)\b/i.test(lower)
          ? 'Bohat shukriya! Karar Matab par aane ka shukriya — agar kisi bhi Unani nuskhe ya order ke baare mein sawal ho to zaroor poochein.'
          : 'You are most welcome! Feel free to ask anytime if you need help selecting an Unani formulation or checking an order.',
      provider: 'karar-builtin',
    };
  }

  // 3. Order Tracking Intent
  if (/\b(track|tracking|order\s*status|where\s*is\s*my\s*order|parcel|kahan\s*pohancha|order\s*check)\b/i.test(lower)) {
    return {
      reply:
        lang === 'roman-urdu'
          ? 'Apna order track karne ke liye website ke top header mein "Track Package" button par click karein aur apna Order ID aur apna phone number ya email enter karein. Wahan aap ko live dispatch aur delivery status mil jayega.'
          : 'To track your order securely, click "Track Package" in the top website header and enter your Order ID along with your order phone number or email. You will immediately see your live dispatch and delivery status.',
      provider: 'karar-builtin',
    };
  }

  // 4. Shipping / Delivery / COD / Payments
  if (
    /\b(deliver|delivery|shipping|ship|cod|cash\s*on\s*delivery|payment|jazzcash|easypaisa|meezan|bank|card|visa|charges|time|days|kitne\s*din)\b/i.test(
      lower
    )
  ) {
    return {
      reply:
        lang === 'roman-urdu'
          ? 'Karar Matab poore Pakistan mein Express delivery (1–2 din) aur Standard delivery (2–4 din) deta hai, aur Rs. 2,000 se upar orders par delivery free hai. Payment ke liye Cash on Delivery (COD), JazzCash, Easypaisa, Meezan Bank transfer aur Card sab available hain.'
          : 'We deliver nationwide across Pakistan via Express shipping (1–2 days) and Standard shipping (2–4 days), with free standard shipping on orders over Rs. 2,000. You can pay via Cash on Delivery (COD), JazzCash, Easypaisa, Meezan Bank transfer, or Visa/Mastercard.',
      provider: 'karar-builtin',
    };
  }

  // 5. Custom Herbal Basket / Bundles
  if (/\b(basket|bundle|custom\s*pack|combo|deal|discount|coupon)\b/i.test(lower)) {
    return {
      reply:
        lang === 'roman-urdu'
          ? 'Aap homepage par "Build Your Custom Herbal Basket" section se koi bhi 3 khalis Unani remedies apni marzi se select kar ke extra bundle discount hasil kar sakte hain. Checkout par available promo codes bhi apply kar sakte hain.'
          : 'You can build your own 3-item Custom Herbal Basket right on our homepage to save extra compared to individual bottles, or browse our curated Bundle Deals and apply active coupon codes at checkout.',
      provider: 'karar-builtin',
    };
  }

  // 6. Return / Purity / Guarantee
  if (/\b(return|refund|exchange|warranty|guarantee|pure|original|asli|steroid|halal|authentic)\b/i.test(lower)) {
    return {
      reply:
        lang === 'roman-urdu'
          ? 'Karar Matab ki tamam formulations 100% khalis Unani jari-bootiyon se tayyar hoti hain — zero steroids aur zero artificial chemicals. Har sealed product par hamari 7-day purity aur exchange guarantee hoti hai.'
          : 'All Karar Matab formulations are made from 100% pure Unani botanicals with zero synthetic steroids or harsh preservatives, and every sealed package includes our 7-day purity and exchange guarantee.',
      provider: 'karar-builtin',
    };
  }

  // 7. Specific Product Lookup (or Follow-up)
  const mentionedProduct = findProductFromContext(msg, params.history, products);
  if (mentionedProduct) {
    const stockNote =
      typeof mentionedProduct.stock === 'number' && mentionedProduct.stock <= 0
        ? lang === 'roman-urdu'
          ? 'Filhaal out of stock hai.'
          : 'Currently out of stock.'
        : lang === 'roman-urdu'
        ? 'Abhi stock mein available hai.'
        : 'In stock and ready to ship.';
    const descPart = mentionedProduct.short_description || mentionedProduct.description || '';
    const ingPart = mentionedProduct.ingredients
      ? lang === 'roman-urdu'
        ? `Aham ajza: ${mentionedProduct.ingredients}.`
        : `Key ingredients: ${mentionedProduct.ingredients}.`
      : '';

    if (lang === 'roman-urdu') {
      return {
        reply: `${mentionedProduct.title} ki qeemat Rs. ${mentionedProduct.price.toLocaleString()} hai. ${descPart} ${ingPart} ${stockNote}`.trim(),
        provider: 'karar-builtin',
      };
    }
    return {
      reply: `${mentionedProduct.title} is priced at Rs. ${mentionedProduct.price.toLocaleString()}. ${descPart} ${ingPart} ${stockNote}`.trim(),
      provider: 'karar-builtin',
    };
  }

  // 8. Symptom / Goal / Price Search in Live Catalog
  const { scored, matchedGroups } = scoreCatalogProducts(msg, products);
  if (scored.length > 0) {
    const topPicks = scored.slice(0, 3).map((s) => s.item);
    const listText = topPicks
      .map((p) => `${p.title} (Rs. ${p.price.toLocaleString()})`)
      .join(', ');

    if (lang === 'roman-urdu') {
      const topic = matchedGroups[0]?.labelRoman || 'aap ki zaroorat';
      return {
        reply: `${topic} ke liye hamare paas yeh behtareen Unani remedies mojood hain: ${listText}. Kisi bhi product par click kar ke iske ajza aur istemal ki tafseel dekh sakte hain; sangeen sehat ke masail mein kisi mustanad Hakim ya doctor se mashwara zaroor karein.`,
        provider: 'karar-builtin',
      };
    }

    const topicEn = matchedGroups[0]?.labelEn || 'your request';
    return {
      reply: `For ${topicEn}, I recommend these Karar Matab formulations: ${listText}. Click any product card to view full ingredients and dosage details, and consult a qualified Hakim or physician for serious medical conditions.`,
      provider: 'karar-builtin',
    };
  }

  // 9. Helpful store overview fallback for unmatched conversational queries
  const featured = products.slice(0, 3).map((p) => `${p.title} (Rs. ${p.price.toLocaleString()})`).join(', ');
  if (lang === 'roman-urdu') {
    return {
      reply: `Karar Matab par aap Immunity, Joint Care, Hazma/Digestion, Men's Vitality, Pure Oils aur Raw Herbs dekh sakte hain — jese ${featured}. Aap kisi bimari, jardi-booti, product price, ya order ke baare mein seedha pooch sakte hain!`,
      provider: 'karar-builtin',
    };
  }
  return {
    reply: `I can help you find remedies across Immunity & Stamina, Joint & Pain Relief, Digestion & Gut Care, Men's Vitality, Herbal Oils, and Pure Raw Herbs — including ${featured}. Ask me about any symptom, herb, price, or delivery detail!`,
    provider: 'karar-builtin',
  };
}
