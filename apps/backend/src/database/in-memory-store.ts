import {
  AddressDto,
  ShopStatus,
  UserAccountStatus,
  UserRole,
} from '../common/dto/sku-response.dto';
import type { PaymentMethod } from './schemas/checkout-session.schema';
import {
  AutopilotConfigDto,
  SellerShippingChannelsDto,
  ShopVoucherDto,
  StorefrontLayoutDto,
} from '../common/dto/shop-storefront.dto';
import { hashPassword } from '../common/security/password.util';
import type { SellerActionProposalModel } from './schemas/seller-action-proposal.schema';
import { SPRINT1_SEED_PRODUCTS, SeedProductRecord, SeedSkuRecord } from './seed-sprint1';

export interface InMemoryUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth?: string | null;
  addresses?: Array<AddressDto & { label?: 'HOME' | 'OFFICE' | 'OTHER'; addressLine?: string }>;
  role: UserRole;
  status: UserAccountStatus;
}

export interface InMemoryShopRecord {
  adminRestricted?: boolean;
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  pickupAddress?: AddressDto | null;
  policyAndPromotions: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  themeColor?: string;
  contactPhone?: string | null;
  shippingChannels?: SellerShippingChannelsDto;
  vouchers?: ShopVoucherDto[];
  storefrontLayout?: StorefrontLayoutDto | null;
  autopilotConfig?: AutopilotConfigDto;
  status: ShopStatus;
}

export interface InMemoryCartItemRecord {
  productId: string;
  variantId: string;
  shopId: string;
  quantity: number;
  selected: boolean;
}

export interface InMemoryCartRecord {
  id: string;
  buyerId: string;
  items: InMemoryCartItemRecord[];
}

export interface InMemoryCheckoutSessionRecord {
  id: string;
  buyerId: string;
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  paymentStatus: 'UNPAID' | 'PAID' | 'FAILED';
  totalGoodsAmount: number;
  totalShippingFee: number;
  totalDiscountAmount?: number;
  totalPayableAmount: number;
  orderIds: string[];
  failedShops: Array<{ shopId: string; shopName: string; reason: string }>;
  vnpTxnRef: string | null;
  vnpTransactionNo: string | null;
  sepayTransactionId?: string | null;
  paidAt: Date | null;
  createdAt: Date;
}

export interface InMemoryOrderItemRecord {
  orderItemId: string;
  productId: string;
  productName: string;
  variantId: string;
  skuCode: string;
  attributes: Record<string, string>;
  imageUrl: string | null;
  unitSellingPrice: number;
  originalUnitPrice?: number | null;
  campaignId?: string | null;
  campaignItemId?: string | null;
  campaignBadge?: string | null;
  quantity: number;
  weightGrams: number;
  isReviewed: boolean;
}

export interface InMemoryOrderGeoAddress {
  fullName: string;
  phone: string;
  addressLine: string;
  province: string;
  lat: number | null;
  lng: number | null;
}

export interface InMemoryOrderRecord {
  id: string;
  orderCode: string;
  checkoutSessionId: string;
  buyerId: string;
  shopId: string;
  shopName: string;
  shippingAddress: InMemoryOrderGeoAddress;
  pickupAddress: InMemoryOrderGeoAddress;
  shippingChannel: 'STANDARD' | 'EXPRESS_2H';
  shippingZone: 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';
  distanceKm: number;
  durationMinutes: number;
  routePolyline: string;
  totalWeightGrams: number;
  shippingFee: number;
  goodsSubtotal: number;
  voucherCode?: string | null;
  voucherDiscount?: number;
  platformVoucherCode?: string | null;
  platformVoucherDiscount?: number;
  platformSubsidyAmount?: number;
  sellerCoFundAmount?: number;
  campaignIds?: string[];
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'UNPAID' | 'PAID' | 'FAILED';
  orderStatus:
    | 'PENDING_CONFIRM'
    | 'CONFIRMED'
    | 'SHIPPING'
    | 'COMPLETED'
    | 'CANCELLED';
  completionSource: 'BUYER_CONFIRMED' | 'AUTO_72H' | null;
  items: InMemoryOrderItemRecord[];
  confirmedAt: Date | null;
  shippedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
}

