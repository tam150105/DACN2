process.env.ENABLE_DB = 'false';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const SHOP_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
const SHOP_B_ID = 'bbbb2222-2222-4222-8222-222222222222';

describe('US-01 Auth, RBAC, Seller Shop/SKU & Optimistic Locking (e2e)', () => {
  let app: INestApplication;
  let sellerAToken: string;
  let sellerBToken: string;
  let buyerToken: string;
  let createdProductId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.fashion@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerAToken = loginA.body.accessToken;
    expect(loginA.body.user.role).toBe('SELLER');
    expect(loginA.body.user.shopId).toBe(SHOP_A_ID);

    const loginB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.beauty@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerBToken = loginB.body.accessToken;
    expect(loginB.body.user.shopId).toBe(SHOP_B_ID);

    const loginBuyer = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.demo@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    buyerToken = loginBuyer.body.accessToken;
    expect(loginBuyer.body.user.role).toBe('BUYER');
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated (401) and BUYER role (403) on /api/v1/seller/* endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/seller/products')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/seller/products')
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'hacker@vku.udn.vn',
        password: 'Password123!',
        fullName: 'Fake Admin',
        role: 'ADMIN',
      })
      .expect(403);
  });

  it('allows Seller A to update Shop A promotions (BR-CAT-01) and blocks cross-shop spoofing (403)', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        shopId: SHOP_B_ID,
        name: 'Hijack Shop B',
        policyAndPromotions: 'Free all',
      })
      .expect(403);

    const updateRes = await request(app.getHttpServer())
      .put('/api/v1/seller/shops/me')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        name: 'Shop Thời Trang A (Việt Hàn Style)',
        description: 'Thời trang nam nữ cotton chuẩn form.',
        policyAndPromotions:
          'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
      })
      .expect(200);

    expect(updateRes.body.id).toBe(SHOP_A_ID);
  });

  it('allows Seller A to create SKU and syncs ACTIVE product to Public Catalog', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        category: 'FASHION',
        name: 'Áo Polo Pique Thoáng Khí',
        description: 'Áo polo dệt mắt chim thoáng mát, đứng cổ.',
        variants: [
          {
            skuCode: 'POLO-NAVY-M',
            attributes: { color: 'Xanh Navy', size: 'M' },
            sellingPrice: 259000,
            stock: 30,
          },
        ],
      })
      .expect(201);

    createdProductId = createRes.body.id;
    expect(createRes.body.shopId).toBe(SHOP_A_ID);
    expect(createRes.body.version).toBe(1);
    expect(createRes.body.variants[0].sellingPrice).toBe(259000);

    const pubDetail = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${createdProductId}`)
      .expect(200);
    expect(pubDetail.body.name).toBe('Áo Polo Pique Thoáng Khí');
    expect(pubDetail.body).not.toHaveProperty('version');
  });

  it('enforces cross-shop isolation (403 Forbidden) when Seller B reads or edits Shop A product', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/seller/products/${createdProductId}`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .put(`/api/v1/seller/products/${createdProductId}`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({
        name: 'Tampered Name',
        version: 1,
      })
      .expect(403);
  });

  it('enforces optimistic locking version check (409 Conflict on stale version)', async () => {
    const okUpdate = await request(app.getHttpServer())
      .put(`/api/v1/seller/products/${createdProductId}`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        name: 'Áo Polo Pique Thoáng Khí v2',
        version: 1,
      })
      .expect(200);

    expect(okUpdate.body.version).toBe(2);

    await request(app.getHttpServer())
      .put(`/api/v1/seller/products/${createdProductId}`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        name: 'Stale Overwrite Attempt',
        version: 1,
      })
      .expect(409);
  });
});
