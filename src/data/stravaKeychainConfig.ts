import { StravaVariation } from '@/types';

export const STRAVA_PRODUCT_CONFIG = {
  name: 'Keychain Custom Strava 3D',
  shortName: 'Keychain Strava 3D',
  hook: 'Makin Kalcer dengan Keychain Rute Strava favoritmu!',
  badge: 'Pre-Order',
  priceRange: 'Rp119.000 – Rp220.000',
  defaultLeadDays: 7,
  preorderMaxDays: 10,
  shippingPolicyText: 'Dikirim dalam 10 hari',

  descriptionId:
    'Gantungan kunci 3D print custom dari rute Strava kamu. Dilengkapi peta rute timbul, jarak, pace, waktu tempuh, serta pilihan fungsi kartu tap E-Money atau Flazz.',

  keyFeatures: [
    'Rute 3D timbul dengan aksen garis oranye khas Strava',
    'Plat data akurat: Peta, Jarak (KM), Pace, dan Waktu tempuh',
    'Pilihan varian Tanpa Kartu, E-Money, atau BCA Flazz aktif',
    'Ukuran proporsional 60mm x 110mm dengan ring logam',
  ],

  sourceOfTruth: {
    studioRating: '5.0',
    threadsUrl: 'https://www.threads.com/@jaynrrrrr/post/Dfg443YFJQX',
    threadsViews: '88.2K',
    threadsViewsNumber: 88200,
    threadsLikes: '1.977',
    threadsComments: '108',
    threadsReposts: '114',
    threadsShares: '542',
    threadsDate: '9 Nov 2026',
    threadsPersonal: '@jaynrrrrr',
    threadsMain: '@whereisit.ofc',
    studioLocation: 'Kab. Karawang & Jakarta',
    viralProofNotes:
      'Teruji tap di gate MRT Jakarta (indikator hijau & saldo muncul) serta praktis dibawa harian.',
    topRequestedRaces: 'Borobudur Marathon, Jakarta Running Festival, Full Marathon',
  },

  // 3 Confirmed Variations: Keychain Only, Emoney & Flazz by BCA (Batch 2)
  variations: [
    {
      id: 'var-57x94',
      name: '60mm x 110mm',
      price: 119000,
      image: '/images/strava-keychain/keychain-04.jpg',
      badge: 'Keychain Only',
      shortDesc: 'Keychain Only ukuran 60mm x 110mm — tanpa fungsi tap E-Money / Flazz.',
      features: [
        'Keychain Only — tanpa fungsi tap E-Money / Flazz',
        'Cetak 3D rute lari custom (60mm x 110mm)',
        'Peta rute, jarak, pace, & waktu tempuh',
        'Termasuk ring gantungan kunci',
      ],
      includesEmoney: false,
    },
    {
      id: 'var-emoney',
      name: '60mm x 110mm Emoney',
      price: 180000,
      image: '/images/strava-keychain/keychain-05.jpg',
      badge: 'Populer',
      isPopular: true,
      shortDesc: 'Keychain rute Strava 3D ukuran 60mm x 110mm dengan chip E-Money aktif.',
      features: [
        'Cetak 3D rute lari custom (60mm x 110mm)',
        'Chip E-Money terintegrasi & siap tap',
        'Peta rute, jarak, pace, & waktu tempuh',
        'Termasuk ring gantungan kunci',
      ],
      includesEmoney: true,
      emoneyNote: 'Detail desain dikonfirmasi via WhatsApp sebelum cetak.',
    },
    {
      id: 'var-flazz',
      name: '60mm x 110mm Flazz',
      price: 220000,
      image: '/images/strava-keychain/keychain-06.jpg',
      badge: 'Flazz by BCA',
      shortDesc: 'Keychain rute Strava 3D ukuran 60mm x 110mm dengan kartu Flazz by BCA aktif.',
      features: [
        'Termasuk kartu Flazz by BCA aktif — siap tap',
        'Cetak 3D rute lari custom (60mm x 110mm)',
        'Peta rute, jarak, pace, & waktu tempuh',
        'Termasuk ring gantungan kunci',
      ],
      includesEmoney: true,
      emoneyNote: 'Menggunakan kartu Flazz by BCA aktif; detail desain dikonfirmasi via WhatsApp sebelum cetak.',
    },
  ] as StravaVariation[],

  gallery: [
    {
      id: 'img-4',
      type: 'image' as const,
      title: 'Detail 3D Rute & Statistik',
      caption: 'Rute timbul presisi dengan jarak, pace, dan waktu tempuh.',
      src: '/images/strava-keychain/keychain-04.jpg',
      aspectRatio: '1/1',
      badge: 'Detail 3D',
    },
    {
      id: 'img-5',
      type: 'image' as const,
      title: 'Praktis Dikaitkan',
      caption: 'Ringkas dibawa untuk lari maupun komuter harian.',
      src: '/images/strava-keychain/keychain-05.jpg',
      aspectRatio: '1/1',
      badge: 'Everyday Carry',
    },
    {
      id: 'img-6',
      type: 'image' as const,
      title: 'Siap Tap di Stasiun',
      caption: 'Berfungsi sebagai kartu tap transportasi dan pembayaran.',
      src: '/images/strava-keychain/keychain-06.jpg',
      aspectRatio: '1/1',
      badge: 'Tap & Go',
    },
    {
      id: 'vid-mrt-tap',
      type: 'video' as const,
      title: 'Uji Tap Gate MRT Jakarta',
      caption: 'Tap langsung di gerbang MRT: respons cepat dan saldo langsung tampil.',
      src: process.env.NEXT_PUBLIC_STRAVA_VIDEO_MRT_URL || '/videos/strava-keychain/threads-mrt-tap.mp4',
      isTodo: !process.env.NEXT_PUBLIC_STRAVA_VIDEO_MRT_URL,
      todoLabel: 'Slot video tap MRT Jakarta',
      highlightBadge: '88.2K Views',
    },
    {
      id: 'vid-pants-clip',
      type: 'video' as const,
      title: 'Pemakaian Harian',
      caption: 'Ringan dikaitkan di celana atau tas saat bepergian.',
      src: process.env.NEXT_PUBLIC_STRAVA_VIDEO_CLIP_URL || '/videos/strava-keychain/threads-clip-pants.mp4',
      isTodo: !process.env.NEXT_PUBLIC_STRAVA_VIDEO_CLIP_URL,
      todoLabel: 'Slot video pemakaian harian',
      highlightBadge: 'Komuter',
    },
    {
      id: 'vid-blender-cad',
      type: 'video' as const,
      title: 'Proses Modeling 3D',
      caption: 'Rekonstruksi jalur GPS menjadi relief 3D sebelum dicetak.',
      src: process.env.NEXT_PUBLIC_STRAVA_VIDEO_BLENDER_URL || '/videos/strava-keychain/threads-blender-cad.mp4',
      isTodo: !process.env.NEXT_PUBLIC_STRAVA_VIDEO_BLENDER_URL,
      todoLabel: 'Slot video modeling 3D',
      highlightBadge: '3D CAD',
    },
  ],

  story: [
    {
      phase: 'Momen',
      title: 'Garis Finish yang Berarti',
      text: 'Setiap race dan personal best punya cerita latihan panjang yang layak dikenang.',
    },
    {
      phase: 'Masalah',
      title: 'Tersimpan di Galeri',
      text: 'Medali sering berakhir di laci dan screenshot Strava tenggelam di ponsel.',
    },
    {
      phase: 'Solusi',
      title: 'Objek Fisik Personal',
      text: 'Kami mencetak peta rute, jarak, pace, dan waktumu menjadi gantungan kunci 3D timbul.',
    },
    {
      phase: 'Fungsi',
      title: 'Dipakai Setiap Hari',
      text: 'Tersedia dengan chip E-Money / Flazz aktif untuk tap transportasi harian.',
    },
  ],

  whatYouGet: [
    {
      title: 'Keychain 3D Custom (60mm x 110mm)',
      desc: 'Cetak 3D timbul dengan garis rute oranye khas Strava.',
    },
    {
      title: 'Data Aktivitas Akurat',
      desc: 'Peta rute, jarak (KM), pace, dan waktu sesuai data larimu.',
    },
    {
      title: 'Opsi Chip E-Money / Flazz',
      desc: 'Langsung bisa digunakan untuk tap MRT, KRL, TransJakarta, dan tol.',
    },
    {
      title: 'Ring Gantungan Kunci',
      desc: 'Ring logam kokoh yang siap dikaitkan ke tas atau celana.',
    },
  ],

  howItWorks: [
    {
      step: '01',
      title: 'Pilih Varian & Bayar',
      desc: 'Pilih varian dan wilayah pengiriman, lalu selesaikan pembayaran.',
      highlight: 'QRIS, VA, E-Wallet & Kartu',
    },
    {
      step: '02',
      title: 'Isi Data Rute Strava',
      desc: 'Unggah screenshot dan link aktivitas Strava kamu setelah pembayaran.',
      highlight: 'Wajib diisi pasca bayar',
    },
    {
      step: '03',
      title: 'Approve Preview 3D',
      desc: 'Admin mengirimkan preview desain 3D via WhatsApp untuk kamu setujui.',
      highlight: 'Cetak dimulai setelah approve',
    },
    {
      step: '04',
      title: 'Cetak 3D & Kirim',
      desc: 'Pesanan dicetak, melewati QC, dan dikirim beserta nomor resi.',
      highlight: 'Estimasi 5–7 hari kerja',
    },
  ],

  faqs: [
    {
      q: 'Bagaimana cara mengirim data rute Strava?',
      a: 'Setelah pembayaran selesai, kamu akan diarahkan ke form untuk menempelkan link Strava dan mengunggah screenshot aktivitas lari.',
    },
    {
      q: 'Apakah harus menggunakan aplikasi Strava?',
      a: 'Tidak harus. Kamu bisa mengunggah screenshot rute dari Garmin, Coros, Nike Run Club, atau Apple Fitness.',
    },
    {
      q: 'Apa perbedaan 3 varian yang tersedia?',
      a: 'Varian 60mm x 110mm (Rp119.000) khusus gantungan kunci visual tanpa chip kartu. Varian E-Money (Rp180.000) dan Flazz (Rp220.000) sudah menanamkan chip kartu tap aktif di dalamnya.',
    },
    {
      q: 'Berapa lama proses pengerjaan?',
      a: 'Estimasi produksi 5–7 hari kerja sejak kamu menyetujui preview desain 3D via WhatsApp (total pengiriman maksimal 10 hari).',
    },
  ],
};

