import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VnpayConfig {
  vnpUrl: string;
  tmnCode: string;
  hashSecret: string;
  returnUrl: string;
}

export function getVnpayConfig(): VnpayConfig {
  return {
    vnpUrl:
      process.env.VNP_URL ||
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    tmnCode: process.env.VNP_TMN_CODE || 'DACN2DEMO',
    hashSecret:
      process.env.VNP_HASH_SECRET || 'DACN2_VNPAY_SANDBOX_SECRET_2026',
    returnUrl:
      process.env.VNP_RETURN_URL || 'http://localhost:5173/orders/vnpay-return',
  };
}

/**
 * Formats VNPay timestamps strictly in Asia/Ho_Chi_Minh (GMT+7) regardless of server OS timezone.
 */
function formatVnpDate(date: Date): string {
  const vnTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    vnTime.getUTCFullYear(),
    pad(vnTime.getUTCMonth() + 1),
    pad(vnTime.getUTCDate()),
    pad(vnTime.getUTCHours()),
    pad(vnTime.getUTCMinutes()),
    pad(vnTime.getUTCSeconds()),
  ].join('');
}

/**
 * Normalizes loopback / IPv6-mapped IP addresses (`::1`, `::ffff:127.0.0.1`) to strict IPv4 for VNPay 2.1.0.
 */
export function normalizeVnpIpAddr(rawIp?: string): string {
  const first = (rawIp ?? '').split(',')[0]?.trim() || '';
  if (!first || first === '::1') return '127.0.0.1';
  const stripped = first.startsWith('::ffff:') ? first.slice(7) : first;
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(stripped) ? stripped : '127.0.0.1';
}

function vnpEncode(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, '+');
}

function buildSortedSignData(params: Record<string, string>): string {
  const sortedKeys = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort();
  return sortedKeys.map((k) => `${k}=${vnpEncode(params[k])}`).join('&');
}

export function signVnpayParams(
  params: Record<string, string>,
  hashSecret: string,
): string {
  const signData = buildSortedSignData(params);
  return createHmac('sha512', hashSecret)
    .update(Buffer.from(signData, 'utf-8'))
    .digest('hex');
}

export function buildVnpayPaymentUrl(input: {
  amountVnd: number;
  txnRef: string;
  orderInfo: string;
  ipAddr?: string;
  now?: Date;
}): string {
  const cfg = getVnpayConfig();
  const params: Record<string, string> = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: cfg.tmnCode,
    vnp_Locale: 'vn',
    vnp_CurrCode: 'VND',
    vnp_TxnRef: input.txnRef,
    vnp_OrderInfo: input.orderInfo,
    vnp_OrderType: 'other',
    vnp_Amount: String(Math.round(input.amountVnd * 100)),
    vnp_ReturnUrl: cfg.returnUrl,
    vnp_IpAddr: normalizeVnpIpAddr(input.ipAddr),
    vnp_CreateDate: formatVnpDate(input.now ?? new Date()),
  };

  const signData = buildSortedSignData(params);
  const secureHash = createHmac('sha512', cfg.hashSecret)
    .update(Buffer.from(signData, 'utf-8'))
    .digest('hex');

  return `${cfg.vnpUrl}?${signData}&vnp_SecureHash=${secureHash}`;
}

export interface VnpayVerificationResult {
  isValidSignature: boolean;
  responseCode: string;
  transactionStatus: string;
  txnRef: string;
  transactionNo: string | null;
  amountVnd: number;
}

export function verifyVnpayReturnQuery(
  query: Record<string, string | string[] | undefined>,
): VnpayVerificationResult {
  const cfg = getVnpayConfig();
  const normalized: Record<string, string> = {};
  let receivedHash = '';

  for (const [key, rawVal] of Object.entries(query || {})) {
    const val = Array.isArray(rawVal) ? rawVal[0] : rawVal;
    if (typeof val !== 'string') continue;
    if (key === 'vnp_SecureHash') {
      receivedHash = val;
      continue;
    }
    if (key === 'vnp_SecureHashType') {
      continue;
    }
    if (key.startsWith('vnp_')) {
      normalized[key] = val;
    }
  }

  const expectedHash = signVnpayParams(normalized, cfg.hashSecret);
  let isValidSignature = false;
  if (receivedHash && receivedHash.length === expectedHash.length) {
    try {
      isValidSignature = timingSafeEqual(
        Buffer.from(receivedHash.toLowerCase(), 'utf-8'),
        Buffer.from(expectedHash.toLowerCase(), 'utf-8'),
      );
    } catch {
      isValidSignature = false;
    }
  }

  return {
    isValidSignature,
    responseCode: normalized.vnp_ResponseCode || '',
    transactionStatus: normalized.vnp_TransactionStatus || '',
    txnRef: normalized.vnp_TxnRef || '',
    transactionNo: normalized.vnp_TransactionNo || null,
    amountVnd: Math.round((Number(normalized.vnp_Amount) || 0) / 100),
  };
}

/**
 * Helper to generate signed VNPay Sandbox return query params for E2E testing & local demo.
 */
export function buildSignedVnpayReturnQuery(input: {
  txnRef: string;
  amountVnd: number;
  responseCode: string;
  transactionNo?: string;
}): Record<string, string> {
  const cfg = getVnpayConfig();
  const params: Record<string, string> = {
    vnp_TmnCode: cfg.tmnCode,
    vnp_Amount: String(Math.round(input.amountVnd * 100)),
    vnp_BankCode: 'NCB',
    vnp_OrderInfo: `Thanh toan don hang ${input.txnRef}`,
    vnp_PayDate: formatVnpDate(new Date()),
    vnp_ResponseCode: input.responseCode,
    vnp_TransactionNo: input.transactionNo || `VNP${Date.now()}`,
    vnp_TransactionStatus: input.responseCode,
    vnp_TxnRef: input.txnRef,
  };
  const vnp_SecureHash = signVnpayParams(params, cfg.hashSecret);
  return { ...params, vnp_SecureHash };
}
