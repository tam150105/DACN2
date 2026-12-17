process.env.ENABLE_DB = 'false';
process.env.AI_SERVICE_URL = 'http://127.0.0.1:19999';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const FASHION_PROD_1 = '11111111-1111-4111-8111-111111111101';
const LIPSTICK_PROD_1 = '11111111-2222-4222-8222-222222222201';
const SKINCARE_PROD_1 = '11111111-3333-4333-8333-333333333301';

describe('DAC-26: Product Compare (Same-Category 2-3 Products + AI Verdict) (e2e)', () => {
  let app: INestApplication;
  let sellerToken: string;
  let fashionProd2: string;
  let fashionProd3: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.fashion@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerToken = login.body.accessToken;

    // Create 2 more ACTIVE FASHION products so we can test 2-product & 3-product comparison
    const p2 = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        category: 'FASHION',
        name: 'Áo Polo Thể Thao Thoáng Khí',
        description: 'Áo polo co giãn 4 chiều, phù hợp mặc đi làm & đi chơi.',
        status: 'ACTIVE',
        variants: [
          { skuCode: `POLO-CMP-${Date.now()}-1`, sellingPrice: 259000, stock: 30 },
        ],
      })
      .expect(201);
    fashionProd2 = p2.body.id;

    const p3 = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        category: 'FASHION',
        name: 'Áo Sơ Mi Linen Form Relaxed',
        description: 'Chất liệu linen tự nhiên thoáng mát.',
        status: 'ACTIVE',
        variants: [
          { skuCode: `LINEN-CMP-${Date.now()}-2`, sellingPrice: 329000, stock: 12 },
        ],
      })
      .expect(201);
    fashionProd3 = p3.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects 1 product, >3 products, and cross-category comparisons with 400 (D-043)', async () => {
    // 1 product -> 400
    await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1] })
      .expect(400);

    // 4 products -> 400
    await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({
        productIds: [FASHION_PROD_1, fashionProd2, fashionProd3, LIPSTICK_PROD_1],
      })
      .expect(400);

    // Cross-category (FASHION + LIPSTICK) -> 400 with clear Vietnamese error
    const crossRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1, LIPSTICK_PROD_1] })
      .expect(400);

    expect(String(crossRes.body.message)).toContain('CÙNG NGÀNH HÀNG');

    // Cross-category (LIPSTICK + SKINCARE) -> 400
    await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [LIPSTICK_PROD_1, SKINCARE_PROD_1] })
      .expect(400);
  });

  it('compares 2 and 3 same-category products with 7 radar axes, price/stock metrics, and AI verdict', async () => {
    const res2 = await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1, fashionProd2] })
      .expect(200);

    expect(res2.body.category).toBe('FASHION');
    expect(res2.body.radarAxes).toEqual([
      'fabric',
      'size_fit',
      'fashion_design',
      'fashion_style',
      'price',
      'shipping',
      'packing',
    ]);
    expect(res2.body.products).toHaveLength(2);
    expect(typeof res2.body.aiVerdict).toBe('string');
    expect(res2.body.aiVerdict.length).toBeGreaterThan(10);
    expect(Array.isArray(res2.body.aiHighlights)).toBe(true);
    expect(res2.body.aiHighlights.length).toBeGreaterThan(0);

    for (const p of res2.body.products) {
      expect(typeof p.minPrice).toBe('number');
      expect(typeof p.maxPrice).toBe('number');
      expect(typeof p.totalStock).toBe('number');
      expect(p.radarScores).toBeDefined();
      expect(p).not.toHaveProperty('visualEmbedding');
    }

    // 3 same-category products
    const res3 = await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1, fashionProd2, fashionProd3] })
      .expect(200);

    expect(res3.body.products).toHaveLength(3);
    expect(res3.body.category).toBe('FASHION');
  });
});
