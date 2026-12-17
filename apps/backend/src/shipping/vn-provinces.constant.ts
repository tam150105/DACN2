import { ShippingZone } from '../database/schemas/order.schema';

export type VietnamRegion = 'BAC' | 'TRUNG' | 'NAM';

export interface ShopeeShippingRateTable {
  firstKgVnd: number;
  extraHalfKgVnd: number;
}

/**
 * Shopee SPX Express simulated standard rates (`D-039`):
 * - First 0..1,000g: 18,000đ (Same Province), 22,000đ (Same Region), 27,000đ (Inter-Region)
 * - Each extra 500g above 1,000g: +2,500đ (Same Province/Region) or +5,000đ (Inter-Region)
 */
export const SHOPEE_STANDARD_RATES: Record<ShippingZone, ShopeeShippingRateTable> =
  {
    SAME_PROVINCE: { firstKgVnd: 18000, extraHalfKgVnd: 2500 },
    SAME_REGION: { firstKgVnd: 22000, extraHalfKgVnd: 2500 },
    INTER_REGION: { firstKgVnd: 27000, extraHalfKgVnd: 5000 },
  };

/**
 * Shopee SPX Instant (2-hour motorbike express via Goong Map `vehicle=bike`, `D-039`):
 * - Eligible only when SAME_PROVINCE and distanceKm <= 25
 * - First 2km: 16,000đ, each extra km (rounded up): +4,000đ
 */
export const SHOPEE_EXPRESS_2H_CONFIG = {
  maxDistanceKm: 25,
  firstTwoKmVnd: 16000,
  extraKmVnd: 4000,
} as const;

/**
 * Normalized 63 Vietnamese provinces/cities grouped by Shopee/SPX 3-region boundaries:
 * - BAC: Thanh Hoa northward
 * - TRUNG: Nghe An to Binh Thuan + Central Highlands (Tay Nguyen)
 * - NAM: Southeast + Mekong Delta
 */
const PROVINCE_REGION_MAP: Record<string, VietnamRegion> = {
  // MIỀN BẮC (26 tỉnh/thành — từ Thanh Hóa trở ra theo quy ước SPX Express)
  'ha noi': 'BAC',
  'hai phong': 'BAC',
  'quang ninh': 'BAC',
  'bac ninh': 'BAC',
  'bac giang': 'BAC',
  'hai duong': 'BAC',
  'hung yen': 'BAC',
  'thai binh': 'BAC',
  'nam dinh': 'BAC',
  'ninh binh': 'BAC',
  'ha nam': 'BAC',
  'vinh phuc': 'BAC',
  'phu tho': 'BAC',
  'thai nguyen': 'BAC',
  'tuyen quang': 'BAC',
  'ha giang': 'BAC',
  'cao bang': 'BAC',
  'bac kan': 'BAC',
  'lang son': 'BAC',
  'lao cai': 'BAC',
  'yen bai': 'BAC',
  'dien bien': 'BAC',
  'lai chau': 'BAC',
  'son la': 'BAC',
  'hoa binh': 'BAC',
  'thanh hoa': 'BAC',

  // MIỀN TRUNG & TÂY NGUYÊN (18 tỉnh/thành)
  'nghe an': 'TRUNG',
  'ha tinh': 'TRUNG',
  'quang binh': 'TRUNG',
  'quang tri': 'TRUNG',
  'thua thien hue': 'TRUNG',
  'hue': 'TRUNG',
  'da nang': 'TRUNG',
  'quang nam': 'TRUNG',
  'quang ngai': 'TRUNG',
  'binh dinh': 'TRUNG',
  'phu yen': 'TRUNG',
  'khanh hoa': 'TRUNG',
  'ninh thuan': 'TRUNG',
  'binh thuan': 'TRUNG',
  'kon tum': 'TRUNG',
  'gia lai': 'TRUNG',
  'dak lak': 'TRUNG',
  'dak nong': 'TRUNG',
  'lam dong': 'TRUNG',

  // MIỀN NAM (19 tỉnh/thành)
  'ho chi minh': 'NAM',
  'tp ho chi minh': 'NAM',
  'tp hcm': 'NAM',
  'hcm': 'NAM',
  'sai gon': 'NAM',
  'binh duong': 'NAM',
  'dong nai': 'NAM',
  'ba ria vung tau': 'NAM',
  'binh phuoc': 'NAM',
  'tay ninh': 'NAM',
  'long an': 'NAM',
  'tien giang': 'NAM',
  'ben tre': 'NAM',
  'tra vinh': 'NAM',
  'vinh long': 'NAM',
  'dong thap': 'NAM',
  'an giang': 'NAM',
  'kien giang': 'NAM',
  'can tho': 'NAM',
  'hau giang': 'NAM',
  'soc trang': 'NAM',
  'bac lieu': 'NAM',
  'ca mau': 'NAM',
};

