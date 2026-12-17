import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { isPubliclySellable, publicSaleFilter } from '../database/admin-restriction';
import { AddCartItemDto, CartService } from '../cart/cart.service';
import {
  IN_MEMORY_CHECKOUT_SESSIONS,
  IN_MEMORY_ORDERS,
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
  InMemoryCheckoutSessionRecord,
  InMemoryOrderGeoAddress,
  InMemoryOrderItemRecord,
  InMemoryOrderRecord,
} from '../database/in-memory-store';
import {
  CheckoutSessionDocument,
  CheckoutSessionModel,
  PAYMENT_METHODS,
  PaymentMethod,
  PaymentStatus,
} from '../database/schemas/checkout-session.schema';
import {
  OrderDocument,
  OrderModel,
  OrderStatus,
  ShippingChannel,
} from '../database/schemas/order.schema';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import { ShopVoucherDto } from '../common/dto/shop-storefront.dto';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';
import { SellerCampaignSafetyService } from '../seller/seller-campaign-safety.service';
import { SellerCampaignStore } from '../seller/seller-campaign.store';
import { voucherExpiry } from '../seller/seller-voucher-policy';
import { PlatformCampaignsService } from '../campaigns/platform-campaigns.service';
import { ShippingService } from '../shipping/shipping.service';
import {
  buildSignedVnpayReturnQuery,
  buildVnpayPaymentUrl,
  verifyVnpayReturnQuery,
} from './vnpay.util';
import { buildSepayCheckoutForm, getSepaySandboxConfig, readSepayPayment, SepayCheckoutForm } from './sepay.util';

const AUTO_COMPLETE_HOURS = 72;
const SEPAY_HANDOFF_LIFETIME_MS = 2 * 60_000;
const handoffDigest = (token: string) => createHash('sha256').update(token).digest('hex');
class CheckoutStockError extends Error {}

export interface CheckoutShippingAddressDto {
  fullName: string;
  phone: string;
  addressLine: string;
  province: string;
  lat?: number | null;
  lng?: number | null;
}

export interface CheckoutRequestDto {
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  shippingAddress: CheckoutShippingAddressDto;
  shopChannels?: Record<string, ShippingChannel>;
  shopVouchers?: Record<string, string>;
  platformVoucherCode?: string;
  buyNow?: AddCartItemDto;
  expectedCartItems?: Array<{ variantId: string; quantity: number }>;
}

export interface CheckoutResponseDto {
  checkoutSession: InMemoryCheckoutSessionRecord;
  orders: InMemoryOrderRecord[];
  failedShops: Array<{ shopId: string; shopName: string; reason: string }>;
  paymentUrl: string | null;
  sepayCheckout?: SepayCheckoutForm;
}

function generateOrderCode(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  return `ORD-${y}${m}${d}-${suffix}`;
}

