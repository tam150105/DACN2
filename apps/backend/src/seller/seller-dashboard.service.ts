import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import {
  IN_MEMORY_ORDERS,
  IN_MEMORY_PRODUCTS,
} from '../database/in-memory-store';
import { OrderDocument, OrderModel } from '../database/schemas/order.schema';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import { ReviewDocument, ReviewModel } from '../database/schemas/review.schema';
import { SellerService } from './seller.service';

export interface SellerDashboardOverviewResponseDto {
  shopId: string;
  shopName: string;
  days: number;
  todoCounts: {
    pendingConfirmOrders: number;
    readyToShipOrders: number;
    shippingOrders: number;
    cancelledOrders: number;
    outOfStockProducts: number;
    lowStockProducts: number;
    warningShieldProducts: number;
    unrepliedReviews: number;
  };
  kpis: {
    grossRevenueVnd: number;
    totalOrders: number;
    completedOrders: number;
    avgOrderValueVnd: number;
    completionRatePercent: number;
    avgTrustRating: number;
    avgTrustScorePercent: number;
    activeProducts: number;
  };
  finance: {
    settledRevenueVnd: number;
    pendingSettlementVnd: number;
    codRevenueVnd: number;
    vnpayRevenueVnd: number;
    recentTransactions: Array<{
      orderId: string;
      orderCode: string;
      createdAt: string;
      paymentMethod: string;
      paymentStatus: string;
      orderStatus: string;
      goodsSubtotal: number;
      voucherDiscount: number;
      shippingFee: number;
      grandTotal: number;
      settlementState: 'SETTLED' | 'PENDING' | 'CANCELLED';
    }>;
  };
  operationalHealth: {
    grade: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION';
    cancelRatePercent: number;
    replyRatePercent: number;
    warningShieldCount: number;
    avgTrustScorePercent: number;
    notes: string[];
  };
  dailySeries: Array<{
    date: string;
    revenueVnd: number;
    orderCount: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    imageUrl: string | null;
    soldQty: number;
    revenueVnd: number;
    totalStock: number;
    trustRating: number;
  }>;
  source: 'api';
}

function toIsoDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

@Injectable()
export class SellerDashboardService {
  constructor(
    private readonly sellerService: SellerService,
    @Optional()
    @InjectModel(OrderModel.name)
    private readonly orderModel?: Model<OrderDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    @InjectModel(ReviewModel.name)
    private readonly reviewModel?: Model<ReviewDocument>,
  ) {}

