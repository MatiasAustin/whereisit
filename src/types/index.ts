export type ProductCategory =
  | 'Studio Custom 3D'
  | 'Accessories & Keychains'
  | 'Desk Objects'
  | 'Lighting & Lamps'
  | 'Smart Displays'
  | 'Home & Decor'
  | 'Small Furniture'
  | 'Character & Collectibles'
  | (string & {});

export type ProductBadge =
  | 'Pre-Order'
  | 'popular'
  | 'profitably'
  | 'premium'
  | 'limited'
  | 'signature'
  | 'new'
  | (string & {});

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  price: number;
  compareAtPrice?: number;
  badge?: ProductBadge;
  isPreorder?: boolean;
  description: string;
  shortDescription: string;
  materials: string;
  dimensions: string;
  weight: string;
  layerResolution: string;
  colorOptions: string[];
  images: string[];
  featured: boolean;
  stock: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  rating: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  product: Product;
  quantity: number;
  selectedColor?: string;
  note?: string;
}

export interface CustomDesignInquiry {
  id: string;
  clientName: string;
  email: string;
  phone: string;
  projectType: 'Home Decor' | 'Small Furniture' | 'Desk Object' | 'Functional Hardware' | 'Other';
  dimensionConstraints?: string;
  estimatedBudget?: string;
  description: string;
  desiredTimeline?: string;
  status: 'NEW' | 'IN_REVIEW' | 'QUOTED' | 'IN_PRODUCTION' | 'COMPLETED';
  createdAt: string;
}

export interface CustomCharacterInquiry {
  id: string;
  clientName: string;
  email: string;
  phone: string;
  characterType: 'Self / Portrait' | 'Couple' | 'Pet' | 'Custom Mascot';
  style: 'Chibi Petite' | 'Minimalist Line' | 'Comic Stylized' | 'Mascot Costume';
  plaqueText?: string;
  photoUrl?: string;
  referenceNotes: string;
  status: 'NEW' | '3D_MODELING' | 'REVISION' | 'PRINTING' | 'SHIPPED';
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  selectedColor?: string;
  image: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    postalCode: string;
    notes?: string;
  };
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  shippingCarrier: string;
  paymentMethod: string;
  paymentStatus: 'PENDING' | 'PAID' | 'VERIFIED' | 'FAILED' | 'EXPIRED';
  orderStatus: 'PENDING' | 'PROCESSING' | 'PRINTING' | 'SHIPPED' | 'DELIVERED';
  paymentGateway?: PaymentGatewayId;
  paymentDetails?: {
    provider?: PaymentGatewayId;
    invoiceId?: string;
    paymentUrl?: string;
    paidAt?: string;
    transactionId?: string;
    mayarTransactionId?: string;
    channel?: string;
    environment?: PaymentGatewayEnvironment;
  };
  createdAt: string;
}

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  customerType: 'RETAIL' | 'STUDIO_PARTNER' | 'INTERIOR_DESIGNER' | 'COLLECTOR';
  city?: string;
  ordersCount: number;
  totalSpent: number;
  notes?: string;
  createdAt: string;
}

export interface Discount {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number; // percentage (e.g. 15), fixed IDR (e.g. 50000), or max shipping cap IDR (0 = 100% free shipping)
  minPurchase?: number;
  usageLimit?: number;
  usageCount: number;
  status: 'ACTIVE' | 'EXPIRED' | 'DISABLED';
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
}

export interface DraftOrder {
  id: string;
  draftNumber: string;
  customerName: string;
  email: string;
  phone?: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: 'DRAFT' | 'INVOICED' | 'CONVERTED';
  notes?: string;
  createdAt: string;
}

export interface AbandonedCheckout {
  id: string;
  checkoutNumber: string;
  customerEmail: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  recoveryStatus: 'NOT_RECOVERED' | 'EMAIL_SENT' | 'RECOVERED';
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  author: string;
  email: string;
  rating: number;
  title: string;
  content: string;
  verifiedPurchase: boolean;
  status: 'APPROVED' | 'PENDING' | 'HIDDEN';
  createdAt: string;
}

