import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

export interface SepayCheckoutForm {
  url: string;
  fields: Record<string, string>;
}

export function getSepaySandboxConfig() {
  if (process.env.SEPAY_SANDBOX_ENABLED !== 'true') return null;
  const merchantId = process.env.SEPAY_SANDBOX_MERCHANT_ID?.trim();
  const merchantKey = process.env.SEPAY_SANDBOX_MERCHANT_KEY?.trim();
  const ipnKey = process.env.SEPAY_SANDBOX_IPN_KEY?.trim();
  const origin = process.env.SEPAY_SANDBOX_RETURN_ORIGIN?.trim();
  if (!merchantId || !merchantKey || !ipnKey || !origin) return null;
  if (merchantKey.startsWith('spsk_live_') || merchantKey === ipnKey) return null;

  try {
    const returnUrl = new URL(origin);
    if (returnUrl.protocol !== 'https:' || returnUrl.username || returnUrl.password) return null;
    return { merchantId, merchantKey, ipnKey, returnOrigin: returnUrl.origin };
  } catch {
    return null;
  }
}

export function buildSepayCheckoutForm(
  sessionId: string,
  amount: number,
  config: NonNullable<ReturnType<typeof getSepaySandboxConfig>>,
  destination: 'web' | 'mobile' = 'web',
): SepayCheckoutForm {
  const returnUrl = (result: string) => {
    const url = new URL(destination === 'mobile' ? '/payments/sepay/return' : '/orders', config.returnOrigin);
    url.search = new URLSearchParams({ sepay: result, checkout: sessionId }).toString();
    return url.toString();
  };

  // SePay's signing order also defines the order of the form inputs.
  const fields = {
    order_amount: String(amount),
    merchant: config.merchantId,
    currency: 'VND',
    operation: 'PURCHASE',
    order_description: `Muala ${sessionId}`,
    order_invoice_number: sessionId,
    payment_method: 'BANK_TRANSFER',
    success_url: returnUrl('success'),
    error_url: returnUrl('error'),
    cancel_url: returnUrl('cancel'),
  };
  const signedFields = Object.entries(fields).map(([name, value]) => `${name}=${value}`).join(',');
  const signature = createHmac('sha256', config.merchantKey).update(signedFields).digest('base64');
  return { url: 'https://pay-sandbox.sepay.vn/v1/checkout/init', fields: { ...fields, signature } };
}

export function renderSepayHandoff(form: SepayCheckoutForm, nonce: string): string {
  const escape = (value: string) => value.replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
  const inputs = Object.entries(form.fields).map(([name, value]) =>
    '<input type="hidden" name="' + escape(name) + '" value="' + escape(value) + '">',
  ).join('');
  return '<!doctype html><html lang="vi"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Thanh toán SePay</title></head>' +
    '<body><h1>Thanh toán SePay</h1><p>Muala đang mở cổng thanh toán.</p>' +
    '<form id="sepay" action="' + escape(form.url) + '" method="post">' + inputs +
    '<button type="submit">Tiếp tục sang SePay</button></form>' +
    '<script nonce="' + nonce + '">document.getElementById("sepay").submit()</script></body></html>';
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function wholeVnd(value: unknown): number {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string' || !/^\d+(?:\.0+)?$/.test(text)) return NaN;
  const amount = Number(text);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : NaN;
}

export function readSepayPayment(body: unknown, providedKey: string | undefined, expectedKey: string) {
  const actual = Buffer.from(providedKey ?? '');
  const expected = Buffer.from(expectedKey);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new UnauthorizedException('Xác thực IPN SePay thất bại.');
  }

  const payload = asRecord(body);
  if (payload.notification_type === 'TRANSACTION_VOID') return null;
  const order = asRecord(payload.order);
  const transaction = asRecord(payload.transaction);
  const invoice = order.order_invoice_number;
  const transactionId = transaction.transaction_id;
  const amount = wholeVnd(order.order_amount);
  if (
    payload.notification_type !== 'ORDER_PAID' ||
    order.order_status !== 'CAPTURED' || order.order_currency !== 'VND' ||
    transaction.transaction_type !== 'PAYMENT' || transaction.transaction_status !== 'APPROVED' ||
    transaction.payment_method !== 'BANK_TRANSFER' || transaction.transaction_currency !== 'VND' ||
    typeof invoice !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(invoice) ||
    typeof transactionId !== 'string' || !transactionId.trim() ||
    amount !== wholeVnd(transaction.transaction_amount)
  ) {
    throw new BadRequestException('Thông tin giao dịch SePay không hợp lệ.');
  }
  return { invoice, amount, transactionId };
}