  async getOverview(
    user: AuthenticatedUser,
    rawDays?: number | string,
  ): Promise<SellerDashboardOverviewResponseDto> {
    const days = Number(rawDays) === 30 ? 30 : 7;
    const shop = await this.sellerService.getMyShop(user);
    const shopId = shop?.id ?? '';
    const shopName = shop?.name ?? 'Gian hàng của tôi';

    const now = new Date();
    const windowStart = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    windowStart.setHours(0, 0, 0, 0);

    // Load shop-scoped orders, products, reviews (BR-CAT-01)
    type OrderLike = {
      id: string;
      orderCode: string;
      orderStatus: string;
      paymentMethod: string;
      paymentStatus: string;
      goodsSubtotal: number;
      voucherDiscount: number;
      shippingFee: number;
      grandTotal: number;
      items: Array<{
        productId: string;
        productName: string;
        imageUrl?: string | null;
        unitSellingPrice: number;
        quantity: number;
      }>;
      createdAt: Date;
    };

    type ProductLike = {
      id: string;
      name: string;
      status: string;
      images?: string[];
      variants: Array<{ stock: number }>;
      reviewSummary?: {
        reviewCount?: number;
        trustWeightedRating?: number;
        avgRating?: number;
        trustScorePercent?: number;
        skuShield?: { status?: string } | null;
      };
    };

    type ReviewLike = {
      sellerReply?: { publishedText?: string | null } | null;
    };

    let orders: OrderLike[] = [];
    let products: ProductLike[] = [];
    let reviews: ReviewLike[] = [];

    if (shopId) {
      if (this.orderModel) {
        const docs = await this.orderModel
          .find({ shopId })
          .sort({ createdAt: -1 })
          .lean();
        orders = docs.map((d) => ({
          id: String(d._id),
          orderCode: d.orderCode,
          orderStatus: d.orderStatus,
          paymentMethod: d.paymentMethod,
          paymentStatus: d.paymentStatus,
          goodsSubtotal: Number(d.goodsSubtotal ?? 0),
          voucherDiscount: Number(d.voucherDiscount ?? 0),
          shippingFee: Number(d.shippingFee ?? 0),
          grandTotal: Number(d.grandTotal ?? 0),
          items: (d.items ?? []).map((i) => ({
            productId: i.productId,
            productName: i.productName,
            imageUrl: i.imageUrl ?? null,
            unitSellingPrice: Number(i.unitSellingPrice ?? 0),
            quantity: Number(i.quantity ?? 0),
          })),
          createdAt: new Date(
            (d as unknown as { createdAt?: Date | string }).createdAt ?? now,
          ),
        }));
      } else {
        orders = IN_MEMORY_ORDERS.filter((o) => o.shopId === shopId).map((o) => ({
          id: o.id,
          orderCode: o.orderCode,
          orderStatus: o.orderStatus,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          goodsSubtotal: o.goodsSubtotal,
          voucherDiscount: o.voucherDiscount ?? 0,
          shippingFee: o.shippingFee,
          grandTotal: o.grandTotal,
          items: o.items.map((i) => ({
            productId: i.productId,
            productName: i.productName,
            imageUrl: i.imageUrl,
            unitSellingPrice: i.unitSellingPrice,
            quantity: i.quantity,
          })),
          createdAt: o.createdAt,
        }));
      }

      if (this.productModel) {
        const docs = await this.productModel.find({ shopId }).lean();
        products = docs.map((p) => ({
          id: String(p._id),
          name: p.name,
          status: p.status,
          images: p.images ?? [],
          variants: (p.variants ?? []).map((v) => ({ stock: Number(v.stock ?? 0) })),
          reviewSummary: p.reviewSummary as ProductLike['reviewSummary'],
        }));
      } else {
        products = IN_MEMORY_PRODUCTS.filter((p) => p.shopId === shopId).map(
          (p) => ({
            id: p.id,
            name: p.name,
            status: p.status,
            images: p.images ?? [],
            variants: p.variants.map((v) => ({ stock: v.stock })),
            reviewSummary: p.reviewSummary as ProductLike['reviewSummary'],
          }),
        );
      }

      if (this.reviewModel) {
        const docs = await this.reviewModel
          .find({ shopId, isHiddenByAdmin: { $ne: true } }, { sellerReply: 1 })
          .lean();
        reviews = docs.map((r) => ({ sellerReply: r.sellerReply }));
      }
    }

    // 1. Todo counts
    const pendingConfirmOrders = orders.filter(
      (o) => o.orderStatus === 'PENDING_CONFIRM',
    ).length;
    const readyToShipOrders = orders.filter(
      (o) => o.orderStatus === 'CONFIRMED',
    ).length;
    const shippingOrders = orders.filter(
      (o) => o.orderStatus === 'SHIPPING',
    ).length;
    const cancelledOrders = orders.filter(
      (o) => o.orderStatus === 'CANCELLED',
    ).length;

    let outOfStockProducts = 0;
    let lowStockProducts = 0;
    let warningShieldProducts = 0;
    let activeProducts = 0;
    const productById = new Map<string, ProductLike>();

    let ratingSum = 0;
    let ratingCount = 0;
    let trustScoreSum = 0;
    let trustScoreCount = 0;

    for (const p of products) {
      productById.set(p.id, p);
      if (p.status === 'ACTIVE') activeProducts += 1;
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      if (totalStock <= 0) outOfStockProducts += 1;
      else if (totalStock <= 5) lowStockProducts += 1;
      if (p.reviewSummary?.skuShield?.status === 'WARNING') {
        warningShieldProducts += 1;
      }
      const tr =
        p.reviewSummary?.trustWeightedRating ?? p.reviewSummary?.avgRating ?? 0;
      if (tr > 0) {
        ratingSum += tr;
        ratingCount += 1;
      }
      if (
        typeof p.reviewSummary?.trustScorePercent === 'number' &&
        (p.reviewSummary?.reviewCount ?? 0) > 0
      ) {
        trustScoreSum += p.reviewSummary.trustScorePercent;
        trustScoreCount += 1;
      }
    }

    const totalReviews = reviews.length;
    const repliedReviews = reviews.filter(
      (r) => Boolean(r.sellerReply?.publishedText?.trim()),
    ).length;
    const unrepliedReviews = Math.max(0, totalReviews - repliedReviews);

    // 2. KPIs & Daily Series (windowed by `days`)
    const seriesMap = new Map<string, { revenueVnd: number; orderCount: number }>();
    for (let i = 0; i < days; i += 1) {
      const d = new Date(windowStart.getTime() + i * 24 * 60 * 60 * 1000);
      seriesMap.set(toIsoDateKey(d), { revenueVnd: 0, orderCount: 0 });
    }

    const reportableOrders = orders.filter((order) => order.paymentMethod !== 'SEPAY_SANDBOX');
    const windowOrders = reportableOrders.filter(
      (o) => o.createdAt.getTime() >= windowStart.getTime(),
    );
    const nonCancelledWindow = windowOrders.filter(
      (o) => o.orderStatus !== 'CANCELLED',
    );
    const netGoods = (o: OrderLike) =>
      Math.max(0, o.goodsSubtotal - (o.voucherDiscount ?? 0));
    const grossRevenueVnd = nonCancelledWindow.reduce(
      (s, o) => s + netGoods(o),
      0,
    );
    const totalOrders = windowOrders.length;
    const completedOrders = windowOrders.filter(
      (o) => o.orderStatus === 'COMPLETED',
    ).length;
    const avgOrderValueVnd =
      nonCancelledWindow.length > 0
        ? Math.round(grossRevenueVnd / nonCancelledWindow.length)
        : 0;
    const completionRatePercent =
      totalOrders > 0
        ? Math.round((completedOrders / totalOrders) * 1000) / 10
        : 0;

    for (const o of nonCancelledWindow) {
      const key = toIsoDateKey(o.createdAt);
      const bucket = seriesMap.get(key);
      if (bucket) {
        bucket.revenueVnd += netGoods(o);
        bucket.orderCount += 1;
      }
    }

    const dailySeries = Array.from(seriesMap.entries()).map(([date, v]) => ({
      date,
      revenueVnd: v.revenueVnd,
      orderCount: v.orderCount,
    }));

    // 3. Finance (all shop orders)
    const settledRevenueVnd = reportableOrders
      .filter((o) => o.orderStatus === 'COMPLETED')
      .reduce((s, o) => s + netGoods(o), 0);
    const pendingSettlementVnd = reportableOrders
      .filter(
        (o) => o.orderStatus === 'CONFIRMED' || o.orderStatus === 'SHIPPING',
      )
      .reduce((s, o) => s + netGoods(o), 0);
    const codRevenueVnd = orders
      .filter((o) => o.orderStatus !== 'CANCELLED' && o.paymentMethod === 'COD')
      .reduce((s, o) => s + netGoods(o), 0);
    const vnpayRevenueVnd = orders
      .filter(
        (o) =>
          o.orderStatus !== 'CANCELLED' && o.paymentMethod === 'VNPAY_SANDBOX',
      )
      .reduce((s, o) => s + netGoods(o), 0);

    const recentTransactions = reportableOrders.slice(0, 15).map((o) => ({
      orderId: o.id,
      orderCode: o.orderCode,
      createdAt: o.createdAt.toISOString(),
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      goodsSubtotal: o.goodsSubtotal,
      voucherDiscount: o.voucherDiscount ?? 0,
      shippingFee: o.shippingFee,
      grandTotal: o.grandTotal,
      settlementState: (o.orderStatus === 'COMPLETED'
        ? 'SETTLED'
        : o.orderStatus === 'CANCELLED'
          ? 'CANCELLED'
          : 'PENDING') as 'SETTLED' | 'PENDING' | 'CANCELLED',
    }));

    // 4. Top Products
    const prodStats = new Map<
      string,
      {
        productId: string;
        name: string;
        imageUrl: string | null;
        soldQty: number;
        revenueVnd: number;
      }
    >();

    for (const o of reportableOrders) {
      if (o.orderStatus === 'CANCELLED') continue;
      for (const item of o.items) {
        const cur = prodStats.get(item.productId) ?? {
          productId: item.productId,
          name: item.productName,
          imageUrl: item.imageUrl ?? null,
          soldQty: 0,
          revenueVnd: 0,
        };
        cur.soldQty += item.quantity;
        cur.revenueVnd += item.unitSellingPrice * item.quantity;
        prodStats.set(item.productId, cur);
      }
    }

    const topProducts = Array.from(prodStats.values())
      .sort((a, b) => b.revenueVnd - a.revenueVnd)
      .slice(0, 5)
      .map((s) => {
        const prod = productById.get(s.productId);
        const totalStock = prod
          ? prod.variants.reduce((sum, v) => sum + v.stock, 0)
          : 0;
        const trustRating =
          prod?.reviewSummary?.trustWeightedRating ??
          prod?.reviewSummary?.avgRating ??
          0;
        return {
          ...s,
          imageUrl: s.imageUrl ?? prod?.images?.[0] ?? null,
          totalStock,
          trustRating,
        };
      });

    // 5. Operational Health
    const allOrdersCount = orders.length;
    const cancelRatePercent =
      allOrdersCount > 0
        ? Math.round((cancelledOrders / allOrdersCount) * 1000) / 10
        : 0;
    const replyRatePercent =
      totalReviews > 0 ? Math.round((repliedReviews / totalReviews) * 100) : 100;
    const avgTrustRating =
      ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 100) / 100 : 0;
    const avgTrustScorePercent =
      trustScoreCount > 0 ? Math.round(trustScoreSum / trustScoreCount) : 100;

