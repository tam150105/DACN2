process.env.ENABLE_DB = 'false';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const SHOP_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
const SHOP_B_ID = 'bbbb2222-2222-4222-8222-222222222222';
const INACTIVE_PRODUCT_ID = '11111111-1111-4111-8111-111111111199';

describe('US-02 Public Catalog & Visibility Isolation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function assertPublicShapeOnly(payload: unknown) {
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('ownerId');
  }

  it('GET /api/v1/catalog/products returns ACTIVE products across 3 categories and hides INACTIVE products', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(3);

    const categories = res.body.map((p: { category: string }) => p.category);
    expect(categories).toEqual(
      expect.arrayContaining(['FASHION', 'LIPSTICK', 'SKINCARE']),
    );

    const ids = res.body.map((p: { id: string }) => p.id);
    expect(ids).not.toContain(INACTIVE_PRODUCT_ID);

    for (const product of res.body) {
      expect(product).not.toHaveProperty('version');
      for (const variant of product.variants) {
        expect(variant).toHaveProperty('id');
        expect(variant).toHaveProperty('skuCode');
        expect(variant).toHaveProperty('attributes');
        expect(variant).toHaveProperty('sellingPrice');
        expect(variant).toHaveProperty('stock');
        expect(variant).not.toHaveProperty('version');
      }
    }

    assertPublicShapeOnly(res.body);
  });

  it('filters by category (FASHION, LIPSTICK, SKINCARE) and rejects invalid category with 400', async () => {
    const fashionRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products?category=FASHION')
      .expect(200);
    expect(fashionRes.body.length).toBeGreaterThanOrEqual(1);
    assertPublicShapeOnly(fashionRes.body);

    const lipstickRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products?category=LIPSTICK')
      .expect(200);
    expect(lipstickRes.body).toHaveLength(1);
    expect(lipstickRes.body[0].name).toContain('Velvet Tint');

    const skincareRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products?category=SKINCARE')
      .expect(200);
    expect(skincareRes.body).toHaveLength(1);
    expect(skincareRes.body[0].name).toContain('Serum');

    await request(app.getHttpServer())
      .get('/api/v1/catalog/products?category=INVALID')
      .expect(400);
  });

  it('searches by keyword q and filters consistently by shopId for Shop B', async () => {
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products?q=Serum')
      .expect(200);
    expect(searchRes.body).toHaveLength(1);
    expect(searchRes.body[0].variants[0].skuCode).toBe('SERUM-B5-30ML');

    const shopBRes = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products?shopId=${SHOP_B_ID}`)
      .expect(200);
    expect(shopBRes.body).toHaveLength(2);
    expect(
      shopBRes.body.every((p: { shopId: string }) => p.shopId === SHOP_B_ID),
    ).toBe(true);
  });

  it('returns product detail & shop detail cleanly, and 404 for INACTIVE or unknown IDs', async () => {
    const detailRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products/11111111-1111-4111-8111-111111111101')
      .expect(200);
    expect(detailRes.body.variants).toHaveLength(2);
    expect(Array.isArray(detailRes.body.images)).toBe(true);
    assertPublicShapeOnly(detailRes.body);

    await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${INACTIVE_PRODUCT_ID}`)
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/v1/catalog/products/00000000-0000-0000-0000-000000000000')
      .expect(404);

    const shopsRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/shops')
      .expect(200);
    expect(shopsRes.body).toHaveLength(2);

    const shopARes = await request(app.getHttpServer())
      .get(`/api/v1/catalog/shops/${SHOP_A_ID}`)
      .expect(200);
    expect(shopARes.body.shopName).toContain('Shop Thời Trang A');
    expect(shopARes.body.products.length).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .get('/api/v1/catalog/shops/00000000-0000-0000-0000-000000000000')
      .expect(404);
  });
});
