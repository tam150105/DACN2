process.env.ENABLE_DB = 'false';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const SHOP_A_ID = 'aaaa1111-1111-4111-8111-111111111111'; // Đà Nẵng
const SHOP_B_ID = 'bbbb2222-2222-4222-8222-222222222222'; // TP. Hồ Chí Minh

const PROD_A_ID = '11111111-1111-4111-8111-111111111101';
const VAR_A_ID = '22222222-1111-4111-8111-111111111101'; // 199,000đ, stock 25, 250g

const PROD_B_ID = '11111111-2222-4222-8222-222222222201';
const VAR_B_ID = '22222222-2222-4222-8222-222222222201'; // 245,000đ, stock 40, 80g

const PROD_INACTIVE_ID = '11111111-1111-4111-8111-111111111199';
const VAR_INACTIVE_ID = '22222222-1111-4111-8111-111111111199';

describe('DAC-12: Multi-Shop Cart & Shopee 2-Channel Shipping + Goong Map (e2e)', () => {
  let app: INestApplication;
  let buyerToken: string;
  let sellerToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const buyerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.demo@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    buyerToken = buyerLogin.body.accessToken;

    const sellerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.fashion@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerToken = sellerLogin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Multi-Shop Cart (/api/v1/cart)', () => {
    it('enforces BUYER auth & RBAC on /api/v1/cart', async () => {
      await request(app.getHttpServer()).get('/api/v1/cart').expect(401);
      await request(app.getHttpServer())
        .get('/api/v1/cart')
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(403);
    });

    it('adds SKUs from 2 different shops, groups by shopId, and computes live subtotals/weights', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 2 })
        .expect(200);

      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ productId: PROD_B_ID, variantId: VAR_B_ID, quantity: 1 })
        .expect(200);

      expect(res.body.shopGroups).toHaveLength(2);
      expect(res.body.totalItems).toBe(3);
      expect(res.body.selectedItemCount).toBe(3);
      expect(res.body.selectedGoodsSubtotal).toBe(2 * 199000 + 245000);

      const groupA = res.body.shopGroups.find(
        (g: { shopId: string }) => g.shopId === SHOP_A_ID,
      );
      expect(groupA).toBeDefined();
      expect(groupA.selectedWeightGrams).toBe(500);
      expect(groupA.items[0].isAvailable).toBe(true);
    });

    it('rejects INACTIVE products and quantities exceeding stock', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          productId: PROD_INACTIVE_ID,
          variantId: VAR_INACTIVE_ID,
          quantity: 1,
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 999 })
        .expect(400);
    });

    it('updates item selection/quantity and removes item cleanly', async () => {
      const toggleRes = await request(app.getHttpServer())
        .patch(`/api/v1/cart/items/${VAR_B_ID}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ selected: false })
        .expect(200);

      expect(toggleRes.body.selectedGoodsSubtotal).toBe(2 * 199000);
      expect(toggleRes.body.selectedItemCount).toBe(2);

      const qtyRes = await request(app.getHttpServer())
        .patch(`/api/v1/cart/items/${VAR_A_ID}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ quantity: 3 })
        .expect(200);

      expect(qtyRes.body.selectedGoodsSubtotal).toBe(3 * 199000);

      const delRes = await request(app.getHttpServer())
        .delete(`/api/v1/cart/items/${VAR_B_ID}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .expect(200);

      expect(delRes.body.shopGroups).toHaveLength(1);
      expect(delRes.body.totalItems).toBe(3);
    });
  });

  describe('Goong Places & Shopee 2-Channel Shipping Quote (/api/v1/shipping)', () => {
    it('returns address predictions and resolves geocode by placeId and GPS lat/lng', async () => {
      const autoRes = await request(app.getHttpServer())
        .get('/api/v1/shipping/places/autocomplete')
        .query({ q: 'Đà Nẵng' })
        .expect(200);

      expect(Array.isArray(autoRes.body.predictions)).toBe(true);
      expect(autoRes.body.predictions.length).toBeGreaterThan(0);

      const geoById = await request(app.getHttpServer())
        .get('/api/v1/shipping/places/geocode')
        .query({ placeId: 'fallback-dn-cau-rong' })
        .expect(200);

      expect(geoById.body.province).toBe('Đà Nẵng');
      expect(typeof geoById.body.lat).toBe('number');
      expect(typeof geoById.body.lng).toBe('number');

      const geoByGps = await request(app.getHttpServer())
        .get('/api/v1/shipping/places/geocode')
        .query({ lat: '10.773156', lng: '106.701092' })
        .expect(200);

      expect(geoByGps.body.province).toBe('TP. Hồ Chí Minh');

      await request(app.getHttpServer())
        .get('/api/v1/shipping/places/geocode')
        .expect(400);
    });

    it('quotes STANDARD (63-province + volumetric) & EXPRESS_2H (<=25km same-province) per shop', async () => {
      // Destination: Cầu Rồng, Đà Nẵng (~12km from Shop A in Đà Nẵng, ~600+km from Shop B in TP.HCM)
      const res = await request(app.getHttpServer())
        .post('/api/v1/shipping/quote')
        .send({
          destinationAddress: {
            province: 'TP. Đà Nẵng',
            addressLine: '02 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
            lat: 16.061102,
            lng: 108.227585,
          },
          shopItems: [
            {
              shopId: SHOP_A_ID,
              totalWeightGrams: 300,
              // Volumetric: 30*20*15/6000 = 1.5kg -> 1500g -> 18,000 + 2,500 = 20,500đ
              dimensionsCm: { length: 30, width: 20, height: 15 },
            },
            {
              shopId: SHOP_B_ID,
              totalWeightGrams: 1600, // INTER_REGION: 27,000 + 2*5,000 = 37,000đ
            },
          ],
        })
        .expect(200);

      expect(res.body.quotes).toHaveLength(2);

      const quoteA = res.body.quotes.find(
        (q: { shopId: string }) => q.shopId === SHOP_A_ID,
      );
      expect(quoteA.shippingZone).toBe('SAME_PROVINCE');
      expect(quoteA.billableWeightGrams).toBe(1500);
      expect(quoteA.channels.STANDARD.fee).toBe(20500);
      expect(quoteA.channels.EXPRESS_2H.eligible).toBe(true);
      expect(quoteA.channels.EXPRESS_2H.fee).toBeGreaterThanOrEqual(16000);
      expect(quoteA.distanceKm).toBeLessThanOrEqual(25);
      expect(quoteA.routePolyline.length).toBeGreaterThan(0);

      const quoteB = res.body.quotes.find(
        (q: { shopId: string }) => q.shopId === SHOP_B_ID,
      );
      expect(quoteB.shippingZone).toBe('INTER_REGION');
      expect(quoteB.channels.STANDARD.fee).toBe(37000);
      expect(quoteB.channels.EXPRESS_2H.eligible).toBe(false);
      expect(quoteB.channels.EXPRESS_2H.fee).toBeNull();
      expect(quoteB.channels.EXPRESS_2H.ineligibleReason).toBeTruthy();
    });

    it('blocks EXPRESS_2H when SAME_PROVINCE distance exceeds 25km', async () => {
      // Bà Nà Hills (~28km straight -> ~35km road distance from VKU Ngũ Hành Sơn)
      const res = await request(app.getHttpServer())
        .post('/api/v1/shipping/quote')
        .send({
          destinationAddress: {
            province: 'Đà Nẵng',
            lat: 15.997735,
            lng: 107.988103,
          },
          shopItems: [{ shopId: SHOP_A_ID, totalWeightGrams: 500 }],
        })
        .expect(200);

      const quoteA = res.body.quotes[0];
      expect(quoteA.shippingZone).toBe('SAME_PROVINCE');
      expect(quoteA.distanceKm).toBeGreaterThan(25);
      expect(quoteA.channels.STANDARD.fee).toBe(18000);
      expect(quoteA.channels.EXPRESS_2H.eligible).toBe(false);
      expect(quoteA.channels.EXPRESS_2H.fee).toBeNull();
      expect(quoteA.channels.EXPRESS_2H.ineligibleReason).toContain('25 km');
    });
  });
});