const DEMO_HASH = hashPassword('Password123!');

export const IN_MEMORY_USERS: InMemoryUserRecord[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'seller.fashion@vku.udn.vn',
    passwordHash: DEMO_HASH,
    fullName: 'Chủ Shop Thời Trang A',
    role: 'SELLER',
    status: 'ACTIVE',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'seller.beauty@vku.udn.vn',
    passwordHash: DEMO_HASH,
    fullName: 'Chủ Shop Mỹ Phẩm B',
    role: 'SELLER',
    status: 'ACTIVE',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'buyer.demo@vku.udn.vn',
    passwordHash: DEMO_HASH,
    fullName: 'Người mua hàng Demo',
    role: 'BUYER',
    status: 'ACTIVE',
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    email: 'admin@vku.udn.vn',
    passwordHash: DEMO_HASH,
    fullName: 'Quản trị viên VKU',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
];

export const IN_MEMORY_SHOPS: InMemoryShopRecord[] = [
  {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    ownerId: '00000000-0000-4000-8000-000000000001',
    name: 'Shop Thời Trang A (Việt Hàn Style)',
    description: 'Chuyên thời trang phong cách trẻ trung, chất liệu cotton cao cấp.',
    pickupAddress: {
      recipientName: 'Kho Shop Thời Trang A',
      phone: '0905111222',
      province: 'Đà Nẵng',
      district: 'Ngũ Hành Sơn',
      ward: 'Hòa Quý',
      streetAddress: '470 Trần Đại Nghĩa',
      lat: 15.97526,
      lng: 108.253227,
      isDefault: true,
    },
    policyAndPromotions:
      'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
    vouchers: [
      {
        code: 'STYLE10',
        title: 'Giảm 10% cho đơn từ 300k',
        discountType: 'PERCENT',
        discountValue: 10,
        maxDiscount: 50000,
        minOrderValue: 300000,
        expiresAt: '2027-12-31',
        isActive: true,
      },
    ],
    status: 'ACTIVE',
  },
  {
    id: 'bbbb2222-2222-4222-8222-222222222222',
    ownerId: '00000000-0000-4000-8000-000000000002',
    name: 'Shop Mỹ Phẩm B (Glow Beauty)',
    description: 'Mỹ phẩm chính hãng, chăm sóc sắc đẹp và làn da chuẩn Hàn.',
    pickupAddress: {
      recipientName: 'Kho Shop Mỹ Phẩm B',
      phone: '0909333444',
      province: 'TP. Hồ Chí Minh',
      district: 'Quận 1',
      ward: 'Bến Nghé',
      streetAddress: '12 Lê Lợi',
      lat: 10.773156,
      lng: 106.701092,
      isDefault: true,
    },
    policyAndPromotions:
      'Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%.',
    vouchers: [
      {
        code: 'GLOW25K',
        title: 'Giảm ngay 25.000đ đơn từ 250k',
        discountType: 'FIXED',
        discountValue: 25000,
        maxDiscount: null,
        minOrderValue: 250000,
        expiresAt: '2027-12-31',
        isActive: true,
      },
    ],
    status: 'ACTIVE',
  },
];

export interface InMemorySkuRecord extends SeedSkuRecord {
  batchCode?: string | null;
  expiryDate?: string | null;
}

export interface InMemoryProductRecord extends SeedProductRecord {
  adminRestricted?: boolean;
  variants: InMemorySkuRecord[];
  verifiedCareOrSizeGuide?: string | null;
  version: number;
  images?: string[];
  weightGrams?: number;
  dimensionsCm?: { length: number; width: number; height: number } | null;
  visualEmbedding?: number[];
  visualEmbeddingModel?: string;
}

export const IN_MEMORY_PRODUCTS: InMemoryProductRecord[] = SPRINT1_SEED_PRODUCTS.map(
  (p) => ({
    ...p,
    version: 1,
    variants: p.variants.map((v) => ({ ...v })),
  }),
);

