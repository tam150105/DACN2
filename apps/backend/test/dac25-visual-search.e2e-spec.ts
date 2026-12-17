process.env.ENABLE_DB = 'false';
process.env.AI_SERVICE_URL = 'http://127.0.0.1:19999';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { IN_MEMORY_PRODUCTS } from '../src/database/in-memory-store';

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

describe('DAC-25: Visual Search (Atlas $vectorSearch / Fallback) & Seller Auto-Embed (e2e)', () => {
  let app: INestApplication;
  let sellerToken: string;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects missing file, non-image MIME types, and files exceeding 5MB with 400', async () => {
    // Missing file
    await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .expect(400);

    // Invalid MIME (text/plain)
    await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .attach('image', Buffer.from('not an image'), {
        filename: 'evil.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    // Exceeding 5MB (5.2MB)
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 200_000, 0xff);
    await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .attach('image', oversized, {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);
  });

  it('returns ranked ACTIVE products with detection, similarityPercent/Score, filters, and zero visualEmbedding leak', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/catalog/visual-search')
      .field('category', 'FASHION')
      .field('maxPrice', '250000')
      .field('limit', '5')
      .attach('image', TINY_PNG, {
        filename: 'shirt.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(res.body.detection).toBeDefined();
    expect(Array.isArray(res.body.detection.bbox)).toBe(true);
    expect(res.body.detection.bbox).toHaveLength(4);
    expect(typeof res.body.latencyMs).toBe('number');
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.items.length).toBeGreaterThan(0);

    for (const item of res.body.items) {
      expect(typeof item.similarityPercent).toBe('number');
      expect(item.similarityPercent).toBeGreaterThanOrEqual(0);
      expect(item.similarityPercent).toBeLessThanOrEqual(100);
      expect(item.similarityScore).toBe(item.similarityPercent);
      expect(item.product.category).toBe('FASHION');
      expect(item.product).not.toHaveProperty('visualEmbedding');
      expect(item.product).not.toHaveProperty('visualEmbeddingModel');
      const minPrice = Math.min(
        ...item.product.variants.map((v: { sellingPrice: number }) => v.sellingPrice),
      );
      expect(minPrice).toBeLessThanOrEqual(250000);
    }
  });

  it('auto-embeds product image asynchronously without blocking Seller product creation', async () => {
    const skuCode = `VISUAL-AUTO-${Date.now()}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        category: 'FASHION',
        name: 'Áo Polo Test Auto Embed DAC-25',
        description: 'Sản phẩm test tự động tạo visualEmbedding 512d.',
        images: ['https://example.com/polo-test.jpg'],
        status: 'ACTIVE',
        variants: [{ skuCode, sellingPrice: 229000, stock: 10 }],
      })
      .expect(201);

    const createdId: string = createRes.body.id;
    // Wait briefly for non-blocking background embed hook to finish
    await new Promise((r) => setTimeout(r, 150));

    const memProd = IN_MEMORY_PRODUCTS.find((p) => p.id === createdId);
    expect(memProd).toBeDefined();
    expect(Array.isArray(memProd?.visualEmbedding)).toBe(true);
    expect(memProd?.visualEmbedding).toHaveLength(512);
    expect(memProd?.visualEmbeddingModel).toBeTruthy();
  });
});