export const COMING_SOON_HIGHLIGHTS = [
  {
    id: 'strava-route-lamp',
    slug: '/strava-route-lamp',
    name: 'Strava Route Lamp',
    shortName: 'Strava Route Lamp',
    badge: 'Segera Hadir',
    statusLabel: 'Tahap Pengembangan',
    image: '/images/coming-soon/strava-route-lamp.jpg',
    notifyProductKey: 'Strava Route Lamp',
    notifyCategoryGroup: 'Minat Lamp',
    hook: 'Lampu meja akrilik dengan ukiran laser rute marathon, pace, dan jarak tempuhmu.',
    whatItIs:
      'Kombinasi lembaran akrilik ukir laser, dudukan 3D print presisi, dan cahaya LED hangat untuk meja kerja atau ruang pribadi.',
    useCases: [
      'Memorabilia marathon & personal best',
      'Lampu aksen meja kerja',
      'Hadiah spesial untuk pelari',
    ],
    waMessage: 'Halo WhereIsIt, saya mau diinfokan saat Strava Route Lamp ready.',
  },
  {
    id: 'smart-cube',
    slug: '/smart-cube',
    name: 'Smart Cube Display',
    shortName: 'Smart Cube',
    badge: 'Segera Hadir',
    statusLabel: 'Tahap Pengembangan',
    image: '/images/coming-soon/smart-cube.jpg',
    notifyProductKey: 'Smart Cube',
    notifyCategoryGroup: 'Minat Cube',
    hook: 'Kubus meja pintar dengan relief rute 3D di atas dan layar statistik lari mingguan.',
    whatItIs:
      'Display meja 15x15 cm yang memadukan kontur topografi 3D fisik dengan ringkasan aktivitas Strava dan pengingat latihan.',
    useCases: [
      'Pemantau jarak lari mingguan di meja kerja',
      'Artefak topografi 3D + layar statistik',
      'Pengingat jadwal latihan & istirahat',
    ],
    waMessage: 'Halo WhereIsIt, saya mau diinfokan saat Smart Cube ready.',
  },
];

