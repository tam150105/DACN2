process.env.ENABLE_DB = process.env.DAC44_ATLAS_TEST === 'true' ? 'true' : 'false';

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  IN_MEMORY_CARTS, IN_MEMORY_CHECKOUT_SESSIONS, IN_MEMORY_ORDERS, IN_MEMORY_PRODUCTS,
  IN_MEMORY_REVIEWS, IN_MEMORY_SELLER_ACTION_PROPOSALS, IN_MEMORY_SHOPS,
} from '../src/database/in-memory-store';
import { STEPS } from '../src/seller/seller-campaign-plan';
import { CampaignProduct, SellerCampaignStore } from '../src/seller/seller-campaign.store';

const atlas = process.env.DAC44_ATLAS_TEST === 'true';
if (atlas) jest.setTimeout(30000);

const proposals = '/api/v1/seller/action-proposals';
const shopA = structuredClone(IN_MEMORY_SHOPS[0]);
const shopB = structuredClone(IN_MEMORY_SHOPS[1]);
const baseProduct = structuredClone(IN_MEMORY_PRODUCTS.find((item) => item.shopId === shopA.id)!);
const originalLayout = {
  version: 4,
  blocks: [
    { id: 'brand', type: 'BRAND_STORY' as const, enabled: true, storyBody: 'Nội dung thương hiệu gốc' },
    { id: 'cover', type: 'HERO_BANNER' as const, enabled: false, title: 'Ảnh bìa gốc' },
  ],
  composition: [{ type: 'BLOCK' as const, blockId: 'brand' }, { type: 'BLOCK' as const, blockId: 'cover' }],
};
const originalVoucher = {
  code: 'LEGACY', title: 'Voucher có sẵn', discountType: 'FIXED' as const,
  discountValue: 5000, minOrderValue: 200_000, expiresAt: null, isActive: true,
};
const msPerDay = 86_400_000;
const now = Date.now();
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const expiry = (days: number) => dateFormat.format(now + days * msPerDay);
const sku = (id: string, stock: number, expiryDate?: string) => ({
  id, skuCode: id, stock, expiryDate, attributes: {}, version: 1, sellingPrice: 100_000,
});
const product = (id: string, shopId: string, variants: ReturnType<typeof sku>[], category = 'SKINCARE') => ({
  ...baseProduct, id, shopId, category, variants, name: id, images: [],
  status: 'ACTIVE', description: `Mô tả đã xác nhận cho ${id}`, policyAndPromotions: `Chính sách gốc của ${id}`,
  reviewSummary: {
    reviewCount: 8, avgRating: 4, aspectScores: { skin_suitability: { positive: 8, neutral: 0, negative: 1 } },
  },
});

function productState(products: CampaignProduct[]) {
  return products.map((product) => {
    const { version, updatedAt, ...state } = product as CampaignProduct & { updatedAt?: Date };
    return JSON.parse(JSON.stringify(state)) as typeof state;
  }).sort((a, b) => a.id.localeCompare(b.id));
}

function auth(sub: string, role: 'SELLER' | 'BUYER') {
  return {
    Authorization: `Bearer ${new JwtService().sign({ sub, role, email: 'dac44@example.test', fullName: 'E2E Seller' }, {
      secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod',
    })}`,
  };
}

