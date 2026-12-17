process.env.ENABLE_DB = process.env.DAC42_ATLAS_TEST === 'true' ? 'true' : 'false';

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  IN_MEMORY_ORDERS, IN_MEMORY_PRODUCTS, IN_MEMORY_REVIEWS, IN_MEMORY_SHOPS,
} from '../src/database/in-memory-store';
import { DAY_MS } from '../src/seller/seller-ai-inventory';

const atlas = process.env.DAC42_ATLAS_TEST === 'true';
const now = Date.now();
const asset = 'https://images.unsplash.com/photo-1556228720-195a672e8a03';
const localDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const isoDay = (offset: number) => localDate.format(now + offset * DAY_MS);
const shop = (id: string, status = 'ACTIVE') => ({ id, ownerId: 'owner-' + id, name: id, status });
const variant = (id: string, stock: number, expiryDate?: string) => ({
  id, skuCode: id, stock, expiryDate, batchCode: 'LOT-' + id, sellingPrice: 100_000, attributes: {}, version: 1,
});
const product = (id: string, shopId: string, variants = [variant(id, 40)], category = 'SKINCARE') => ({
  id, shopId, shopName: shopId, name: id, category, status: 'ACTIVE', description: 'Mô tả đã xác nhận',
  images: [asset], version: 1, variants,
  reviewSummary: {
    reviewCount: 10, avgRating: 4, trustScorePercent: 90,
    aspectScores: { skin_reaction: { positive: 10, neutral: 0, negative: 2 } },
  },
});
const review = (id: string, productId: string, skuCode: string, shopId = 'shop-a', options: {
  offset?: number; suspicious?: boolean; hidden?: boolean; published?: boolean; rating?: number; positive?: boolean;
} = {}) => ({
  id, shopId, productId, skuCode, orderId: 'review-order-' + id, orderItemId: id,
  rating: options.rating ?? 2, buyerDisplayName: 'Fixture Buyer',
  content: 'Review ' + id, createdAt: new Date(now - (options.offset ?? 1) * DAY_MS),
  isHiddenByAdmin: options.hidden ?? false,
  aiSummary: {
    isSuspicious: options.suspicious ?? false, credibilityWeight: 0.9,
    aspects: [{ aspect: 'skin_reaction', sentiment: options.positive ? 'POSITIVE' : 'NEGATIVE' }],
  },
  sellerReply: { publishedText: options.published ? 'Đã trả lời' : null },
});
const line = (productId: string, variantId: string, quantity: number) => ({
  productId, variantId, skuCode: variantId, quantity,
});
const order = (id: string, items: ReturnType<typeof line>[], options: { status?: string; offset?: number } = {}) => ({
  id, orderCode: 'DAC42-' + id, shopId: 'shop-a', orderStatus: options.status ?? 'COMPLETED', items,
  createdAt: new Date(now - (options.offset ?? 1) * DAY_MS),
});
const shops = [
  shop('shop-a'), shop('shop-b'), shop('peer-2'), shop('peer-3', 'SUSPENDED'),
  shop('peer-4', 'INACTIVE'), shop('different-category'),
];
const products = [
  product('a-main', 'shop-a', [
    variant('warm', 1), variant('cold', 3), variant('fefo', 70, isoDay(89)),
    variant('exact-90', 2, isoDay(90)), variant('expired', 30, isoDay(-1)),
  ]),
  product('a-bundle', 'shop-a'), product('b-secret', 'shop-b'), product('b-second', 'shop-b'),
  product('p2', 'peer-2'), product('p3', 'peer-3'), product('p4', 'peer-4'),
  product('other', 'different-category', [variant('other', 40)], 'FASHION'),
];
const orders = [
  ...Array.from({ length: 3 }, (_, i) => order('warm-' + i, [line('a-main', 'warm', 10), line('a-main', 'exact-90', 1)])),
  order('cold-1', [line('a-main', 'cold', 10), line('a-main', 'cold', 10)]),
  order('cold-2', [line('a-main', 'cold', 10)]),
  order('ignored-old', [line('a-main', 'cold', 99)], { offset: 20 }),
  order('ignored-cancelled', [line('a-main', 'cold', 99)], { status: 'CANCELLED' }),
];
const reviews = [
  ...Array.from({ length: 5 }, (_, i) => review('warm-' + i, 'a-main', 'warm', 'shop-a', { positive: i < 4 })),
  ...Array.from({ length: 5 }, (_, i) => review('cold-' + i, 'a-main', 'cold')),
  review('cold-old', 'a-main', 'cold', 'shop-a', { offset: 20 }),
  review('b-private', 'b-secret', 'b-secret', 'shop-b'),
  review('spam', 'a-main', 'warm', 'shop-a', { suspicious: true }),
  review('hidden', 'a-main', 'warm', 'shop-a', { hidden: true }),
  review('answered', 'a-main', 'exact-90', 'shop-a', { published: true, rating: 1 }),
  review('unanswered', 'a-main', 'exact-90', 'shop-a', { rating: 1 }),
  review('exact-3', 'a-main', 'exact-90'),
  review('exact-4', 'a-main', 'exact-90'),
];