export const COMING_SOON_LINEUP = [
  {
    id: 'activity-ring-lamp',
    name: 'Activity Ring Lamp',
    concept: 'Lampu indikator progress target lari mingguan.',
    badge: 'Segera Hadir',
    notifyProductKey: 'Activity Ring Lamp',
  },
  {
    id: 'smart-sleep-lamp',
    name: 'Smart Sleep Lamp',
    concept: 'Lampu tidur dengan pencahayaan sirkadian & pengingat waktu istirahat.',
    badge: 'Segera Hadir',
    notifyProductKey: 'Smart Sleep Lamp',
  },
  {
    id: 'strava-route-light-frame',
    name: 'Route Light Frame',
    concept: 'Bingkai lampu akrilik rute lari dengan base 3D print.',
    badge: 'Segera Hadir',
    notifyProductKey: 'Strava Route Light Frame',
  },
  {
    id: 'strava-reminder-clock',
    name: 'Runner Desk Clock',
    concept: 'Jam meja minimalis dengan pengingat jadwal lari.',
    badge: 'Segera Hadir',
    notifyProductKey: 'Strava Reminder Clock',
  },
  {
    id: 'strava-key-display-mini',
    name: 'Key Display Mini',
    concept: 'Display mini portabel untuk statistik lari terakhir.',
    badge: 'Segera Hadir',
    notifyProductKey: 'Strava Key Display Mini',
  },
  {
    id: 'floating-magnetic-lamp',
    name: 'Floating Magnetic Lamp',
    concept: 'Lampu melayang dengan modul levitasi magnetik.',
    badge: 'Eksplorasi',
    isExperimental: true,
    notifyProductKey: 'Floating Magnetic Lamp',
  },
];