export interface Subscriber {
  id: string;
  email: string;
  source: string;
  createdAt: string;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  productCount: number;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface HomepageContent {
  // Hero Section
  heroHeadlineTag: string;
  heroHeadlineTitle: string;
  heroBadge?: string;
  heroPromoHeadline?: string;
  heroStatement: string;
  heroCtaPrimary: string;
  heroCtaSecondary: string;
  heroSpecLayer: string;
  heroSpecMaterial: string;
  heroMainImage?: string;
  heroMainLabel?: string;
  heroMainPrice?: string;
  heroMainLink?: string;
  heroShortcut1Title: string;
  heroShortcut1Image: string;
  heroShortcut2Title: string;
  heroShortcut2Image: string;

  // About Section (01/ Philosophy & Context)
  aboutSectionTag: string;
  aboutTitle: string;
  aboutLocationTag: string;
  aboutStoreImage: string;
  aboutStoreCaption: string;
  aboutDetailImage: string;
  aboutDetailTag: string;
  aboutStoryP1: string;
  aboutStoryP2: string;
  aboutPillar1Title: string;
  aboutPillar1Desc: string;
  aboutPillar2Title: string;
  aboutPillar2Desc: string;

  // Custom Design Section
  customDesignTag: string;
  customDesignTitle: string;
  customDesignDescription: string;

  // Custom Character Section
  customCharacterTag: string;
  customCharacterTitle: string;
  customCharacterDescription: string;

  // Studio Standards (Craft & Infill)
  studioStandardsTag: string;
  studioStandardsTitle: string;
  studioStandardsSubtitle: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl?: string;
  footerLogoUrl?: string;
  faviconUrl?: string;
  contactEmail: string;
  contactPhone: string;
  studioAddress: string;
  currency: string;
  taxRate: number;
  announcementText: string;
  announcementActive: boolean;
  checkoutNoticeActive?: boolean;
  checkoutNoticeTitle?: string;
  checkoutNoticeText?: string;
  shippingCarriers: { name: string; fee: number; active: boolean }[];
  paymentMethods: { name: string; type: string; active: boolean }[];
  homepageContent?: HomepageContent;
}

export interface JournalArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: string;
  author: string;
  status: 'PUBLISHED' | 'DRAFT';
  publishedAt: string;
}

// ---------------- STRAVA PRE-ORDER TYPES ---------------- //

export type StravaOrderStatus =
  | 'Baru'
  | 'Menunggu Pembayaran'
  | 'Dibayar — Data Belum Lengkap'
  | 'Proses Desain'
  | 'Data Diterima — Menunggu Konfirmasi Desain'
  | 'Desain Dikonfirmasi'
  | 'Antri Produksi'
  | 'Produksi'
  | 'QC / Finishing'
  | 'Packing'
  | 'Siap Kirim'
  | 'Dikirim'
  | 'Selesai'
  | 'Batal';

export type PaymentStatusType = 'Belum Bayar' | 'DP' | 'Lunas' | 'Batal';

export interface StravaVariation {
  id: string;
  name: string;
  price: number;
  image?: string;
  originalPrice?: number;
  badge?: string;
  shortDesc: string;
  features: string[];
  includesEmoney: boolean;
  emoneyNote?: string;
  isPopular?: boolean;
  todoNote?: string;
}

export type VideoFormatOption = 'auto' | 'short' | 'full';
export type VideoRatioOption = 'auto' | '16:9' | '9:16' | '4:5' | '1:1';

export interface StravaGalleryMediaItem {
  id: string;
  type: 'image' | 'video';
  title: string;
  caption: string;
  src: string;
  badge?: string;
  highlightBadge?: string;
  videoFormat?: VideoFormatOption;
  aspectRatio?: VideoRatioOption;
  thumbnailUrl?: string;
  isTodo?: boolean;
  todoLabel?: string;
}

export type TransactionFormFieldType =
  | 'short_text'
  | 'long_text'
  | 'dropdown'
  | 'multiple_choice';

export interface TransactionFormField {
  id: string;
  label: string;
  type: TransactionFormFieldType;
  options?: string[];
  placeholder?: string;
}

export interface TransactionFormConfig {
  required: boolean;
  fields: TransactionFormField[];
}

export interface StravaMediaConfig {
  heroImage: string;
  variationImages: Record<string, string>;
  variationPrices?: Record<string, number>;
  customVariations?: StravaVariation[];
  gallery: StravaGalleryMediaItem[];
  transactionForm?: TransactionFormConfig;
  updatedAt: string;
}

