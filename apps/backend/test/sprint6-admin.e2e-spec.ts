const atlas = process.env.DAC_S6_ATLAS_TEST === 'true';
process.env.ENABLE_DB = atlas ? 'true' : 'false';

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Model, PipelineStage } from 'mongoose';
import request from 'supertest';
import { AdminReviewQueue } from '../src/admin/admin-review-queue.service';
import { AdminService } from '../src/admin/admin.service';
import { AppModule } from '../src/app.module';
import { IN_MEMORY_PRODUCTS, IN_MEMORY_SHOPS } from '../src/database/in-memory-store';
import { ProductModel } from '../src/database/schemas/product-variant.schema';

if (atlas) jest.setTimeout(30000);
const onAtlas = atlas ? it : it.skip;
const root = '/api/v1/admin';
const sellerRoute = '/api/v1/seller/moderation-notifications';
const source = IN_MEMORY_PRODUCTS[0];
const skuId = source.variants[0].id;
const shopA = 's6-shop-a';
const shopB = 's6-shop-b';
const productA = 's6-product-a';
const productB = 's6-product-b';
const buyer = 's6-buyer';
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

function auth(sub: string, role: 'ADMIN' | 'BUYER' | 'SELLER', expiresIn = 3600) {
  const token = new JwtService().sign({ sub, role, email: 'fixture@example.test', fullName: 'Test User' }, {
    secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod', expiresIn,
  });
  return { Authorization: `Bearer ${token}` };
}