export const ALL_NOTIFY_PRODUCTS = [
  { value: 'Strava Route Lamp', label: 'Strava Route Lamp', group: 'Minat Lamp' },
  { value: 'Smart Cube', label: 'Smart Cube Display', group: 'Minat Cube' },
  { value: 'Activity Ring Lamp', label: 'Activity Ring Lamp', group: 'Minat Lineup Lainnya' },
  { value: 'Smart Sleep Lamp', label: 'Smart Sleep Lamp', group: 'Minat Lineup Lainnya' },
  { value: 'Strava Route Light Frame', label: 'Route Light Frame', group: 'Minat Lineup Lainnya' },
  { value: 'Strava Reminder Clock', label: 'Runner Desk Clock', group: 'Minat Lineup Lainnya' },
  { value: 'Strava Key Display Mini', label: 'Key Display Mini', group: 'Minat Lineup Lainnya' },
  { value: 'Floating Magnetic Lamp', label: 'Floating Magnetic Lamp', group: 'Minat Lineup Lainnya' },
];

export function getWhatsAppAdminLink(orderId?: string, customMessage?: string): string {
  const rawNumber = process.env.NEXT_PUBLIC_WA_ADMIN_NUMBER || '6285128066354';
  const number = rawNumber.replace(/[^0-9]/g, '');
  if (customMessage) {
    return `https://wa.me/${number}?text=${encodeURIComponent(customMessage)}`;
  }
  let message = 'Halo WhereIsIt, saya ingin bertanya mengenai Keychain Strava.';
  if (orderId) {
    message += ` (Order ID: ${orderId})`;
  }
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
