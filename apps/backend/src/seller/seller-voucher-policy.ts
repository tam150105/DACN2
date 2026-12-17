import { ShopVoucherDto } from '../common/dto/shop-storefront.dto';

export function voucherExpiry(expiresAt?: string | null) {
  if (!expiresAt) return Infinity;
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) ? `${expiresAt}T23:59:59+07:00` : expiresAt);
}

export function syncVoucherPolicy(policy: string, vouchers: ShopVoucherDto[]) {
  const marker = ' | [VOUCHER]: ';
  const base = policy.split(marker)[0].trim() || 'Cam kết hàng chính hãng.';
  const active = vouchers.filter((voucher) => voucher.isActive && !(voucherExpiry(voucher.expiresAt) < Date.now()));
  if (!active.length) return base;
  const summary = active.map((voucher) => {
    const amount = voucher.discountType === 'PERCENT'
      ? `giảm ${voucher.discountValue}%${voucher.maxDiscount ? ` (tối đa ${voucher.maxDiscount.toLocaleString('vi-VN')}đ)` : ''}`
      : `giảm ${voucher.discountValue.toLocaleString('vi-VN')}đ`;
    const minimum = voucher.minOrderValue > 0 ? ` đơn từ ${voucher.minOrderValue.toLocaleString('vi-VN')}đ` : '';
    return `Mã ${voucher.code} (${amount}${minimum})`;
  });
  return `${base}${marker}${summary.join('; ')}.`;
}
