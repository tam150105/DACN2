import {
  ProductCategory,
  ProductReviewSummaryDto,
  PublicReviewAspectTag,
} from './catalogApi';
import { PlatformVoucherDto } from './campaignApi';
import { AuthUserDto } from './sellerApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

export type OrderStatus =
  | 'PENDING_CONFIRM'
  | 'CONFIRMED'
  | 'SHIPPING'
  | 'COMPLETED'
  | 'CANCELLED';

export const PAYMENT_METHOD_LABELS = {
  COD: 'Khi nhận hàng',
  VNPAY_SANDBOX: 'VNPay',
  SEPAY_SANDBOX: 'SePay',
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHOD_LABELS;
export type PaymentStatus = 'UNPAID' | 'PAID' | 'FAILED';
export type ShippingChannel = 'STANDARD' | 'EXPRESS_2H';
export type ShippingZone = 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';

export interface BuyerAuthSession {
  accessToken: string;
  user: AuthUserDto;
}

export interface CartItemDto {
  productId: string;
  variantId: string;
  shopId: string;
  productName: string;
  skuCode: string;
  attributes: Record<string, string>;
  imageUrl: string | null;
  unitSellingPrice: number;
  originalUnitPrice?: number | null;
  category?: ProductCategory;
  campaignId?: string | null;
  campaignItemId?: string | null;
  campaignBadge?: string | null;
  campaignDiscountPct?: number | null;
  weightGrams: number;
  quantity: number;
  selected: boolean;
  lineTotal: number;
  currentStock: number;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export interface ShopVoucherQuoteDto {
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  expiresAt?: string | null;
  isActive: boolean;
}

export interface CartShopGroupDto {
  shopId: string;
  shopName: string;
  pickupAddress: {
    recipientName?: string;
    phone?: string;
    province?: string;
    district?: string;
    ward?: string;
    streetAddress?: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
  availableVouchers?: ShopVoucherQuoteDto[];
  items: CartItemDto[];
  selectedItemCount: number;
  selectedSubtotal: number;
  selectedWeightGrams: number;
}

export interface BuyerCartResponseDto {
  cartId: string;
  buyerId: string;
  shopGroups: CartShopGroupDto[];
  availablePlatformVouchers?: PlatformVoucherDto[];
  totalItems: number;
  selectedItemCount: number;
  selectedGoodsSubtotal: number;
}

export interface PlacePredictionDto {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  province: string;
  source: 'GOONG' | 'FALLBACK';
}

export interface GeocodeResultDto {
  placeId: string;
  addressLine: string;
  province: string;
  district: string;
  ward: string;
  lat: number;
  lng: number;
  source: 'GOONG' | 'FALLBACK';
}

export interface ShopShippingQuoteDto {
  shopId: string;
  shopName: string;
  pickupAddress: {
    addressLine: string;
    province: string;
    lat: number;
    lng: number;
  };
  shippingZone: ShippingZone;
  actualWeightGrams: number;
  billableWeightGrams: number;
  distanceKm: number;
  durationMinutes: number;
  routePolyline: string;
  routeSource: 'GOONG' | 'FALLBACK';
  routeGeometrySource?: 'GOONG' | 'GRAPHHOPPER' | 'ESTIMATE';
  routeDistanceKm?: number;
  channels: {
    STANDARD: {
      channel: 'STANDARD';
      label: string;
      eligible: true;
      fee: number;
      estimatedDays: string;
    };
    EXPRESS_2H: {
      channel: 'EXPRESS_2H';
      label: string;
      eligible: boolean;
      fee: number | null;
      estimatedMinutes: number | null;
      ineligibleReason: string | null;
    };
  };
}

export interface ShippingQuoteResponseDto {
  destinationAddress: {
    province: string;
    addressLine: string;
    lat: number;
    lng: number;
  };
  quotes: ShopShippingQuoteDto[];
}

export interface OrderItemDto {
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
  campaignBadge?: string | null;
  quantity: number;
  weightGrams: number;
  isReviewed: boolean;
}

export interface OrderGeoAddressDto {
  fullName: string;
  phone: string;
  addressLine: string;
  province: string;
  lat: number | null;
  lng: number | null;
}

export interface BuyerOrderDto {
  id: string;
  orderCode: string;
  checkoutSessionId: string;
  buyerId: string;
  shopId: string;
  shopName: string;
  shippingAddress: OrderGeoAddressDto;
  pickupAddress: OrderGeoAddressDto;
  shippingChannel: ShippingChannel;
  shippingZone: ShippingZone;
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
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  completionSource: 'BUYER_CONFIRMED' | 'AUTO_72H' | null;
  items: OrderItemDto[];
  confirmedAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface CheckoutSessionDto {
  id: string;
  buyerId: string;
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalGoodsAmount: number;
  totalShippingFee: number;
  totalDiscountAmount?: number;
  totalPayableAmount: number;
  orderIds: string[];
  failedShops: Array<{ shopId: string; shopName: string; reason: string }>;
  vnpTxnRef: string | null;
  vnpTransactionNo: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface CheckoutResponseDto {
  checkoutSession: CheckoutSessionDto;
  orders: BuyerOrderDto[];
  failedShops: Array<{ shopId: string; shopName: string; reason: string }>;
  paymentUrl: string | null;
  sepayCheckout?: { url: string; fields: Record<string, string> };
}

export interface RetryPaymentResponseDto {
  checkoutSessionId: string;
  vnpTxnRef: string;
  totalPayableAmount: number;
  orderIds: string[];
  paymentUrl: string;
}

export interface VnpayReturnResponseDto {
  verified: boolean;
  paid: boolean;
  responseCode: string;
  checkoutSessionId: string;
  paymentStatus: PaymentStatus;
  orderIds: string[];
  transactionNo: string | null;
}

export interface BuyerReviewDto {
  id: string;
  _id?: string;
  orderId: string;
  orderItemId: string;
  productId: string;
  shopId: string;
  skuCode?: string;
  rating: number;
  content: string;
  editCount: number;
  revision: number;
  aiSummary?: {
    analysisId: string | null;
    status: 'PENDING' | 'COMPLETED' | 'FAILED';
    modelVersion: string | null;
    aspects: PublicReviewAspectTag[];
    credibilityWeight: number;
    isSuspicious: boolean;
    suspicionReasons: string[];
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface ReviewMutationResultDto {
  review: BuyerReviewDto | null;
  productSummary: ProductReviewSummaryDto | null;
}

export const BUYER_DEMO_CREDENTIALS = {
  email: 'buyer.demo@vku.udn.vn',
  password: 'Password123!',
};

export const DEMO_LOCATION_PRESETS: Array<{
  label: string;
  addressLine: string;
  province: string;
  lat: number;
  lng: number;
}> = [
  {
    label: 'Cầu Rồng, Hải Châu (Đà Nẵng · Hỏa tốc ≤25km)',
    addressLine: '02 Nguyễn Văn Linh, Phước Ninh, Hải Châu, Đà Nẵng',
    province: 'Đà Nẵng',
    lat: 16.061102,
    lng: 108.227585,
  },
  {
    label: 'VKU Ngũ Hành Sơn (Đà Nẵng · Cận kho)',
    addressLine: '470 Trần Đại Nghĩa, Hòa Quý, Ngũ Hành Sơn, Đà Nẵng',
    province: 'Đà Nẵng',
    lat: 15.97526,
    lng: 108.253227,
  },
  {
    label: 'Bà Nà Hills (Đà Nẵng >25km · Khóa Hỏa tốc)',
    addressLine: 'Thôn An Sơn, Hòa Ninh, Hòa Vang, Đà Nẵng',
    province: 'Đà Nẵng',
    lat: 15.997735,
    lng: 107.988103,
  },
  {
    label: 'Quận 1, TP. Hồ Chí Minh (Liên miền)',
    addressLine: '12 Lê Lợi, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    province: 'TP. Hồ Chí Minh',
    lat: 10.773156,
    lng: 106.701092,
  },
  {
    label: 'Hoàn Kiếm, Hà Nội (Miền Bắc)',
    addressLine: '01 Đinh Tiên Hoàng, Hàng Trống, Hoàn Kiếm, Hà Nội',
    province: 'Hà Nội',
    lat: 21.028511,
    lng: 105.854444,
  },
];

export const VN_PROVINCE_OPTIONS: string[] = [
  'Đà Nẵng',
  'TP. Hồ Chí Minh',
  'Hà Nội',
  'Thừa Thiên Huế',
  'Quảng Nam',
  'Hải Phòng',
  'Cần Thơ',
  'Bình Dương',
  'Đồng Nai',
  'Khánh Hòa',
  'Nghệ An',
  'Thanh Hóa',
  'Lâm Đồng',
  'Quảng Ngãi',
  'Bình Định',
  'Quảng Ninh',
  'An Giang',
  'Bà Rịa - Vũng Tàu',
  'Bắc Ninh',
  'Long An',
  'Tiền Giang',
  'Đắk Lắk',
  'Gia Lai',
];

const BUYER_STORAGE_KEY = 'dacn2_buyer_session';
const TOKEN_COMPAT_KEY = 'dacn2_access_token';

export function loadBuyerSession(): BuyerAuthSession | null {
  try {
    const raw = window.localStorage.getItem(BUYER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BuyerAuthSession;
    if (!parsed?.accessToken || parsed?.user?.role !== 'BUYER') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBuyerSession(session: BuyerAuthSession | null): void {
  if (!session) {
    window.localStorage.removeItem(BUYER_STORAGE_KEY);
    window.localStorage.removeItem(TOKEN_COMPAT_KEY);
    return;
  }
  window.localStorage.setItem(BUYER_STORAGE_KEY, JSON.stringify(session));
  // Sync with ProductTrustRadarCard helpful vote token key
  window.localStorage.setItem(TOKEN_COMPAT_KEY, session.accessToken);
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (Array.isArray(body?.message) ? body.message.join(', ') : body?.message) ||
      `Lỗi HTTP ${res.status}`;
    const err = new Error(msg) as Error & {
      status?: number;
      failedShops?: Array<{ shopId: string; shopName: string; reason: string }>;
    };
    err.status = res.status;
    if (Array.isArray(body?.failedShops)) {
      err.failedShops = body.failedShops;
    }
    throw err;
  }
  return body as T;
}

export async function loginBuyerAccount(
  email: string,
  password: string,
): Promise<BuyerAuthSession> {
  const session = await requestJson<BuyerAuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (session.user.role !== 'BUYER') {
    throw new Error('Tài khoản này không phải Người mua (BUYER).');
  }
  return session;
}

export async function registerBuyerAccount(payload: {
  email: string;
  password: string;
  fullName: string;
}): Promise<BuyerAuthSession> {
  return requestJson<BuyerAuthSession>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ ...payload, role: 'BUYER' }),
  });
}

export async function loginAccount(
  email: string,
  password: string,
): Promise<BuyerAuthSession> {
  return requestJson<BuyerAuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
}

export async function registerAccount(payload: {
  email: string;
  password: string;
  fullName: string;
  role: 'BUYER' | 'SELLER';
  shopName?: string;
}): Promise<BuyerAuthSession> {
  return requestJson<BuyerAuthSession>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginWithGoogleAccount(payload: {
  idToken?: string;
  accessToken?: string;
  role?: 'BUYER' | 'SELLER';
  shopName?: string;
  devProfile?: {
    email: string;
    fullName?: string;
    avatarUrl?: string;
  };
}): Promise<BuyerAuthSession> {
  return requestJson<BuyerAuthSession>('/auth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function persistAuthSession(session: BuyerAuthSession): void {
  const serialized = JSON.stringify(session);
  if (session.user.role === 'SELLER') {
    window.localStorage.setItem('dacn2_seller_session', serialized);
    window.localStorage.setItem(TOKEN_COMPAT_KEY, session.accessToken);
    return;
  }
  if (session.user.role === 'ADMIN') {
    window.localStorage.setItem('dacn2_admin_session_v1', serialized);
    return;
  }
  saveBuyerSession(session);
}

export function fetchCart(token: string): Promise<BuyerCartResponseDto> {
  return requestJson<BuyerCartResponseDto>('/cart', { method: 'GET' }, token);
}

export interface BuyNowItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export function fetchBuyNowCart(token: string, item: BuyNowItem): Promise<BuyerCartResponseDto> {
  const query = new URLSearchParams({
    productId: item.productId,
    variantId: item.variantId,
    quantity: String(item.quantity),
  });
  return requestJson<BuyerCartResponseDto>('/cart/buy-now?' + query, { method: 'GET' }, token);
}

export function addCartItem(
  token: string,
  payload: { productId: string; variantId: string; quantity: number },
): Promise<BuyerCartResponseDto> {
  return requestJson<BuyerCartResponseDto>(
    '/cart/items',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function updateCartItem(
  token: string,
  variantId: string,
  payload: { quantity?: number; selected?: boolean },
): Promise<BuyerCartResponseDto> {
  return requestJson<BuyerCartResponseDto>(
    `/cart/items/${encodeURIComponent(variantId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function removeCartItem(
  token: string,
  variantId: string,
): Promise<BuyerCartResponseDto> {
  return requestJson<BuyerCartResponseDto>(
    `/cart/items/${encodeURIComponent(variantId)}`,
    { method: 'DELETE' },
    token,
  );
}

export function autocompletePlaces(query: string): Promise<{
  predictions: PlacePredictionDto[];
  source: 'GOONG' | 'FALLBACK';
}> {
  return requestJson(
    `/shipping/places/autocomplete?q=${encodeURIComponent(query)}`,
    { method: 'GET' },
  );
}

export function geocodePlace(params: {
  placeId?: string;
  lat?: number;
  lng?: number;
}): Promise<GeocodeResultDto> {
  const search = new URLSearchParams();
  if (params.placeId) search.set('placeId', params.placeId);
  if (typeof params.lat === 'number') search.set('lat', String(params.lat));
  if (typeof params.lng === 'number') search.set('lng', String(params.lng));
  return requestJson(`/shipping/places/geocode?${search.toString()}`, {
    method: 'GET',
  });
}

export function fetchShippingQuote(payload: {
  destinationAddress: {
    province: string;
    addressLine?: string;
    lat?: number | null;
    lng?: number | null;
  };
  shopItems: Array<{ shopId: string; totalWeightGrams: number }>;
}): Promise<ShippingQuoteResponseDto> {
  return requestJson<ShippingQuoteResponseDto>('/shipping/quote', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export const SAVED_SHOP_VOUCHERS_STORAGE_KEY = 'dacn2_saved_shop_vouchers_v1';

export function loadCollectedShopVouchers(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SAVED_SHOP_VOUCHERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim().toUpperCase();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCollectedShopVoucher(shopId: string, code: string): void {
  try {
    const cleanShopId = shopId.trim();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanShopId || !cleanCode) return;
    const prev = loadCollectedShopVouchers();
    prev[cleanShopId] = cleanCode;
    localStorage.setItem(SAVED_SHOP_VOUCHERS_STORAGE_KEY, JSON.stringify(prev));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeClientVoucherDiscount(
  voucher: ShopVoucherQuoteDto | undefined,
  goodsSubtotal: number,
): { eligible: boolean; discount: number; reason: string | null } {
  if (!voucher || !voucher.isActive) {
    return { eligible: false, discount: 0, reason: 'Mã không còn hiệu lực' };
  }
  const minVal = Math.max(0, Number(voucher.minOrderValue ?? 0));
  if (goodsSubtotal < minVal) {
    return {
      eligible: false,
      discount: 0,
      reason: `Đơn tối thiểu ${minVal.toLocaleString('vi-VN')}đ`,
    };
  }
  let raw = 0;
  if (voucher.discountType === 'PERCENT') {
    raw = Math.round((goodsSubtotal * Number(voucher.discountValue)) / 100);
    if (voucher.maxDiscount && Number(voucher.maxDiscount) > 0) {
      raw = Math.min(raw, Math.round(Number(voucher.maxDiscount)));
    }
  } else {
    raw = Math.round(Number(voucher.discountValue));
  }
  return {
    eligible: true,
    discount: Math.max(0, Math.min(goodsSubtotal, raw)),
    reason: null,
  };
}

export function fetchCheckoutPaymentMethods(token: string): Promise<{ sepaySandbox: boolean }> {
  return requestJson('/orders/checkout-payment-methods', { method: 'GET' }, token);
}

export function fetchSepayCheckout(
  token: string, checkoutSessionId: string, signal?: AbortSignal,
): Promise<CheckoutResponseDto> {
  return requestJson(
    `/orders/checkout-sessions/${encodeURIComponent(checkoutSessionId)}/sepay`,
    { method: 'GET', signal },
    token,
  );
}

export function checkoutOrders(
  token: string,
  payload: {
    idempotencyKey: string;
    paymentMethod: PaymentMethod;
    shippingAddress: {
      fullName: string;
      phone: string;
      addressLine: string;
      province: string;
      lat?: number | null;
      lng?: number | null;
    };
    shopChannels: Record<string, ShippingChannel>;
    shopVouchers?: Record<string, string>;
    platformVoucherCode?: string;
    buyNow?: BuyNowItem;
    expectedCartItems?: Array<{ variantId: string; quantity: number }>;
  },
): Promise<CheckoutResponseDto> {
  return requestJson<CheckoutResponseDto>(
    '/orders/checkout',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function retryCheckoutSessionPayment(
  token: string,
  checkoutSessionId: string,
): Promise<RetryPaymentResponseDto> {
  return requestJson<RetryPaymentResponseDto>(
    `/orders/checkout-sessions/${encodeURIComponent(checkoutSessionId)}/retry-payment`,
    { method: 'POST' },
    token,
  );
}

export function simulateCheckoutSessionVnpay(
  token: string,
  checkoutSessionId: string,
  outcome: 'SUCCESS' | 'FAILED',
): Promise<VnpayReturnResponseDto> {
  return requestJson<VnpayReturnResponseDto>(
    `/orders/checkout-sessions/${encodeURIComponent(checkoutSessionId)}/simulate-vnpay`,
    { method: 'POST', body: JSON.stringify({ outcome }) },
    token,
  );
}

export function verifyVnpayReturnQuery(
  queryString: string,
): Promise<VnpayReturnResponseDto> {
  const clean = queryString.startsWith('?') ? queryString : `?${queryString}`;
  return requestJson<VnpayReturnResponseDto>(`/orders/vnpay-return${clean}`, {
    method: 'GET',
  });
}

export function fetchMyOrders(token: string): Promise<BuyerOrderDto[]> {
  return requestJson<BuyerOrderDto[]>('/orders/my', { method: 'GET' }, token);
}

export function cancelBuyerOrder(
  token: string,
  orderId: string,
): Promise<BuyerOrderDto> {
  return requestJson<BuyerOrderDto>(
    `/orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'PATCH' },
    token,
  );
}

export function confirmBuyerOrderReceived(
  token: string,
  orderId: string,
): Promise<BuyerOrderDto> {
  return requestJson<BuyerOrderDto>(
    `/orders/${encodeURIComponent(orderId)}/confirm-received`,
    { method: 'PATCH' },
    token,
  );
}

export function fetchMyReviews(token: string): Promise<BuyerReviewDto[]> {
  return requestJson<BuyerReviewDto[]>('/reviews/my', { method: 'GET' }, token);
}

export function createBuyerReview(
  token: string,
  payload: {
    orderId: string;
    orderItemId: string;
    rating: number;
    content: string;
  },
): Promise<ReviewMutationResultDto> {
  return requestJson<ReviewMutationResultDto>(
    '/reviews',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function updateBuyerReview(
  token: string,
  reviewId: string,
  payload: { rating: number; content: string },
): Promise<ReviewMutationResultDto> {
  return requestJson<ReviewMutationResultDto>(
    `/reviews/${encodeURIComponent(reviewId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export type BuyerGender = 'MALE' | 'FEMALE' | 'OTHER';
export type AddressLabelType = 'HOME' | 'OFFICE' | 'OTHER';

export interface BuyerSavedAddressDto {
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  addressLine: string;
  lat: number | null;
  lng: number | null;
  label: AddressLabelType;
  isDefault: boolean;
}

export interface BuyerProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  gender: BuyerGender | null;
  dateOfBirth: string | null;
  role: 'BUYER' | 'SELLER' | 'ADMIN';
  shopId: string | null;
  addresses: BuyerSavedAddressDto[];
  createdAt?: string | null;
}

export function fetchMyProfile(token: string): Promise<BuyerProfileDto> {
  return requestJson<BuyerProfileDto>('/auth/me', { method: 'GET' }, token);
}

export function updateMyProfile(
  token: string,
  payload: {
    fullName?: string;
    phone?: string | null;
    gender?: BuyerGender | null;
    dateOfBirth?: string | null;
    avatarUrl?: string | null;
  },
): Promise<BuyerProfileDto> {
  return requestJson<BuyerProfileDto>(
    '/auth/profile',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function changeMyPassword(
  token: string,
  payload: { currentPassword: string; newPassword: string },
): Promise<{ updated: true; message: string }> {
  return requestJson<{ updated: true; message: string }>(
    '/auth/change-password',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function addMyAddress(
  token: string,
  payload: Omit<BuyerSavedAddressDto, 'district' | 'ward' | 'streetAddress' | 'lat' | 'lng' | 'label' | 'isDefault'> & {
    district?: string;
    ward?: string;
    streetAddress?: string;
    lat?: number | null;
    lng?: number | null;
    label?: AddressLabelType;
    isDefault?: boolean;
  },
): Promise<BuyerProfileDto> {
  return requestJson<BuyerProfileDto>(
    '/auth/addresses',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function updateMyAddress(
  token: string,
  index: number,
  payload: Partial<BuyerSavedAddressDto>,
): Promise<BuyerProfileDto> {
  return requestJson<BuyerProfileDto>(
    `/auth/addresses/${index}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function deleteMyAddress(
  token: string,
  index: number,
): Promise<BuyerProfileDto> {
  return requestJson<BuyerProfileDto>(
    `/auth/addresses/${index}`,
    { method: 'DELETE' },
    token,
  );
}

/**
 * Decodes Google/Goong Encoded Polyline (`1e5` precision) into `[lat, lng]` pairs.
 */
export function decodeEncodedPolyline(
  encoded: string,
): Array<[number, number]> {
  if (!encoded) return [];
  const points: Array<[number, number]> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}
