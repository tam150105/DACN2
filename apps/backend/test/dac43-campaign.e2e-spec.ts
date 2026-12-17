process.env.ENABLE_DB = process.env.DAC43_ATLAS_TEST === 'true' ? 'true' : 'false';

import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  IN_MEMORY_CARTS, IN_MEMORY_CHECKOUT_SESSIONS, IN_MEMORY_ORDERS, IN_MEMORY_PRODUCTS,
  IN_MEMORY_REVIEWS, IN_MEMORY_SELLER_ACTION_PROPOSALS, IN_MEMORY_SHOPS, InMemoryReviewRecord,
} from '../src/database/in-memory-store';
import { STEPS } from '../src/seller/seller-campaign-plan';
import { SellerCampaignSafetyService } from '../src/seller/seller-campaign-safety.service';
import { SellerCampaignStore } from '../src/seller/seller-campaign.store';

const atlas = process.env.DAC43_ATLAS_TEST === 'true';
if (atlas) jest.setTimeout(30000);
const prefix = '/api/v1/seller/action-proposals';
const firstShop = structuredClone(IN_MEMORY_SHOPS[0]);
const secondShop = structuredClone(IN_MEMORY_SHOPS[1]);
const baseProduct = structuredClone(IN_MEMORY_PRODUCTS.find((product) => product.shopId === firstShop.id)!);
const mainId = baseProduct.id;
const secondId = 'campaign-test-second-product';
const mainSkuId = 'campaign-test-main-variant';
const guide = 'Hướng dẫn cũ đã duyệt.';
const legacyVoucher = {
  code: 'OLD10', title: 'Voucher gốc', discountType: 'PERCENT' as const,
  discountValue: 10, minOrderValue: 100_000, isActive: true, expiresAt: null,
};
const originalLayout = {
  version: 3, blocks: [{ id: 'brand', type: 'BRAND_STORY' as const, enabled: true, storyBody: 'Nội dung gốc' }],
  composition: [{ type: 'BLOCK' as const, blockId: 'brand' }],
};
const shippingAddress = {
  fullName: 'Người mua kiểm thử', phone: '0905123456', addressLine: 'Hải Châu, Đà Nẵng',
  province: 'Đà Nẵng', lat: 16.06, lng: 108.22,
};
const variant = (id: string, skuCode: string, stock: number) => ({
  id, skuCode, stock, sellingPrice: 100_000, attributes: { size: 'M' }, version: 1,
});

function auth(sub: string, role: 'BUYER' | 'SELLER') {
  const token = new JwtService().sign({ sub, role, fullName: 'DAC-43 Tester', email: 'dac43@example.test' }, {
    secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod',
  });
  return { Authorization: `Bearer ${token}` };
}

