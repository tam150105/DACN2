import type { PaymentMethod } from './orderApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

export type OrderStatus =
  | 'PENDING_CONFIRM'
  | 'CONFIRMED'
  | 'SHIPPING'
  | 'COMPLETED'
  | 'CANCELLED';

export type { PaymentMethod } from './orderApi';
export type PaymentStatus = 'UNPAID' | 'PAID' | 'FAILED';
export type ShippingChannel = 'STANDARD' | 'EXPRESS_2H';
export type ShippingZone = 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';

export interface SellerOrderItemDto {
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

export interface SellerOrderAddressDto {
  fullName: string;
  phone: string;
  addressLine: string;
  province: string;
  lat: number | null;
  lng: number | null;
}

export interface SellerOrderDto {
  id: string;
  orderCode: string;
  checkoutSessionId: string;
  buyerId: string;
  shopId: string;
  shopName: string;
  shippingAddress: SellerOrderAddressDto;
  pickupAddress: SellerOrderAddressDto;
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
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  completionSource: 'BUYER_CONFIRMED' | 'AUTO_72H' | null;
  items: SellerOrderItemDto[];
  confirmedAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface BatchConfirmOrdersResponseDto {
  confirmedIds: string[];
  skipped: Array<{ orderId: string; reason: string }>;
}

async function requestOrderJson<T>(
  path: string,
  options: RequestInit,
  token: string,
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (Array.isArray(body?.message) ? body.message.join(', ') : body?.message) ||
      `Lỗi HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return body as T;
}

export function fetchSellerOrders(
  token: string,
  status?: OrderStatus | 'ALL',
): Promise<SellerOrderDto[]> {
  const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return requestOrderJson<SellerOrderDto[]>(
    `/seller/orders${query}`,
    { method: 'GET' },
    token,
  );
}

export function confirmSellerOrder(
  token: string,
  orderId: string,
): Promise<SellerOrderDto> {
  return requestOrderJson<SellerOrderDto>(
    `/seller/orders/${encodeURIComponent(orderId)}/confirm`,
    { method: 'PATCH' },
    token,
  );
}

export function shipSellerOrder(
  token: string,
  orderId: string,
): Promise<SellerOrderDto> {
  return requestOrderJson<SellerOrderDto>(
    `/seller/orders/${encodeURIComponent(orderId)}/ship`,
    { method: 'PATCH' },
    token,
  );
}

/**
 * Xác nhận hàng loạt nhiều đơn PENDING_CONFIRM (`DAC-40`).
 * Fallback tự lặp qua `confirmSellerOrder` nếu `/seller/orders/batch-confirm` chưa triển khai trên Backend.
 */
export async function batchConfirmSellerOrders(
  token: string,
  orderIds: string[],
): Promise<BatchConfirmOrdersResponseDto> {
  try {
    return await requestOrderJson<BatchConfirmOrdersResponseDto>(
      '/seller/orders/batch-confirm',
      { method: 'POST', body: JSON.stringify({ orderIds }) },
      token,
    );
  } catch (err) {
    const status = (err as { status?: number } | null)?.status;
    if (status !== 404 && status !== 501) {
      throw err;
    }

    const confirmedIds: string[] = [];
    const skipped: Array<{ orderId: string; reason: string }> = [];
    for (const id of orderIds) {
      try {
        await confirmSellerOrder(token, id);
        confirmedIds.push(id);
      } catch (singleErr) {
        skipped.push({
          orderId: id,
          reason:
            singleErr instanceof Error
              ? singleErr.message
              : 'Không thể xác nhận đơn.',
        });
      }
    }
    return { confirmedIds, skipped };
  }
}
