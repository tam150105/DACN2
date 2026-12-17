import { BadRequestException, Controller, Get, NotFoundException, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthRequest } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, InferSchemaType, Model, Types, isObjectIdOrHexString } from 'mongoose';
import { ProductSchema } from '../catalog/catalog.schema';
import { OrderSchema } from '../order/order.schema';
import { ReviewAnalysisSchema } from '../analytics/review-analysis.schema';
import { ReviewSchema } from './review.schema';
type ReviewRecord = InferSchemaType<typeof ReviewSchema> & { createdAt: Date; updatedAt: Date };

export function reviewQuery(rawPage = '1', rawRating?: string, rawProduct?: string) {
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) throw new BadRequestException('page phải từ 1 đến 1000.');
  if (rawRating !== undefined && !/^[1-5]$/.test(rawRating)) throw new BadRequestException('rating phải từ 1 đến 5.');
  if (rawProduct !== undefined && !isObjectIdOrHexString(rawProduct)) throw new BadRequestException('ID sản phẩm không hợp lệ.');
  return { page, rating: rawRating ? Number(rawRating) : undefined, productId: rawProduct ? new Types.ObjectId(rawProduct) : undefined };
}

@Controller()
export class ReviewController {
  constructor(
    @InjectModel('Review') private readonly reviews: Model<ReviewRecord>,
    @InjectModel('Product') private readonly products: Model<InferSchemaType<typeof ProductSchema>>,
    @InjectModel('Order') private readonly orders: Model<InferSchemaType<typeof OrderSchema>>,
    @InjectModel('ReviewAnalysis') private readonly analyses: Model<InferSchemaType<typeof ReviewAnalysisSchema>>,
    @InjectConnection() private readonly connection: Connection,
    private readonly auth: AuthService,
  ) {}

  private async listing(baseFilter: Record<string, unknown>, page: number, rating?: number, seller = false) {
    const filter = { ...baseFilter, ...(rating ? { rating } : {}) }, limit = 10;
    const [documents, total, grouped] = await Promise.all([
      this.reviews.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.reviews.countDocuments(filter),
      this.reviews.aggregate<{ _id: number; count: number; demoCount: number; replied: number }>([
        { $match: baseFilter }, { $group: { _id: '$rating', count: { $sum: 1 },
          demoCount: { $sum: { $cond: [{ $in: ['$provenance', ['seed', 'synthetic']] }, 1, 0] } },
          replied: { $sum: { $cond: [{ $ifNull: ['$sellerReply.text', false] }, 1, 0] } },
        } },
      ]),
    ]);
    const count = grouped.reduce((n, g) => n + g.count, 0);
    const summary = {
      count, average: count ? grouped.reduce((n, g) => n + g._id * g.count, 0) / count : 0,
      demoCount: grouped.reduce((n, g) => n + g.demoCount, 0),
      unreplied: count - grouped.reduce((n, g) => n + g.replied, 0),
      distribution: [5, 4, 3, 2, 1].map(stars => ({ stars, count: grouped.find(g => g._id === stars)?.count ?? 0 })),
    };
    const [products, orders, analyses] = documents.length ? await Promise.all([
      this.products.find({ _id: { $in: documents.map(r => r.productId) } }).select('name variants').lean(),
      this.orders.find({ _id: { $in: documents.map(r => r.orderId) } }).select('buyerId shopId status items').lean(),
      seller ? this.analyses.find({ $or: documents.map(r => ({ reviewId: r._id, reviewRevision: r.revision })) })
        .select('reviewId status reviewRevision modelVersion aspects spam createdAt').sort({ createdAt: -1, _id: -1 }).lean() : Promise.resolve([]),
    ]) : [[], [], []];
    const items = documents.map(review => {
      const product = products.find(p => p._id.equals(review.productId));
      const order = orders.find(o => o._id.equals(review.orderId));
      const orderItem = order?.items.find(i => i._id.equals(review.orderItemId));
      const verifiedPurchase = !!(order && order.status === 'completed' && order.buyerId.equals(review.buyerId)
        && order.shopId.equals(review.shopId) && orderItem?.productId.equals(review.productId) && orderItem.variantId.equals(review.variantId));
      const analysis = analyses.find(a => a.reviewId.equals(review._id));
      return {
        _id: review._id, productId: review.productId, productName: product?.name ?? 'Sản phẩm đã ngừng bán',
        author: `Người mua • ${review.buyerId.toString().slice(-4)}`,
        rating: review.rating, text: review.text, createdAt: review.createdAt,
        options: orderItem?.options ?? product?.variants.find(v => v._id.equals(review.variantId))?.options ?? {},
        provenance: review.provenance, verifiedPurchase,
        sellerReply: review.sellerReply ? { text: review.sellerReply.text, at: review.sellerReply.at } : null,
        ...(seller ? { analysis: analysis ? { status: analysis.status, modelVersion: analysis.modelVersion,
          aspects: analysis.status === 'completed' ? analysis.aspects : [],
          spam: analysis.status === 'completed' ? analysis.spam : undefined } : null } : {}),
      };
    });
    return { page, limit, total, summary, items };
  }

  @Get('catalog/products/:id/reviews')
  async productReviews(@Param('id') id: string, @Query('page') page?: string, @Query('rating') rating?: string) {
    const query = reviewQuery(page, rating, id);
    if (!await this.products.exists({ _id: query.productId, status: 'active' })) throw new NotFoundException('Không tìm thấy sản phẩm.');
    return this.listing({ productId: query.productId, status: 'published' }, query.page, query.rating);
  }

  @Get('seller/reviews') @UseGuards(AuthGuard)
  async sellerReviews(@Req() request: AuthRequest, @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void },
    @Query('page') page?: string, @Query('rating') rating?: string, @Query('productId') productId?: string) {
    response.setHeader('Cache-Control', 'no-store');
    const shop = await this.auth.ownedShop(request.user);
    const query = reviewQuery(page, rating, productId);
    if (query.productId && !await this.products.exists({ _id: query.productId, shopId: shop._id })) throw new NotFoundException('Không tìm thấy sản phẩm của shop.');
    const [result, products] = await Promise.all([
      this.listing({ shopId: shop._id, status: 'published', ...(query.productId ? { productId: query.productId } : {}) }, query.page, query.rating, true),
      this.products.find({ shopId: shop._id }).select('name').sort({ name: 1 }).lean(),
    ]);
    return { ...result, demo: false, shopName: shop.name, products };
  }

  @Get('demo/seller/reviews')
  async demoSellerReviews(@Query('page') page?: string, @Query('rating') rating?: string, @Query('productId') productId?: string) {
    // Không dùng shopId/client header làm danh tính người bán. Demo chỉ có dữ liệu mồi của shop cố định.
    if (process.env.ENABLE_DEMO_DASHBOARD !== 'true' || this.connection.name !== 'dacn2_demo') throw new NotFoundException();
    const query = reviewQuery(page, rating, productId);
    const shopId = new Types.ObjectId('000000000000000000000003');
    const filter = { shopId, status: 'published', provenance: { $in: ['seed', 'synthetic'] },
      ...(query.productId ? { productId: query.productId } : {}) };
    const [result, products] = await Promise.all([
      this.listing(filter, query.page, query.rating, true),
      this.products.find({ shopId }).select('name').sort({ name: 1 }).lean(),
    ]);
    return { ...result, demo: true, shopName: 'Shop DACN2 Demo', products };
  }
}
