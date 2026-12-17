process.env.ENABLE_DB = 'false';

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  IN_MEMORY_ORDERS,
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
} from '../src/database/in-memory-store';
import { OrdersService } from '../src/orders/orders.service';
import { buildSignedVnpayReturnQuery } from '../src/orders/vnpay.util';

const SHOP_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
const SHOP_B_ID = 'bbbb2222-2222-4222-8222-222222222222';

const PROD_A_ID = '11111111-1111-4111-8111-111111111101';
const VAR_A_ID = '22222222-1111-4111-8111-111111111101';

const PROD_B_ID = '11111111-2222-4222-8222-222222222201';
const VAR_B_ID = '22222222-2222-4222-8222-222222222201';

const SHIPPING_ADDRESS_DN = {
  fullName: 'Nguyễn Văn Tâm',
  phone: '0905123456',
  addressLine: '02 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
  province: 'Đà Nẵng',
  lat: 16.061102,
  lng: 108.227585,
};

describe('DAC-13: Split-Shop Checkout, VNPay Sandbox (HMAC-SHA512) & Order State Machine (e2e)', () => {
  let app: INestApplication;
  let ordersService: OrdersService;
  let buyerToken: string;
  let sellerAToken: string;
  let sellerBToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    ordersService = moduleFixture.get(OrdersService);

    const loginBuyer = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'buyer.demo@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    buyerToken = loginBuyer.body.accessToken;

    const loginSellerA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.fashion@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerAToken = loginSellerA.body.accessToken;

    const loginSellerB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'seller.beauty@vku.udn.vn', password: 'Password123!' })
      .expect(200);
    sellerBToken = loginSellerB.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('splits multi-shop COD checkout into 1 order per shop and enforces idempotencyKey', async () => {
    const prodA = IN_MEMORY_PRODUCTS.find((p) => p.id === PROD_A_ID)!;
    const initialStockA = prodA.variants.find((v) => v.id === VAR_A_ID)!.stock;

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_B_ID, variantId: VAR_B_ID, quantity: 1 })
      .expect(200);

    const idemKey = `idem-cod-${Date.now()}`;
    const res1 = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: idemKey,
        paymentMethod: 'COD',
        shippingAddress: SHIPPING_ADDRESS_DN,
        shopChannels: {
          [SHOP_A_ID]: 'EXPRESS_2H',
          [SHOP_B_ID]: 'STANDARD',
        },
      })
      .expect(201);

    expect(res1.body.orders).toHaveLength(2);
    expect(res1.body.failedShops).toHaveLength(0);
    expect(res1.body.paymentUrl).toBeNull();

    const orderA = res1.body.orders.find(
      (o: { shopId: string }) => o.shopId === SHOP_A_ID,
    );
    const orderB = res1.body.orders.find(
      (o: { shopId: string }) => o.shopId === SHOP_B_ID,
    );
    expect(orderA.shippingChannel).toBe('EXPRESS_2H');
    expect(orderB.shippingChannel).toBe('STANDARD');
    expect(orderA.routePolyline.length).toBeGreaterThan(0);

    // Stock deducted once
    expect(prodA.variants.find((v) => v.id === VAR_A_ID)!.stock).toBe(
      initialStockA - 1,
    );

    // Calling checkout again with same idempotencyKey returns existing session without re-deducting stock
    const res2 = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: idemKey,
        paymentMethod: 'COD',
        shippingAddress: SHIPPING_ADDRESS_DN,
      })
      .expect(201);

    expect(res2.body.checkoutSession.id).toBe(res1.body.checkoutSession.id);
    expect(prodA.variants.find((v) => v.id === VAR_A_ID)!.stock).toBe(
      initialStockA - 1,
    );

    // Buyer cancels Shop B order while PENDING_CONFIRM -> restores stock once
    const prodB = IN_MEMORY_PRODUCTS.find((p) => p.id === PROD_B_ID)!;
    const stockBBeforeCancel = prodB.variants.find((v) => v.id === VAR_B_ID)!.stock;

    const cancelRes = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderB.id}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(200);
    expect(cancelRes.body.orderStatus).toBe('CANCELLED');
    expect(prodB.variants.find((v) => v.id === VAR_B_ID)!.stock).toBe(
      stockBBeforeCancel + 1,
    );

    // Second cancel attempt is blocked (400) so stock is never restored twice
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderB.id}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(400);
    expect(prodB.variants.find((v) => v.id === VAR_B_ID)!.stock).toBe(
      stockBBeforeCancel + 1,
    );
  });

  it('allows partial checkout when 1 shop goes out of stock (D-014)', async () => {
    const prodB = IN_MEMORY_PRODUCTS.find((p) => p.id === PROD_B_ID)!;
    const varB = prodB.variants.find((v) => v.id === VAR_B_ID)!;
    const savedStockB = varB.stock;

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_B_ID, variantId: VAR_B_ID, quantity: 1 })
      .expect(200);

    // Simulate Shop B selling out right before checkout
    varB.stock = 0;

    try {
      const res = await request(app.getHttpServer())
        .post('/api/v1/orders/checkout')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          idempotencyKey: `idem-partial-${Date.now()}`,
          paymentMethod: 'COD',
          shippingAddress: SHIPPING_ADDRESS_DN,
        })
        .expect(201);

      expect(res.body.orders).toHaveLength(1);
      expect(res.body.orders[0].shopId).toBe(SHOP_A_ID);
      expect(res.body.failedShops).toHaveLength(1);
      expect(res.body.failedShops[0].shopId).toBe(SHOP_B_ID);
      expect(res.body.checkoutSession.totalPayableAmount).toBe(
        res.body.orders[0].grandTotal,
      );
    } finally {
      varB.stock = savedStockB;
      await request(app.getHttpServer())
        .delete(`/api/v1/cart/items/${VAR_B_ID}`)
        .set('Authorization', `Bearer ${buyerToken}`);
    }
  });

  it('enforces VNPay HMAC-SHA512, D-022 seller lock on UNPAID, D-021 retry, and full order lifecycle', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 })
      .expect(200);

    const checkoutRes = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: `idem-vnpay-${Date.now()}`,
        paymentMethod: 'VNPAY_SANDBOX',
        shippingAddress: SHIPPING_ADDRESS_DN,
      })
      .expect(201);

    expect(checkoutRes.body.paymentUrl).toContain(
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    );
    expect(checkoutRes.body.paymentUrl).toContain('vnp_SecureHash=');
    expect(checkoutRes.body.paymentUrl).toContain('vnp_IpAddr=127.0.0.1');
    expect(checkoutRes.body.paymentUrl).not.toContain('%3A%3A1');

    const sessionId: string = checkoutRes.body.checkoutSession.id;
    const firstTxnRef: string = checkoutRes.body.checkoutSession.vnpTxnRef;
    const amountVnd: number = checkoutRes.body.checkoutSession.totalPayableAmount;
    const orderId: string = checkoutRes.body.orders[0].id;
    const orderCountBeforeRetry = IN_MEMORY_ORDERS.length;

    // 1. Tampered VNPay signature is rejected (400)
    await request(app.getHttpServer())
      .get('/api/v1/orders/vnpay-return')
      .query({
        vnp_TxnRef: firstTxnRef,
        vnp_ResponseCode: '00',
        vnp_Amount: String(amountVnd * 100),
        vnp_SecureHash: 'tampered_invalid_signature_0000',
      })
      .expect(400);

    // 2. Failed VNPay callback via sandbox simulator (code 24) keeps order UNPAID (D-021)
    const failSimRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/checkout-sessions/${sessionId}/simulate-vnpay`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ outcome: 'FAILED' })
      .expect(200);
    expect(failSimRes.body.paid).toBe(false);
    expect(failSimRes.body.paymentStatus).toBe('UNPAID');

    // Direct signed callback check (code 24) also keeps order UNPAID (D-021)
    const failedQuery = buildSignedVnpayReturnQuery({
      txnRef: firstTxnRef,
      amountVnd,
      responseCode: '24',
    });
    const failRes = await request(app.getHttpServer())
      .get('/api/v1/orders/vnpay-return')
      .query(failedQuery)
      .expect(200);
    expect(failRes.body.paid).toBe(false);
    expect(failRes.body.paymentStatus).toBe('UNPAID');

    // 3. D-022: Seller A is BLOCKED (400) from confirming UNPAID VNPay order
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(400);

    // Cross-shop isolation: Seller B gets 403 on Shop A's order
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .expect(403);

    // 4. D-021: Buyer retries payment -> reuses existing order (no duplicate order)
    const retryRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/checkout-sessions/${sessionId}/retry-payment`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(200);
    expect(retryRes.body.vnpTxnRef).not.toBe(firstTxnRef);
    expect(retryRes.body.orderIds).toEqual([orderId]);
    expect(IN_MEMORY_ORDERS.length).toBe(orderCountBeforeRetry);

    // 5. Tampered/mismatched amount even with signed query is rejected (400), and valid callback (00) marks PAID
    const badAmountQuery = buildSignedVnpayReturnQuery({
      txnRef: retryRes.body.vnpTxnRef,
      amountVnd: Math.max(1000, amountVnd - 1000),
      responseCode: '00',
    });
    await request(app.getHttpServer())
      .get('/api/v1/orders/vnpay-return')
      .query(badAmountQuery)
      .expect(400);

    const okQuery = buildSignedVnpayReturnQuery({
      txnRef: retryRes.body.vnpTxnRef,
      amountVnd,
      responseCode: '00',
    });
    const okRes = await request(app.getHttpServer())
      .get('/api/v1/orders/vnpay-return')
      .query(okQuery)
      .expect(200);
    expect(okRes.body.paid).toBe(true);
    expect(okRes.body.paymentStatus).toBe('PAID');

    // Late failed callback must NOT downgrade an already PAID session
    const lateFailQuery = buildSignedVnpayReturnQuery({
      txnRef: retryRes.body.vnpTxnRef,
      amountVnd,
      responseCode: '24',
    });
    const lateFailRes = await request(app.getHttpServer())
      .get('/api/v1/orders/vnpay-return')
      .query(lateFailQuery)
      .expect(200);
    expect(lateFailRes.body.paid).toBe(true);
    expect(lateFailRes.body.paymentStatus).toBe('PAID');

    // 6. Seller A lists own orders, confirms, and ships
    const sellerOrders = await request(app.getHttpServer())
      .get('/api/v1/seller/orders')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(
      sellerOrders.body.every((o: { shopId: string }) => o.shopId === SHOP_A_ID),
    ).toBe(true);

    const confirmed = await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(confirmed.body.orderStatus).toBe('CONFIRMED');

    const shipped = await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/ship`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(shipped.body.orderStatus).toBe('SHIPPING');

    // 7. Buyer confirms received -> COMPLETED (BUYER_CONFIRMED)
    const completed = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/confirm-received`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(200);
    expect(completed.body.orderStatus).toBe('COMPLETED');
    expect(completed.body.completionSource).toBe('BUYER_CONFIRMED');
  });

  it('auto-completes SHIPPING orders older than 72 hours (D-020)', async () => {
    const overdueOrder = IN_MEMORY_ORDERS.find(
      (o) => o.shopId === SHOP_A_ID && o.orderStatus === 'PENDING_CONFIRM',
    )!;
    overdueOrder.orderStatus = 'SHIPPING';
    overdueOrder.shippedAt = new Date(Date.now() - 73 * 60 * 60 * 1000);

    const updatedCount = await ordersService.autoCompleteOverdueShippedOrders();
    expect(updatedCount).toBeGreaterThanOrEqual(1);
    expect(overdueOrder.orderStatus).toBe('COMPLETED');
    expect(overdueOrder.completionSource).toBe('AUTO_72H');
  });

  it('signs the two-shop SePay total and applies valid IPN once without reopening a cancelled order', async () => {
    const env = jest.replaceProperty(process, 'env', { ...process.env, SEPAY_SANDBOX_ENABLED: 'false' });
    const server = app.getHttpServer();
    const paymentMethods = () => request(server).get('/api/v1/orders/checkout-payment-methods')
      .set('Authorization', `Bearer ${buyerToken}`);
    const checkout = () => request(server).post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: 'sepay-checkout-test',
        paymentMethod: 'SEPAY_SANDBOX',
        shippingAddress: SHIPPING_ADDRESS_DN,
        expectedCartItems: [{ variantId: VAR_A_ID, quantity: 1 }, { variantId: VAR_B_ID, quantity: 1 }],
        shopVouchers: { [SHOP_A_ID]: 'SEPAYTEST20K' },
      });
    const merchantKey = 'fixture-merchant-key';
    const ipnKey = 'fixture-ipn-key';
    const shop = IN_MEMORY_SHOPS.find((item) => item.id === SHOP_A_ID)!;
    const originalVouchers = shop.vouchers;
    try {
      await request(server).get('/api/v1/orders/checkout-payment-methods').expect(401);
      await paymentMethods().expect(200, { sepaySandbox: false });
      await checkout().expect(400);
      Object.assign(process.env, {
        SEPAY_SANDBOX_ENABLED: 'true',
        SEPAY_SANDBOX_MERCHANT_ID: 'SP-TEST-FIXTURE',
        SEPAY_SANDBOX_MERCHANT_KEY: merchantKey,
        SEPAY_SANDBOX_IPN_KEY: ipnKey,
        SEPAY_SANDBOX_RETURN_ORIGIN: 'https://checkout.example.test',
      });
      shop.vouchers = [...(originalVouchers ?? []), {
        code: 'SEPAYTEST20K', title: 'Giảm 20.000đ', discountType: 'FIXED', discountValue: 20000,
        minOrderValue: 20000, isActive: true,
      }];
      for (const item of [
        { productId: PROD_A_ID, variantId: VAR_A_ID, quantity: 1 },
        { productId: PROD_B_ID, variantId: VAR_B_ID, quantity: 1 },
      ]) {
        await request(server).post('/api/v1/cart/items')
          .set('Authorization', `Bearer ${buyerToken}`).send(item).expect(200);
      }

      await paymentMethods().expect(200, { sepaySandbox: true });
      const skuA = IN_MEMORY_PRODUCTS.find(({ id }) => id === PROD_A_ID)!.variants.find(({ id }) => id === VAR_A_ID)!;
      const stockBefore = skuA.stock;
      const { body } = await checkout().expect(201);
      const { id: invoice, totalPayableAmount: amount } = body.checkoutSession;
      expect(body.orders).toHaveLength(2);
      const order = body.orders.find(({ shopId }: { shopId: string }) => shopId === SHOP_A_ID);
      const otherOrder = body.orders.find(({ shopId }: { shopId: string }) => shopId === SHOP_B_ID);
      expect(order.voucherDiscount).toBe(20000);
      expect(skuA.stock).toBe(stockBefore - 1);
      expect(order.shippingAddress.phone).toBe('0000000000');
      expect(order.shippingFee).toBeGreaterThan(0);
      expect(order.grandTotal).toBe(order.goodsSubtotal + order.shippingFee - order.voucherDiscount);
      expect(amount).toBe(order.grandTotal + otherOrder.grandTotal);
      expect(body.sepayCheckout.url).toBe('https://pay-sandbox.sepay.vn/v1/checkout/init');
      const { signature, ...fields } = body.sepayCheckout.fields;
      expect(fields.order_amount).toBe(String(amount));
      expect(fields.order_invoice_number).toBe(invoice);
      expect(fields.payment_method).toBe('BANK_TRANSFER');
      expect(JSON.stringify(body)).not.toContain(merchantKey);
      expect(signature).toBe(createHmac('sha256', merchantKey)
        .update(Object.entries(fields).map(([name, value]) => `${name}=${value}`).join(','))
        .digest('base64'));
      const retry = await checkout().expect(201);
      expect(retry.body.checkoutSession.id).toBe(invoice);
      expect(retry.body.orders.map(({ id }: { id: string }) => id).sort()).toEqual([order.id, otherOrder.id].sort());
      const resumeUrl = `/api/v1/orders/checkout-sessions/${invoice}/sepay`;
      const resume = () => request(server).get(resumeUrl).set('Authorization', `Bearer ${buyerToken}`);
      await request(server).get(resumeUrl).expect(401);
      const pending = await resume().expect('Cache-Control', 'private, no-store').expect(200);
      expect(pending.body.checkoutSession).toMatchObject({ id: invoice, paymentStatus: 'UNPAID' });
      expect(pending.body.sepayCheckout).toEqual(body.sepayCheckout);
      const handoffRoute = '/api/v1/orders/checkout-sessions/' + invoice + '/sepay-handoff';
      await request(server).post(handoffRoute).expect(401);
      await request(server).post(handoffRoute).set('Authorization', 'Bearer ' + sellerAToken).expect(403);
      const issueLink = () => request(server).post(handoffRoute)
        .set('Authorization', 'Bearer ' + buyerToken).expect(201);
      const previousLink = await issueLink();
      const issued = await issueLink();
      expect(issued.body.path).toMatch(/^\/api\/v1\/orders\/sepay-handoff\/[a-f0-9]{64}$/);
      await request(server).get(previousLink.body.path).expect(404);
      const browser = await request(server).get(issued.body.path)
        .expect('Content-Type', /html/).expect('Referrer-Policy', 'no-referrer').expect(200);
      expect(browser.text).toContain('https://pay-sandbox.sepay.vn/v1/checkout/init');
      expect(browser.text).toContain('/payments/sepay/return?sepay=success&amp;checkout=' + invoice);
      expect(browser.text).not.toContain(merchantKey);
      expect(browser.text).not.toContain(buyerToken);
      await request(server).get(issued.body.path).expect(404);

      const ipn = (key: string, paidAmount: number, transactionId = 'fixture-sepay-payment') =>
        request(server).post('/api/v1/orders/sepay-ipn').set('X-Secret-Key', key).send({
          notification_type: 'ORDER_PAID',
          order: {
            order_invoice_number: invoice, order_status: 'CAPTURED', order_currency: 'VND', order_amount: `${paidAmount}.00`,
          },
          transaction: {
            transaction_id: transactionId, transaction_type: 'PAYMENT', transaction_status: 'APPROVED',
            payment_method: 'BANK_TRANSFER', transaction_currency: 'VND', transaction_amount: String(paidAmount),
          },
        });
      const confirm = () => request(server).patch(`/api/v1/seller/orders/${order.id}/confirm`)
        .set('Authorization', `Bearer ${sellerAToken}`);
      await ipn(merchantKey, amount).expect(401);
      await ipn(ipnKey, amount - 1).expect(400);
      await confirm().expect(400);
      await request(server).patch(`/api/v1/orders/${otherOrder.id}/cancel`)
        .set('Authorization', `Bearer ${buyerToken}`).expect(200);
      const cancelled = IN_MEMORY_ORDERS.find(({ id }) => id === otherOrder.id)!;
      cancelled.grandTotal += 1;
      try {
        await ipn(ipnKey, amount).expect(409);
        expect(cancelled.paymentStatus).toBe('UNPAID');
      } finally {
        cancelled.grandTotal -= 1;
      }
      await ipn(ipnKey, amount).expect(200, { success: true });
      await ipn(ipnKey, amount).expect(200, { success: true });
      await ipn(ipnKey, amount, 'another-payment').expect(409);
      const paid = await resume().expect(200);
      expect(paid.body.checkoutSession).toMatchObject({ id: invoice, paymentStatus: 'PAID' });
      expect(paid.body.sepayCheckout).toBeUndefined();
      await request(server).post(handoffRoute).set('Authorization', 'Bearer ' + buyerToken).expect(409);
      expect(paid.body.orders).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: order.id, paymentStatus: 'PAID' }),
        expect.objectContaining({ id: otherOrder.id, paymentStatus: 'PAID' }),
      ]));
      const confirmed = await confirm().expect(200);
      expect(confirmed.body.paymentStatus).toBe('PAID');
      const shipped = await request(server).patch(`/api/v1/seller/orders/${order.id}/ship`)
        .set('Authorization', `Bearer ${sellerAToken}`).expect(200);
      expect(shipped.body).toMatchObject({ paymentMethod: 'SEPAY_SANDBOX', orderStatus: 'SHIPPING' });
      expect(cancelled).toMatchObject({
        orderStatus: 'CANCELLED', paymentStatus: 'PAID', grandTotal: otherOrder.grandTotal,
      });
    } finally {
      shop.vouchers = originalVouchers;
      env.restore();
    }
  });
});
