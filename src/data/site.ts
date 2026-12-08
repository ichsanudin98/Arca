export const SITE = {
  name: 'Arca',
  title: 'Arca — Ruang Kurasi Karya & Eksperimen Interaktif Gemini Canvas',
  shortTitle: 'Arca',
  tagline: 'Eksperimen kecil, game ringan, dan alat praktis dalam satu ruang.',
  description:
    'Galeri kurasi interaktif berisi mini-game, simulasi visual, dan alat produktivitas praktis berbasis Gemini Canvas yang dapat langsung dimainkan di browser.',
  locale: 'id_ID',
  language: 'id',
  author: 'Arca Curated Studio',
  keywords: [
    'Arca',
    'Gemini Canvas',
    'mini game web',
    'eksperimen interaktif',
    'simulasi HTML5 canvas',
    'alat produktivitas web',
    'web app interaktif',
  ],
  themeColorLight: '#faf9f6',
  themeColorDark: '#111318',
  defaultOgImage: '/og-default.svg',
} as const;

export const MOOD_META = [
  {
    slug: 'istirahat-3-menit',
    label: 'Istirahat 3 Menit',
    description:
      'Mini-game ringan dan aktivitas santai berdurasi singkat untuk menyegarkan pikiran di sela rutinitas.',
  },
  {
    slug: 'asah-logika',
    label: 'Asah Logika',
    description:
      'Teka-teki, simulasi strategi, dan tantangan berpikir cepat langsung di browser.',
  },
  {
    slug: 'eksperimen-visual',
    label: 'Eksperimen Visual',
    description:
      'Eksplorasi grafis interaktif, partikel, audio-visual, dan seni generatif hasil Gemini Canvas.',
  },
  {
    slug: 'alat-praktis',
    label: 'Alat Praktis',
    description:
      'Utilitas mini dan kalkulator visual siap pakai tanpa perlu instalasi.',
  },
] as const;
