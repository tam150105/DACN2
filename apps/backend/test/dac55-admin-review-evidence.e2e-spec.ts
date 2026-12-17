const atlas = process.env.DAC55_ATLAS_TEST === 'true';
if (atlas) {
  const uri = process.env.MONGODB_URI;
  if (!uri || !/^\/dac55_[a-f0-9]{8}$/.test(new URL(uri).pathname)) {
    throw new Error('DAC-55 requires a dedicated Atlas database named dac55_<8 hex characters>.');
  }
  process.env.ENABLE_DB = 'true';
  jest.setTimeout(30000);
}

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminReviewEvidenceService } from '../src/reviews/admin-review-evidence.service';

const path = '/api/v1/admin/review-evidence';
const productId = 'evidence-product';
const shopId = 'evidence-shop';
const buyerId = 'evidence-buyer';
const reviewId = 'evidence-original-review';
const orderId = 'evidence-order';
const orderItemId = 'evidence-order-line';
const oldAnalysisId = 'evidence-analysis-v1';

function review(_id: string, fields: Record<string, unknown> = {}) {
  return {
    _id, shopId, productId, buyerId, orderId, orderItemId,
    buyerDisplayName: 'Private customer name', rating: 5, content: 'Review body for the review screen',
    source: 'VERIFIED_PURCHASE', revision: 1, editCount: 0, isHiddenByAdmin: false,
    aiSummary: { status: 'COMPLETED', analysisId: oldAnalysisId },
    createdAt: new Date(),
    ...fields,
  };
}

function analysis(_id: string, target: string, fields: Record<string, unknown> = {}) {
  return {
    _id, reviewId: target, shopId, productId, rating: 5, revision: 1, isLatest: true,
    status: 'COMPLETED', modelVersion: 'bamibert-dac55-fixture',
    trustSignals: { spamProb: 0.86 }, credibilityWeight: 0.14,
    isSuspicious: true, suspicionReasons: ['Nội dung gần trùng', 'Review xuất hiện dồn dập'],
    aspects: [{ aspect: 'general_product', sentiment: 'POSITIVE', confidence: 0.91 }],
    clsEmbedding: [0.12, 0.34],
    ...fields,
  };
}