export interface NotifyListEntry {
  id: string;
  name: string;
  whatsapp: string;
  product: string; // e.g. 'Strava Route Lamp' | 'Smart Cube' | 'Activity Ring Lamp' | etc.
  categoryGroup: string; // e.g. 'Minat Lamp' | 'Minat Cube' | 'Minat Lineup Lainnya'
  createdAt: string;
}

export interface StravaCustomData {
  stravaUrl: string;
  images: string[];
  eventName: string;
  eventDate: string;
  distance: string;
  pace: string;
  duration: string;
  engravedText?: string;
  adminNotes?: string;
  submittedAt?: string;
  keychainName?: string;
  routeColor?: string;
  eventLogoUrl?: string;
}

export type PaymentProvider = 'clicky' | 'mayar' | 'midtrans' | 'xendit' | 'tripay' | 'doku';
export type PaymentGatewayId = PaymentProvider;
export type PaymentGatewayEnvironment = 'sandbox' | 'production';

export interface StravaPreOrder {
  id: string; // WSI-YYYYMMDD-XXXX
  orderNumber: string;
  productType: 'keychain-strava';
  variationId: string;
  variationName: string;
  qty?: number;
  unitPrice?: number;
  dpPaid?: number;
  remainingBalance?: number;
  paymentStatus?: PaymentStatusType | string;
  channel?: string;
  shippingCourier?: string;
  trackingNumber?: string;
  shippedAt?: string;
  estimatedCompletionDate?: string;
  invoiceNo?: string;
  needsAdminConfirmation?: boolean;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    postalCode?: string;
    notes?: string;
    shippingAddress?: string;
  };
  price: number;
  subtotal: number;
  shippingFee: number;
  shippingRegion?: 'Jabodetabek' | 'Luar Jabodetabek';
  total: number;
  status: StravaOrderStatus;
  paymentMethod?: string;
  paymentVerified?: boolean;
  paymentVerifiedAt?: string | null;
  clickyFee?: number | null;
  paymentDetails?: {
    provider?: PaymentGatewayId;
    environment?: PaymentGatewayEnvironment;
    transactionId?: string;
    invoiceId?: string;
    invoiceNo?: string;
    paymentUrl?: string;
    paidAt?: string;
    mayarTransactionId?: string;
    channel?: string;
    clickyLink?: string;
    shippingRegion?: string;
    paymentVerified?: boolean;
    paymentVerifiedAt?: string | null;
    clickyFee?: number | null;
    paymentStatus?: PaymentStatusType | string;
    unitPrice?: number;
    qty?: number;
    dpPaid?: number;
    remainingBalance?: number;
    needsAdminConfirmation?: boolean;
  };
  stravaData?: StravaCustomData;
  production?: {
    queuePosition?: number;
    estimatedDays?: number;
    estimatedCompletionDate?: string;
    resiNumber?: string;
    trackingNumber?: string;
    courier?: string;
    courierName?: string;
    internalAdminNotes?: string;
    adminNotes?: string;
    assignedMachine?: string;
    confirmedAt?: string;
    startedAt?: string;
    batchId?: string;
    batchName?: string;
    scheduledDate?: string;
    targetCompletionDate?: string;
    stage?: string;
    priority?: 'NORMAL' | 'HIGH' | 'URGENT';
    completedAt?: string;
    qty?: number;
    shippingDate?: string;
    shippedAt?: string;
    // Design Preview & Customer Approval Flow
    designPreviewUrl?: string;
    designPreviewNote?: string;
    designUploadedAt?: string;
    designApprovalStatus?: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REVISION_REQUESTED';
    designApprovedAt?: string;
    designRevisionNote?: string;
    designRevisionHistory?: {
      note: string;
      requestedAt: string;
      by?: string;
    }[];
    designCommentThread?: {
      id: string;
      sender: 'ADMIN' | 'CUSTOMER';
      author: string;
      message: string;
      imageUrl?: string;
      sentAt: string;
      emailSent?: boolean;
    }[];
    designEmailSentAt?: string;
    designEmailSentTo?: string;
    designEmailSentCount?: number;
    // Delivery Confirmation & Review Flow
    customerConfirmedDeliveryAt?: string;
    customerReviewedAt?: string;
    customerReviewId?: string;
    // Follow-up Tracking & Anti-Spam Cooldown
    followUpCount?: number;
    lastFollowUpAt?: string;
    lastFollowUpType?: string;
    followUpHistory?: {
      type: string;
      label: string;
      sentAt: string;
      to?: string;
    }[];
    // Custom Requests (from Customer, Admin Manual, or MCP/WhatsApp Muse) & Phase SLA Tracking
    customRequests?: {
      id: string;
      text: string;
      source: 'CUSTOMER' | 'ADMIN' | 'WHATSAPP_MCP';
      author?: string;
      createdAt: string;
    }[];
    stageEnteredAt?: string;
    // Request Edit Data Tracking & History
    editRequestCount?: number;
    lastEditRequestAt?: string;
    lastEditRequestTitle?: string;
    editRequestHistory?: {
      title: string;
      note?: string;
      sentAt: string;
      to?: string;
      via?: string;
    }[];
  };
  isExample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicQueueItem {
  id: string; // masked, e.g. WSI-20261113-****
  maskedName: string; // e.g. Budi S.
  variationName: string;
  status: StravaOrderStatus;
  queuePosition?: number;
  estimatedDate?: string;
  isExample?: boolean;
  createdAt: string;
}

