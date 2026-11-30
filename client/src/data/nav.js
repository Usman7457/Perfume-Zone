const c = (t, h) => ({ label: t, to: `/collections/${h}` });

export const BRAND_COLUMNS = [
  {
    title: 'FEATURED HOUSES',
    links: [
      c('AFNAN', 'afnan'),
      c('AL HARAMAIN', 'al-haramain'),
      c('ARBIYAT PRESTIGE', 'arbiyat-prestige'),
      c('ARD AL ZAAFARAN', 'ard-al-zaafaran'),
      c('ARMAF', 'armaf'),
      c('BUJAIRAMI', 'bujairami')
    ]
  },
  {
    title: 'ARABIAN ICONS',
    links: [
      c('FRAGRANCE WORLD', 'fragrance-world'),
      c('FRENCH AVENUE', 'french-avenue'),
      c('KHADLAJ', 'khadlaj'),
      c('LATTAFA', 'lattafa'),
      c('MAISON ASRAR', 'maison-asrar'),
      c('OUD ELIXIR', 'oud-elixir')
    ]
  },
  {
    title: 'PRESTIGE PERFUMERS',
    links: [
      c('PARIS CORNER', 'paris-corner'),
      c('RASASI', 'rasasi'),
      c('RAYHAAN', 'rayhaan'),
      c('SWISS ARABIAN', 'swiss-arabian'),
      c('ZIMAYA', 'zimaya'),
      { label: 'VIEW ALL BRANDS →', to: '/collections/all' }
    ]
  }
];

export const BRAND_FEATURE = {
  label: 'Explore Complete Arabian Collection',
  to: '/collections/all'
};

export const FOR_HIM_COLUMNS = [
  {
    title: 'POPULAR FOR HIM',
    links: [
      c('AFNAN SUPREMACY INTENSE', 'afnan'),
      c('ARMAF CLUB DE NUIT', 'armaf'),
      c('RASASI HAWAS FOR MEN', 'rasasi'),
      c('LATTAFA ASAD BOURBON', 'lattafa'),
      { label: 'VIEW ALL FOR HIM →', to: '/collections/for-him' }
    ]
  },
  {
    title: 'SCENT PROFILES',
    links: [
      { label: 'SMOKY OUD & LEATHER', to: '/collections/for-him' },
      { label: 'FRESH & CITRUS AQUATIC', to: '/collections/for-him' },
      { label: 'ORIENTAL SPICE & AMBER', to: '/collections/for-him' },
      { label: 'WOODY & VETIVER', to: '/collections/for-him' }
    ]
  },
  {
    title: 'BY CONCENTRATION',
    links: [
      { label: 'EAU DE PARFUM (EDP)', to: '/collections/for-him' },
      { label: 'EXTRAIT DE PARFUM', to: '/collections/for-him' },
      { label: 'CONCENTRATED OILS (ATTAR)', to: '/collections/perfume-oils' }
    ]
  }
];

export const FOR_HIM_FEATURE = {
  label: "Discover The Men's Arabian Collection",
  to: '/collections/for-him'
};

export const FOR_HER_COLUMNS = [
  {
    title: 'POPULAR FOR HER',
    links: [
      c('LATTAFA YARA PINK', 'lattafa'),
      c('RASASI HAWAS FOR HER', 'rasasi'),
      c('LATTAFA KHAMRAH QAHWA', 'lattafa'),
      c('SWISS ARABIAN SHAGHAF', 'swiss-arabian'),
      { label: 'VIEW ALL FOR HER →', to: '/collections/for-her' }
    ]
  },
  {
    title: 'SCENT MOODS',
    links: [
      { label: 'SWEET GOURMAND & VANILLA', to: '/collections/for-her' },
      { label: 'DAMASCUS ROSE & FLORAL', to: '/collections/for-her' },
      { label: 'WARM AMBER & MUSK', to: '/collections/for-her' },
      { label: 'FRUITY & EXOTIC BLENDS', to: '/collections/for-her' }
    ]
  },
  {
    title: 'LUXURY CATEGORIES',
    links: [
      { label: 'PERFUMED HAIR & BODY MISTS', to: '/collections/for-her' },
      { label: 'CONCENTRATED ATTARS', to: '/collections/perfume-oils' },
      { label: 'DISCOVERY GIFT SETS', to: '/collections/fragrance-sets' }
    ]
  }
];

export const FOR_HER_FEATURE = {
  label: "Explore The Women's Luxury Collection",
  to: '/collections/for-her'
};

export const NAV = [
  { label: 'NEW RELEASES', to: '/collections/new-releases' },
  { label: 'BEST SELLERS', to: '/collections/best-sellers' },
  { label: 'UNISEX', to: '/collections/unisex-perfume' },
  {
    label: 'FOR HIM',
    to: '/collections/for-him',
    columns: FOR_HIM_COLUMNS,
    feature: FOR_HIM_FEATURE
  },
  {
    label: 'FOR HER',
    to: '/collections/for-her',
    columns: FOR_HER_COLUMNS,
    feature: FOR_HER_FEATURE
  },
  {
    label: 'BRANDS',
    to: '/collections/all',
    columns: BRAND_COLUMNS,
    feature: BRAND_FEATURE
  },
  { label: 'LOCATIONS', to: '/pages/locations' },
  { label: 'CONTACT US', to: '/pages/contact' }
];

export const FOOTER = {
  company: [
    ['About Us', '/pages/about-us'],
    ['Store Locations', '/pages/locations'],
    ['Track Your Order', '/account/track-order'],
    ['Wholesale & B2B', '/pages/wholesale'],
    ['Contact Us', '/pages/contact'],
    ['FAQ', '/pages/faqs']
  ],
  legal: [
    ['Terms & Conditions', '/policies/terms-of-service'],
    ['Privacy Policy', '/policies/privacy-policy'],
    ['Return & Refund Policy', '/policies/refund-policy'],
    ['Shipping & Delivery', '/policies/shipping-policy']
  ]
};

export const COUNTRIES = [
  'United Kingdom (GBP £)',
  'France (EUR €)',
  'Germany (EUR €)',
  'Netherlands (EUR €)',
  'Spain (EUR €)',
  'Czechia (EUR €)',
  'Poland (EUR €)',
  'United States (USD $)'
];