describe(`Sprint 5 Autonomous Seller (${atlas ? 'Atlas' : 'In-Memory'})`, () => {
  let app: INestApplication;
  let database: NonNullable<Connection['db']> | undefined;
  let campaigns: SellerCampaignStore;
  const resources = [
    ['shops', IN_MEMORY_SHOPS], ['products', IN_MEMORY_PRODUCTS], ['orders', IN_MEMORY_ORDERS],
    ['reviews', IN_MEMORY_REVIEWS], ['carts', IN_MEMORY_CARTS], ['checkout_sessions', IN_MEMORY_CHECKOUT_SESSIONS],
    ['seller_action_proposals', IN_MEMORY_SELLER_ACTION_PROPOSALS],
  ] as const;
  const originals = resources.map(([, values]) => structuredClone(values) as unknown[]);
  const api = () => request(app.getHttpServer());
  const sellerA = () => auth(shopA.ownerId, 'SELLER');
  const sellerB = () => auth(shopB.ownerId, 'SELLER');

  async function add<T extends { id: string }>(collection: typeof resources[number][0], records: T[]) {
    if (database) {
      await database.collection<{ _id: string }>(collection).insertMany(
        records.map(({ id, ...fields }) => ({ _id: id, ...fields })),
      );
    } else {
      const values: unknown[] = resources.find(([name]) => name === collection)![1];
      values.push(...structuredClone(records));
    }
  }

  beforeAll(async () => {
    if (atlas && !/^\/dac44_[a-f0-9]{8}$/.test(new URL(process.env.MONGODB_URI ?? '').pathname)) {
      throw new Error('Sprint 5 E2E requires a dedicated Atlas test database.');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
    if (atlas) {
      database = module.get<Connection>(getConnectionToken()).db!;
      if (!/^dac44_[a-f0-9]{8}$/.test(database.databaseName)) throw new Error('Unexpected test database.');
    }
    campaigns = module.get(SellerCampaignStore);
  });

  beforeEach(async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
    for (const [collection, values] of resources) {
      if (database) await database.collection(collection).deleteMany({});
      else values.splice(0, values.length);
    }
    await add('shops', [
      { ...shopA, status: 'ACTIVE', vouchers: [originalVoucher], storefrontLayout: originalLayout },
      { ...shopB, status: 'ACTIVE' },
      { ...shopB, id: 'peer-active', ownerId: 'peer-active', status: 'ACTIVE' },
      { ...shopB, id: 'peer-suspended', ownerId: 'peer-suspended', status: 'SUSPENDED' },
      { ...shopB, id: 'peer-other-category', ownerId: 'peer-other-category', status: 'ACTIVE' },
    ]);
    await add('products', [
      { ...product('main', shopA.id, [sku('warm', 16), sku('cold', 32)]), verifiedCareOrSizeGuide: null },
      { ...product('booster', shopA.id, [sku('booster-sku', 30)]), verifiedCareOrSizeGuide: 'Hướng dẫn do chủ shop duyệt' },
      product('expiry', shopA.id, [sku('expires-in-89', 60, expiry(89)), sku('expires-in-90', 60, expiry(90))]),
      product('b-product', shopB.id, [sku('b-sku', 30)]),
      product('peer-product', 'peer-active', [sku('peer-sku', 30)]),
      product('suspended-product', 'peer-suspended', [sku('suspended-sku', 30)]),
      product('fashion-product', 'peer-other-category', [sku('fashion-sku', 30)], 'FASHION'),
    ]);
    const createdAt = new Date(now - msPerDay);
    await add('orders', Array.from({ length: 3 }, (_, index) => ({
      id: `evidence-order-${index}`, orderCode: `DAC44-ORDER-${index}`,
      shopId: shopA.id, createdAt, orderStatus: 'COMPLETED',
      items: [{ productId: 'main', variantId: 'warm', skuCode: 'warm', quantity: 15 }],
    })));
    await add('reviews', Array.from({ length: 5 }, (_, index) => ({
      id: `evidence-review-${index}`, orderId: `review-order-${index}`, orderItemId: `review-item-${index}`,
      shopId: shopA.id, productId: 'main', skuCode: 'warm', createdAt,
      rating: 5, content: 'Sản phẩm sử dụng rất tốt', isHiddenByAdmin: false,
      aiSummary: { aspects: [{ aspect: 'skin_suitability', sentiment: 'POSITIVE' }], isSuspicious: false },
    })));
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    if (!atlas) resources.forEach(([, records], i) => {
      const values: unknown[] = records;
      values.splice(0, values.length, ...originals[i]);
    });
    await app?.close();
  });

  async function generate() {
    const { body } = await api().post(proposals + '/generate').set(sellerA())
      .send({ seasonKey: 'TET', productIds: ['main', 'booster'], enableWebSearch: false }).expect(201);
    return body;
  }

  it('denies Shop B list, read, approval and rollback access to Shop A proposals with 403', async () => {
    const proposal = await generate();
    const url = `${proposals}/${proposal.id}`;
    await api().get(proposals).set(sellerB()).query({ shopId: shopA.id }).expect(403);
    const { body: ownList } = await api().get(proposals).set(sellerB()).expect(200);
    expect(ownList.proposals).toEqual([]);
    const foreign = await api().get(url).set(sellerB()).expect(403);
    const absent = await api().get(proposals + '/unknown').set(sellerB()).expect(403);
    expect(foreign.body).toEqual(absent.body);
    await api().post(url + '/approve').set(sellerB()).send({ specMutationConfirmed: true }).expect(403);
    await api().post(url + '/rollback').set(sellerB()).expect(403);
    const own = await api().get(url).set(sellerA()).expect(200);
    expect(own.body).toMatchObject({ id: proposal.id, status: 'PENDING' });
    expect(own.body.snapshotsBefore).toBeUndefined();
  });

  it('caps capital, flags Cold-Start and FEFO, and hides industry scores below three eligible peers', async () => {
    const { body: inventory } = await api().get('/api/v1/seller/ai-inventory?days=14&budgetVnd=65000&leadTimeDays=7')
      .set(sellerA()).expect(200);
    const bySku = (id: string) => inventory.items.find((item: { variantId: string }) => item.variantId === id);
    expect(bySku('warm')).toMatchObject({ quadrant: 'RESTOCK_URGENT', allocatedUnderBudgetQty: 1 });
    expect(bySku('cold')).toMatchObject({ quadrant: 'COLD_START_WATCH', confidenceLevel: 'LOW', reviewCountWindow: 0 });
    expect(bySku('expires-in-89')).toMatchObject({
      quadrant: 'EXPIRY_CLEARANCE', isNearExpiryFefo: true, daysUntilExpiry: 89, allocatedUnderBudgetQty: 0,
    });
    expect(bySku('expires-in-90').isNearExpiryFefo).toBe(false);
    expect(inventory.allocatedCapitalVnd).toBe(58000);
    expect(inventory.totalSuggestedCapitalVnd).toBeGreaterThan(65000);
    const { body: radar } = await api().get('/api/v1/seller/ai-optimizer/benchmark').set(sellerA()).expect(200);
    expect(radar).toMatchObject({ activePeerShopCount: 2, kAnonymitySatisfied: false, categoryMedianPriceVnd: null });
    expect(radar.axes).toHaveLength(17);
    expect(radar.axes.every((axis: { categoryAvgPercent: unknown; deltaPercent: unknown }) =>
      axis.categoryAvgPercent === null && axis.deltaPercent === null)).toBe(true);
  });

  it('rejects missing or non-boolean spec confirmation and discounts above 30 without writes', async () => {
    const proposal = await generate();
    expect(proposal.touchesHardSpecs).toBe(true);
    const url = `${proposals}/${proposal.id}/approve`;
    const before = productState(await campaigns.shopProducts(shopA.id));
    await api().post(url).set(sellerA()).send({}).expect(400);
    await api().post(url).set(sellerA()).send({ specMutationConfirmed: 'true' }).expect(400);
    await api().post(url).set(sellerA()).send({ specMutationConfirmed: true, overrideDiscountValue: 30.01 }).expect(400);
    expect(await campaigns.proposal(shopA.id, proposal.id)).toMatchObject({ status: 'PENDING', snapshotsBefore: [] });
    expect(productState(await campaigns.shopProducts(shopA.id))).toEqual(before);
    expect(await campaigns.shop(shopA.id)).toMatchObject({ vouchers: [originalVoucher], storefrontLayout: originalLayout });
  });

  it('publishes all four multi-product steps, hits Stop-Loss through checkout, and restores the original shop state', async () => {
    const proposal = await generate();
    const originalProducts = productState(await campaigns.shopProducts(shopA.id));
    const originalPolicy = (await campaigns.shop(shopA.id))!.policyAndPromotions;
    const storefront = () => api().get(`/api/v1/catalog/shops/${shopA.id}`).expect(200);
    const { body: approved } = await api().post(`${proposals}/${proposal.id}/approve`).set(sellerA()).send({
      specMutationConfirmed: true, overrideDiscountValue: 30, enabledStepKeys: Object.values(STEPS),
      voucherCode: 'TET45K', maxDiscountVnd: 45000,
      listingEdits: [{ productId: 'main', title: 'Tết · Tiêu đề shop đã duyệt', description: 'Mô tả chiến dịch do shop duyệt' }],
      productRoles: { main: 'MAIN_OVERSTOCK', booster: 'AOV_BOOSTER' },
      showcaseCopy: { campaignTitle: 'Tết cùng shop', ribbonText: 'Bộ sưu tập tháng này' },
      stopLossRule: { minRemainingStockThreshold: 10, maxTotalDiscountBudgetVnd: 7000 },
    }).expect(200);
    expect(approved.steps).toHaveLength(4);
    expect(approved.steps.every((step: { enabled: boolean }) => step.enabled)).toBe(true);
    const code = approved.seasonalShowcase.voucherCode;
    expect(code).toBe('TET45K');
    const publishedProducts = await campaigns.shopProducts(shopA.id, null, ['main', 'booster']);
    for (const item of publishedProducts) {
      expect(item.name).toContain('Tết');
      if (item.id === 'main') expect(item.description).toBe('Mô tả chiến dịch do shop duyệt');
      else expect(item.description).toContain('bộ sưu tập Tết');
      expect(item.verifiedCareOrSizeGuide).toBeTruthy();
      expect(item.policyAndPromotions).toContain(code);
    }
    const published = (await storefront()).body;
    expect(published.vouchers).toContainEqual(expect.objectContaining({ code, isActive: true, discountValue: 30 }));
    expect(published.storefrontLayout.blocks.slice(0, 2)).toEqual(originalLayout.blocks);
    expect(published.storefrontLayout.blocks[2]).toMatchObject({
      type: 'SEASONAL_CAMPAIGN', seasonalShowcase: {
        campaignTitle: 'Tết cùng shop', ribbonText: 'Bộ sưu tập tháng này',
        mainProductIds: ['main'], boosterProductIds: ['booster'], voucherCode: code,
      },
    });
    await api().post(`${proposals}/${proposal.id}/rollback`).set(sellerB()).expect(403);
    expect((await campaigns.proposal(shopA.id, proposal.id))?.status).toBe('APPROVED');

    const buyer = auth('sprint5-buyer', 'BUYER');
    await api().post('/api/v1/cart/items').set(buyer)
      .send({ productId: 'booster', variantId: 'booster-sku', quantity: 1 }).expect(200);
    const { body: checkout } = await api().post('/api/v1/orders/checkout').set(buyer).send({
      idempotencyKey: 'dac44-budget', paymentMethod: 'COD', shopVouchers: { [shopA.id]: code },
      shippingAddress: {
        fullName: 'Người mua Sprint 5', phone: '0905123456', addressLine: 'Hải Châu, Đà Nẵng',
        province: 'Đà Nẵng', lat: 16.06, lng: 108.22,
      },
    }).expect(201);
    expect(checkout.orders[0]).toMatchObject({ voucherCode: code, voucherDiscount: 7000 });
    const stopped = await api().get(`${proposals}/${proposal.id}`).set(sellerA()).expect(200);
    expect(stopped.body).toMatchObject({ status: 'AUTO_STOPPED', stopLossRule: { currentDiscountSpentVnd: 7000 } });
    const stoppedStorefront = (await storefront()).body;
    expect(stoppedStorefront.vouchers.map((voucher: { code: string }) => voucher.code)).not.toContain(code);
    expect(stoppedStorefront.storefrontLayout.blocks[2].enabled).toBe(false);
    await api().post('/api/v1/cart/items').set(buyer)
      .send({ productId: 'booster', variantId: 'booster-sku', quantity: 1 }).expect(200);
    await api().post('/api/v1/orders/checkout').set(buyer).send({
      idempotencyKey: 'dac44-stopped-retry', paymentMethod: 'COD', shopVouchers: { [shopA.id]: code },
      shippingAddress: {
        fullName: 'Người mua Sprint 5', phone: '0905123456', addressLine: 'Hải Châu, Đà Nẵng',
        province: 'Đà Nẵng', lat: 16.06, lng: 108.22,
      },
    }).expect(400);
    expect((await campaigns.shop(shopA.id))?.vouchers?.find((voucher) => voucher.code === code)?.isActive).toBe(false);

    const rolledBack = await api().post(`${proposals}/${proposal.id}/rollback`).set(sellerA()).expect(200);
    expect(rolledBack.body.status).toBe('ROLLED_BACK');
    const restored = await campaigns.shop(shopA.id);
    expect(restored?.policyAndPromotions).toBe(originalPolicy);
    expect(restored?.vouchers).toEqual([originalVoucher]);
    expect(restored?.storefrontLayout).toEqual(originalLayout);
    expect((await storefront()).body.storefrontLayout).toEqual(originalLayout);
    // The completed checkout consumed one unit. Rollback must restore campaign edits without restocking that unit.
    originalProducts.find((item) => item.id === 'booster')!.variants[0].stock--;
    expect(productState(await campaigns.shopProducts(shopA.id))).toEqual(originalProducts);
  });
  it('rolls back only changes owned by the campaign and preserves later shop edits', async () => {
    const proposal = await generate();
    const url = proposals + '/' + proposal.id;
    await api().post(url + '/approve').set(sellerA())
      .send({ specMutationConfirmed: true, voucherCode: 'NEWYEAR' }).expect(200);

    await campaigns.atomic(shopA.id, async (session) => {
      const shop = (await campaigns.shop(shopA.id, session))!;
      const layout = shop.storefrontLayout!;
      await campaigns.writeShop(shopA.id, {
        storefrontLayout: {
          ...layout,
          blocks: layout.blocks.map((block) =>
            block.id === 'brand' ? { ...block, storyBody: 'Bài viết mới do chủ shop cập nhật' } : block),
        },
        vouchers: [...(shop.vouchers ?? []), { ...originalVoucher, code: 'LATER' }],
      }, session);
      await campaigns.writeProduct(shopA.id, 'main', { description: 'Mô tả chủ shop sửa sau chiến dịch' }, session);
    });

    await api().post(url + '/rollback').set(sellerA()).expect(200);
    const restored = (await campaigns.shop(shopA.id))!;
    expect(restored.vouchers?.map((voucher) => voucher.code)).toEqual(['LEGACY', 'LATER']);
    expect(restored.storefrontLayout?.blocks.map((block) => block.id)).toEqual(['brand', 'cover']);
    expect(restored.storefrontLayout?.blocks[0].storyBody).toBe('Bài viết mới do chủ shop cập nhật');
    const [main] = await campaigns.shopProducts(shopA.id, null, ['main']);
    expect(main.name).toBe('main');
    expect(main.description).toBe('Mô tả chủ shop sửa sau chiến dịch');
  });

});