export interface QueueSettings {
  enabled?: boolean;
  defaultLeadDays: number;
  customLeadNote: string;
  queueTitle?: string;
  queueSubtitle?: string;
  card1Title?: string;
  card1Subtitle?: string;
  card2Title?: string;
  card2Subtitle?: string;
  card3Title?: string;
  card3Subtitle?: string;
  card4Title?: string;
  card4Subtitle?: string;
  card4Value?: string;
  stageLabels?: Record<string, string>;
  updatedAt: string;
}

// ---------------- PRODUCTION & BATCH TYPES ---------------- //

export interface ProductionBatch {
  id: string;
  name: string;
  scheduledDate?: string;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
  notes?: string;
  totalItems?: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------- INSPO TYPES ---------------- //

export type InspoPlatform = 'facebook' | 'threads' | 'instagram' | 'tiktok' | 'youtube' | 'pinterest' | 'twitter' | 'web';

export interface InspoItem {
  id: string;
  url: string;
  notes: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  platform: InspoPlatform;
  favicon?: string;
  siteName?: string;
  status?: 'IDEA' | 'RESEARCH' | 'PLANNED' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
}

// ---------------- MULTI-PAYMENT GATEWAY TYPES ---------------- //

export interface MayarGatewayConfig {
  enabled: boolean;
  environment: PaymentGatewayEnvironment;
  apiKey: string;
  apiBaseUrl?: string;
  webhookToken: string;
  paymentMode: 'invoice' | 'single_payment' | 'payme_link';
  expiryHours: number;
  payMeLink?: string;
  customerPortalUrl?: string;
}

export interface ClickyGatewayConfig {
  enabled: boolean;
  jabodetabekFee: number;
  luarJabodetabekFee: number;
}

export interface MidtransGatewayConfig {
  enabled: boolean;
  environment: PaymentGatewayEnvironment;
  serverKey: string;
  clientKey: string;
  merchantId?: string;
}

export interface XenditGatewayConfig {
  enabled: boolean;
  environment: PaymentGatewayEnvironment;
  secretKey: string;
  callbackToken: string;
}

export interface TripayGatewayConfig {
  enabled: boolean;
  environment: PaymentGatewayEnvironment;
  apiKey: string;
  privateKey: string;
  merchantCode: string;
  defaultChannel?: string;
}

export interface DokuGatewayConfig {
  enabled: boolean;
  environment: PaymentGatewayEnvironment;
  clientId: string;
  secretKey: string;
}

export interface PaymentGatewaysConfig {
  activeGateway: PaymentGatewayId;
  allowSandboxSimulationWhenUnconfigured: boolean;
  gateways: {
    mayar: MayarGatewayConfig;
    clicky: ClickyGatewayConfig;
    midtrans: MidtransGatewayConfig;
    xendit: XenditGatewayConfig;
    tripay: TripayGatewayConfig;
    doku: DokuGatewayConfig;
  };
  updatedAt?: string;
}