describe(`DAC-42 Seller AI (${atlas ? 'MongoDB' : 'in-memory'})`, () => {
  let app: INestApplication;
  let db: NonNullable<Connection['db']> | undefined;
  let token: string;
  const fixtures = [
    { collection: 'shops', target: IN_MEMORY_SHOPS, records: shops },
    { collection: 'products', target: IN_MEMORY_PRODUCTS, records: products },
    { collection: 'orders', target: IN_MEMORY_ORDERS, records: orders },
    { collection: 'reviews', target: IN_MEMORY_REVIEWS, records: reviews },
  ];
  const restore: Array<() => void> = [];
  let fetchSpy: jest.SpyInstance;
  let aiOnline: boolean;

  beforeAll(async () => {
    if (atlas && !/^\/dac42_[a-f0-9]{8}$/.test(new URL(process.env.MONGODB_URI ?? '').pathname)) {
      throw new Error('DAC-42 fixtures require an isolated test database URI.');
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    if (atlas) {
      db = moduleRef.get<Connection>(getConnectionToken()).db!;
      if (!/^dac42_[a-f0-9]{8}$/.test(db.databaseName)) {
        throw new Error('DAC-42 fixtures require an isolated test database.');
      }
    }
    for (const { collection, target, records } of fixtures) {
      if (db) {
        await db.collection<{ _id: string }>(collection).insertMany(
          records.map(({ id, ...record }) => ({ _id: id, ...record })),
        );
      } else {
        const mutable: unknown[] = target;
        const previous = mutable.splice(0, mutable.length, ...structuredClone(records));
        restore.push(() => { mutable.splice(0, mutable.length, ...previous); });
      }
    }
    token = new JwtService().sign({
      sub: 'owner-shop-a', email: 'dac42@example.test', fullName: 'Fixture Seller', role: 'SELLER',
    }, { secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod' });
  }, 30000);

  afterAll(async () => {
    for (const reset of restore) reset();
    await app?.close();
  });

  beforeEach(() => {
    aiOnline = true;
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/inventory-sku-velocity')) {
        if (!aiOnline) return new Response(null, { status: 503 });
        return new Response(JSON.stringify({
          shopId: 'shop-a',
          items: [
            { productId: 'a-main', variantId: 'warm', dailyVelocity: 2.5 },
            { productId: 'a-main', variantId: 'cold', dailyVelocity: 2.5 },
            { productId: 'b-secret', variantId: 'b-secret', dailyVelocity: 999 },
          ],
        }));
      }
      if (String(input).endsWith('/crop-embed')) {
        expect((init?.body as FormData).get('imageUrl')).toBe(asset);
        return new Response(JSON.stringify({
          modelVersion: 'yolov8n+clip-vit-base-patch32',
          embedding: [1, ...Array.from({ length: 511 }, () => 0)],
          detection: { cropMode: 'YOLO_BBOX', bbox: [0.1, 0.1, 0.9, 0.9] },
        }));
      }
      throw new Error('Unexpected upstream request');
    });
  });

  afterEach(() => fetchSpy?.mockRestore());

  const auth = () => ({ Authorization: `Bearer ${token}` });
  const inventory = '/api/v1/seller/ai-inventory';
  const optimizer = '/api/v1/seller/ai-optimizer';

  it('enforces JWT ownership before any upstream calls and never returns another shop’s products', async () => {
    await request(app.getHttpServer()).get(inventory).expect(401);
    await request(app.getHttpServer()).get(inventory + '?shopId=shop-b').set(auth()).expect(403);
    await request(app.getHttpServer()).get(optimizer + '/listing-doctor?shopId=shop-b').set(auth()).expect(403);
    await request(app.getHttpServer()).get(optimizer + '/benchmark?shopId=shop-b').set(auth()).expect(403);
    await request(app.getHttpServer()).post(inventory + '/what-if').set(auth()).send({
      shopId: 'shop-b', productId: 'b-secret', discountPercent: 0, leadTimeDays: 7,
    }).expect(403);
    await request(app.getHttpServer()).post(inventory + '/what-if').set(auth()).send({
      productId: 'b-secret', discountPercent: 0, leadTimeDays: 7,
    }).expect(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('enforces SKU windows, distinct orders, shrinkage, real FEFO and the budget online and offline', async () => {
    const endpoint = inventory + '?days=14&leadTimeDays=7&budgetVnd=116000';
    const response = await request(app.getHttpServer()).get(endpoint).set(auth()).expect(200);
    const sent = JSON.parse(String(fetchSpy.mock.calls[0][1].body));
    expect(sent.shopId).toBe('shop-a');
    expect(sent.items.map((item: { productId: string }) => item.productId)).not.toContain('b-secret');
    const coldInput = sent.items.find((item: { variantId: string }) => item.variantId === 'cold');
    expect(coldInput).toMatchObject({ soldUnits: 30, orderCount: 2, reviewCount: 5 });
    const bySku = (id: string) => response.body.items.find((item: { variantId: string }) => item.variantId === id);
    expect(bySku('warm')).toMatchObject({ confidenceLevel: 'MEDIUM', dailyVelocity: 2.5, allocatedUnderBudgetQty: 2 });
    expect(bySku('cold')).toMatchObject({ confidenceLevel: 'LOW', sentimentDelta: 0, dailyVelocity: 1.24 });
    expect(bySku('fefo')).toMatchObject({
      isNearExpiryFefo: true, daysUntilExpiry: 89, batchCode: 'LOT-fefo', recommendedReorderQty: 0,
    });
    expect(bySku('exact-90')).toMatchObject({ isNearExpiryFefo: false, confidenceLevel: 'LOW', reviewCountWindow: 4 });
    expect(bySku('expired')).toMatchObject({ quadrant: 'QUALITY_FREEZE', recommendedReorderQty: 0 });
    expect(response.body.allocatedCapitalVnd).toBe(116000);
    aiOnline = false;
    const fallback = await request(app.getHttpServer()).get(inventory + '?days=14&budgetVnd=0').set(auth()).expect(200);
    expect(fallback.body.items.find((item: { variantId: string }) => item.variantId === 'warm').dailyVelocity).toBe(2.46);
    expect(fallback.body.allocatedCapitalVnd).toBe(0);
    await request(app.getHttpServer()).get(inventory + '?days=15').set(auth()).expect(400);
  });

  it('simulates ordered percentiles and increases risk as lead time grows', async () => {
    const scenario = { productId: 'a-main', variantId: 'warm', discountPercent: 30, horizonDays: 10 };
    const run = (leadTimeDays: number) => request(app.getHttpServer()).post(inventory + '/what-if')
      .set(auth()).send({ ...scenario, leadTimeDays }).expect(200);
    const fast = (await run(1)).body;
    const slow = (await run(14)).body;
    expect(slow.missedRevenueRiskVnd).toBeGreaterThan(fast.missedRevenueRiskVnd);
    expect(slow.smartAdvice).toBeTruthy();
    expect(slow.series).toHaveLength(11);
    expect(slow.series[0]).toMatchObject({ stockP10: 1, stockP50: 1, stockP90: 1 });
    for (const { stockP10, stockP50, stockP90 } of slow.series) {
      expect(stockP10).toBeLessThanOrEqual(stockP50);
      expect(stockP50).toBeLessThanOrEqual(stockP90);
    }
    await request(app.getHttpServer()).post(inventory + '/what-if').set(auth()).send({
      ...scenario, leadTimeDays: 7, discountPercent: 31,
    }).expect(400);
    const expired = await request(app.getHttpServer()).post(inventory + '/what-if').set(auth()).send({
      ...scenario, variantId: 'expired', leadTimeDays: 7,
    }).expect(200);
    expect(expired.body.series[0].stockP50).toBe(0);
    expect(expired.body.eligibleOverstockVariants).toEqual([]);
  });

  it('only reveals industry data when at least three other active same-category shops contribute', async () => {
    const url = optimizer + '/benchmark';
    const blocked = (await request(app.getHttpServer()).get(url).set(auth()).expect(200)).body;
    expect(blocked).toMatchObject({ activePeerShopCount: 2, kAnonymitySatisfied: false, categoryMedianPriceVnd: null });
    expect(blocked.axes).toHaveLength(17);
    expect(blocked.axes.every((axis: { categoryAvgPercent: unknown; deltaPercent: unknown }) =>
      axis.categoryAvgPercent === null && axis.deltaPercent === null)).toBe(true);
    if (db) await db.collection<{ _id: string }>('shops').updateOne({ _id: 'peer-3' }, { $set: { status: 'ACTIVE' } });
    else IN_MEMORY_SHOPS.find(({ id }) => id === 'peer-3')!.status = 'ACTIVE';
    const allowed = (await request(app.getHttpServer()).get(url).set(auth()).expect(200)).body;
    expect(allowed).toMatchObject({ activePeerShopCount: 3, kAnonymitySatisfied: true, categoryMedianPriceVnd: 100_000 });
    expect(allowed.axes.find((axis: { aspect: string }) => axis.aspect === 'skin_reaction').categoryAvgPercent).toBeGreaterThan(0);
    expect(allowed.axes.find((axis: { aspect: string }) => axis.aspect === 'fabric').categoryAvgPercent).toBeNull();
    expect(JSON.stringify(allowed)).not.toMatch(/peer-2|peer-3|b-secret/);
  });

  it('combines visual detection and ABSA, suggests CLIP bundles, and quarantines spam', async () => {
    const { body } = await request(app.getHttpServer()).get(optimizer + '/listing-doctor').set(auth()).expect(200);
    expect(body.shopId).toBe('shop-a');
    expect(body.spamQuarantineCount).toBe(1);
    expect(body.diagnoses.map((item: { productId: string }) => item.productId).sort()).toEqual(['a-bundle', 'a-main']);
    const diagnosis = body.diagnoses.find((item: { productId: string }) => item.productId === 'a-main');
    expect(diagnosis.visualAudit.subjectCoveragePercent).toBe(64);
    expect(diagnosis.touchesHardSpecs).toBe(true);
    expect(diagnosis.rootCauses[0].aspect).toBe('skin_reaction');
    expect(diagnosis.proposedDescription).toContain('Mô tả đã xác nhận');
    expect(body.smartBundles).toContainEqual(expect.objectContaining({ similarityScore: 1 }));
    const ranked = body.prioritizedReviews as Array<{ reviewId: string; priorityScore: number }>;
    for (const reviewId of ['spam', 'hidden', 'b-private']) {
      expect(ranked.map((item) => item.reviewId)).not.toContain(reviewId);
    }
    expect(ranked.every((item) => item.priorityScore >= 0 && item.priorityScore <= 100)).toBe(true);
    expect(ranked.find(({ reviewId }) => reviewId === 'unanswered')?.priorityScore)
      .toBeGreaterThan(ranked.find(({ reviewId }) => reviewId === 'answered')!.priorityScore);
  });
});
