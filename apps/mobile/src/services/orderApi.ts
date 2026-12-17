declare const process:
  | { env?: Record<string, string | undefined> }
  | undefined;

export const MOBILE_API_BASE_URL = (
  process?.env?.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.1.15:3000/api/v1'
).replace(/\/+$/, '');

export type OrderStatus =
  | 'PENDING_CONFIRM'
  | 'CONFIRMED'
  | 'SHIPPING'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentMethod = 'COD' | 'VNPAY_SANDBOX' | 'SEPAY_SANDBOX';
export type PaymentStatus = 'UNPAID' | 'PAID' | 'FAILED';
export type ShippingChannel = 'STANDARD' | 'EXPRESS_2H';
export type ShippingZone = 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';

export interface BuyerAuthSession {
  accessToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: 'BUYER' | 'SELLER' | 'ADMIN';
    shopId: string | null;
  };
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
  weightGrams: number;
  quantity: number;
  selected: boolean;
  lineTotal: number;
  currentStock: number;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export interface CartShopGroupDto {
  shopId: string;
  shopName: string;
  pickupAddress: {
    province?: string;
    streetAddress?: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
  items: CartItemDto[];
  selectedItemCount: number;
  selectedSubtotal: number;
  selectedWeightGrams: number;
}

export interface BuyerCartResponseDto {
  cartId: string;
  buyerId: string;
  shopGroups: CartShopGroupDto[];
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

export interface OrderItemDto {
  orderItemId: string;
  productId: string;
  productName: string;
  variantId: string;
  skuCode: string;
  attributes: Record<string, string>;
  imageUrl: string | null;
  unitSellingPrice: number;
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
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  completionSource: 'BUYER_CONFIRMED' | 'AUTO_72H' | null;
  items: OrderItemDto[];
  createdAt: string;
  cancelledAt: string | null;
}

export interface CheckoutResponseDto {
  checkoutSession: {
    id: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    totalGoodsAmount: number;
    totalShippingFee: number;
    totalPayableAmount: number;
    vnpTxnRef: string | null;
  };
  orders: BuyerOrderDto[];
  failedShops: Array<{ shopId: string; shopName: string; reason: string }>;
  paymentUrl: string | null;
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
  transactionNo: string | null;
}

export interface BuyerReviewDto {
  id: string;
  _id?: string;
  orderId: string;
  orderItemId: string;
  productId: string;
  rating: number;
  content: string;
  editCount: number;
  revision: number;
  aiSummary?: {
    aspects: Array<{ aspect: string; sentiment: string }>;
    credibilityWeight: number;
    isSuspicious: boolean;
  };
}

export const BUYER_DEMO_CREDENTIALS = {
  email: 'buyer.demo@vku.udn.vn',
  password: 'Password123!',
};

export const MOBILE_LOCATION_PRESETS = [
  {
    label: 'Cầu Rồng (Đà Nẵng ≤25km)',
    addressLine: '02 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
    province: 'Đà Nẵng',
    lat: 16.061102,
    lng: 108.227585,
  },
  {
    label: 'Bà Nà (>25km Khóa Hỏa tốc)',
    addressLine: 'Thôn An Sơn, Hòa Ninh, Hòa Vang, Đà Nẵng',
    province: 'Đà Nẵng',
    lat: 15.997735,
    lng: 107.988103,
  },
  {
    label: 'Quận 1 (TP. Hồ Chí Minh)',
    addressLine: '12 Lê Lợi, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    province: 'TP. Hồ Chí Minh',
    lat: 10.773156,
    lng: 106.701092,
  },
  {
    label: 'Hoàn Kiếm (Hà Nội)',
    addressLine: '01 Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội',
    province: 'Hà Nội',
    lat: 21.028511,
    lng: 105.854444,
  },
];

async function requestMobileJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
  timeoutMs = 7000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${MOBILE_API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (Array.isArray(body?.message) ? body.message.join(', ') : body?.message) ||
        `Lỗi HTTP ${res.status}`;
      throw new Error(msg);
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function loginBuyerMobile(
  email: string,
  password: string,
): Promise<BuyerAuthSession> {
  const session = await requestMobileJson<BuyerAuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (session.user.role !== 'BUYER') {
    throw new Error('Vui lòng đăng nhập tài khoản Người mua (BUYER).');
  }
  return session;
}

export async function registerBuyerMobile(payload: {
  email: string;
  password: string;
  fullName: string;
}): Promise<BuyerAuthSession> {
  return requestMobileJson<BuyerAuthSession>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ ...payload, role: 'BUYER' }),
  });
}

export function fetchCartMobile(token: string): Promise<BuyerCartResponseDto> {
  return requestMobileJson<BuyerCartResponseDto>(
    '/cart',
    { method: 'GET' },
    token,
  );
}

