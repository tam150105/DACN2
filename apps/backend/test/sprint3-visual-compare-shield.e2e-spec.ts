process.env.ENABLE_DB = 'false';
process.env.AI_SERVICE_URL = 'http://127.0.0.1:19999';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { IN_MEMORY_PRODUCTS } from '../src/database/in-memory-store';
import {
  aggregateProductReviewSummary,
  computeSkuShield,
} from '../src/reviews/trust-math.util';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const FASHION_PROD_1 = '11111111-1111-4111-8111-111111111101';
const LIPSTICK_PROD_1 = '11111111-2222-4222-8222-222222222201';

describe('Sprint 3 Comprehensive E2E: Visual Search, AI Compare, Zero-Leak & Smart SKU Shield (DAC-21/25/26/27)', () => {
  let app: INestApplication;
  let sellerToken: string;
  let secondFashionId: string;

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

    const p2 = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        category: 'FASHION',
        name: 'Áo Hoodie Nỉ Sprint 3 Test',
        description: 'Áo hoodie nỉ cotton dày dặn.',
        images: ['https://example.com/hoodie-s3.jpg'],
        status: 'ACTIVE',
        variants: [
          { skuCode: `HOODIE-S3-${Date.now()}`, sellingPrice: 279000, stock: 20 },
        ],
      })
      .expect(201);
    secondFashionId = p2.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Visual Search validates upload (400 on bad mime / >5MB) and returns ranked results with zero visualEmbedding leak', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .attach('image', Buffer.from('plain'), {
        filename: 'bad.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .field('category', 'FASHION')
      .attach('image', TINY_PNG, {
        filename: 'query.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(res.body.detection.bbox).toHaveLength(4);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) {
      expect(item.product.category).toBe('FASHION');
      expect(item.product).not.toHaveProperty('visualEmbedding');
      expect(item.product).not.toHaveProperty('visualEmbeddingModel');
      expect(item.similarityPercent).toBeGreaterThanOrEqual(0);
    }
  });

  it('Product Compare blocks cross-category (400) and succeeds for same-category with 7 radar axes + AI verdict', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1, LIPSTICK_PROD_1] })
      .expect(400);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/catalog/compare')
      .send({ productIds: [FASHION_PROD_1, secondFashionId] })
      .expect(200);

    expect(ok.body.category).toBe('FASHION');
    expect(ok.body.radarAxes).toHaveLength(7);
    expect(ok.body.products).toHaveLength(2);
    expect(ok.body.aiVerdict).toBeTruthy();
    for (const p of ok.body.products) {
      expect(p).not.toHaveProperty('visualEmbedding');
    }
  });

  it('never leaks visualEmbedding in public catalog endpoints even when populated', async () => {
    const p = IN_MEMORY_PRODUCTS.find((x) => x.id === FASHION_PROD_1)!;
    const prev = p.visualEmbedding;
    p.visualEmbedding = Array.from({ length: 512 }, () => 0.044);
    try {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/catalog/products/${FASHION_PROD_1}`)
        .expect(200);
      expect(res.body).not.toHaveProperty('visualEmbedding');
      expect(res.body).not.toHaveProperty('visualEmbeddingModel');
    } finally {
      p.visualEmbedding = prev;
    }
  });

  it('computes 2-state skuShield (SAFE vs WARNING when >=2 negatives on sensitive aspect) across categories (D-044)', () => {
    // 1. FASHION SAFE (<2 negative on size_fit, majority positive)
    const fashionSafe = aggregateProductReviewSummary(
      [
        {
          rating: 5,
          credibilityWeight: 0.95,
          isSuspicious: false,
          createdAt: new Date(),
          aspects: [{ aspect: 'size_fit', sentiment: 'POSITIVE' }],
        },
        {
          rating: 5,
          credibilityWeight: 0.9,
          isSuspicious: false,
          createdAt: new Date(),
          aspects: [{ aspect: 'size_fit', sentiment: 'POSITIVE' }],
        },
        {
          rating: 3,
          credibilityWeight: 0.9,
          isSuspicious: false,
          createdAt: new Date(),
          aspects: [{ aspect: 'size_fit', sentiment: 'NEGATIVE' }],
        },
      ],
      new Date(),
      'FASHION',
    );
    expect(fashionSafe.skuShield?.status).toBe('SAFE');
    expect(fashionSafe.skuShield?.affectedAspect).toBe('size_fit');
    expect(fashionSafe.skuShield?.positiveCount).toBe(2);
    expect(fashionSafe.skuShield?.negativeCount).toBe(1);
    expect(fashionSafe.skuShieldHint).toBeNull();

    // 2. FASHION WARNING (>=2 negative on size_fit)
    const fashionWarn = aggregateProductReviewSummary(
      [
        {
          rating: 2,
          credibilityWeight: 0.95,
          isSuspicious: false,
          createdAt: new Date(),
          aspects: [{ aspect: 'size_fit', sentiment: 'NEGATIVE' }],
        },
        {
          rating: 2,
          credibilityWeight: 0.92,
          isSuspicious: false,
          createdAt: new Date(),
          aspects: [{ aspect: 'size_fit', sentiment: 'NEGATIVE' }],
        },
      ],
      new Date(),
      'FASHION',
    );
    expect(fashionWarn.skuShield?.status).toBe('WARNING');
    expect(fashionWarn.skuShield?.affectedAspect).toBe('size_fit');
    expect(fashionWarn.skuShield?.negativeCount).toBe(2);
    expect(fashionWarn.skuShieldHint).toBe(fashionWarn.skuShield?.message);

    // 3. SKINCARE WARNING (>=2 negative on skin_reaction)
    const skinWarn = computeSkuShield(
      {
        skin_reaction: { positive: 1, neutral: 0, negative: 3 },
        price: { positive: 5, neutral: 0, negative: 0 },
      },
      'SKINCARE',
    );
    expect(skinWarn.status).toBe('WARNING');
    expect(skinWarn.affectedAspect).toBe('skin_reaction');
    expect(skinWarn.negativeCount).toBe(3);

    // 4. LIPSTICK SAFE
    const lipSafe = computeSkuShield(
      {
        lipstick_colour: { positive: 4, neutral: 0, negative: 0 },
      },
      'LIPSTICK',
    );
    expect(lipSafe.status).toBe('SAFE');
    expect(lipSafe.affectedAspect).toBe('lipstick_colour');
    expect(lipSafe.positiveCount).toBe(4);
  });
});