export interface InMemoryReviewRecord {
  id: string;
  orderId: string;
  orderItemId: string;
  buyerId: string;
  buyerDisplayName: string;
  productId: string;
  shopId: string;
  skuCode: string;
  rating: number;
  content: string;
  editCount: number;
  revision: number;
  source: 'VERIFIED_PURCHASE' | 'CSV_IMPORT' | 'SEED';
  helpfulCount: number;
  aiSummary: {
    analysisId: string | null;
    status: 'PENDING' | 'COMPLETED' | 'FAILED';
    modelVersion: string | null;
    aspects: Array<{ aspect: string; sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' }>;
    credibilityWeight: number;
    isSuspicious: boolean;
    suspicionReasons: string[];
  };
  sellerReply: {
    draftText: string | null;
    publishedText: string | null;
    repliedAt: Date | null;
  };
  isHiddenByAdmin: boolean;
  createdAt: Date;
}

export const IN_MEMORY_CARTS: InMemoryCartRecord[] = [];
export const IN_MEMORY_CHECKOUT_SESSIONS: InMemoryCheckoutSessionRecord[] = [];
export const IN_MEMORY_ORDERS: InMemoryOrderRecord[] = [];
export type InMemorySellerActionProposalRecord = Omit<SellerActionProposalModel, '_id'> & {
  id: string;
};

export const IN_MEMORY_SELLER_ACTION_PROPOSALS: InMemorySellerActionProposalRecord[] = [];

export const IN_MEMORY_REVIEWS: InMemoryReviewRecord[] = [
  {
    id: 'rev-a-0001-4000-8000-000000000001',
    orderId: 'ord-seed-a-1',
    orderItemId: 'item-seed-a-1',
    buyerId: '00000000-0000-4000-8000-000000000003',
    buyerDisplayName: 'Người mua hàng Demo',
    productId: '11111111-1111-4111-8111-111111111101',
    shopId: 'aaaa1111-1111-4111-8111-111111111111',
    skuCode: 'AO-COTTON-TRANG-M',
    rating: 3,
    content: 'Áo cotton mặc mát nhưng form hơi ôm vai, giao hàng nhanh.',
    editCount: 0,
    revision: 1,
    source: 'VERIFIED_PURCHASE',
    helpfulCount: 1,
    aiSummary: {
      analysisId: 'ana-seed-a-1',
      status: 'COMPLETED',
      modelVersion: 'bamibert-v3',
      aspects: [
        { aspect: 'fabric', sentiment: 'POSITIVE' },
        { aspect: 'size_fit', sentiment: 'NEGATIVE' },
        { aspect: 'shipping', sentiment: 'POSITIVE' },
      ],
      credibilityWeight: 0.94,
      isSuspicious: false,
      suspicionReasons: [],
    },
    sellerReply: {
      draftText: null,
      publishedText: null,
      repliedAt: null,
    },
    isHiddenByAdmin: false,
    createdAt: new Date('2026-11-20T08:00:00Z'),
  },
  {
    id: 'rev-b-0002-4000-8000-000000000002',
    orderId: 'ord-seed-b-1',
    orderItemId: 'item-seed-b-1',
    buyerId: '00000000-0000-4000-8000-000000000003',
    buyerDisplayName: 'Người mua hàng Demo',
    productId: '11111111-2222-4222-8222-222222222201',
    shopId: 'bbbb2222-2222-4222-8222-222222222222',
    skuCode: 'SON-VELVET-01-DO-DAT',
    rating: 5,
    content: 'Son lên màu đẹp, rất ưng ý!',
    editCount: 0,
    revision: 1,
    source: 'VERIFIED_PURCHASE',
    helpfulCount: 0,
    aiSummary: {
      analysisId: 'ana-seed-b-1',
      status: 'COMPLETED',
      modelVersion: 'bamibert-v3',
      aspects: [{ aspect: 'lipstick_colour', sentiment: 'POSITIVE' }],
      credibilityWeight: 0.92,
      isSuspicious: false,
      suspicionReasons: [],
    },
    sellerReply: {
      draftText: null,
      publishedText: null,
      repliedAt: null,
    },
    isHiddenByAdmin: false,
    createdAt: new Date('2026-11-20T09:00:00Z'),
  },
];