describe(`Sprint 6 Admin (${atlas ? 'Atlas' : 'in-memory guards'})`, () => {
  let app: INestApplication;
  let connection: Connection;
  let service: AdminService;
  let queue: AdminReviewQueue;
  let products: Model<ProductModel>;
  const api = () => request(app.getHttpServer());
  const db = (collection: string) => connection.db!.collection<{ _id: string } & Record<string, unknown>>(collection);
  const admin = () => auth('admin-real', 'ADMIN');
  const open = (targetType: string, targetId: string) => api().post(root + '/cases').set(admin())
    .send({ targetType, targetId, reasonCode: 'QUALITY_ISSUE' }).expect(201);
  const decide = (id: string, action: string, extra = {}) => api().post(`${root}/cases/${id}/decisions`).set(admin())
    .send({ action, reasonCode: 'QUALITY_ISSUE', ...extra });

  beforeAll(async () => {
    if (atlas && !/^\/dac_s6_[a-f0-9]{8}$/.test(new URL(process.env.MONGODB_URI ?? '').pathname)) {
      throw new Error('Sprint 6 mutations require an isolated Atlas database.');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
    if (!atlas) return;
    connection = module.get(getConnectionToken());
    if (!/^dac_s6_[a-f0-9]{8}$/.test(connection.db!.databaseName)) throw new Error('Unexpected Atlas test database.');
    service = module.get(AdminService);
    queue = module.get(AdminReviewQueue);
    products = module.get(getModelToken(ProductModel.name));
    await db('users').insertMany([
      { _id: 'admin-real', email: 'admin.fixture@example.test', role: 'ADMIN', status: 'ACTIVE' },
      { _id: 'admin-banned', email: 'banned.fixture@example.test', role: 'ADMIN', status: 'BANNED' },
    ]);
    const { pickupAddress, policyAndPromotions } = IN_MEMORY_SHOPS[0];
    await db('shops').insertMany([
      { _id: shopA, ownerId: 'seller-a', name: 'Shop A', status: 'ACTIVE', pickupAddress, policyAndPromotions },
      { _id: shopB, ownerId: 'seller-b', name: 'Shop B', status: 'ACTIVE', pickupAddress, policyAndPromotions },
    ]);
    const { id, ...fixture } = source;
    await db('products').insertMany([
      { ...fixture, _id: productA, shopId: shopA, name: 'Product A', version: 1, status: 'ACTIVE' },
      { ...fixture, _id: productB, shopId: shopB, name: 'Product B', version: 1, status: 'ACTIVE' },
    ]);
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => { await app?.close(); });

  it('returns 401 for missing, invalid and expired tokens and 403 for Buyer and Seller', async () => {
    for (const path of ['/cases', '/cases/unknown', '/audit-events']) {
      await api().get(root + path).expect(401);
      await api().get(root + path).set('Authorization', 'Bearer bad-token').expect(401);
      await api().get(root + path).set(auth('admin-real', 'ADMIN', -10)).expect(401);
      await api().get(root + path).set(auth(buyer, 'BUYER')).expect(403);
      await api().get(root + path).set(auth('seller-a', 'SELLER')).expect(403);
    }
  });

  onAtlas('uses the authenticated actor and rolls back case, target, and audit when the audit write fails', async () => {
    const { body: row } = await open('PRODUCT', productA);
    const path = `${root}/cases/${row.id}/decisions`;
    await api().post(path).set(auth('admin-banned', 'ADMIN')).send({ action: 'RESTRICT', reasonCode: 'QUALITY_ISSUE' }).expect(403);
    await api().post(path).set(admin()).send({ action: 'RESTRICT' }).expect(400);
    jest.spyOn(service, 'appendAudit').mockRejectedValueOnce(new Error('Injected audit failure'));
    await decide(row.id, 'RESTRICT').expect(500);
    expect((await db('products').findOne({ _id: productA }))?.adminRestricted).toBeUndefined();
    expect((await api().get(root + '/cases/' + row.id).set(admin()).expect(200)).body.status).toBe('OPEN');
    expect((await api().get(root + '/audit-events').query({ caseId: row.id }).set(admin()).expect(200)).body.map((event: { action: string }) => event.action)).toEqual(['OPEN_CASE']);

    await decide(row.id, 'WARN', { actorId: 'spoofed', reviewerId: 'spoofed', role: 'SELLER' }).expect(200);
    const { body: rows } = await api().get(root + '/cases').query({ status: 'RESOLVED' }).set(admin()).expect(200);
    expect(rows).toContainEqual(expect.objectContaining({ id: row.id, status: 'RESOLVED', action: 'WARN' }));
    const { body: events } = await api().get(root + '/audit-events').query({ caseId: row.id }).set(admin()).expect(200);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      actorId: 'admin-real', action: 'WARN', targetType: 'PRODUCT', targetId: productA, reasonCode: 'QUALITY_ISSUE',
      occurredAt: expect.any(String),
      before: { status: 'OPEN', sellerStatus: 'ACTIVE', adminRestricted: false },
      after: { status: 'RESOLVED', sellerStatus: 'ACTIVE', adminRestricted: false },
    });
    await api().delete(root + '/audit-events/' + events[0].id).set(admin()).expect(404);
  });

  onAtlas('restricts sale across catalog, direct reads, compare, Visual Search and saved carts while preserving existing orders', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
    // Swap the Atlas vector stage for candidate fixtures. Run the production post-filter on MongoDB.
    const aggregate = products.collection.aggregate.bind(products.collection);
    jest.spyOn(products.collection, 'aggregate').mockImplementation((pipeline) =>
      aggregate([{ $match: { status: 'ACTIVE' } }, ...(pipeline as PipelineStage[]).slice(1)
        .filter((stage) => !('$addFields' in stage))]));
    const buyerAuth = auth(buyer, 'BUYER');
    const add = () => api().post('/api/v1/cart/items').set(buyerAuth).send({ productId: productA, variantId: skuId, quantity: 1 }).expect(200);
    const checkout = (key: string) => api().post('/api/v1/orders/checkout').set(buyerAuth).send({
      idempotencyKey: key, paymentMethod: 'COD',
      shippingAddress: { fullName: 'Test', phone: '0901234567', addressLine: 'Hải Châu', province: 'Đà Nẵng', lat: 16.06, lng: 108.22 },
    });
    await add();
    const oldOrder = (await checkout('existing').expect(201)).body.orders[0];
    await add();
    const productCase = (await open('PRODUCT', productA)).body;
    await decide(productCase.id, 'RESTRICT').expect(200);
    const restricted = async () => {
      await api().get('/api/v1/catalog/products/' + productA).expect(404);
      const catalog = await api().get('/api/v1/catalog/products').expect(200);
      expect(catalog.body.map((p: { id: string }) => p.id)).not.toContain(productA);
      await api().post('/api/v1/catalog/compare').send({ productIds: [productA, productB] }).expect(404);
      const visual = await api().post('/api/v1/catalog/visual-search').attach('image', tinyPng, { filename: 'fixture.png', contentType: 'image/png' }).expect(200);
      expect(visual.body.items.map((item: { product: { id: string } }) => item.product.id)).toEqual([productB]);
    };
    await restricted();
    await checkout('blocked-product').expect(409);
    const existing = await api().get('/api/v1/orders/my').set(buyerAuth).expect(200);
    expect(existing.body).toContainEqual(expect.objectContaining({ id: oldOrder.id }));
    const seller = auth('seller-a', 'SELLER');
    const product = (await db('products').findOne({ _id: productA }))!;
    await api().put('/api/v1/seller/products/' + productA).set(seller)
      .send({ version: product.version, status: 'INACTIVE', adminRestricted: false }).expect(200);
    expect((await db('products').findOne({ _id: productA }))?.adminRestricted).toBe(true);
    await decide(productCase.id, 'RESTORE_SALE').expect(200);
    expect(await db('products').findOne({ _id: productA })).toMatchObject({ status: 'INACTIVE', adminRestricted: false });
    await api().get('/api/v1/catalog/products/' + productA).expect(404);
    const restoredProduct = (await db('products').findOne({ _id: productA }))!;
    await api().put('/api/v1/seller/products/' + productA).set(seller)
      .send({ version: restoredProduct.version, status: 'ACTIVE' }).expect(200);
    const shopCase = (await open('SHOP', shopA)).body;
    await decide(shopCase.id, 'RESTRICT').expect(200);
    await api().get('/api/v1/catalog/shops/' + shopA).expect(404);
    await restricted();
    await checkout('blocked-shop').expect(409);
    await decide(shopCase.id, 'RESTORE_SALE').expect(200);
    await api().get('/api/v1/catalog/shops/' + shopA).expect(200);
    const history = await api().get(root + '/audit-events').set(admin()).query({ caseId: shopCase.id }).expect(200);
    expect(history.body.map((event: { action: string }) => event.action)).toEqual(['RESTORE_SALE', 'RESTRICT', 'OPEN_CASE']);
    const sellerA = await api().get(sellerRoute).set(seller).expect(200);
    expect(sellerA.body).toContainEqual(expect.objectContaining({ id: shopCase.id, action: 'RESTORE_SALE' }));
    const sellerB = await api().get(sellerRoute).set(auth('seller-b', 'SELLER')).query({ shopId: shopA }).expect(200);
    expect(sellerB.body).toEqual([]);
  });

  onAtlas('deduplicates AI flags, rejects an edit race, refreshes TrustScore and reports Pulse without exposing Buyer ID', async () => {
    const ai = {
      modelVersion: 'fixture', spamModelMode: 'fixture',
      aspects: [{ aspect: 'fabric', sentiment: 'NEGATIVE', confidence: 0.9 }],
      clsEmbedding: Array.from({ length: 768 }, () => 0.01), credibilityWeight: 0.1, isSuspicious: true,
      suspicionReasons: ['fixture-spam'], latencyMs: 1,
      trustSignals: { spamProb: 0.9, maxSimilarity: 0.9, isHollowPraise: false, sentimentRatingMismatch: false, minutesFromDeliveryToReview: null, recentReviewCountLast15m: 0 },
    };
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(ai)));
    await db('orders').insertOne({
      _id: 'review-order', orderCode: 'S6-REVIEW-ORDER', shopId: shopA, buyerId: buyer, orderStatus: 'COMPLETED', completedAt: new Date(),
      items: [{ orderItemId: 'review-item', productId: productA, skuCode: 'warm', quantity: 1 }],
    });
    const buyerAuth = auth(buyer, 'BUYER');
    const review = (await api().post('/api/v1/reviews').set(buyerAuth)
      .send({ orderId: 'review-order', orderItemId: 'review-item', rating: 2, content: 'Bằng chứng trước khi sửa' }).expect(201)).body.review;
    await Promise.all([1, 2].map(() => connection.transaction((session) =>
      queue.recordSignal({ id: review._id, shopId: shopA, revision: 1, flagged: true }, session))));
    expect(await db('moderation_cases').countDocuments({ targetId: review._id, status: 'OPEN' })).toBe(1);
    const row = (await db('moderation_cases').findOne({ targetId: review._id }))!;
    const originalEvidence = (await api().get(root + '/cases/' + row._id).set(admin()).expect(200)).body;
    expect(originalEvidence.evidence).toMatchObject({
      revision: 1, purchase: { verification: 'VERIFIED', orderStatus: 'COMPLETED' },
    });
    expect(originalEvidence.evidence.buyerId).toBeUndefined();
    expect(originalEvidence.evidence.buyerDisplayName).toBeUndefined();

    let release!: () => void;
    let started!: () => void;
    const startedAi = new Promise<void>((resolve) => { started = resolve; });
    const resume = new Promise<void>((resolve) => { release = resolve; });
    fetch.mockImplementationOnce(async () => { started(); await resume; return new Response(JSON.stringify(ai)); });
    const edit = api().put('/api/v1/reviews/' + review._id).set(buyerAuth)
      .send({ rating: 3, content: 'Bằng chứng mới sau khi sửa' }).expect(200).then((response) => response.body);
    try {
      await Promise.race([startedAi, edit.then(() => { throw new Error('Edit returned before the AI barrier'); })]);
      await decide(row._id, 'HIDE_REVIEW', { expectedRevision: 1 }).expect(409);
    } finally { release(); }
    await edit;
    expect(await db('moderation_cases').countDocuments({ targetId: review._id, status: 'OPEN' })).toBe(1);
    await decide(row._id, 'CLEAR_FLAG', { expectedRevision: 2, reasonCode: 'FALSE_POSITIVE' }).expect(200);
    expect(await db('reviews').findOne({ _id: review._id })).toMatchObject({
      aiSummary: { isSuspicious: true }, moderation: { action: 'CLEAR_FLAG', revision: 2, clearedFlag: true },
    });
    expect(await db('products').findOne({ _id: productA })).toMatchObject({
      reviewSummary: { verifiedReviewCount: 1, suspiciousReviewCount: 0, trustScorePercent: 100 },
    });
    const hideCase = (await open('REVIEW', review._id)).body;
    await decide(hideCase.id, 'HIDE_REVIEW', { expectedRevision: 2 }).expect(200);
    const publicReviews = () => api().get(`/api/v1/catalog/products/${productA}/reviews`).query({ filter: 'verified' }).expect(200);
    expect((await publicReviews()).body.items).toEqual([]);
    expect(await db('products').findOne({ _id: productA })).toMatchObject({ reviewSummary: { verifiedReviewCount: 0 } });
    await decide(hideCase.id, 'RESTORE_REVIEW', { expectedRevision: 2 }).expect(200);
    const visible = (await publicReviews()).body.items[0];
    expect(visible).toMatchObject({ id: review._id, aiSummary: { isSuspicious: false } });
    expect(visible.buyerId).toBeUndefined();
    expect(visible.moderation).toBeUndefined();
    const notifications = (await api().get(sellerRoute).set(auth('seller-a', 'SELLER')).expect(200)).body;
    const notice = notifications.find((entry: { id: string }) => entry.id === hideCase.id);
    expect(Object.keys(notice).sort()).toEqual(['action', 'id', 'reasonCode', 'status', 'targetId', 'targetType', 'updatedAt'].sort());
    const low = (await api().post(root + '/cases').set(admin())
      .send({ targetType: 'SHOP', targetId: shopB, reasonCode: 'POLICY_VIOLATION' }).expect(201)).body;
    await open('SHOP', shopA);
    await open('PRODUCT', productA);
    await open('PRODUCT', productB);
    const pulse = (await api().get(root + '/pulse').set(admin()).expect(200)).body;
    expect(pulse).toMatchObject({ days: 14, sampleCount: 1 });
    expect(pulse.byCategory).toContainEqual(expect.objectContaining({
      category: source.category, sampleCount: 1, insufficientData: true, aiFlaggedCount: 1, reviewedCount: 1, unresolvedFlagCount: 0,
    }));
    const daily = pulse.byCategory.find((entry: { category: string }) => entry.category === source.category).daily;
    expect(daily).toHaveLength(14);
    expect(daily.reduce((sum: number, entry: { sampleCount: number }) => sum + entry.sampleCount, 0)).toBe(1);
    expect(pulse.topCases.map((entry: { id: string }) => entry.id)).not.toContain(low.id);
    expect(pulse.topCases).toHaveLength(3);
  });
});
