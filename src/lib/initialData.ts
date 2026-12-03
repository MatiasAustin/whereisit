import { Product } from '@/types';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-strava-keychain',
    slug: 'keychain-strava',
    name: 'Keychain Custom Data Strava x Where Is It? 3D print Custom',
    category: 'Desk Objects',
    price: 119000,
    badge: 'popular',
    shortDescription:
      'Rute lari kamu, sekarang bisa dipegang. Gantungan kunci 3D print dari rute Strava kamu sendiri lengkap dengan peta rute, jarak, pace, dan waktu tempuh.',
    description:
      'Gantungan Kunci Rute Lari Custom 3D Print — Strava x whereisit? rute lari kamu, sekarang bisa dipegang. gantungan kunci 3d print dari rute strava kamu sendiri — lengkap dengan peta rute, jarak, pace, dan waktu tempuh. cocok buat kenang-kenangan race, pb pertama, atau sekadar bukti kamu pernah lari sejauh itu.',
    materials: '3D Print Topografi Timbul, Ring Gantungan Logam',
    dimensions: '60mm x 110mm',
    weight: '45 g',
    layerResolution: '0.12mm Topografi 3D Timbul',
    colorOptions: ['60mm x 110mm', '60mm x 110mm Emoney', '60mm x 110mm Flazz'],
    images: [
      '/images/strava-keychain/keychain-04.jpg',
      '/images/strava-keychain/keychain-05.jpg',
      '/images/strava-keychain/keychain-06.jpg',
    ],
    featured: true,
    stock: 50,
    status: 'ACTIVE',
    rating: 5.0,
    tags: ['strava', 'keychain', '3d-print', 'pre-order'],
    createdAt: '2026-11-16T00:00:00.000Z',
    updatedAt: '2026-11-16T00:00:00.000Z',
  },
];
