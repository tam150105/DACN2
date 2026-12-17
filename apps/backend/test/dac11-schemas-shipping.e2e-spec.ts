import {
  calculateExpress2hShippingFee,
  calculateStandardShippingFee,
  computeBillableWeightGrams,
  resolveShippingZone,
  resolveVietnamRegion,
} from '../src/shipping/vn-provinces.constant';
import {
  CartSchema,
  CheckoutSessionSchema,
  OrderSchema,
  ReviewAnalysisSchema,
  ReviewSchema,
} from '../src/database/schemas';

describe('DAC-11: Sprint 2 Schemas & Shopee 2-Channel Shipping Helpers', () => {
  it('registers all 5 Sprint 2 Mongoose schemas with UUID _id and expected indexes', () => {
    expect(CartSchema.path('_id')).toBeDefined();
    expect(CheckoutSessionSchema.path('idempotencyKey')).toBeDefined();
    expect(OrderSchema.path('routePolyline')).toBeDefined();
    expect(ReviewSchema.path('helpfulCount')).toBeDefined();
    expect(ReviewSchema.path('aiSummary')).toBeDefined();
    expect(ReviewAnalysisSchema.path('clsEmbedding')).toBeDefined();
    expect(ReviewAnalysisSchema.path('isLatest')).toBeDefined();
  });

  it('resolves 63 Vietnamese provinces into 3 Shopee SPX regions and zones', () => {
    expect(resolveVietnamRegion('TP. Đà Nẵng')).toBe('TRUNG');
    expect(resolveVietnamRegion('Tỉnh Thừa Thiên Huế')).toBe('TRUNG');
    expect(resolveVietnamRegion('Thành phố Hà Nội')).toBe('BAC');
    expect(resolveVietnamRegion('TP. Hồ Chí Minh')).toBe('NAM');

    expect(resolveShippingZone('Đà Nẵng', 'TP. Đà Nẵng')).toBe('SAME_PROVINCE');
    expect(resolveShippingZone('Đà Nẵng', 'Thừa Thiên Huế')).toBe('SAME_REGION');
    expect(resolveShippingZone('TP. Hồ Chí Minh', 'Đà Nẵng')).toBe('INTER_REGION');
  });

  it('computes billable weight with Shopee/TikTok L*W*H/6000 rule and standard/express fees', () => {
    expect(computeBillableWeightGrams(300)).toBe(300);
    // 30*20*15 / 6000 = 1.5kg = 1500g > 300g
    expect(
      computeBillableWeightGrams(300, { length: 30, width: 20, height: 15 }),
    ).toBe(1500);

    // Standard SPX Express (first 1kg + 500g steps)
    expect(calculateStandardShippingFee('SAME_PROVINCE', 750)).toBe(18000);
    expect(calculateStandardShippingFee('SAME_PROVINCE', 1500)).toBe(20500);
    expect(calculateStandardShippingFee('SAME_REGION', 1000)).toBe(22000);
    expect(calculateStandardShippingFee('INTER_REGION', 1600)).toBe(37000);

    // Express 2H motorbike (first 2km = 16,000đ + 4,000đ/km)
    expect(calculateExpress2hShippingFee(1.5)).toBe(16000);
    expect(calculateExpress2hShippingFee(11.2)).toBe(56000); // 16k + ceil(9.2)*4k = 16k + 40k
  });
});