export function addCartItemMobile(
  token: string,
  payload: { productId: string; variantId: string; quantity: number },
): Promise<BuyerCartResponseDto> {
  return requestMobileJson<BuyerCartResponseDto>(
    '/cart/items',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function updateCartItemMobile(
  token: string,
  variantId: string,
  payload: { quantity?: number; selected?: boolean },
): Promise<BuyerCartResponseDto> {
  return requestMobileJson<BuyerCartResponseDto>(
    `/cart/items/${encodeURIComponent(variantId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function removeCartItemMobile(
  token: string,
  variantId: string,
): Promise<BuyerCartResponseDto> {
  return requestMobileJson<BuyerCartResponseDto>(
    `/cart/items/${encodeURIComponent(variantId)}`,
    { method: 'DELETE' },
    token,
  );
}

export function autocompletePlacesMobile(q: string): Promise<{
  predictions: PlacePredictionDto[];
  source: 'GOONG' | 'FALLBACK';
}> {
  return requestMobileJson(
    `/shipping/places/autocomplete?q=${encodeURIComponent(q)}`,
    { method: 'GET' },
  );
}

export function geocodePlaceMobile(params: {
  placeId?: string;
  lat?: number;
  lng?: number;
}): Promise<GeocodeResultDto> {
  const parts: string[] = [];
  if (params.placeId) parts.push(`placeId=${encodeURIComponent(params.placeId)}`);
  if (typeof params.lat === 'number') parts.push(`lat=${params.lat}`);
  if (typeof params.lng === 'number') parts.push(`lng=${params.lng}`);
  return requestMobileJson(`/shipping/places/geocode?${parts.join('&')}`, {
    method: 'GET',
  });
}

export function fetchShippingQuoteMobile(payload: {
  destinationAddress: {
    province: string;
    addressLine?: string;
    lat?: number | null;
    lng?: number | null;
  };
  shopItems: Array<{ shopId: string; totalWeightGrams: number }>;
}): Promise<{ quotes: ShopShippingQuoteDto[] }> {
  return requestMobileJson('/shipping/quote', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function checkoutOrdersMobile(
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
  },
): Promise<CheckoutResponseDto> {
  return requestMobileJson<CheckoutResponseDto>(
    '/orders/checkout',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
    10000,
  );
}

export function retryPaymentMobile(
  token: string,
  checkoutSessionId: string,
): Promise<RetryPaymentResponseDto> {
  return requestMobileJson<RetryPaymentResponseDto>(
    `/orders/checkout-sessions/${encodeURIComponent(checkoutSessionId)}/retry-payment`,
    { method: 'POST' },
    token,
  );
}

export function simulateVnpayMobile(
  token: string,
  checkoutSessionId: string,
  outcome: 'SUCCESS' | 'FAILED',
): Promise<VnpayReturnResponseDto> {
  return requestMobileJson<VnpayReturnResponseDto>(
    `/orders/checkout-sessions/${encodeURIComponent(checkoutSessionId)}/simulate-vnpay`,
    { method: 'POST', body: JSON.stringify({ outcome }) },
    token,
  );
}

export function fetchMyOrdersMobile(token: string): Promise<BuyerOrderDto[]> {
  return requestMobileJson<BuyerOrderDto[]>(
    '/orders/my',
    { method: 'GET' },
    token,
  );
}

export function cancelOrderMobile(
  token: string,
  orderId: string,
): Promise<BuyerOrderDto> {
  return requestMobileJson<BuyerOrderDto>(
    `/orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'PATCH' },
    token,
  );
}

export function confirmReceivedMobile(
  token: string,
  orderId: string,
): Promise<BuyerOrderDto> {
  return requestMobileJson<BuyerOrderDto>(
    `/orders/${encodeURIComponent(orderId)}/confirm-received`,
    { method: 'PATCH' },
    token,
  );
}

export function fetchMyReviewsMobile(token: string): Promise<BuyerReviewDto[]> {
  return requestMobileJson<BuyerReviewDto[]>(
    '/reviews/my',
    { method: 'GET' },
    token,
  );
}

export function createReviewMobile(
  token: string,
  payload: {
    orderId: string;
    orderItemId: string;
    rating: number;
    content: string;
  },
): Promise<{ review: BuyerReviewDto | null }> {
  return requestMobileJson(
    '/reviews',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
    15000,
  );
}

export function updateReviewMobile(
  token: string,
  reviewId: string,
  payload: { rating: number; content: string },
): Promise<{ review: BuyerReviewDto | null }> {
  return requestMobileJson(
    `/reviews/${encodeURIComponent(reviewId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
    15000,
  );
}

export function decodePolylinePointCount(encoded: string): number {
  if (!encoded) return 0;
  let index = 0;
  let count = 0;
  while (index < encoded.length) {
    let shift = 0;
    let byte = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      shift += 5;
    } while (byte >= 0x20);
    shift = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      shift += 5;
    } while (byte >= 0x20);
    count += 1;
  }
  return count;
}