describe(`DAC-43 Campaign execution (${atlas ? 'MongoDB' : 'In-Memory'})`, () => {
  let app: INestApplication;
  let db: NonNullable<Connection['db']> | undefined;
  let store: SellerCampaignStore;
  let safety: SellerCampaignSafetyService;
  const collections = [
    ['shops', IN_MEMORY_SHOPS], ['products', IN_MEMORY_PRODUCTS], ['orders', IN_MEMORY_ORDERS],
    ['reviews', IN_MEMORY_REVIEWS], ['carts', IN_MEMORY_CARTS], ['checkout_sessions', IN_MEMORY_CHECKOUT_SESSIONS],
    ['seller_action_proposals', IN_MEMORY_SELLER_ACTION_PROPOSALS],
  ] as const;
  const originalMemory = collections.map(([, records]) => structuredClone(records) as unknown[]);
  const overwriteMemory = (records: unknown[], data: unknown[]) => records.splice(0, records.length, ...data);
  const seller = () => auth(firstShop.ownerId, 'SELLER');
  const otherSeller = () => auth(secondShop.ownerId, 'SELLER');
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    if (atlas && !/^\/dac43_[a-f0-9]{8}$/.test(new URL(process.env.MONGODB_URI ?? '').pathname)) {
      throw new Error('DAC-43 fixtures require an isolated database URI.');
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    if (atlas) {
      db = moduleRef.get<Connection>(getConnectionToken()).db!;
      if (!/^dac43_[a-f0-9]{8}$/.test(db.databaseName)) throw new Error('Unexpected test database.');
    }
    store = moduleRef.get(SellerCampaignStore);
    safety = moduleRef.get(SellerCampaignSafetyService);
  }, 30000);

  async function insert<T extends { id: string }>(collection: typeof collections[number][0], record: T) {
    if (db) {
      const { id, ...fields } = record;
      await db.collection<{ _id: string }>(collection).insertOne({ _id: id, ...fields });
    } else {
      const records: unknown[] = collections.find(([name]) => name === collection)![1];
      records.push(structuredClone(record));
    }
  }

  beforeEach(async () => {
    for (const [collection, records] of collections) {
      if (db) await db.collection(collection).deleteMany({});
      else overwriteMemory(records, []);
    }
    await insert('shops', { ...firstShop, vouchers: [legacyVoucher], storefrontLayout: originalLayout, policyAndPromotions: 'Chính sách gốc.' });
    await insert('shops', secondShop);
    await insert('products', {
      ...baseProduct, images: [], variants: [variant(mainSkuId, 'MAIN', 16), variant('low-variant', 'LOW', 5)],
      policyAndPromotions: 'Chính sách riêng sản phẩm chính.',
    });
    await insert('products', {
      ...baseProduct, id: secondId, name: 'Sản phẩm ghép bộ', images: [], verifiedCareOrSizeGuide: guide,
      variants: [variant('second-variant', 'BOOST', 30)], policyAndPromotions: 'Chính sách riêng sản phẩm ghép.',
    });
    await insert('products', {
      ...baseProduct, id: 'other-shop-product', shopId: secondShop.id, variants: [variant('other-variant', 'OTHER', 50)],
    });
    await insert('orders', {
      id: 'campaign-order-before', orderCode: 'DAC43-BEFORE', shopId: firstShop.id, orderStatus: 'COMPLETED',
      createdAt: new Date(Date.now() - 24 * 3600000), items: [{ productId: mainId, quantity: 3 }],
    });
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    if (!atlas) collections.forEach(([, records], index) => overwriteMemory(records, originalMemory[index]));
    await app?.close();
  });

  async function generate() {
    const res = await api().post(prefix + '/generate').set(seller()).send({
      seasonKey: 'TET', productIds: [mainId, secondId], enableWebSearch: false,
    }).expect(201);
    return res.body;
  }

  const approve = (id: string, body: Record<string, unknown>) => api().post(`${prefix}/${id}/approve`).set(seller()).send(body);
  const approval = { specMutationConfirmed: true, pauseConflictingVoucherCodes: ['OLD10'] };

  async function cart(buyer: string, quantity: number, productId = mainId, variantId = mainSkuId) {
    await api().post('/api/v1/cart/items').set(auth(buyer, 'BUYER')).send({ productId, variantId, quantity }).expect(200);
  }

  const storefront = () => api().get(`/api/v1/catalog/shops/${firstShop.id}`).expect(200);

  const checkout = (buyer: string, code: string, idempotencyKey: string) => api().post('/api/v1/orders/checkout')
    .set(auth(buyer, 'BUYER')).send({
      idempotencyKey, paymentMethod: 'COD', shippingAddress, shopVouchers: { [firstShop.id]: code },
    });

  it('isolates proposals, checks pre-flight and hard specs, applies selected changes, stops on stock and rolls back', async () => {
    const proposal = await generate();
    expect(proposal.steps.map((step: { stepKey: string }) => step.stepKey)).toEqual(Object.values(STEPS));
    expect(proposal.preFlightConflicts[0]).toContain('OLD10');
    expect(proposal.targetProducts[0].excludedLowStockSkus).toContain('LOW');
    await api().post(`${prefix}/${proposal.id}/approve`).set(otherSeller()).send(approval).expect(403);
    await api().get(prefix).set(otherSeller()).query({ shopId: firstShop.id }).expect(403);
    await api().post(prefix + '/generate').set(seller()).send({
      seasonKey: 'TET', productIds: ['other-shop-product'], enableWebSearch: false,
    }).expect(404);
    await approve(proposal.id, {}).expect(400);
    await approve(proposal.id, { ...approval, overrideDiscountValue: 31 }).expect(400);
    await approve(proposal.id, { specMutationConfirmed: true }).expect(409);
    const body = (await approve(proposal.id, { ...approval, selectedOptionKey: 'OPTION_B_VELOCITY' }).expect(200)).body;
    expect(body.status).toBe('APPROVED');
    expect(body.targetProducts).toHaveLength(2);
    const code = body.seasonalShowcase.voucherCode;
    const persisted = await store.proposal(firstShop.id, proposal.id);
    expect(persisted?.snapshotsBefore).toHaveLength(4);
    const productSnapshots = persisted!.snapshotsBefore.filter((snapshot) => snapshot.entityType === 'PRODUCT');
    expect(productSnapshots).toHaveLength(2);
    expect(productSnapshots.every((snapshot) => Array.isArray(snapshot.before?.variants))).toBe(true);
    expect((await store.shop(firstShop.id))?.storefrontLayout?.blocks.slice(0, 1)).toEqual(originalLayout.blocks);
    expect((await store.shop(firstShop.id))?.vouchers?.find((voucher) => voucher.code === 'OLD10')?.isActive).toBe(false);
    expect((await store.shop(firstShop.id))?.policyAndPromotions).toContain(code);
    expect((await store.shopProducts(firstShop.id)).find((product) => product.id === mainId)?.verifiedCareOrSizeGuide).toBeTruthy();
    const publicShop = (await storefront()).body;
    expect(publicShop.storefrontLayout.blocks[1]).toMatchObject({ type: 'SEASONAL_CAMPAIGN' });
    expect(publicShop.vouchers[0]).toMatchObject({ code });
    expect(publicShop.vouchers[0].campaignProposalId).toBeUndefined();

    await cart('campaign-buyer-stock', 6);
    const ordered = (await checkout('campaign-buyer-stock', code, 'campaign-stock').expect(201)).body;
    expect(ordered.orders[0]).toMatchObject({ voucherCode: code, voucherDiscount: 120_000 });
    const replay = (await checkout('campaign-buyer-stock', code, 'campaign-stock').expect(201)).body;
    expect(replay.orders[0].id).toBe(ordered.orders[0].id);
    const stopped = await store.proposal(firstShop.id, proposal.id);
    expect(stopped).toMatchObject({ status: 'AUTO_STOPPED', stopLossRule: { currentDiscountSpentVnd: 120_000 } });
    const stoppedShop = await store.shop(firstShop.id);
    expect(stoppedShop?.vouchers?.find((voucher) => voucher.code === code)?.isActive).toBe(false);
    expect(stoppedShop?.storefrontLayout?.blocks[1].seasonalShowcase).toMatchObject({ mainProductIds: [], boosterProductIds: [secondId] });
    const history = (await api().get(prefix).set(seller()).expect(200)).body;
    expect(history.proposals[0].postActionMetrics).toMatchObject({
      unitsSoldBefore7d: 3, unitsSoldAfter7d: 6, healthScoreBefore: expect.any(Number), healthScoreAfter: expect.any(Number),
    });
    await insert('products', {
      ...baseProduct, id: 'created-during-campaign', name: 'Sản phẩm thêm sau',
      variants: [variant('created-during-campaign-sku', 'NEW', 1)], policyAndPromotions: stoppedShop!.policyAndPromotions,
    });

    const rolled = (await api().post(`${prefix}/${proposal.id}/rollback`).set(seller()).expect(200)).body;
    expect(rolled.status).toBe('ROLLED_BACK');
    const restored = await store.shop(firstShop.id);
    expect(restored?.storefrontLayout).toEqual(originalLayout);
    expect(restored?.vouchers).toEqual([legacyVoucher]);
    expect(restored?.policyAndPromotions).toBe('Chính sách gốc.');
    const items = await store.shopProducts(firstShop.id);
    expect(items.find((product) => product.id === mainId)).toMatchObject({
      name: baseProduct.name, description: baseProduct.description, policyAndPromotions: 'Chính sách riêng sản phẩm chính.',
    });
    expect(items.find((product) => product.id === mainId)?.verifiedCareOrSizeGuide).toBeUndefined();
    expect(items.find((product) => product.id === mainId)?.variants[0].stock).toBe(10);
    expect(items.find((product) => product.id === secondId)?.verifiedCareOrSizeGuide).toBe(guide);
    expect(items.find((product) => product.id === 'created-during-campaign')?.policyAndPromotions).toBe('Chính sách gốc.');
  });

  it('caps concurrent orders at the remaining budget and blocks reuse of the stopped voucher', async () => {
    const proposal = await generate();
    const active = (await approve(proposal.id, {
      ...approval, enabledStepKeys: [STEPS.voucher],
      stopLossRule: { minRemainingStockThreshold: 6, maxTotalDiscountBudgetVnd: 15_000 },
    }).expect(200)).body;
    const code = active.seasonalShowcase.voucherCode;
    await Promise.all([cart('campaign-buyer-1', 1), cart('campaign-buyer-2', 1)]);
    const results = await Promise.all([
      checkout('campaign-buyer-1', code, 'concurrent-1').expect(201),
      checkout('campaign-buyer-2', code, 'concurrent-2').expect(201),
    ]);
    expect(results.map(({ body }) => body.orders[0].voucherDiscount).sort((a, b) => a - b)).toEqual([5000, 10000]);
    expect(await store.proposal(firstShop.id, proposal.id)).toMatchObject({
      status: 'AUTO_STOPPED', stopLossRule: { currentDiscountSpentVnd: 15_000 },
    });
    await cart('campaign-buyer-3', 1);
    await checkout('campaign-buyer-3', code, 'concurrent-3').expect(400);
    expect((await store.shopProducts(firstShop.id, null, [mainId]))[0].variants[0].stock).toBe(14);
  });

  it('rolls back the entire approval when a write fails after selected changes were applied', async () => {
    const proposal = await generate();
    jest.spyOn(store, 'update').mockRejectedValueOnce(new Error('Injected failure after writes'));
    await approve(proposal.id, approval).expect(500);
    expect((await store.proposal(firstShop.id, proposal.id))?.status).toBe('PENDING');
    expect(await store.shop(firstShop.id)).toMatchObject({ vouchers: [legacyVoucher], storefrontLayout: originalLayout });
    expect((await store.shopProducts(firstShop.id, null, [mainId]))[0]).toMatchObject({
      name: baseProduct.name, description: baseProduct.description, policyAndPromotions: 'Chính sách riêng sản phẩm chính.',
    });
    await approve(proposal.id, { ...approval, selectedProductIds: [mainId], enabledStepKeys: [STEPS.showcase] }).expect(200);
    expect((await store.shop(firstShop.id))?.storefrontLayout?.blocks[1].seasonalShowcase?.mainProductIds).toEqual([mainId]);
    expect((await store.shop(firstShop.id))?.vouchers).toEqual([legacyVoucher]);
    expect((await store.shopProducts(firstShop.id, null, [mainId]))[0].name).toBe(baseProduct.name);
  });

  it('ranks three pending actions independently of the history filter', async () => {
    const drafts: { id: string }[] = [];
    for (let index = 0; index < 4; index++) drafts.push(await generate());
    await store.atomic(firstShop.id, async (session) => {
      for (const [index, proposal] of drafts.entries()) {
        await store.update(firstShop.id, proposal.id, { estimatedImpactVnd: (index + 1) * 50_000 }, session);
      }
    });
    const { body } = await api().get(prefix + '?status=APPROVED').set(seller()).expect(200);
    expect(body.proposals).toEqual([]);
    expect(body.urgentAlertCount).toBe(4);
    expect(body.top3Today.map((proposal: { estimatedImpactVnd: number }) => proposal.estimatedImpactVnd)).toEqual([200000, 150000, 100000]);
  });

  async function review(id: string, rating: number, content: string, aspect?: string) {
    const orderItemId = randomUUID();
    const record: InMemoryReviewRecord = {
      id, orderId: 'order-for-' + id, orderItemId, buyerId: 'review-buyer', buyerDisplayName: 'Người mua',
      productId: mainId, shopId: firstShop.id, skuCode: 'MAIN', rating, content, editCount: 0, revision: 1,
      source: 'VERIFIED_PURCHASE', helpfulCount: 0,
      aiSummary: {
        analysisId: null, status: 'COMPLETED', modelVersion: null,
        aspects: aspect ? [{ aspect, sentiment: 'NEGATIVE' }] : [], credibilityWeight: 1,
        isSuspicious: false, suspicionReasons: [],
      },
      sellerReply: { publishedText: null, repliedAt: null, draftText: null },
      isHiddenByAdmin: false, createdAt: new Date(),
    };
    await insert('reviews', record);
    return safety.afterReview(firstShop.id, mainId, id);
  }

  it('enforces the per-hour auto reply quota and freezes promos on a verified quality spike', async () => {
    await api().put('/api/v1/seller/shops/me/autopilot').set(seller()).send({
      tier1AutoThankFiveStar: true, tier2StagingEnabled: true, maxAutoRepliesPerHour: 2,
      autoFreezePromoOnQualitySpike: true, recentAuditLogs: [{ action: 'AUTO_THANK_FIVE_STAR' }],
    }).expect(200);
    const active = await generate();
    await approve(active.id, { ...approval, enabledStepKeys: [STEPS.voucher, STEPS.showcase] }).expect(200);
    const pending = await generate();
    await review('too-short', 5, 'Rất tốt');
    await Promise.all([
      review('thanks-a', 5, 'Sản phẩm dùng rất tốt'),
      review('thanks-b', 5, 'Mình rất thích sản phẩm'),
      review('thanks-c', 5, 'Mình dùng hàng rất thích'),
    ]);
    const autoReplies = (await store.shopReviews(firstShop.id, new Date(0))).filter((item) => item.sellerReply.publishedText);
    expect(autoReplies).toHaveLength(2);
    expect(new Set(autoReplies.map((item) => item.sellerReply.publishedText)).size).toBe(2);
    expect(autoReplies.every((item) => item.sellerReply.publishedText?.includes(baseProduct.name))).toBe(true);
    expect(autoReplies.map((item) => item.id)).not.toContain('too-short');
    await review('shipping-only', 1, 'Giao hàng chậm', 'shipping');
    await review('bad-a', 1, 'Sản phẩm có lỗi chất lượng', 'fabric');
    await review('bad-b', 2, 'Sản phẩm sử dụng bị rách', 'fabric');
    expect((await store.proposal(firstShop.id, active.id))?.status).toBe('APPROVED');
    await review('bad-c', 1, 'Sản phẩm có nhiều lỗi', 'fabric');
    expect((await store.proposal(firstShop.id, active.id))?.status).toBe('AUTO_STOPPED');
    expect((await store.proposal(firstShop.id, pending.id))?.status).toBe('AUTO_STOPPED');
    expect((await store.list(firstShop.id)).filter((item) => item.type === 'LISTING_DOCTOR_PATCH')).toHaveLength(1);
    expect((await store.shop(firstShop.id))?.vouchers?.find((voucher) => voucher.campaignProposalId === active.id)?.isActive).toBe(false);
    expect((await store.shop(firstShop.id))?.autopilotConfig?.recentAuditLogs?.filter((log) => log.action === 'AUTO_THANK_FIVE_STAR')).toHaveLength(2);
    await api().post(prefix + '/generate').set(seller()).send({ seasonKey: 'TET', enableWebSearch: false }).expect(409);
  });

  (atlas ? it : it.skip)('invokes Autopilot from the buyer Reviews HTTP endpoint on Atlas', async () => {
    await api().put('/api/v1/seller/shops/me/autopilot').set(seller()).send({
      tier1AutoThankFiveStar: true, tier2StagingEnabled: false, maxAutoRepliesPerHour: 1,
      autoFreezePromoOnQualitySpike: true,
    }).expect(200);
    const buyer = 'dac43-http-review-buyer';
    await insert('orders', {
      id: 'dac43-http-review-order', orderCode: 'DAC43-REVIEW', shopId: firstShop.id, buyerId: buyer,
      orderStatus: 'COMPLETED', createdAt: new Date(), completedAt: new Date(),
      items: [{ productId: mainId, orderItemId: 'dac43-http-review-item', skuCode: 'MAIN', quantity: 1 }],
    });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
    const res = await api().post('/api/v1/reviews').set(auth(buyer, 'BUYER')).send({
      orderId: 'dac43-http-review-order', orderItemId: 'dac43-http-review-item',
      rating: 5, content: 'Sản phẩm dùng rất tốt',
    }).expect(201);
    expect(res.body.review.sellerReply.publishedText).toContain(baseProduct.name);
    expect((await store.shop(firstShop.id))?.autopilotConfig?.recentAuditLogs?.[0]).toMatchObject({ action: 'AUTO_THANK_FIVE_STAR' });
  });
});