    const notes: string[] = [];
    if (cancelRatePercent > 15) {
      notes.push(`Tỷ lệ hủy đơn đang cao (${cancelRatePercent}%), cần duyệt đơn nhanh hơn.`);
    }
    if (unrepliedReviews > 0) {
      notes.push(`Còn ${unrepliedReviews} đánh giá khách hàng chưa phản hồi.`);
    }
    if (warningShieldProducts > 0) {
      notes.push(`Có ${warningShieldProducts} sản phẩm đang dính Khiên Vàng cần kiểm tra mô tả/size.`);
    }
    if (notes.length === 0) {
      notes.push('Gian hàng đang vận hành ổn định, độ tin cậy đánh giá rất tốt.');
    }

    let grade: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION' = 'EXCELLENT';
    if (
      cancelRatePercent > 15 ||
      avgTrustScorePercent < 70 ||
      warningShieldProducts >= 3
    ) {
      grade = 'NEEDS_ATTENTION';
    } else if (
      cancelRatePercent > 5 ||
      replyRatePercent < 80 ||
      warningShieldProducts > 0
    ) {
      grade = 'GOOD';
    }

    return {
      shopId,
      shopName,
      days,
      todoCounts: {
        pendingConfirmOrders,
        readyToShipOrders,
        shippingOrders,
        cancelledOrders,
        outOfStockProducts,
        lowStockProducts,
        warningShieldProducts,
        unrepliedReviews,
      },
      kpis: {
        grossRevenueVnd,
        totalOrders,
        completedOrders,
        avgOrderValueVnd,
        completionRatePercent,
        avgTrustRating,
        avgTrustScorePercent,
        activeProducts,
      },
      finance: {
        settledRevenueVnd,
        pendingSettlementVnd,
        codRevenueVnd,
        vnpayRevenueVnd,
        recentTransactions,
      },
      operationalHealth: {
        grade,
        cancelRatePercent,
        replyRatePercent,
        warningShieldCount: warningShieldProducts,
        avgTrustScorePercent,
        notes,
      },
      dailySeries,
      topProducts,
      source: 'api',
    };
  }
}