function generateVnpTxnRef(): string {
  return `DACN2${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly cartService: CartService,
    private readonly shippingService: ShippingService,
    private readonly campaignStore: SellerCampaignStore,
    private readonly campaignSafety: SellerCampaignSafetyService,
    @Optional()
    @InjectModel(CheckoutSessionModel.name)
    private readonly sessionModel?: Model<CheckoutSessionDocument>,
    @Optional()
    @InjectModel(OrderModel.name)
    private readonly orderModel?: Model<OrderDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
    @Optional()
    private readonly platformCampaigns?: PlatformCampaignsService,
  ) {}

  private toSessionRecord(doc: {
    _id: unknown;
    buyerId: string;
    idempotencyKey: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    totalGoodsAmount: number;
    totalShippingFee: number;
    totalDiscountAmount?: number;
    totalPayableAmount: number;
    orderIds?: string[];
    failedShops?: Array<{ shopId: string; shopName: string; reason: string }>;
    vnpTxnRef?: string | null;
    vnpTransactionNo?: string | null;
    paidAt?: Date | null;
    createdAt?: Date;
  }): InMemoryCheckoutSessionRecord {
    return {
      id: String(doc._id),
      buyerId: doc.buyerId,
      idempotencyKey: doc.idempotencyKey,
      paymentMethod: doc.paymentMethod,
      paymentStatus: doc.paymentStatus,
      totalGoodsAmount: doc.totalGoodsAmount,
      totalShippingFee: doc.totalShippingFee,
      totalDiscountAmount: doc.totalDiscountAmount ?? 0,
      totalPayableAmount: doc.totalPayableAmount,
      orderIds: doc.orderIds ?? [],
      failedShops: doc.failedShops ?? [],
      vnpTxnRef: doc.vnpTxnRef ?? null,
      vnpTransactionNo: doc.vnpTransactionNo ?? null,
      paidAt: doc.paidAt ?? null,
      createdAt: doc.createdAt ?? new Date(),
    };
  }

  private toOrderRecord(doc: {
    _id: unknown;
    orderCode: string;
    checkoutSessionId: string;
    buyerId: string;
    shopId: string;
    shopName: string;
    shippingAddress: InMemoryOrderGeoAddress;
    pickupAddress: InMemoryOrderGeoAddress;
    shippingChannel: ShippingChannel;
    shippingZone: 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';
    distanceKm?: number;
    durationMinutes?: number;
    routePolyline?: string;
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
    completionSource?: 'BUYER_CONFIRMED' | 'AUTO_72H' | null;
    items?: InMemoryOrderItemRecord[];
    confirmedAt?: Date | null;
    shippedAt?: Date | null;
    completedAt?: Date | null;
    cancelledAt?: Date | null;
    createdAt?: Date;
  }): InMemoryOrderRecord {
    return {
      id: String(doc._id),
      orderCode: doc.orderCode,
      checkoutSessionId: doc.checkoutSessionId,
      buyerId: doc.buyerId,
      shopId: doc.shopId,
      shopName: doc.shopName,
      shippingAddress: doc.shippingAddress,
      pickupAddress: doc.pickupAddress,
      shippingChannel: doc.shippingChannel,
      shippingZone: doc.shippingZone,
      distanceKm: doc.distanceKm ?? 0,
      durationMinutes: doc.durationMinutes ?? 0,
      routePolyline: doc.routePolyline ?? '',
      totalWeightGrams: doc.totalWeightGrams,
      shippingFee: doc.shippingFee,
      goodsSubtotal: doc.goodsSubtotal,
      voucherCode: doc.voucherCode ?? null,
      voucherDiscount: doc.voucherDiscount ?? 0,
      platformVoucherCode: doc.platformVoucherCode ?? null,
      platformVoucherDiscount: doc.platformVoucherDiscount ?? 0,
      platformSubsidyAmount: doc.platformSubsidyAmount ?? 0,
      sellerCoFundAmount: doc.sellerCoFundAmount ?? 0,
      campaignIds: doc.campaignIds ?? [],
      grandTotal: doc.grandTotal,
      paymentMethod: doc.paymentMethod,
      paymentStatus: doc.paymentStatus,
      orderStatus: doc.orderStatus,
      completionSource: doc.completionSource ?? null,
      items: doc.items ?? [],
      confirmedAt: doc.confirmedAt ?? null,
      shippedAt: doc.shippedAt ?? null,
      completedAt: doc.completedAt ?? null,
      cancelledAt: doc.cancelledAt ?? null,
      createdAt: doc.createdAt ?? new Date(),
    };
  }

  private async resolveShopVoucherDiscount(
    shopId: string,
    shopName: string,
    rawCode: string | undefined,
    goodsSubtotal: number,
    session: ClientSession | null = null,
  ): Promise<{ voucherCode: string | null; voucherDiscount: number; voucher?: ShopVoucherDto }> {
    const code = (rawCode ?? '').trim().toUpperCase();
    if (!code) {
      return { voucherCode: null, voucherDiscount: 0 };
    }

    let vouchers: ShopVoucherDto[] = [];
    if (this.shopModel) {
      const shopDoc = await this.shopModel
        .findById(shopId, { vouchers: 1 })
        .session(session)
        .lean();
      vouchers = Array.isArray(shopDoc?.vouchers) ? shopDoc.vouchers : [];
    } else {
      const memShop = IN_MEMORY_SHOPS.find((s) => s.id === shopId);
      vouchers = Array.isArray(memShop?.vouchers) ? memShop.vouchers : [];
    }

    const voucher = vouchers.find(
      (v) => String(v?.code ?? '').trim().toUpperCase() === code,
    );
    if (!voucher || !voucher.isActive) {
      throw new BadRequestException(
        `Mã giảm giá "${code}" không tồn tại hoặc đã ngừng áp dụng tại ${shopName}.`,
      );
    }

    if (voucher.expiresAt) {
      const rawExp = String(voucher.expiresAt).trim();
      const expiryMs = voucherExpiry(rawExp);
      if (Number.isFinite(expiryMs) && expiryMs < Date.now()) {
        throw new BadRequestException(
          `Mã giảm giá "${code}" tại ${shopName} đã hết hạn sử dụng (${rawExp}).`,
        );
      }
    }

    const minOrderValue = Math.max(0, Number(voucher.minOrderValue ?? 0));
    if (goodsSubtotal < minOrderValue) {
      throw new BadRequestException(
        `Đơn hàng tại ${shopName} cần tối thiểu ${minOrderValue.toLocaleString('vi-VN')}đ để áp dụng mã "${code}".`,
      );
    }

    let rawDiscount = 0;
    if (voucher.discountType === 'PERCENT') {
      rawDiscount = Math.round((goodsSubtotal * Number(voucher.discountValue)) / 100);
      if (voucher.maxDiscount && Number(voucher.maxDiscount) > 0) {
        rawDiscount = Math.min(rawDiscount, Math.round(Number(voucher.maxDiscount)));
      }
    } else {
      rawDiscount = Math.round(Number(voucher.discountValue));
    }

    const voucherDiscount = Math.max(0, Math.min(goodsSubtotal, rawDiscount));
    return { voucherCode: voucher.code.toUpperCase(), voucherDiscount, voucher };
  }

  private async findSellerShopId(sellerUserId: string): Promise<string> {
    if (this.shopModel) {
      const shop = await this.shopModel.findOne({ ownerId: sellerUserId }).lean();
      if (!shop) {
        throw new NotFoundException('Chủ shop chưa thiết lập gian hàng.');
      }
      return String(shop._id);
    }
    const mem = IN_MEMORY_SHOPS.find((s) => s.ownerId === sellerUserId);
    if (!mem) {
      throw new NotFoundException('Chủ shop chưa thiết lập gian hàng.');
    }
    return mem.id;
  }

  /**
   * Atomically decrements stock for a single variant (`variants.stock >= quantity`).
   * Returns true if decremented, false if insufficient stock or product INACTIVE.
   */
  private async tryDeductVariantStock(
    productId: string,
    variantId: string,
    quantity: number,
    session: ClientSession | null = null,
  ): Promise<boolean> {
    if (this.productModel) {
      const updated = await this.productModel.findOneAndUpdate(
        {
          _id: productId,
          ...publicSaleFilter,
          variants: {
            $elemMatch: {
              id: variantId,
              stock: { $gte: quantity },
            },
          },
        },
        {
          $inc: { 'variants.$.stock': -quantity, version: 1 },
        },
        { new: true, session },
      );
      return Boolean(updated);
    }

    const prod = IN_MEMORY_PRODUCTS.find(
      (p) => p.id === productId && isPubliclySellable(p),
    );
    if (!prod) return false;
    const variant = prod.variants.find((v) => v.id === variantId);
    if (!variant || variant.stock < quantity) return false;
    variant.stock -= quantity;
    prod.version += 1;
    return true;
  }

  private async restoreVariantStock(
    productId: string,
    variantId: string,
    quantity: number,
  ): Promise<void> {
    if (this.productModel) {
      await this.productModel.findOneAndUpdate(
        { _id: productId, 'variants.id': variantId },
        { $inc: { 'variants.$.stock': quantity, version: 1 } },
      );
      return;
    }

    const prod = IN_MEMORY_PRODUCTS.find((p) => p.id === productId);
    const variant = prod?.variants.find((v) => v.id === variantId);
    if (variant) {
      variant.stock += quantity;
      prod!.version += 1;
    }
  }

  async checkout(
    buyerId: string,
    dto: CheckoutRequestDto,
    ipAddr?: string,
  ): Promise<CheckoutResponseDto> {
    const idempotencyKey = (dto?.idempotencyKey ?? '').trim();
    if (!idempotencyKey) {
      throw new BadRequestException('Thiếu idempotencyKey chống bấm đúp.');
    }
    return this.campaignStore.locked(JSON.stringify(['checkout', buyerId, idempotencyKey]),
      () => this.checkoutOnce(buyerId, idempotencyKey, dto, ipAddr));
  }

  private async checkoutOnce(
    buyerId: string, idempotencyKey: string, dto: CheckoutRequestDto, ipAddr?: string,
  ): Promise<CheckoutResponseDto> {
    if (!PAYMENT_METHODS.includes(dto.paymentMethod)) {
      throw new BadRequestException('Phương thức thanh toán không được hỗ trợ.');
    }
    const sepayConfig = getSepaySandboxConfig();
    const isSepay = dto.paymentMethod === 'SEPAY_SANDBOX';
    if (isSepay && !sepayConfig) {
      throw new BadRequestException('SePay Sandbox chưa được bật.');
    }
    const addr = dto.shippingAddress;
    if (
      !addr ||
      !(addr.fullName ?? '').trim() ||
      !(addr.phone ?? '').trim() ||
      !(addr.addressLine ?? '').trim() ||
      !(addr.province ?? '').trim()
    ) {
      throw new BadRequestException(
        'Thiếu thông tin địa chỉ nhận hàng (fullName, phone, addressLine, province).',
      );
    }

    // 1. Idempotency check (`BR-OR-08`)
    const existingSession = await this.findSessionByIdempotency(
      buyerId,
      idempotencyKey,
    );
    if (existingSession) {
      const existingOrders = await this.findOrdersByIds(existingSession.orderIds);
      const paymentUrl =
        existingSession.paymentMethod === 'VNPAY_SANDBOX' &&
        existingSession.paymentStatus !== 'PAID' &&
        existingSession.vnpTxnRef
          ? buildVnpayPaymentUrl({
              amountVnd: existingSession.totalPayableAmount,
              txnRef: existingSession.vnpTxnRef,
              orderInfo: `Thanh toan phien ${existingSession.id}`,
              ipAddr,
            })
          : null;
      return {
        checkoutSession: existingSession,
        orders: existingOrders,
        failedShops: existingSession.failedShops,
        paymentUrl,
        sepayCheckout: sepayConfig && existingSession.paymentMethod === 'SEPAY_SANDBOX' &&
          existingSession.paymentStatus === 'UNPAID' &&
          existingOrders.length === existingSession.orderIds.length &&
          existingOrders.every((order) => order.orderStatus === 'PENDING_CONFIRM')
          ? buildSepayCheckoutForm(existingSession.id, existingSession.totalPayableAmount, sepayConfig)
          : undefined,
      };
    }

    // 2. Load buyer's cart and filter selected items per shop
    const cart = dto.buyNow !== undefined
      ? await this.cartService.getBuyNowCart(buyerId, dto.buyNow)
      : await this.cartService.getCart(buyerId);
    const selectedGroups = cart.shopGroups
      .map((g) => ({
        ...g,
        selectedItems: g.items.filter((i) => i.selected),
      }))
      .filter((g) => g.selectedItems.length > 0);

    if (dto.buyNow === undefined && dto.expectedCartItems !== undefined) {
      const currentItems = new Map(selectedGroups.flatMap((group) => group.selectedItems)
        .map((item) => [item.variantId, item.quantity]));
      const expected = dto.expectedCartItems;
      if (!Array.isArray(expected) || expected.length !== currentItems.size ||
          new Set(expected.map((item) => item?.variantId)).size !== currentItems.size ||
          expected.some((item) => !item || currentItems.get(item.variantId) !== item.quantity)) {
        throw new ConflictException('Giỏ hàng đã thay đổi. Kiểm tra lại sản phẩm và số lượng rồi đặt hàng lại.');
      }
    }

    if (selectedGroups.length === 0) {
      throw new BadRequestException(
        'Giỏ hàng không có sản phẩm nào được chọn để đặt đơn.',
      );
    }

    // Pre-validate per-shop vouchers & stackable Platform / Co-Funded Voucher before touching inventory
    const platformPreviewInput: Array<{
      shopId: string;
      subtotalAfterShopVoucher: number;
      categories: Array<'FASHION' | 'LIPSTICK' | 'SKINCARE'>;
    }> = [];
    for (const group of selectedGroups) {
      if (group.selectedItems.some((i) => !i.isAvailable)) {
        continue;
      }
      const groupSubtotal = group.selectedItems.reduce(
        (sum, i) => sum + i.unitSellingPrice * i.quantity,
        0,
      );
      const requestedCode = dto.shopVouchers?.[group.shopId];
      const shopVoucherEval = await this.resolveShopVoucherDiscount(
        group.shopId,
        group.shopName,
        requestedCode,
        groupSubtotal,
      );
      const cats = Array.from(
        new Set(
          group.selectedItems
            .map((i) => i.category)
            .filter(
              (c): c is 'FASHION' | 'LIPSTICK' | 'SKINCARE' =>
                c === 'FASHION' || c === 'LIPSTICK' || c === 'SKINCARE',
            ),
        ),
      );
      platformPreviewInput.push({
        shopId: group.shopId,
        subtotalAfterShopVoucher: Math.max(0, groupSubtotal - shopVoucherEval.voucherDiscount),
        categories: cats,
      });
    }

    const platformAllocation =
      dto.platformVoucherCode?.trim() && this.platformCampaigns
        ? await this.platformCampaigns.previewPlatformVoucherAllocation(
            dto.platformVoucherCode,
            platformPreviewInput,
          )
        : null;

    const checkoutSessionId = randomUUID();
    const createdOrders: InMemoryOrderRecord[] = [];
    const failedShops: Array<{ shopId: string; shopName: string; reason: string }> =
      [];
    const orderedVariantIds: string[] = [];

    // 3. Process each shop independently (D-014: out-of-stock shop does NOT block other shops)
    for (const group of selectedGroups) {
      const unavailableItem = group.selectedItems.find((i) => !i.isAvailable);
      if (unavailableItem) {
        failedShops.push({
          shopId: group.shopId,
          shopName: group.shopName,
          reason:
            unavailableItem.unavailableReason ||
            `Sản phẩm "${unavailableItem.productName}" không đủ tồn kho.`,
        });
        continue;
      }

      // Compute shipping quote for this shop
      const totalWeightGrams = Math.max(
        1,
        group.selectedItems.reduce(
          (sum, i) => sum + i.weightGrams * i.quantity,
          0,
        ),
      );
      const quoteResp = await this.shippingService.quoteShipping({
        destinationAddress: {
          province: addr.province,
          addressLine: addr.addressLine,
          lat: addr.lat ?? null,
          lng: addr.lng ?? null,
        },
        shopItems: [{ shopId: group.shopId, totalWeightGrams }],
      });
      const quote = quoteResp.quotes[0];
      const requestedChannel: ShippingChannel =
        dto.shopChannels?.[group.shopId] === 'EXPRESS_2H'
          ? 'EXPRESS_2H'
          : 'STANDARD';

      const useExpress =
        requestedChannel === 'EXPRESS_2H' && quote.channels.EXPRESS_2H.eligible;
      const finalChannel: ShippingChannel = useExpress
        ? 'EXPRESS_2H'
        : 'STANDARD';
      const shippingFee = useExpress
        ? (quote.channels.EXPRESS_2H.fee ?? quote.channels.STANDARD.fee)
        : quote.channels.STANDARD.fee;

      const goodsSubtotal = group.selectedItems.reduce(
        (sum, i) => sum + i.unitSellingPrice * i.quantity,
        0,
      );
      const orderItems: InMemoryOrderItemRecord[] = group.selectedItems.map(
        (i) => ({
          orderItemId: randomUUID(),
          productId: i.productId,
          productName: i.productName,
          variantId: i.variantId,
          skuCode: i.skuCode,
          attributes: i.attributes,
          imageUrl: i.imageUrl,
          unitSellingPrice: i.unitSellingPrice,
          originalUnitPrice: i.originalUnitPrice ?? null,
          campaignId: i.campaignId ?? null,
          campaignItemId: i.campaignItemId ?? null,
          campaignBadge: i.campaignBadge ?? null,
          quantity: i.quantity,
          weightGrams: i.weightGrams,
          isReviewed: false,
        }),
      );

      const shippingAddressSnap: InMemoryOrderGeoAddress = isSepay ? {
        fullName: 'Khách mua thử', phone: '0000000000', addressLine: 'Địa chỉ đã ẩn cho đơn thử nghiệm',
        province: addr.province.trim(), lat: null, lng: null,
      } : {
        fullName: addr.fullName.trim(),
        phone: addr.phone.trim(),
        addressLine: addr.addressLine.trim(),
        province: addr.province.trim(),
        lat: quoteResp.destinationAddress.lat,
        lng: quoteResp.destinationAddress.lng,
      };
      const pickupAddressSnap: InMemoryOrderGeoAddress = {
        fullName: quote.shopName,
        phone: group.pickupAddress?.phone || '0900000000',
        addressLine: quote.pickupAddress.addressLine,
        province: quote.pickupAddress.province,
        lat: quote.pickupAddress.lat,
        lng: quote.pickupAddress.lng,
      };

      const orderId = randomUUID();
      const orderPayload = {
        _id: orderId,
        orderCode: generateOrderCode(),
        checkoutSessionId,
        buyerId,
        shopId: group.shopId,
        shopName: group.shopName,
        shippingAddress: shippingAddressSnap,
        pickupAddress: pickupAddressSnap,
        shippingChannel: finalChannel,
        shippingZone: quote.shippingZone,
        distanceKm: quote.distanceKm,
        durationMinutes: quote.durationMinutes,
        routePolyline: isSepay ? '' : quote.routePolyline,
        totalWeightGrams,
        shippingFee,
        goodsSubtotal,
        paymentMethod: dto.paymentMethod,
        paymentStatus: 'UNPAID' as PaymentStatus,
        orderStatus: 'PENDING_CONFIRM' as OrderStatus,
        completionSource: null,
        items: orderItems,
        confirmedAt: null,
        shippedAt: null,
        completedAt: null,
        cancelledAt: null,
      };

      try {
        const order = await this.campaignStore.atomic(group.shopId, async (session) => {
          // Serialize checkout with an Admin restriction on the same shop.
          const shopSellable = this.shopModel
            ? (await this.shopModel.updateOne({ _id: group.shopId, ...publicSaleFilter },
              { $inc: { checkoutWriteFence: 1 } }, { session: session ?? undefined, timestamps: false })).matchedCount === 1
            : isPubliclySellable(IN_MEMORY_SHOPS.find((item) => item.id === group.shopId));
          if (!shopSellable) throw new CheckoutStockError('Gian hàng không còn nhận đơn mới.');
          const { voucherCode, voucherDiscount, voucher } = await this.resolveShopVoucherDiscount(
            group.shopId, group.shopName, dto.shopVouchers?.[group.shopId], goodsSubtotal, session,
          );
          for (const item of group.selectedItems) {
            const ok = await this.tryDeductVariantStock(item.productId, item.variantId, item.quantity, session);
            if (!ok) {
              throw new CheckoutStockError(`Sản phẩm "${item.productName}" (${item.skuCode}) đã hết hàng hoặc không đủ số lượng.`);
            }
            if (item.campaignItemId && this.platformCampaigns) {
              const quotaOk = await this.platformCampaigns.reserveCampaignItemQuota(
                item.campaignItemId,
                item.quantity,
                session,
              );
              if (!quotaOk) {
                throw new CheckoutStockError(
                  `Suất Flash Sale cho "${item.productName}" đã hết. Vui lòng tải lại giỏ hàng để mua với giá thường.`,
                );
              }
            }
          }
          const discount = voucher?.campaignProposalId
            ? await this.campaignSafety.applyCampaignVoucher(group.shopId, voucher, orderItems, session)
            : voucherDiscount;
          const shopPlatformShare = platformAllocation?.perShop[group.shopId];
          const remainingAfterShop = Math.max(0, goodsSubtotal - discount);
          const platformVoucherDiscount = shopPlatformShare
            ? Math.min(shopPlatformShare.discount, remainingAfterShop)
            : 0;
          const platformSubsidyAmount =
            platformVoucherDiscount > 0 && platformAllocation
              ? Math.round((platformVoucherDiscount * platformAllocation.platformSharePct) / 100)
              : 0;
          const sellerCoFundAmount = Math.max(0, platformVoucherDiscount - platformSubsidyAmount);
          const campaignIds = Array.from(
            new Set([
              ...group.selectedItems
                .map((it) => it.campaignId)
                .filter((id): id is string => Boolean(id)),
              ...(platformVoucherDiscount > 0 && platformAllocation?.campaignId
                ? [platformAllocation.campaignId]
                : []),
            ]),
          );
          const payload = {
            ...orderPayload,
            voucherCode,
            voucherDiscount: discount,
            platformVoucherCode: platformVoucherDiscount > 0 ? platformAllocation?.code ?? null : null,
            platformVoucherDiscount,
            platformSubsidyAmount,
            sellerCoFundAmount,
            campaignIds,
            grandTotal: Math.max(0, goodsSubtotal - discount - platformVoucherDiscount) + shippingFee,
          };
          if (this.orderModel) {
            const [created] = await this.orderModel.create([payload], { session: session ?? undefined });
            return this.toOrderRecord(created.toObject() as unknown as Parameters<OrdersService['toOrderRecord']>[0]);
          }
          const record: InMemoryOrderRecord = { ...payload, id: orderId, createdAt: new Date() };
          IN_MEMORY_ORDERS.push(record);
          return record;
        });
        createdOrders.push(order);
      } catch (error) {
        if (!(error instanceof CheckoutStockError) && !(error instanceof BadRequestException)) throw error;
        if (error instanceof BadRequestException && selectedGroups.length === 1) throw error;
        failedShops.push({ shopId: group.shopId, shopName: group.shopName, reason: error.message });
        continue;
      }

      for (const i of group.selectedItems) {
        orderedVariantIds.push(i.variantId);
      }
    }

    if (createdOrders.length === 0) {
      throw new ConflictException({
        message: 'Tất cả gian hàng được chọn đều hết hàng, không thể tạo đơn.',
        failedShops,
      });
    }

    // 4. Remove only successfully ordered items from cart
    if (dto.buyNow === undefined) {
      await this.cartService.removeVariants(buyerId, orderedVariantIds);
    }

    // 5. Persist CheckoutSession
    const totalGoodsAmount = createdOrders.reduce(
      (sum, o) => sum + o.goodsSubtotal,
      0,
    );
    const totalShippingFee = createdOrders.reduce(
      (sum, o) => sum + o.shippingFee,
      0,
    );
    const totalDiscountAmount = createdOrders.reduce(
      (sum, o) => sum + (o.voucherDiscount ?? 0) + (o.platformVoucherDiscount ?? 0),
      0,
    );
    if (platformAllocation && this.platformCampaigns) {
      const actualSubsidy = createdOrders.reduce(
        (sum, o) => sum + (o.platformSubsidyAmount ?? 0),
        0,
      );
      const anyPlatformApplied = createdOrders.some((o) => (o.platformVoucherDiscount ?? 0) > 0);
      if (anyPlatformApplied) {
        await this.platformCampaigns.commitPlatformVoucherUsage(
          platformAllocation.voucherId,
          actualSubsidy,
        );
      }
    }
    const totalPayableAmount =
      Math.max(0, totalGoodsAmount - totalDiscountAmount) + totalShippingFee;
    const vnpTxnRef =
      dto.paymentMethod === 'VNPAY_SANDBOX' ? generateVnpTxnRef() : null;

    const sessionPayload = {
      _id: checkoutSessionId,
      buyerId,
      idempotencyKey,
      paymentMethod: dto.paymentMethod,
      paymentStatus: 'UNPAID' as PaymentStatus,
      totalGoodsAmount,
      totalShippingFee,
      totalDiscountAmount,
      totalPayableAmount,
      orderIds: createdOrders.map((o) => o.id),
      failedShops,
      vnpTxnRef,
      vnpTransactionNo: null,
      paidAt: null,
    };

    let checkoutSession: InMemoryCheckoutSessionRecord;
    if (this.sessionModel) {
      const created = await this.sessionModel.create(sessionPayload);
      checkoutSession = this.toSessionRecord(
        created.toObject() as unknown as Parameters<OrdersService['toSessionRecord']>[0],
      );
    } else {
      checkoutSession = {
        ...sessionPayload,
        id: checkoutSessionId,
        createdAt: new Date(),
      };
      IN_MEMORY_CHECKOUT_SESSIONS.push(checkoutSession);
    }

    const paymentUrl =
      dto.paymentMethod === 'VNPAY_SANDBOX' && vnpTxnRef
        ? buildVnpayPaymentUrl({
            amountVnd: totalPayableAmount,
            txnRef: vnpTxnRef,
            orderInfo: `Thanh toan don hang DACN2 ${vnpTxnRef}`,
            ipAddr,
          })
        : null;

    return {
      checkoutSession,
      orders: createdOrders,
      failedShops,
      paymentUrl,
      sepayCheckout: isSepay && sepayConfig
        ? buildSepayCheckoutForm(checkoutSession.id, totalPayableAmount, sepayConfig)
        : undefined,
    };
  }

  isSepaySandboxEnabled(): boolean {
    return getSepaySandboxConfig() !== null;
  }

  async getSepayCheckout(buyerId: string, id: string): Promise<CheckoutResponseDto> {
    const scope = { _id: id, buyerId, paymentMethod: 'SEPAY_SANDBOX' };
    const doc = this.sessionModel ? await this.sessionModel.findOne(scope).lean() : null;
    const checkoutSession = this.sessionModel
      ? doc && this.toSessionRecord(doc)
      : IN_MEMORY_CHECKOUT_SESSIONS.find((session) =>
        session.id === id && session.buyerId === buyerId && session.paymentMethod === scope.paymentMethod,
      );
    if (!checkoutSession) throw new NotFoundException('Không tìm thấy phiên thanh toán SePay.');

    const orders = await this.findOrdersByIds(checkoutSession.orderIds);
    const config = getSepaySandboxConfig();
    const isPayable = checkoutSession.paymentStatus === 'UNPAID' && orders.length > 0 &&
      orders.length === checkoutSession.orderIds.length &&
      orders.every((order) => order.orderStatus === 'PENDING_CONFIRM');
    return {
      checkoutSession,
      orders,
      failedShops: checkoutSession.failedShops,
      paymentUrl: null,
      sepayCheckout: config && isPayable
        ? buildSepayCheckoutForm(checkoutSession.id, checkoutSession.totalPayableAmount, config)
        : undefined,
    };
  }

  private readonly sepayHandoffs = new Map<string, { buyerId: string; sessionId: string; expiresAt: number }>();

  async issueSepayHandoff(buyerId: string, sessionId: string): Promise<{ path: string }> {
    const current = await this.getSepayCheckout(buyerId, sessionId);
    if (!current.sepayCheckout) throw new ConflictException('Phiên SePay này hiện không thể thanh toán.');
    const token = randomBytes(32).toString('hex');
    const digest = handoffDigest(token);
    const now = Date.now();
    const expiresAt = now + SEPAY_HANDOFF_LIFETIME_MS;
    if (this.sessionModel) {
      const updated = await this.sessionModel.updateOne(
        { _id: sessionId, buyerId, paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'UNPAID' },
        { $set: { sepayHandoffDigest: digest, sepayHandoffExpiresAt: new Date(expiresAt) } },
      );
      if (updated.matchedCount !== 1) throw new ConflictException('Phiên SePay này hiện không thể thanh toán.');
    } else {
      for (const [key, issued] of this.sepayHandoffs) {
        if (issued.expiresAt <= now || issued.sessionId === sessionId) this.sepayHandoffs.delete(key);
      }
      this.sepayHandoffs.set(digest, { buyerId, sessionId, expiresAt });
    }
    return { path: '/api/v1/orders/sepay-handoff/' + token };
  }

  async redeemSepayHandoff(token: string): Promise<SepayCheckoutForm> {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException('Liên kết SePay không hợp lệ.');
    const digest = handoffDigest(token);
    const now = new Date();
    let owner: { buyerId: string; sessionId: string } | undefined;
    if (this.sessionModel) {
      const doc = await this.sessionModel.findOneAndUpdate(
        { sepayHandoffDigest: digest, sepayHandoffExpiresAt: { $gt: now }, paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'UNPAID' },
        { $unset: { sepayHandoffDigest: 1, sepayHandoffExpiresAt: 1 } },
      ).lean();
      if (doc) owner = { buyerId: doc.buyerId, sessionId: String(doc._id) };
    } else {
      const entry = this.sepayHandoffs.get(digest);
      this.sepayHandoffs.delete(digest);
      if (entry && entry.expiresAt > now.getTime()) owner = entry;
    }
    if (!owner) throw new NotFoundException('Liên kết SePay đã hết hạn hoặc đã mở. Hãy quay lại Muala để mở lại.');
    const config = getSepaySandboxConfig();
    const current = await this.getSepayCheckout(owner.buyerId, owner.sessionId);
    if (!config || !current.sepayCheckout) throw new ConflictException('Phiên SePay này hiện không thể thanh toán.');
    return buildSepayCheckoutForm(owner.sessionId, current.checkoutSession.totalPayableAmount, config, 'mobile');
  }

  async handleSepayIpn(payload: unknown, providedKey?: string) {
    const config = getSepaySandboxConfig();
    if (!config) throw new NotFoundException('SePay Sandbox chưa được bật.');
    const payment = readSepayPayment(payload, providedKey, config.ipnKey);
    if (!payment) return { success: true };
    const scope = { _id: payment.invoice, paymentMethod: 'SEPAY_SANDBOX' };
    const paid = { paymentStatus: 'PAID' as const, sepayTransactionId: payment.transactionId, paidAt: new Date() };
    const validate = <T extends { totalPayableAmount: number; sepayTransactionId?: string | null }>(session: T | null): T => {
      if (!session) throw new NotFoundException('Không tìm thấy phiên thanh toán SePay.');
      if (session.totalPayableAmount !== payment.amount) {
        throw new BadRequestException('Số tiền SePay không khớp tổng thanh toán.');
      }
      if (session.sepayTransactionId && session.sepayTransactionId !== payment.transactionId) {
        throw new ConflictException('Phiên này đã ghi nhận một giao dịch SePay khác.');
      }
      return session;
    };
    const validateOrders = (orderIds: string[], orders: Array<{ grandTotal: number }>) => {
      const total = orders.reduce((sum, order) => sum + order.grandTotal, 0);
      if (!orderIds.length || orders.length !== orderIds.length || total !== payment.amount) {
        throw new ConflictException('Tổng các đơn theo shop không khớp phiên thanh toán SePay.');
      }
    };

    const { sessionModel, orderModel } = this;
    if (sessionModel && orderModel) {
      await sessionModel.db.transaction(async (transaction) => {
        const checkout = validate(await sessionModel.findOne(scope).session(transaction).lean());
        if (checkout.sepayTransactionId) return;
        const linkedOrders = {
          _id: { $in: checkout.orderIds }, checkoutSessionId: payment.invoice, paymentMethod: scope.paymentMethod,
        };
        const orders = await orderModel.find(linkedOrders, { grandTotal: 1 }).session(transaction).lean();
        validateOrders(checkout.orderIds, orders);
        await sessionModel.updateOne(scope, { $set: paid }, { session: transaction });
        await orderModel.updateMany(
          linkedOrders,
          { $set: { paymentStatus: paid.paymentStatus } },
          { session: transaction },
        );
      });
    } else {
      const checkout = validate(IN_MEMORY_CHECKOUT_SESSIONS.find(({ id, paymentMethod }) =>
        id === scope._id && paymentMethod === scope.paymentMethod,
      ) ?? null);
      if (!checkout.sepayTransactionId) {
        const orderIds = new Set(checkout.orderIds);
        const orders = IN_MEMORY_ORDERS.filter((order) =>
          orderIds.has(order.id) && order.checkoutSessionId === scope._id && order.paymentMethod === scope.paymentMethod,
        );
        validateOrders(checkout.orderIds, orders);
        Object.assign(checkout, paid);
        for (const order of orders) order.paymentStatus = paid.paymentStatus;
      }
    }
    return { success: true };
  }

  private async findSessionByIdempotency(
    buyerId: string,
    idempotencyKey: string,
  ): Promise<InMemoryCheckoutSessionRecord | null> {
    if (this.sessionModel) {
      const doc = await this.sessionModel
        .findOne({ buyerId, idempotencyKey })
        .lean();
      return doc
        ? this.toSessionRecord(doc as unknown as Parameters<OrdersService['toSessionRecord']>[0])
        : null;
    }
    return (
      IN_MEMORY_CHECKOUT_SESSIONS.find(
        (s) => s.buyerId === buyerId && s.idempotencyKey === idempotencyKey,
      ) ?? null
    );
  }

  private async findOrdersByIds(ids: string[]): Promise<InMemoryOrderRecord[]> {
    if (ids.length === 0) return [];
    if (this.orderModel) {
      const docs = await this.orderModel.find({ _id: { $in: ids } }).lean();
      return docs.map((d) =>
        this.toOrderRecord(d as unknown as Parameters<OrdersService['toOrderRecord']>[0]),
      );
    }
    const idSet = new Set(ids);
    return IN_MEMORY_ORDERS.filter((o) => idSet.has(o.id));
  }

  async handleVnpayReturn(
    query: Record<string, string | string[] | undefined>,
  ) {
    const verified = verifyVnpayReturnQuery(query);
    if (!verified.isValidSignature) {
      throw new BadRequestException(
        'Chữ ký HMAC-SHA512 từ VNPay không hợp lệ.',
      );
    }
    if (!verified.txnRef) {
      throw new BadRequestException('Thiếu mã giao dịch vnp_TxnRef.');
    }

    let session: InMemoryCheckoutSessionRecord | null = null;
    if (this.sessionModel) {
      const doc = await this.sessionModel
        .findOne({ vnpTxnRef: verified.txnRef })
        .lean();
      if (doc) {
        session = this.toSessionRecord(
          doc as unknown as Parameters<OrdersService['toSessionRecord']>[0],
        );
      }
    } else {
      session =
        IN_MEMORY_CHECKOUT_SESSIONS.find(
          (s) => s.vnpTxnRef === verified.txnRef,
        ) ?? null;
    }

    if (!session) {
      throw new NotFoundException(
        `Không tìm thấy phiên thanh toán với vnp_TxnRef=${verified.txnRef}.`,
      );
    }

    if (
      verified.amountVnd > 0 &&
      verified.amountVnd !== Math.round(session.totalPayableAmount)
    ) {
      throw new BadRequestException(
        'Số tiền thanh toán VNPay không khớp tổng thanh toán của phiên đơn hàng.',
      );
    }

    // Never downgrade an already PAID session if a duplicate/late failed callback arrives
    if (session.paymentStatus === 'PAID') {
      return {
        verified: true,
        paid: true,
        responseCode: verified.responseCode || '00',
        checkoutSessionId: session.id,
        paymentStatus: 'PAID' as PaymentStatus,
        orderIds: session.orderIds,
        transactionNo: session.vnpTransactionNo ?? verified.transactionNo,
      };
    }

    const isSuccess =
      verified.responseCode === '00' &&
      (!verified.transactionStatus || verified.transactionStatus === '00');
    // D-021: Failed VNPay payment keeps orders UNPAID so buyer can retry without creating duplicates
    const nextPaymentStatus: PaymentStatus = isSuccess ? 'PAID' : 'UNPAID';
    const paidAt = isSuccess ? new Date() : null;

    if (this.sessionModel) {
      await this.sessionModel.findByIdAndUpdate(session.id, {
        $set: {
          paymentStatus: nextPaymentStatus,
          vnpTransactionNo: verified.transactionNo,
          paidAt,
        },
      });
    } else {
      session.paymentStatus = nextPaymentStatus;
      session.vnpTransactionNo = verified.transactionNo;
      session.paidAt = paidAt;
    }

    if (this.orderModel) {
      await this.orderModel.updateMany(
        { checkoutSessionId: session.id, orderStatus: { $ne: 'CANCELLED' } },
        { $set: { paymentStatus: nextPaymentStatus } },
      );
    } else {
      for (const order of IN_MEMORY_ORDERS) {
        if (
          order.checkoutSessionId === session.id &&
          order.orderStatus !== 'CANCELLED'
        ) {
          order.paymentStatus = nextPaymentStatus;
        }
      }
    }

    return {
      verified: true,
      paid: isSuccess,
      responseCode: verified.responseCode,
      checkoutSessionId: session.id,
      paymentStatus: nextPaymentStatus,
      orderIds: session.orderIds,
      transactionNo: verified.transactionNo,
    };
  }

  private async findOwnedVnpaySession(
    buyerId: string,
    checkoutSessionId: string,
  ): Promise<InMemoryCheckoutSessionRecord> {
    let session: InMemoryCheckoutSessionRecord | null = null;
    if (this.sessionModel) {
      const doc = await this.sessionModel.findById(checkoutSessionId).lean();
      if (doc) {
        session = this.toSessionRecord(
          doc as unknown as Parameters<OrdersService['toSessionRecord']>[0],
        );
      }
    } else {
      session =
        IN_MEMORY_CHECKOUT_SESSIONS.find((s) => s.id === checkoutSessionId) ??
        null;
    }

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên thanh toán.');
    }
    if (session.buyerId !== buyerId) {
      throw new ForbiddenException(
        'Bạn không có quyền thao tác phiên thanh toán của người khác.',
      );
    }
    if (session.paymentMethod !== 'VNPAY_SANDBOX') {
      throw new BadRequestException(
        'Chỉ đơn hàng thanh toán VNPay Sandbox mới hỗ trợ thao tác này.',
      );
    }
    if (session.paymentStatus === 'PAID') {
      throw new BadRequestException('Phiên thanh toán này đã được thanh toán.');
    }
    return session;
  }

  async retryVnpayPayment(
    buyerId: string,
    checkoutSessionId: string,
    ipAddr?: string,
  ) {
    const session = await this.findOwnedVnpaySession(buyerId, checkoutSessionId);

    const linkedOrders = await this.findOrdersByIds(session.orderIds);
    const activeOrders = linkedOrders.filter(
      (o) => o.orderStatus !== 'CANCELLED',
    );
    if (activeOrders.length === 0) {
      throw new BadRequestException(
        'Tất cả đơn hàng trong phiên này đã bị hủy, không thể thanh toán lại.',
      );
    }

    // D-021: Reuse existing UNPAID orders; generate a fresh vnpTxnRef only, never duplicate orders or re-deduct stock
    const payableAmount = activeOrders.reduce((sum, o) => sum + o.grandTotal, 0);
    const newTxnRef = generateVnpTxnRef();

    if (this.sessionModel) {
      await this.sessionModel.findByIdAndUpdate(session.id, {
        $set: {
          vnpTxnRef: newTxnRef,
          totalPayableAmount: payableAmount,
          paymentStatus: 'UNPAID',
        },
      });
    } else {
      session.vnpTxnRef = newTxnRef;
      session.totalPayableAmount = payableAmount;
      session.paymentStatus = 'UNPAID';
    }

    const paymentUrl = buildVnpayPaymentUrl({
      amountVnd: payableAmount,
      txnRef: newTxnRef,
      orderInfo: `Thanh toan lai don hang DACN2 ${newTxnRef}`,
      ipAddr,
    });

    return {
      checkoutSessionId: session.id,
      vnpTxnRef: newTxnRef,
      totalPayableAmount: payableAmount,
      orderIds: activeOrders.map((o) => o.id),
      paymentUrl,
    };
  }

  /**
   * Generates a real HMAC-SHA512 signed sandbox callback for local/mobile demo and runs
   * the exact same `handleVnpayReturn` verification path.
   */
  async simulateVnpayCallback(
    buyerId: string,
    checkoutSessionId: string,
    outcome: 'SUCCESS' | 'FAILED',
  ) {
    const session = await this.findOwnedVnpaySession(buyerId, checkoutSessionId);
    const txnRef = session.vnpTxnRef || generateVnpTxnRef();
    const signedQuery = buildSignedVnpayReturnQuery({
      txnRef,
      amountVnd: session.totalPayableAmount,
      responseCode: outcome === 'SUCCESS' ? '00' : '24',
    });
    return this.handleVnpayReturn(signedQuery);
  }

  /**
   * D-020: Automatically completes SHIPPING orders older than 72 hours.
   */
  async autoCompleteOverdueShippedOrders(now = new Date()): Promise<number> {
    const cutoff = new Date(
      now.getTime() - AUTO_COMPLETE_HOURS * 60 * 60 * 1000,
    );

    if (this.orderModel) {
      const codRes = await this.orderModel.updateMany(
        {
          orderStatus: 'SHIPPING',
          paymentMethod: 'COD',
          shippedAt: { $ne: null, $lte: cutoff },
        },
        {
          $set: {
            orderStatus: 'COMPLETED',
            completionSource: 'AUTO_72H',
            completedAt: now,
            paymentStatus: 'PAID',
          },
        },
      );
      const prepaidRes = await this.orderModel.updateMany(
        {
          orderStatus: 'SHIPPING',
          paymentMethod: { $ne: 'COD' },
          shippedAt: { $ne: null, $lte: cutoff },
        },
        {
          $set: {
            orderStatus: 'COMPLETED',
            completionSource: 'AUTO_72H',
            completedAt: now,
          },
        },
      );
      return (codRes.modifiedCount ?? 0) + (prepaidRes.modifiedCount ?? 0);
    }

    let count = 0;
    for (const order of IN_MEMORY_ORDERS) {
      if (
        order.orderStatus === 'SHIPPING' &&
        order.shippedAt &&
        order.shippedAt.getTime() <= cutoff.getTime()
      ) {
        order.orderStatus = 'COMPLETED';
        order.completionSource = 'AUTO_72H';
        order.completedAt = now;
        if (order.paymentMethod === 'COD') {
          order.paymentStatus = 'PAID';
        }
        count += 1;
      }
    }
    return count;
  }

  async listBuyerOrders(buyerId: string): Promise<InMemoryOrderRecord[]> {
    await this.autoCompleteOverdueShippedOrders();

    if (this.orderModel) {
      const docs = await this.orderModel
        .find({ buyerId })
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) =>
        this.toOrderRecord(d as unknown as Parameters<OrdersService['toOrderRecord']>[0]),
      );
    }

    return IN_MEMORY_ORDERS.filter((o) => o.buyerId === buyerId).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  async cancelBuyerOrder(
    buyerId: string,
    orderId: string,
  ): Promise<InMemoryOrderRecord> {
    if (this.orderModel) {
      const existing = await this.orderModel.findById(orderId).lean();
      if (!existing) {
        throw new NotFoundException('Không tìm thấy đơn hàng.');
      }
      if (existing.buyerId !== buyerId) {
        throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này.');
      }
      if (existing.orderStatus !== 'PENDING_CONFIRM') {
        throw new BadRequestException(
          'Chỉ có thể hủy đơn khi đang ở trạng thái Chờ xác nhận (PENDING_CONFIRM).',
        );
      }

      // Atomic transition PENDING_CONFIRM -> CANCELLED to guarantee stock is restored exactly once
      const updated = await this.orderModel
        .findOneAndUpdate(
          { _id: orderId, buyerId, orderStatus: 'PENDING_CONFIRM' },
          { $set: { orderStatus: 'CANCELLED', cancelledAt: new Date() } },
          { new: true },
        )
        .lean();

      if (!updated) {
        throw new BadRequestException(
          'Đơn hàng đã thay đổi trạng thái, không thể hủy.',
        );
      }

      for (const item of updated.items ?? []) {
        await this.restoreVariantStock(
          item.productId,
          item.variantId,
          item.quantity,
        );
        if (item.campaignItemId && this.platformCampaigns) {
          await this.platformCampaigns.releaseCampaignItemQuota(
            item.campaignItemId,
            item.quantity,
          );
        }
      }
      return this.toOrderRecord(
        updated as unknown as Parameters<OrdersService['toOrderRecord']>[0],
      );
    }

    const order = IN_MEMORY_ORDERS.find((o) => o.id === orderId);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này.');
    }
    if (order.orderStatus !== 'PENDING_CONFIRM') {
      throw new BadRequestException(
        'Chỉ có thể hủy đơn khi đang ở trạng thái Chờ xác nhận (PENDING_CONFIRM).',
      );
    }

    order.orderStatus = 'CANCELLED';
    order.cancelledAt = new Date();
    for (const item of order.items) {
      await this.restoreVariantStock(
        item.productId,
        item.variantId,
        item.quantity,
      );
    }
    return order;
  }

  async confirmBuyerReceived(
    buyerId: string,
    orderId: string,
  ): Promise<InMemoryOrderRecord> {
    if (this.orderModel) {
      const existing = await this.orderModel.findById(orderId).lean();
      if (!existing) {
        throw new NotFoundException('Không tìm thấy đơn hàng.');
      }
      if (existing.buyerId !== buyerId) {
        throw new ForbiddenException(
          'Bạn không có quyền xác nhận đơn hàng này.',
        );
      }
      if (existing.orderStatus !== 'SHIPPING') {
        throw new BadRequestException(
          'Chỉ có thể xác nhận đã nhận hàng khi đơn đang ở trạng thái Đang giao (SHIPPING).',
        );
      }

      const nextPaymentStatus: PaymentStatus =
        existing.paymentMethod === 'COD' ? 'PAID' : existing.paymentStatus;

      const updated = await this.orderModel
        .findOneAndUpdate(
          { _id: orderId, buyerId, orderStatus: 'SHIPPING' },
          {
            $set: {
              orderStatus: 'COMPLETED',
              completionSource: 'BUYER_CONFIRMED',
              completedAt: new Date(),
              paymentStatus: nextPaymentStatus,
            },
          },
          { new: true },
        )
        .lean();

      if (!updated) {
        throw new BadRequestException('Không thể cập nhật trạng thái đơn hàng.');
      }
      return this.toOrderRecord(
        updated as unknown as Parameters<OrdersService['toOrderRecord']>[0],
      );
    }

    const order = IN_MEMORY_ORDERS.find((o) => o.id === orderId);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException('Bạn không có quyền xác nhận đơn hàng này.');
    }
    if (order.orderStatus !== 'SHIPPING') {
      throw new BadRequestException(
        'Chỉ có thể xác nhận đã nhận hàng khi đơn đang ở trạng thái Đang giao (SHIPPING).',
      );
    }

    order.orderStatus = 'COMPLETED';
    order.completionSource = 'BUYER_CONFIRMED';
    order.completedAt = new Date();
    if (order.paymentMethod === 'COD') {
      order.paymentStatus = 'PAID';
    }
    return order;
  }

  async listSellerOrders(
    sellerUserId: string,
    status?: string,
  ): Promise<InMemoryOrderRecord[]> {
    await this.autoCompleteOverdueShippedOrders();
    const shopId = await this.findSellerShopId(sellerUserId);

    const validStatuses: OrderStatus[] = [
      'PENDING_CONFIRM',
      'CONFIRMED',
      'SHIPPING',
      'COMPLETED',
      'CANCELLED',
    ];
    const normalizedStatus = (status ?? '').trim().toUpperCase();
    const filterStatus = validStatuses.includes(normalizedStatus as OrderStatus)
      ? (normalizedStatus as OrderStatus)
      : null;

    if (this.orderModel) {
      const query: Record<string, unknown> = { shopId };
      if (filterStatus) query.orderStatus = filterStatus;
      const docs = await this.orderModel
        .find(query)
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) =>
        this.toOrderRecord(d as unknown as Parameters<OrdersService['toOrderRecord']>[0]),
      );
    }

    return IN_MEMORY_ORDERS.filter(
      (o) =>
        o.shopId === shopId && (!filterStatus || o.orderStatus === filterStatus),
    ).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async confirmSellerOrder(
    sellerUserId: string,
    orderId: string,
  ): Promise<InMemoryOrderRecord> {
    const shopId = await this.findSellerShopId(sellerUserId);

    if (this.orderModel) {
      const existing = await this.orderModel.findById(orderId).lean();
      if (!existing) {
        throw new NotFoundException('Không tìm thấy đơn hàng.');
      }
      if (existing.shopId !== shopId) {
        throw new ForbiddenException(
          'Bạn không có quyền thao tác đơn hàng của gian hàng khác.',
        );
      }
      if (existing.orderStatus !== 'PENDING_CONFIRM') {
        throw new BadRequestException(
          'Chỉ có thể xác nhận đơn hàng ở trạng thái PENDING_CONFIRM.',
        );
      }
      if (
        existing.paymentMethod !== 'COD' &&
        existing.paymentStatus !== 'PAID'
      ) {
        throw new BadRequestException(
          'Không thể xác nhận đơn thanh toán trực tuyến khi chưa nhận được tiền.',
        );
      }

      const updated = await this.orderModel
        .findByIdAndUpdate(
          orderId,
          { $set: { orderStatus: 'CONFIRMED', confirmedAt: new Date() } },
          { new: true },
        )
        .lean();
      return this.toOrderRecord(
        updated as unknown as Parameters<OrdersService['toOrderRecord']>[0],
      );
    }

    const order = IN_MEMORY_ORDERS.find((o) => o.id === orderId);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }
    if (order.shopId !== shopId) {
      throw new ForbiddenException(
        'Bạn không có quyền thao tác đơn hàng của gian hàng khác.',
      );
    }
    if (order.orderStatus !== 'PENDING_CONFIRM') {
      throw new BadRequestException(
        'Chỉ có thể xác nhận đơn hàng ở trạng thái PENDING_CONFIRM.',
      );
    }
    if (
      order.paymentMethod !== 'COD' &&
      order.paymentStatus !== 'PAID'
    ) {
      throw new BadRequestException(
        'Không thể xác nhận đơn thanh toán trực tuyến khi chưa nhận được tiền.',
      );
    }

    order.orderStatus = 'CONFIRMED';
    order.confirmedAt = new Date();
    return order;
  }

  async shipSellerOrder(
    sellerUserId: string,
    orderId: string,
  ): Promise<InMemoryOrderRecord> {
    const shopId = await this.findSellerShopId(sellerUserId);

    if (this.orderModel) {
      const existing = await this.orderModel.findById(orderId).lean();
      if (!existing) {
        throw new NotFoundException('Không tìm thấy đơn hàng.');
      }
      if (existing.shopId !== shopId) {
        throw new ForbiddenException(
          'Bạn không có quyền thao tác đơn hàng của gian hàng khác.',
        );
      }
      if (existing.orderStatus !== 'CONFIRMED') {
        throw new BadRequestException(
          'Chỉ có thể chuyển Đang giao khi đơn đã được xác nhận (CONFIRMED).',
        );
      }

      const updated = await this.orderModel
        .findByIdAndUpdate(
          orderId,
          { $set: { orderStatus: 'SHIPPING', shippedAt: new Date() } },
          { new: true },
        )
        .lean();
      return this.toOrderRecord(
        updated as unknown as Parameters<OrdersService['toOrderRecord']>[0],
      );
    }

    const order = IN_MEMORY_ORDERS.find((o) => o.id === orderId);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }
    if (order.shopId !== shopId) {
      throw new ForbiddenException(
        'Bạn không có quyền thao tác đơn hàng của gian hàng khác.',
      );
    }
    if (order.orderStatus !== 'CONFIRMED') {
      throw new BadRequestException(
        'Chỉ có thể chuyển Đang giao khi đơn đã được xác nhận (CONFIRMED).',
      );
    }

    order.orderStatus = 'SHIPPING';
    order.shippedAt = new Date();
    return order;
  }

  /**
   * DAC-32: Batch confirm up to 50 PENDING_CONFIRM orders belonging to Seller's shop.
   * Skips orders that violate D-022 (VNPay UNPAID), belong to another shop, or are not PENDING_CONFIRM.
   */
  async batchConfirmSellerOrders(
    sellerUserId: string,
    orderIds: string[],
  ): Promise<{
    confirmedIds: string[];
    skipped: Array<{ orderId: string; reason: string }>;
  }> {
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      throw new BadRequestException(
        'Vui lòng chọn ít nhất 1 đơn hàng để xác nhận hàng loạt.',
      );
    }
    if (orderIds.length > 50) {
      throw new BadRequestException(
        'Mỗi lượt xác nhận hàng loạt chỉ hỗ trợ tối đa 50 đơn hàng.',
      );
    }

    const uniqueIds = Array.from(
      new Set(orderIds.map((id) => String(id ?? '').trim()).filter(Boolean)),
    );
    const confirmedIds: string[] = [];
    const skipped: Array<{ orderId: string; reason: string }> = [];

    for (const orderId of uniqueIds) {
      try {
        await this.confirmSellerOrder(sellerUserId, orderId);
        confirmedIds.push(orderId);
      } catch (err) {
        skipped.push({
          orderId,
          reason:
            err instanceof Error
              ? err.message
              : 'Không thể xác nhận đơn hàng này.',
        });
      }
    }

    return { confirmedIds, skipped };
  }
}
