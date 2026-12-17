import { createConnection } from 'mongoose';
import {
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
} from '../src/database/in-memory-store';
import {
  ProductModel,
  ProductSchema,
  SellerActionProposalModel,
  SellerActionProposalSchema,
  ShopModel,
  ShopSchema,
} from '../src/database/schemas';
import { SeasonalCampaignShowcaseDto } from '../src/common/dto/shop-storefront.dto';
import { SellerService } from '../src/seller/seller.service';

const seasonalShowcase: SeasonalCampaignShowcaseDto = {
  seasonKey: 'TET',
  campaignTitle: 'Tet',
  campaignSubtitle: 'Tet collection',
  brandHarmonyPalette: { accentColor: '#bb0000', ornamentStyle: 'TET_BLOSSOM' },
  mainProductIds: ['product-1'],
  boosterProductIds: ['product-2'],
  voucherCode: 'TET10',
  countdownEndsAt: '2027-02-06T00:00:00.000Z',
};

describe('DAC-41 Sprint 5 seller persistence', () => {
  const connection = createConnection();
  const Product = connection.model<ProductModel>('Product', ProductSchema);
  const Shop = connection.model<ShopModel>('Shop', ShopSchema);
  const Proposal = connection.model<SellerActionProposalModel>(
    'SellerActionProposal',
    SellerActionProposalSchema,
  );

  afterAll(() => connection.close());

  it('hydrates legacy products and shops and supports nullable FEFO and guide fields', () => {
    const { id: productId, ...productRecord } = IN_MEMORY_PRODUCTS[0];
    const product = Product.hydrate({ _id: productId, ...productRecord });
    expect(product.validateSync()).toBeUndefined();
    expect(product.verifiedCareOrSizeGuide).toBeUndefined();
    expect(product.variants[0].expiryDate).toBeUndefined();

    product.set('variants.0.batchCode', 'LOT-001');
    product.set('variants.0.expiryDate', '2027-02-06');
    product.verifiedCareOrSizeGuide = null;
    expect(product.validateSync()).toBeUndefined();
    expect(product.toObject()).toMatchObject({ verifiedCareOrSizeGuide: null });
    expect(product.toObject().variants[0]).toMatchObject({
      batchCode: 'LOT-001',
      expiryDate: '2027-02-06',
    });

    const { id: shopId, ...shopRecord } = IN_MEMORY_SHOPS[0];
    const shop = Shop.hydrate({ _id: shopId, ...shopRecord });
    expect(shop.validateSync()).toBeUndefined();
    expect(shop.toObject().autopilotConfig).toEqual({
      tier1AutoThankFiveStar: false,
      tier2StagingEnabled: true,
      maxAutoRepliesPerHour: 10,
      autoFreezePromoOnQualitySpike: true,
      recentAuditLogs: [],
    });
    shop.set('autopilotConfig.recentAuditLogs', [{
      timestamp: '2026-11-27T02:00:00.000Z',
      action: 'AUTO_STOPPED',
      reason: 'Budget reached',
    }]);
    expect(shop.validateSync()).toBeUndefined();
    expect(shop.toObject().autopilotConfig?.recentAuditLogs?.[0]).toMatchObject({
      action: 'AUTO_STOPPED',
      reason: 'Budget reached',
    });
  });

  it('stores single suggestions and a four-step, multi-product playbook', () => {
    const single = new Proposal({
      shopId: 'shop-1',
      type: 'LISTING_DOCTOR_PATCH',
      title: 'Size guide',
      summary: 'Approve the size guide',
      estimatedImpactVnd: 0,
      confidenceLevel: 'MEDIUM',
      touchesHardSpecs: true,
      steps: [{ stepKey: 'PATCH', title: 'Edit', detail: 'Size guide', enabled: true }],
      evidenceXray: {
        ordersAnalyzed: 0,
        reviewsAnalyzed: 1,
        keyMetrics: [],
        sampleReviews: [{ reviewId: 'review-1', rating: 4, excerpt: 'Good fit' }],
        webSources: [],
      },
    });
    expect(Proposal.collection.name).toBe('seller_action_proposals');
    expect(single.validateSync()).toBeUndefined();
    expect(single.status).toBe('PENDING');
    expect(single.seasonalShowcase).toBeUndefined();

    const playbook = new Proposal({
      ...single.toObject(),
      type: 'SEASONAL_PLAYBOOK',
      status: 'APPROVED',
      seasonKey: 'TET',
      steps: ['SEO', 'VOUCHER', 'BUNDLE', 'STOREFRONT'].map((stepKey) => ({
        stepKey, title: stepKey, detail: stepKey, enabled: true,
      })),
      strategyOptions: ['OPTION_A_MARGIN', 'OPTION_B_VELOCITY'].map((key) => ({
        key, label: key, voucherCode: 'TET10', discountType: 'PERCENT',
        discountValue: 10, minOrderValue: 0, projectedUnitsCleared: 5,
        projectedCashRecoveredVnd: 50_000, marginPreservedPercent: 70,
      })),
      targetProducts: [
        { productId: 'product-1', role: 'MAIN_OVERSTOCK' },
        { productId: 'product-2', role: 'AOV_BOOSTER' },
      ],
      seasonalShowcase,
      stopLossRule: {},
      snapshotsBefore: [
        { entityType: 'PRODUCT', entityId: 'product-1', before: { name: 'Original' } },
        { entityType: 'VOUCHER', entityId: 'TET10', before: null },
        { entityType: 'STOREFRONT_BLOCK', entityId: 'tet', before: null },
      ],
      postActionMetrics: { unitsSoldBefore7d: 3, unitsSoldAfter7d: 10 },
    });
    expect(playbook.validateSync()).toBeUndefined();
    const stored = Proposal.hydrate(playbook.toObject()).toObject();
    expect(stored.steps).toHaveLength(4);
    expect(stored.strategyOptions).toHaveLength(2);
    expect(stored.targetProducts).toHaveLength(2);
    expect(stored.seasonalShowcase).toEqual(seasonalShowcase);
    expect(stored.stopLossRule?.maxTotalDiscountBudgetVnd).toBe(2_000_000);
    expect(stored.snapshotsBefore).toEqual(playbook.toObject().snapshotsBefore);
    expect(stored.postActionMetrics?.unitsSoldAfter7d).toBe(10);
    playbook.set('status', 'INVALID');
    expect(playbook.validateSync()?.errors.status).toBeDefined();
  });

  it('keeps FEFO data during a legacy edit and saves a seasonal block in memory', async () => {
    const product = IN_MEMORY_PRODUCTS[1];
    const shop = IN_MEMORY_SHOPS.find(({ id }) => id === product.shopId)!;
    const user = {
      sub: shop.ownerId, email: 'seller@example.test', fullName: 'Test Seller', role: 'SELLER',
    } as const;
    const service = new SellerService();
    const variant = product.variants[0];
    const previousLayout = shop.storefrontLayout;
    const previousTheme = shop.themeColor;
    const previousLogo = shop.logoUrl;
    const previousCover = shop.coverUrl;
    try {
      IN_MEMORY_PRODUCTS[1] = {
        ...product,
        verifiedCareOrSizeGuide: 'Choose by skin undertone',
        variants: [{ ...variant, batchCode: 'LOT-001', expiryDate: null }],
      };
      await service.updateMyProduct(user, product.id, {
        version: product.version, variants: product.variants,
      });
      expect(IN_MEMORY_PRODUCTS[1].variants[0]).toMatchObject({
        batchCode: 'LOT-001', expiryDate: null,
      });
      expect(IN_MEMORY_PRODUCTS[1].verifiedCareOrSizeGuide).toBe('Choose by skin undertone');

      const blocks = [
        { id: 'existing', type: 'BRAND_STORY', enabled: true },
        { id: 'tet', type: 'SEASONAL_CAMPAIGN', enabled: true, seasonalShowcase },
      ] as const;
      await service.updateMyDecoration(user, { blocks: [...blocks] });
      expect(shop.storefrontLayout?.blocks).toMatchObject(blocks);
    } finally {
      IN_MEMORY_PRODUCTS[1] = product;
      shop.storefrontLayout = previousLayout;
      shop.themeColor = previousTheme;
      shop.logoUrl = previousLogo;
      shop.coverUrl = previousCover;
    }
  });
});