(atlas ? describe : describe.skip)('DAC-55 Admin review evidence on Atlas', () => {
  let app: INestApplication;
  let db: NonNullable<Connection['db']>;
  let jwt: JwtService;
  const api = () => request(app.getHttpServer());
  const auth = (sub: string, role: 'BUYER' | 'SELLER' | 'ADMIN') => ({
    Authorization: `Bearer ${jwt.sign({ sub, role, email: 'dac55@example.test', fullName: 'DAC-55 fixture' })}`,
  });
  const admin = () => auth('evidence-admin', 'ADMIN');

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
    db = mod.get<Connection>(getConnectionToken()).db!;
    if (!/^dac55_[a-f0-9]{8}$/.test(db.databaseName)) throw new Error('Unexpected Atlas test database.');
    jwt = mod.get(JwtService);
    const product = { _id: productId, category: 'SKINCARE' };
    const order = {
      _id: orderId, orderCode: 'DAC55-ORDER', checkoutSessionId: 'dac55-session', shopId, buyerId,
      orderStatus: 'COMPLETED',
      items: [orderItemId, 'imported-line', 'unmatched-line'].map((id) => ({ orderItemId: id, productId })),
      shippingAddress: { phone: '0000000000' },
    };
    await db.collection<typeof product>('products').insertOne(product);
    await db.collection<typeof order>('orders').insertOne(order);
    await db.collection<{ _id: string }>('reviews').insertMany([
      review(reviewId),
      review('imported-review', { source: 'CSV_IMPORT', orderItemId: 'imported-line', aiSummary: { status: 'COMPLETED', analysisId: 'imported-analysis' } }),
      review('seed-review', { source: 'SEED', orderId: 'seed-order', aiSummary: { status: 'PENDING', analysisId: null } }),
      review('unmatched-review', { buyerId: 'someone-else', orderItemId: 'unmatched-line', aiSummary: { status: 'FAILED', analysisId: 'failed-analysis' } }),
      review('negative-review', { source: 'CSV_IMPORT', orderId: '', orderItemId: '', rating: 1, aiSummary: { status: 'COMPLETED', analysisId: 'negative-analysis' } }),
      review('missing-analysis', { orderId: 'unknown-order', orderItemId: 'unknown-line', aiSummary: { status: 'COMPLETED', analysisId: 'missing-analysis-id' } }),
    ]);
    await db.collection<{ _id: string }>('review_analyses').insertMany([
      analysis(oldAnalysisId, reviewId),
      analysis('imported-analysis', 'imported-review', { trustSignals: { spamProb: 0.66 } }),
      analysis('failed-analysis', 'unmatched-review', { status: 'FAILED', trustSignals: { spamProb: 0 } }),
      analysis('negative-analysis', 'negative-review', {
        rating: 1, isSuspicious: false, suspicionReasons: [], trustSignals: { spamProb: 0.12 },
        aspects: [{ aspect: 'skin_reaction', sentiment: 'NEGATIVE', confidence: 0.98 }],
      }),
    ]);
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => { await app?.close(); });

  it('requires Admin and exposes only evidence fields from the matching completed order and revision', async () => {
    await api().get(`${path}/${reviewId}`).expect(401);
    await api().get(`${path}/${reviewId}`).set(auth(buyerId, 'BUYER')).expect(403);
    await api().get(`${path}/${reviewId}`).set(auth('evidence-seller', 'SELLER')).expect(403);
    const { body } = await api().get(`${path}/${reviewId}`).set(admin()).expect('Cache-Control', 'no-store').expect(200);
    expect(body).toEqual({
      reviewId, shopId, productId, revision: 1, currentRevision: 1, historical: false, rating: 5, priority: 'HIGH',
      purchase: { source: 'VERIFIED_PURCHASE', verification: 'VERIFIED', orderStatus: 'COMPLETED' },
      analysis: {
        status: 'COMPLETED', modelVersion: 'bamibert-dac55-fixture', isSuspicious: true, suspicionScore: 86,
        suspicionReasons: ['Nội dung gần trùng', 'Review xuất hiện dồn dập'],
        aspects: [{ aspect: 'general_product', sentiment: 'POSITIVE', confidence: 0.91 }],
      },
    });
  });

  it('distinguishes imports, demo data, missing orders, failed analysis and non-suspicious negative reviews', async () => {
    const get = async (id: string) => (await api().get(`${path}/${id}`).set(admin()).expect(200)).body;
    await expect(get('imported-review')).resolves.toMatchObject({
      purchase: { verification: 'IMPORTED', orderStatus: null }, priority: 'MEDIUM',
    });
    await expect(get('seed-review')).resolves.toMatchObject({
      purchase: { verification: 'SEEDED' }, priority: null, analysis: { status: 'PENDING', suspicionScore: null },
    });
    await expect(get('unmatched-review')).resolves.toMatchObject({
      purchase: { verification: 'UNVERIFIED', orderStatus: null },
      priority: null, analysis: { status: 'FAILED', isSuspicious: null, suspicionScore: null, suspicionReasons: [], aspects: [] },
    });
    await expect(get('missing-analysis')).resolves.toMatchObject({
      purchase: { verification: 'UNVERIFIED', orderStatus: null },
      priority: null, analysis: { status: 'UNAVAILABLE', suspicionScore: null },
    });
    await expect(get('negative-review')).resolves.toMatchObject({
      priority: 'LOW', analysis: { isSuspicious: false, aspects: [{ aspect: 'skin_reaction', sentiment: 'NEGATIVE' }] },
    });
    await expect(app.get(AdminReviewEvidenceService).getEvidence('negative-review')).resolves.toMatchObject({ priority: null });
  });

  it('rejects a stale revision while the buyer edit is waiting for new analysis and retains the old evidence as history', async () => {
    const { body: opened } = await api().get(`${path}/${reviewId}`).set(admin()).expect(200);
    let enterAi!: () => void;
    const aiEntered = new Promise<void>((resolve) => { enterAi = resolve; });
    let releaseAi!: () => void;
    const resumeAi = new Promise<void>((resolve) => { releaseAi = resolve; });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      enterAi();
      await resumeAi;
      return Response.json({
        modelVersion: 'bamibert-dac55-fixture',
        aspects: [{ aspect: 'skin_reaction', sentiment: 'NEGATIVE', confidence: 0.97 }],
        clsEmbedding: [], trustSignals: { spamProb: 0.1, maxSimilarity: 0.02 },
        credibilityWeight: 0.9, isSuspicious: false, suspicionReasons: [], latencyMs: 10,
      });
    });

    const edited = api().put(`/api/v1/reviews/${reviewId}`).set(auth(buyerId, 'BUYER'))
      .send({ rating: 1, content: 'Sáng hôm sau da đỏ và ngứa.' }).expect(200).then((result) => result);
    try {
      await Promise.race([aiEntered, edited.then(() => { throw new Error('Edit completed before reaching the AI gate.'); })]);
      const stale = await api().get(`${path}/${reviewId}`).query({ expectedRevision: opened.revision }).set(admin()).expect(409);
      expect(stale.body).toMatchObject({ code: 'REVIEW_REVISION_CHANGED', expectedRevision: 1, currentRevision: 2 });

      const pending = await api().get(`${path}/${reviewId}`).set(admin()).expect(200);
      expect(pending.body).toMatchObject({
        revision: 2, currentRevision: 2, rating: 1, priority: null,
        analysis: { status: 'PENDING', suspicionScore: null, suspicionReasons: [], aspects: [] },
      });
      const history = await api().get(`${path}/${reviewId}`).query({ revision: 1 }).set(admin()).expect(200);
      expect(history.body).toMatchObject({
        revision: 1, currentRevision: 2, historical: true, rating: 5, priority: null,
        analysis: { status: 'COMPLETED', isSuspicious: true, suspicionScore: 86 },
      });
    } finally {
      releaseAi();
      await edited;
    }

    const fresh = await api().get(`${path}/${reviewId}`).query({ expectedRevision: 2 }).set(admin()).expect(200);
    expect(fresh.body).toMatchObject({
      revision: 2, priority: 'LOW',
      analysis: { status: 'COMPLETED', suspicionScore: 10, isSuspicious: false, aspects: [{ aspect: 'skin_reaction', sentiment: 'NEGATIVE' }] },
    });
    const history = await api().get(`${path}/${reviewId}`).query({ revision: 1 }).set(admin()).expect(200);
    expect(history.body).toMatchObject({ historical: true, analysis: { status: 'COMPLETED', suspicionScore: 86 } });
  });
});
