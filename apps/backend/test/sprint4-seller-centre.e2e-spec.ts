process.env.ENABLE_DB = 'false';
process.env.AI_SERVICE_URL = 'http://127.0.0.1:19999';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const SHOP_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
const PROD_A_ID = '11111111-1111-4111-8111-111111111101';
const VAR_A_ID = '22222222-1111-4111-8111-111111111101';
const REVIEW_A_ID = 'rev-a-0001-4000-8000-000000000001';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const SHIPPING_ADDRESS_DN = {
  fullName: 'Khách Sprint 4',
  phone: '0905123456',
  addressLine: '02 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
  province: 'Đà Nẵng',
  lat: 16.061102,
  lng: 108.227585,
};

describe('Sprint 4 Seller Centre E2E: Media Upload, Overview, Decoration, Vouchers, Batch Confirm & Reviews (DAC-31..34)', () => {
  let app: INestApplication;
  let sellerAToken: string;
  let sellerBToken: string;
  let buyerToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    sellerAToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'seller.fashion@vku.udn.vn', password: 'Password123!' })
        .expect(200)
    ).body.accessToken;

    sellerBToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'seller.beauty@vku.udn.vn', password: 'Password123!' })
        .expect(200)
    ).body.accessToken;

    buyerToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'buyer.demo@vku.udn.vn', password: 'Password123!' })
        .expect(200)
    ).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('DAC-31: validates media upload (MIME/5MB/RBAC), returns 201 public URL, and saves full Shop profile', async () => {
    // RBAC
    await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(403);

    // Invalid MIME -> 400
    await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'bad.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    // > 5MB -> 400
    await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .attach('file', Buffer.alloc(5 * 1024 * 1024 + 100_000, 1), {
        filename: 'oversized.png',
        contentType: 'image/png',
      })
      .expect(400);

    // Valid upload -> 201
    const up = await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .field('folder', 'shops')
      .attach('file', TINY_PNG, {
        filename: 'logo.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(up.body.url).toContain('/shops/');
    expect(up.body.contentType).toBe('image/png');
    expect(up.body.sizeBytes).toBe(TINY_PNG.length);

    // Valid JPEG & WebP uploads -> 201
    const upJpg = await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .field('folder', 'products')
      .attach('file', TINY_PNG, {
        filename: 'item.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    expect(upJpg.body.url).toContain('/products/');
    expect(upJpg.body.contentType).toBe('image/jpeg');

    const upWebp = await request(app.getHttpServer())
      .post('/api/v1/seller/media/upload')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .field('folder', 'banners')
      .attach('file', TINY_PNG, {
        filename: 'banner.webp',
        contentType: 'image/webp',
      })
      .expect(201);
    expect(upWebp.body.url).toContain('/banners/');
    expect(upWebp.body.contentType).toBe('image/webp');

    // Update shop with Sprint 4 fields + pickupAddress
    const shopRes = await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        name: 'Shop Thời Trang A (Việt Hàn Style)',
        description: 'Thời trang cotton cao cấp.',
        policyAndPromotions: 'Đổi size miễn phí trong 7 ngày.',
        logoUrl: up.body.url,
        coverUrl: up.body.url,
        themeColor: '#e11d48',
        contactPhone: '0905111222',
        shippingChannels: { standardEnabled: true, expressEnabled: true },
        pickupAddress: {
          fullName: 'Kho Shop A',
          phone: '0905111222',
          addressLine: '470 Trần Đại Nghĩa, Ngũ Hành Sơn, Đà Nẵng',
          province: 'Đà Nẵng',
          lat: 15.97526,
          lng: 108.253227,
        },
      })
      .expect(200);

    expect(shopRes.body.logoUrl).toBe(up.body.url);
    expect(shopRes.body.themeColor).toBe('#e11d48');
    expect(shopRes.body.shippingChannels.expressEnabled).toBe(true);
    expect(shopRes.body.pickupAddress.province).toBe('Đà Nẵng');
  });

  it('DAC-32: saves Shop Decoration (max 8 blocks), syncs active Vouchers to policyAndPromotions, and exposes on public /catalog/shops/:shopId', async () => {
    // >8 blocks -> 400
    await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me/decoration')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        blocks: Array.from({ length: 9 }, (_, i) => ({
          id: `b-${i}`,
          type: 'PROMO_HIGHLIGHT',
          enabled: true,
        })),
      })
      .expect(400);

    // Valid decoration -> 200
    const decRes = await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me/decoration')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        themeColor: '#111827',
        blocks: [
          {
            id: 'blk-hero-1',
            type: 'HERO_BANNER',
            enabled: true,
            slides: [
              {
                imageUrl: 'https://example.com/banner.jpg',
                headline: 'BST Thu Đông 2026',
                caption: 'Cotton Compact thoáng mát',
                ctaLabel: 'Mua ngay',
              },
            ],
          },
          {
            id: 'blk-promo-1',
            type: 'PROMO_HIGHLIGHT',
            enabled: true,
            title: 'Mã giảm giá Shop A',
          },
        ],
      })
      .expect(200);

    expect(decRes.body.storefrontLayout.version).toBeGreaterThanOrEqual(1);
    expect(decRes.body.storefrontLayout.publishedAt).toBeTruthy();
    expect(decRes.body.storefrontLayout.blocks).toHaveLength(2);

    // Vouchers + auto-sync into policyAndPromotions
    const vouchRes = await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me/vouchers')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        vouchers: [
          {
            code: 'COOL10',
            title: 'Giảm 10% đơn từ 300k',
            discountType: 'PERCENT',
            discountValue: 10,
            maxDiscount: 50000,
            minOrderValue: 300000,
            isActive: true,
          },
          {
            code: 'OFFVOUCHER',
            title: 'Voucher tạm tắt',
            discountType: 'FIXED',
            discountValue: 20000,
            minOrderValue: 100000,
            isActive: false,
          },
        ],
      })
      .expect(200);

    expect(vouchRes.body.policyAndPromotions).toContain('COOL10');
    expect(vouchRes.body.policyAndPromotions).not.toContain('OFFVOUCHER');

    // Public storefront exposes active vouchers only + decoration + shopStats
    const pubShop = await request(app.getHttpServer())
      .get(`/api/v1/catalog/shops/${SHOP_A_ID}`)
      .expect(200);

    expect(pubShop.body.themeColor).toBe('#111827');
    expect(pubShop.body.storefrontLayout.blocks).toHaveLength(2);
    expect(pubShop.body.vouchers.map((v: { code: string }) => v.code)).toEqual([
      'COOL10',
    ]);
    expect(pubShop.body.shopStats).toBeDefined();
  });

  it('DAC-32: quick-updates Seller product (with cross-shop 403), batch-confirms orders (respecting D-022), and returns Dashboard Overview 7d/30d', async () => {
    // Cross-shop quick-update -> 403
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${PROD_A_ID}/quick-update`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ status: 'INACTIVE' })
      .expect(403);

    // Own shop quick-update -> 200
    const quRes = await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${PROD_A_ID}/quick-update`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        status: 'ACTIVE',
        variants: [{ id: VAR_A_ID, sellingPrice: 209000, stock: 22 }],
      })
      .expect(200);

    const updatedVar = quRes.body.variants.find(
      (v: { id: string }) => v.id === VAR_A_ID,
    );
    expect(updatedVar.sellingPrice).toBe(209000);
    expect(updatedVar.stock).toBe(22);

    // Create 1 COD order + 1 UNPAID VNPay order for Shop A, then batch-confirm
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 })
      .expect(200);
    const codCheckout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: `s4-cod-${Date.now()}`,
        paymentMethod: 'COD',
        shippingAddress: SHIPPING_ADDRESS_DN,
      })
      .expect(201);
    const codOrderId: string = codCheckout.body.orders[0].id;

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 })
      .expect(200);
    const vnpCheckout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: `s4-vnp-${Date.now()}`,
        paymentMethod: 'VNPAY_SANDBOX',
        shippingAddress: SHIPPING_ADDRESS_DN,
      })
      .expect(201);
    const vnpUnpaidOrderId: string = vnpCheckout.body.orders[0].id;

    const batchRes = await request(app.getHttpServer())
      .post('/api/v1/seller/orders/batch-confirm')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ orderIds: [codOrderId, vnpUnpaidOrderId] })
      .expect(200);

    expect(batchRes.body.confirmedIds).toEqual([codOrderId]);
    expect(batchRes.body.skipped).toHaveLength(1);
    expect(batchRes.body.skipped[0].orderId).toBe(vnpUnpaidOrderId);
    expect(String(batchRes.body.skipped[0].reason)).toContain('D-022');

    // Dashboard overview 7d & 30d
    const ov7 = await request(app.getHttpServer())
      .get('/api/v1/seller/dashboard/overview?days=7')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(ov7.body.shopId).toBe(SHOP_A_ID);
    expect(ov7.body.dailySeries).toHaveLength(7);
    expect(ov7.body.todoCounts).toBeDefined();
    expect(ov7.body.finance).toBeDefined();
    expect(ov7.body.operationalHealth).toBeDefined();

    const ov30 = await request(app.getHttpServer())
      .get('/api/v1/seller/dashboard/overview?days=30')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(ov30.body.dailySeries).toHaveLength(30);
  });

  it('DAC-33: scopes /seller/reviews to own shop, generates AI draft without publishing (BR-AH-05), and publishes human-approved reply to public Buyer API', async () => {
    // Seller A only sees Shop A reviews
    const listA = await request(app.getHttpServer())
      .get('/api/v1/seller/reviews?replyStatus=unreplied')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);

    expect(listA.body.items.length).toBeGreaterThanOrEqual(1);
    expect(
      listA.body.items.every((r: { id: string }) => r.id === REVIEW_A_ID),
    ).toBe(true);

    // Cross-shop RBAC: Seller B gets 403 on Shop A's review
    await request(app.getHttpServer())
      .post(`/api/v1/seller/reviews/${REVIEW_A_ID}/reply-draft`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .put(`/api/v1/seller/reviews/${REVIEW_A_ID}/reply-publish`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ replyText: 'Shop B hijack reply' })
      .expect(403);

    // Step 1: Generate AI draft -> saves ONLY draftText, publishedText remains null (BR-AH-05)
    const draftRes = await request(app.getHttpServer())
      .post(`/api/v1/seller/reviews/${REVIEW_A_ID}/reply-draft`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);

    expect(draftRes.body.draftText.length).toBeGreaterThan(10);
    expect(draftRes.body.sellerReply.publishedText).toBeNull();

    // Public Buyer API MUST NOT show unpublished draftText
    const pubBefore = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${PROD_A_ID}/reviews`)
      .expect(200);
    const revBefore = pubBefore.body.items.find(
      (r: { id: string }) => r.id === REVIEW_A_ID,
    );
    expect(revBefore.sellerReply).toBeNull();

    // Validation: <3 chars -> 400
    await request(app.getHttpServer())
      .put(`/api/v1/seller/reviews/${REVIEW_A_ID}/reply-publish`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ replyText: 'ok' })
      .expect(400);

    // Step 2: Human Seller approves & publishes reply -> visible on public Buyer API
    const approvedText =
      'Cảm ơn bạn đã góp ý! Shop A đã cập nhật bảng size chi tiết hơn và luôn hỗ trợ đổi size miễn phí trong 7 ngày.';
    const pubRes = await request(app.getHttpServer())
      .put(`/api/v1/seller/reviews/${REVIEW_A_ID}/reply-publish`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ replyText: approvedText })
      .expect(200);

    expect(pubRes.body.publishedText).toBe(approvedText);
    expect(pubRes.body.repliedAt).toBeTruthy();

    const pubAfter = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${PROD_A_ID}/reviews`)
      .expect(200);
    const revAfter = pubAfter.body.items.find(
      (r: { id: string }) => r.id === REVIEW_A_ID,
    );
    expect(revAfter.sellerReply.publishedText).toBe(approvedText);
    expect(revAfter.sellerReply.repliedAt).toBeTruthy();
  });

  it('Sprint 4 Integration: exposes Shop Vouchers on Cart and deducts voucherDiscount at Checkout (with minOrderValue & invalid code guard)', async () => {
    // 1. Add 2 units of PROD_A (209,000 * 2 = 418,000đ >= 300,000đ minOrderValue of COOL10)
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 2 })
      .expect(200);

    const shopAGroup = cartRes.body.shopGroups.find(
      (g: { shopId: string }) => g.shopId === SHOP_A_ID,
    );
    expect(shopAGroup).toBeDefined();
    expect(
      shopAGroup.availableVouchers.some(
        (v: { code: string }) => v.code === 'COOL10',
      ),
    ).toBe(true);
    expect(
      shopAGroup.availableVouchers.some(
        (v: { code: string }) => v.code === 'OFFVOUCHER',
      ),
    ).toBe(false);

    // 2. Inactive or invalid voucher code -> 400 BadRequest (stock must NOT be deducted)
    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: `s4-bad-voucher-${Date.now()}`,
        paymentMethod: 'COD',
        shippingAddress: SHIPPING_ADDRESS_DN,
        shopVouchers: { [SHOP_A_ID]: 'OFFVOUCHER' },
      })
      .expect(400);

    // 3. Valid voucher COOL10 (10% of 418,000 = 41,800đ)
    const okCheckout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: `s4-ok-voucher-${Date.now()}`,
        paymentMethod: 'COD',
        shippingAddress: SHIPPING_ADDRESS_DN,
        shopVouchers: { [SHOP_A_ID]: 'cool10' },
      })
      .expect(201);

    const createdOrd = okCheckout.body.orders[0];
    expect(createdOrd.goodsSubtotal).toBe(418000);
    expect(createdOrd.voucherCode).toBe('COOL10');
    expect(createdOrd.voucherDiscount).toBe(41800);
    expect(createdOrd.grandTotal).toBe(418000 - 41800 + createdOrd.shippingFee);
    expect(okCheckout.body.checkoutSession.totalDiscountAmount).toBe(41800);
    expect(okCheckout.body.checkoutSession.totalPayableAmount).toBe(
      createdOrd.grandTotal,
    );
  });
});
