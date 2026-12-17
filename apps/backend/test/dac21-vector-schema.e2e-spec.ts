process.env.ENABLE_DB = 'false';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { IN_MEMORY_PRODUCTS } from '../src/database/in-memory-store';
import { ProductSchema } from '../src/database/schemas/product-variant.schema';

describe('DAC-21: Product visualEmbedding 512d, skuShield Schema & Zero-Leak Guard (e2e)', () => {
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

  it('defines visualEmbedding and visualEmbeddingModel with select: false on ProductSchema', () => {
    const embPath = ProductSchema.path('visualEmbedding') as {
      options?: { select?: boolean };
    };
    const modelPath = ProductSchema.path('visualEmbeddingModel') as {
      options?: { select?: boolean };
    };

    expect(embPath).toBeDefined();
    expect(embPath.options?.select).toBe(false);

    expect(modelPath).toBeDefined();
    expect(modelPath.options?.select).toBe(false);
  });

  it('defines skuShield 2-state subdocument alongside skuShieldHint on ProductReviewSummarySchema', () => {
    const reviewSummaryPath = ProductSchema.path('reviewSummary') as {
      schema?: { path: (p: string) => unknown };
    };
    expect(reviewSummaryPath?.schema?.path('skuShield')).toBeDefined();
    expect(reviewSummaryPath?.schema?.path('skuShieldHint')).toBeDefined();
  });

  it('never leaks visualEmbedding or visualEmbeddingModel in GET /api/v1/catalog/products or detail', async () => {
    const activeProduct = IN_MEMORY_PRODUCTS.find((p) => p.status === 'ACTIVE')!;
    const prevEmb = activeProduct.visualEmbedding;
    const prevModel = activeProduct.visualEmbeddingModel;

    // Inject a 512-dim vector into the stored product record to verify public DTO strips it
    activeProduct.visualEmbedding = Array.from({ length: 512 }, (_, i) =>
      Number(((i % 10) / 10).toFixed(3)),
    );
    activeProduct.visualEmbeddingModel = 'yolov8n+clip-vit-base-patch32';

    try {
      const listRes = await request(app.getHttpServer())
        .get('/api/v1/catalog/products')
        .expect(200);

      const items = Array.isArray(listRes.body)
        ? listRes.body
        : listRes.body.items ?? [];
      expect(items.length).toBeGreaterThan(0);

      for (const item of items) {
        expect(item).not.toHaveProperty('visualEmbedding');
        expect(item).not.toHaveProperty('visualEmbeddingModel');
      }

      const detailRes = await request(app.getHttpServer())
        .get(`/api/v1/catalog/products/${activeProduct.id}`)
        .expect(200);

      expect(detailRes.body).not.toHaveProperty('visualEmbedding');
      expect(detailRes.body).not.toHaveProperty('visualEmbeddingModel');
    } finally {
      activeProduct.visualEmbedding = prevEmb;
      activeProduct.visualEmbeddingModel = prevModel;
    }
  });
});
