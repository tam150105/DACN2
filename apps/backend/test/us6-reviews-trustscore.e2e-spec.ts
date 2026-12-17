import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Model } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OrderDocument, OrderModel } from '../src/database/schemas/order.schema';
import {
  ProductDocument,
  ProductModel,
} from '../src/database/schemas/product-variant.schema';
import {
  ReviewAnalysisDocument,
  ReviewAnalysisModel,
} from '../src/database/schemas/review-analysis.schema';
import {
  ReviewDocument,
  ReviewModel,
} from '../src/database/schemas/review.schema';
import {
  aggregateProductReviewSummary,
  computeTrustWeightedRating,
  computeWilsonLowerBoundPercent,
} from '../src/reviews/trust-math.util';

describe('US-06 / DAC-19: Reviews API, BR-OR-01..06 & Trustpilot/Wilson Math', () => {
  describe('Unit Tests: Trustpilot Bayesian Time-Decay & Wilson 95%', () => {
    it('suppresses low-credibility seeding reviews and applies time decay + Bayesian prior', () => {
      const now = new Date('2026-11-19T12:00:00Z');
      const thirtyDaysAgo = new Date('2026-10-20T12:00:00Z');

      const summary = aggregateProductReviewSummary(
        [
          {
            rating: 5,
            credibilityWeight: 0.96,
            isSuspicious: false,
            createdAt: now,
            aspects: [
              { aspect: 'fabric', sentiment: 'POSITIVE', confidence: 0.94 },
              { aspect: 'size_fit', sentiment: 'POSITIVE', confidence: 0.91 },
            ],
          },
          {
            rating: 3,
            credibilityWeight: 0.94,
            isSuspicious: false,
            createdAt: thirtyDaysAgo,
            aspects: [
              { aspect: 'fabric', sentiment: 'NEGATIVE', confidence: 0.89 },
              { aspect: 'size_fit', sentiment: 'POSITIVE', confidence: 0.88 },
            ],
          },
          {
            rating: 5,
            credibilityWeight: 0.08,
            isSuspicious: true,
            createdAt: now,
            aspects: [],
          },
        ],
        now,
      );

      expect(summary.reviewCount).toBe(3);
      expect(summary.verifiedReviewCount).toBe(2);
      expect(summary.suspiciousReviewCount).toBe(1);
      expect(summary.rawAvgRating).toBe(4.33);
      // Bayesian + Time-decay + c_i=0.08 keeps Trust rating around 3.65, far below raw 4.33
      expect(summary.trustWeightedRating).toBeGreaterThanOrEqual(3.6);
      expect(summary.trustWeightedRating).toBeLessThanOrEqual(3.7);
      expect(summary.trustScorePercent).toBe(66);

      // Wilson Score 95%: size_fit (2/2 positive) > fabric (1/2 positive)
      expect(summary.wilsonAspectScores?.size_fit.wilsonScore).toBeGreaterThan(
        summary.wilsonAspectScores?.fabric.wilsonScore ?? 100,
      );
    });

    it('Wilson Score prevents 1/1 positive review from outranking 48/50 positive reviews', () => {
      const smallSample = computeWilsonLowerBoundPercent(1, 1);
      const largeSample = computeWilsonLowerBoundPercent(48, 50);
      expect(smallSample).toBeLessThan(30);
      expect(largeSample).toBeGreaterThan(85);
    });

    it('Bayesian prior prevents a single 5-star review from beating 50 verified 4.8-star reviews', () => {
      const now = new Date();
      const oneFiveStar = computeTrustWeightedRating(
        [{ rating: 5, credibilityWeight: 1, createdAt: now }],
        { now },
      );
      const fiftyHighReviews = computeTrustWeightedRating(
        Array.from({ length: 50 }, () => ({
          rating: 4.8,
          credibilityWeight: 0.95,
          createdAt: now,
        })),
        { now },
      );
      expect(fiftyHighReviews).toBeGreaterThan(oneFiveStar);
    });
  });

  describe('HTTP E2E Tests: Reviews Lifecycle & Separate review_analyses', () => {
    let app: INestApplication;
    let orderModel: Model<OrderDocument>;
    let productModel: Model<ProductDocument>;
    let reviewModel: Model<ReviewDocument>;
    let analysisModel: Model<ReviewAnalysisDocument>;

    let buyerToken: string;
    let buyerId: string;
    let otherBuyerToken: string;
    const productId = '11111111-1111-4111-8111-111111111101';
    const shopId = 'aaaa1111-1111-4111-8111-111111111111';

    const shippingOrderId = randomUUID();
    const completedOrderId = randomUUID();
    const completedOrderItemId = randomUUID();
    const seedingOrderId = randomUUID();
    const seedingOrderItemId = randomUUID();
    const createdReviewIds: string[] = [];
    let originalFetch: typeof global.fetch;
    let savedOriginalSummary: unknown;

    beforeAll(async () => {
      originalFetch = global.fetch;
      // Deterministic AI stub simulating FastAPI DAC-18 responses (both honest & suspicious)
      global.fetch = jest.fn(async (_url: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || '{}')) as {
          text: string;
          rating: number;
        };
        const isSpam =
          body.text.toLowerCase().includes('nhan xu') ||
          body.text.toLowerCase().includes('zalo');
        const vec = Array.from({ length: 768 }, (_, i) =>
          i === 0 ? (isSpam ? 0.9 : 0.1) : 0.01,
        );
        return {
          ok: true,
          status: 200,
          json: async () =>
            isSpam
              ? {
                  modelVersion: 'bamibert-skincare52k-v3-all080',
                  spamModelMode: 'calibrated-hybrid',
                  aspects: [],
                  clsEmbedding: vec,
                  trustSignals: {
                    spamProb: 0.92,
                    maxSimilarity: 0.91,
                    isHollowPraise: true,
                    sentimentRatingMismatch: false,
                    minutesFromDeliveryToReview: 0.5,
                    isBurstReview: true,
                  },
                  credibilityWeight: 0.08,
                  isSuspicious: true,
                  suspicionReasons: ['Nội dung mang dấu hiệu cày xu'],
                  latencyMs: 12,
                }
              : {
                  modelVersion: 'bamibert-skincare52k-v3-all080',
                  spamModelMode: 'calibrated-hybrid',
                  aspects: [
                    { aspect: 'fabric', sentiment: 'POSITIVE', confidence: 0.95 },
                    { aspect: 'size_fit', sentiment: 'POSITIVE', confidence: 0.91 },
                  ],
                  clsEmbedding: vec,
                  trustSignals: {
                    spamProb: 0.05,
                    maxSimilarity: 0.22,
                    isHollowPraise: false,
                    sentimentRatingMismatch: false,
                    minutesFromDeliveryToReview: 120,
                    isBurstReview: false,
                  },
                  credibilityWeight: 0.95,
                  isSuspicious: false,
                  suspicionReasons: [],
                  latencyMs: 18,
                },
        } as unknown as Response;
      }) as typeof global.fetch;

      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();

      orderModel = moduleRef.get<Model<OrderDocument>>(
        getModelToken(OrderModel.name),
      );
      productModel = moduleRef.get<Model<ProductDocument>>(
        getModelToken(ProductModel.name),
      );
      reviewModel = moduleRef.get<Model<ReviewDocument>>(
        getModelToken(ReviewModel.name),
      );
      analysisModel = moduleRef.get<Model<ReviewAnalysisDocument>>(
        getModelToken(ReviewAnalysisModel.name),
      );

      const prod = await productModel.findById(productId).lean();
      savedOriginalSummary = prod?.reviewSummary;

      // Login Demo Buyer
      const loginBuyer = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'buyer.demo@vku.udn.vn', password: 'Password123!' })
        .expect(200);
      buyerToken = loginBuyer.body.accessToken;
      buyerId = loginBuyer.body.user.id;

      // Register a second temporary buyer to test BR-OR-01 (cross-buyer ownership rejection)
      const tempEmail = `buyer.other.${Date.now()}@vku.udn.vn`;
      const regOther = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: tempEmail,
          password: 'Password123!',
          fullName: 'Other Buyer Test',
          role: 'BUYER',
        })
        .expect(201);
      otherBuyerToken = regOther.body.accessToken;

      const baseAddress = {
        fullName: 'Buyer Demo',
        phone: '0905123456',
        addressLine: '470 Trần Đại Nghĩa',
        province: 'Đà Nẵng',
        lat: 15.975,
        lng: 108.253,
      };

      // Seed 1 SHIPPING order (must NOT allow review) + 2 COMPLETED orders
      await orderModel.create([
        {
          _id: shippingOrderId,
          orderCode: `ORD-TEST-SHIP-${Date.now()}`,
          checkoutSessionId: randomUUID(),
          buyerId,
          shopId,
          shopName: 'Shop Thời Trang A',
          shippingAddress: baseAddress,
          pickupAddress: baseAddress,
          shippingChannel: 'STANDARD',
          shippingZone: 'SAME_PROVINCE',
          totalWeightGrams: 250,
          shippingFee: 18000,
          goodsSubtotal: 199000,
          grandTotal: 217000,
          paymentMethod: 'COD',
          paymentStatus: 'UNPAID',
          orderStatus: 'SHIPPING',
          items: [
            {
              orderItemId: randomUUID(),
              productId,
              productName: 'Áo Thun Cotton',
              variantId: '22222222-1111-4111-8111-111111111101',
              skuCode: 'AO-COTTON-TRANG-M',
              attributes: { size: 'M' },
              unitSellingPrice: 199000,
              quantity: 1,
              weightGrams: 250,
              isReviewed: false,
            },
          ],
        },
        {
          _id: completedOrderId,
          orderCode: `ORD-TEST-COMP-${Date.now()}`,
          checkoutSessionId: randomUUID(),
          buyerId,
          shopId,
          shopName: 'Shop Thời Trang A',
          shippingAddress: baseAddress,
          pickupAddress: baseAddress,
          shippingChannel: 'STANDARD',
          shippingZone: 'SAME_PROVINCE',
          totalWeightGrams: 250,
          shippingFee: 18000,
          goodsSubtotal: 199000,
          grandTotal: 217000,
          paymentMethod: 'COD',
          paymentStatus: 'PAID',
          orderStatus: 'COMPLETED',
          completionSource: 'BUYER_CONFIRMED',
          completedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
          items: [
            {
              orderItemId: completedOrderItemId,
              productId,
              productName: 'Áo Thun Cotton',
              variantId: '22222222-1111-4111-8111-111111111101',
              skuCode: 'AO-COTTON-TRANG-M',
              attributes: { size: 'M' },
              unitSellingPrice: 199000,
              quantity: 1,
              weightGrams: 250,
              isReviewed: false,
            },
          ],
        },
        {
          _id: seedingOrderId,
          orderCode: `ORD-TEST-SEED-${Date.now()}`,
          checkoutSessionId: randomUUID(),
          buyerId,
          shopId,
          shopName: 'Shop Thời Trang A',
          shippingAddress: baseAddress,
          pickupAddress: baseAddress,
          shippingChannel: 'STANDARD',
          shippingZone: 'SAME_PROVINCE',
          totalWeightGrams: 250,
          shippingFee: 18000,
          goodsSubtotal: 199000,
          grandTotal: 217000,
          paymentMethod: 'COD',
          paymentStatus: 'PAID',
          orderStatus: 'COMPLETED',
          completionSource: 'AUTO_72H',
          completedAt: new Date(),
          items: [
            {
              orderItemId: seedingOrderItemId,
              productId,
              productName: 'Áo Thun Cotton',
              variantId: '22222222-1111-4111-8111-111111111101',
              skuCode: 'AO-COTTON-TRANG-M',
              attributes: { size: 'M' },
              unitSellingPrice: 199000,
              quantity: 1,
              weightGrams: 250,
              isReviewed: false,
            },
          ],
        },
      ]);
    }, 30000);

    afterAll(async () => {
      global.fetch = originalFetch;
      if (reviewModel && analysisModel && orderModel && productModel) {
        await reviewModel.deleteMany({ _id: { $in: createdReviewIds } });
        await analysisModel.deleteMany({ reviewId: { $in: createdReviewIds } });
        await orderModel.deleteMany({
          _id: { $in: [shippingOrderId, completedOrderId, seedingOrderId] },
        });
        if (savedOriginalSummary) {
          await productModel.updateOne(
            { _id: productId },
            { $set: { reviewSummary: savedOriginalSummary } },
          );
        }
      }
      if (app) {
        await app.close();
      }
    });

    it('rejects review on non-COMPLETED order (BR-OR-02) and another buyer order (BR-OR-01)', async () => {
      const shipOrder = await orderModel.findById(shippingOrderId).lean();
      await request(app.getHttpServer())
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          orderId: shippingOrderId,
          orderItemId: shipOrder!.items[0].orderItemId,
          rating: 5,
          content: 'Chưa nhận hàng mà thử đánh giá',
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${otherBuyerToken}`)
        .send({
          orderId: completedOrderId,
          orderItemId: completedOrderItemId,
          rating: 5,
          content: 'Đánh giá hộ đơn người khác',
        })
        .expect(403);
    });

    it('creates verified review, saves isolated review_analyses, prevents duplicate, allows 1 edit only, toggles helpful, and filters public reviews', async () => {
      // 1. Create honest review
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          orderId: completedOrderId,
          orderItemId: completedOrderItemId,
          rating: 5,
          content: 'Áo vải cotton mềm mát, form rộng mặc size M vừa đẹp.',
        })
        .expect(201);

      const reviewId = createRes.body.review._id;
      createdReviewIds.push(reviewId);
      expect(createRes.body.review.aiSummary.status).toBe('COMPLETED');
      expect(createRes.body.review.aiSummary.isSuspicious).toBe(false);
      // Lightweight `reviews` must NOT carry 768-d clsEmbedding
      expect(createRes.body.review.clsEmbedding).toBeUndefined();
      expect(createRes.body.productSummary.trustWeightedRating).toBeGreaterThan(0);

      // Verify isolated `review_analyses` has 768-d embedding and isLatest=true
      const ana1 = await analysisModel
        .findOne({ reviewId, revision: 1 })
        .lean();
      expect(ana1).toBeTruthy();
      expect(ana1!.clsEmbedding.length).toBe(768);
      expect(ana1!.isLatest).toBe(true);

      // 2. Duplicate review for same (orderId, orderItemId) rejected with 409
      await request(app.getHttpServer())
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          orderId: completedOrderId,
          orderItemId: completedOrderItemId,
          rating: 4,
          content: 'Thử gửi đánh giá trùng lần 2',
        })
        .expect(409);

      // 3. Edit review #1 succeeds (revision -> 2, editCount -> 1, old analysis isLatest -> false)
      const edit1 = await request(app.getHttpServer())
        .put(`/api/v1/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          rating: 4,
          content: 'Cập nhật lại: vải vẫn mát nhưng giặt lần đầu hơi co nhẹ.',
        })
        .expect(200);
      expect(edit1.body.review.revision).toBe(2);
      expect(edit1.body.review.editCount).toBe(1);

      const allAnalysesForRev = await analysisModel
        .find({ reviewId })
        .sort({ revision: 1 })
        .lean();
      expect(allAnalysesForRev.length).toBe(2);
      expect(allAnalysesForRev[0].isLatest).toBe(false);
      expect(allAnalysesForRev[1].isLatest).toBe(true);

      // 4. Edit review #2 blocked (BR-OR-04) & buyer can read own review history via /reviews/my
      await request(app.getHttpServer())
        .put(`/api/v1/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          rating: 5,
          content: 'Thử sửa lần thứ 2 phải bị chặn',
        })
        .expect(400);

      const myReviewsRes = await request(app.getHttpServer())
        .get('/api/v1/reviews/my')
        .set('Authorization', `Bearer ${buyerToken}`)
        .expect(200);
      const myEditedReview = myReviewsRes.body.find(
        (r: { id: string; _id?: string }) => r.id === reviewId || r._id === reviewId,
      );
      expect(myEditedReview).toBeDefined();
      expect(myEditedReview.editCount).toBe(1);
      expect(myEditedReview.helpfulVoterIds).toBeUndefined();

      // 5. Toggle Helpful ("Hữu ích") vote on & off
      const voteOn = await request(app.getHttpServer())
        .post(`/api/v1/reviews/${reviewId}/helpful`)
        .set('Authorization', `Bearer ${otherBuyerToken}`)
        .expect(201);
      expect(voteOn.body.helpfulCount).toBe(1);
      expect(voteOn.body.viewerHasVoted).toBe(true);

      const voteOff = await request(app.getHttpServer())
        .post(`/api/v1/reviews/${reviewId}/helpful`)
        .set('Authorization', `Bearer ${otherBuyerToken}`)
        .expect(201);
      expect(voteOff.body.helpfulCount).toBe(0);
      expect(voteOff.body.viewerHasVoted).toBe(false);

      // 6. Create a suspicious seeding review on 2nd completed order
      const seedRes = await request(app.getHttpServer())
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          orderId: seedingOrderId,
          orderItemId: seedingOrderItemId,
          rating: 5,
          content: 'hinh anh chi mang tinh chat nhan xu zalo 0905123456',
        })
        .expect(201);
      createdReviewIds.push(seedRes.body.review._id);
      expect(seedRes.body.review.aiSummary.isSuspicious).toBe(true);

      // 7. Public GET /api/v1/catalog/products/:id/reviews filters cleanly & hides helpfulVoterIds
      const verifiedOnly = await request(app.getHttpServer())
        .get(`/api/v1/catalog/products/${productId}/reviews?filter=verified`)
        .expect(200);
      expect(
        verifiedOnly.body.items.every(
          (item: { aiSummary: { isSuspicious: boolean } }) =>
            item.aiSummary.isSuspicious === false,
        ),
      ).toBe(true);
      expect(verifiedOnly.body.items[0].helpfulVoterIds).toBeUndefined();

      const suspiciousOnly = await request(app.getHttpServer())
        .get(`/api/v1/catalog/products/${productId}/reviews?filter=suspicious`)
        .expect(200);
      expect(suspiciousOnly.body.items.length).toBeGreaterThanOrEqual(1);
      expect(
        suspiciousOnly.body.items.every(
          (item: { aiSummary: { isSuspicious: boolean } }) =>
            item.aiSummary.isSuspicious === true,
        ),
      ).toBe(true);
    }, 30000);
  });
});