export function normalizeProvinceName(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/^(tinh|thanh pho|tp\.?)\s+/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveVietnamRegion(province: string): VietnamRegion {
  const normalized = normalizeProvinceName(province);
  if (PROVINCE_REGION_MAP[normalized]) {
    return PROVINCE_REGION_MAP[normalized];
  }
  for (const [key, region] of Object.entries(PROVINCE_REGION_MAP)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return region;
    }
  }
  return 'TRUNG';
}

export function resolveShippingZone(
  originProvince: string,
  destinationProvince: string,
): ShippingZone {
  const originNorm = normalizeProvinceName(originProvince);
  const destNorm = normalizeProvinceName(destinationProvince);
  if (originNorm && destNorm && originNorm === destNorm) {
    return 'SAME_PROVINCE';
  }
  const originRegion = resolveVietnamRegion(originProvince);
  const destRegion = resolveVietnamRegion(destinationProvince);
  return originRegion === destRegion ? 'SAME_REGION' : 'INTER_REGION';
}

/**
 * Computes billable weight in grams using max(actualWeightGrams, L*W*H/6000 * 1000) (`D-039`).
 */
export function computeBillableWeightGrams(
  actualWeightGrams: number,
  dimensionsCm?: { length: number; width: number; height: number } | null,
): number {
  const safeActual = Math.max(1, Math.ceil(actualWeightGrams));
  if (
    !dimensionsCm ||
    dimensionsCm.length <= 0 ||
    dimensionsCm.width <= 0 ||
    dimensionsCm.height <= 0
  ) {
    return safeActual;
  }
  const volumetricGrams = Math.ceil(
    ((dimensionsCm.length * dimensionsCm.width * dimensionsCm.height) / 6000) *
      1000,
  );
  return Math.max(safeActual, volumetricGrams);
}

/**
 * Shopee SPX Express standard fee calculation (first 1,000g + each 500g step).
 */
export function calculateStandardShippingFee(
  zone: ShippingZone,
  billableWeightGrams: number,
): number {
  const rate = SHOPEE_STANDARD_RATES[zone];
  if (billableWeightGrams <= 1000) {
    return rate.firstKgVnd;
  }
  const extraSteps = Math.ceil((billableWeightGrams - 1000) / 500);
  return rate.firstKgVnd + extraSteps * rate.extraHalfKgVnd;
}

/**
 * Shopee SPX Instant 2-hour express fee calculation (2km first = 16,000đ + 4,000đ/km).
 */
export function calculateExpress2hShippingFee(distanceKm: number): number {
  const safeDist = Math.max(0, distanceKm);
  if (safeDist <= 2) {
    return SHOPEE_EXPRESS_2H_CONFIG.firstTwoKmVnd;
  }
  const extraKm = Math.ceil(safeDist - 2);
  return (
    SHOPEE_EXPRESS_2H_CONFIG.firstTwoKmVnd +
    extraKm * SHOPEE_EXPRESS_2H_CONFIG.extraKmVnd
  );
}
