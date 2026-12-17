import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ProductCategory,
  ProductReviewSummaryDto,
  ProductSpecificationDto,
  PublicProductDto,
  TargetGender,
  toPublicSkuDto,
} from '../common/dto/sku-response.dto';
import {
  ShopVoucherDto,
  StorefrontLayoutDto,
} from '../common/dto/shop-storefront.dto';
import {
  CategoryDocument,
  CategoryModel,
} from '../database/schemas/category.schema';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import {
  DEFAULT_CAMPAIGN_BANNER,
  DEFAULT_TOP_SLOGAN,
  DEFAULT_UI_THEME_PACK,
  PlatformSettingsModel,
} from '../database/schemas/moderation.schema';
import { ReviewDocument, ReviewModel } from '../database/schemas/review.schema';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';
import { PlatformCampaignsService } from '../campaigns/platform-campaigns.service';
import { IN_MEMORY_PRODUCTS, IN_MEMORY_SHOPS } from '../database/in-memory-store';
import { isPubliclySellable, publicSaleFilter } from '../database/admin-restriction';
import {
  CategoryTreeNode,
  inferDefaultTaxonomy,
  SHOPEE_CATEGORY_TREE,
  subCategoryMatches,
} from './shopee-taxonomy.constant';

const VALID_CATEGORIES: readonly ProductCategory[] = [
  'FASHION',
  'LIPSTICK',
  'SKINCARE',
];

const VALID_GENDERS: readonly TargetGender[] = ['MALE', 'FEMALE', 'UNISEX'];

export interface PublicCatalogQuery {
  q?: string;
  category?: string;
  gender?: string;
  subCategory?: string;
  categorySlug?: string;
  shopId?: string;
}

export interface PublicShopStatsDto {
  avgTrustRating: number;
  avgTrustScorePercent: number;
  totalReviews: number;
  replyRatePercent: number;
}

export interface PublicShopDto {
  shopId: string;
  shopSlug?: string;
  shopName: string;
  description?: string | null;
  policyAndPromotions: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  badge?: 'NONE' | 'MALL' | 'PREFERRED';
  themeColor?: string;
  vouchers?: ShopVoucherDto[];
  storefrontLayout?: StorefrontLayoutDto | null;
  shopStats?: PublicShopStatsDto;
  categories: ProductCategory[];
  productCount: number;
  products: PublicProductDto[];
}

interface RawProductLike {
  _id?: unknown;
  id?: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  targetGender?: TargetGender;
  subCategory?: string | null;
  categoryPath?: string[];
  brand?: string | null;
  name: string;
  description: string;
  specifications?: ProductSpecificationDto[];
  images?: string[];
  weightGrams?: number;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  status: 'ACTIVE' | 'INACTIVE';
  variants?: Array<{
    id: string;
    skuCode: string;
    attributes: Record<string, string>;
    sellingPrice: number;
    stock: number;
  }>;
}

@Injectable()
export class PublicCatalogService {
  constructor(
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
    @Optional()
    @InjectModel(CategoryModel.name)
    private readonly categoryModel?: Model<CategoryDocument>,
    @Optional()
    @InjectModel(ReviewModel.name)
    private readonly reviewModel?: Model<ReviewDocument>,
    @Optional()
    @InjectModel(PlatformSettingsModel.name)
    private readonly platformSettingsModel?: Model<PlatformSettingsModel>,
    @Optional()
    private readonly platformCampaigns?: PlatformCampaignsService,
  ) {}

  async getPublicPlatformConfig() {
    if (!this.platformSettingsModel) {
      return {
        campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER },
        topSlogan: { ...DEFAULT_TOP_SLOGAN },
        uiThemePack: { ...DEFAULT_UI_THEME_PACK },
      };
    }
    const doc = await this.platformSettingsModel.findById('default').lean();
    return {
      campaignBanner: {
        ...DEFAULT_CAMPAIGN_BANNER,
        ...(doc?.campaignBanner ?? {}),
      },
      topSlogan: {
        ...DEFAULT_TOP_SLOGAN,
        ...(doc?.topSlogan ?? {}),
      },
      uiThemePack: {
        ...DEFAULT_UI_THEME_PACK,
        ...(doc?.uiThemePack ?? {}),
      },
    };
  }

  /**
   * BR-CAT-02: Whitelist only public fields via toPublicSkuDto.
   */
  private toPublicProductDto(
    product: RawProductLike,
    shopOverride?: { name: string; policyAndPromotions: string },
    includeAiDigest = false,
  ): PublicProductDto {
    const images = Array.isArray(product.images)
      ? product.images.filter(
          (img) => typeof img === 'string' && img.trim().length > 0,
        )
      : [];

    const inferred = inferDefaultTaxonomy(
      product.category,
      product.name,
      product.targetGender,
    );
    const targetGender: TargetGender = product.targetGender ?? inferred.targetGender;
    const subCategory =
      typeof product.subCategory === 'string' && product.subCategory.trim()
        ? product.subCategory.trim()
        : inferred.subCategory;
    const categoryPath =
      Array.isArray(product.categoryPath) && product.categoryPath.length > 0
        ? product.categoryPath
        : inferred.categoryPath;

    const specifications: ProductSpecificationDto[] = Array.isArray(
      product.specifications,
    )
      ? product.specifications
          .filter(
            (spec): spec is ProductSpecificationDto =>
              Boolean(spec) &&
              typeof spec.name === 'string' &&
              spec.name.trim().length > 0 &&
              typeof spec.value === 'string' &&
              spec.value.trim().length > 0,
          )
          .map((spec) => ({
            name: spec.name.trim(),
            value: spec.value.trim(),
          }))
      : [];

    return {
      id: String(product.id ?? product._id),
      shopId: String(product.shopId),
      shopName: shopOverride?.name ?? product.shopName,
      category: product.category,
      targetGender,
      subCategory,
      categoryPath,
      brand:
        typeof product.brand === 'string' && product.brand.trim().length > 0
          ? product.brand.trim()
          : null,
      name: product.name,
      description: product.description,
      specifications,
      images,
      weightGrams:
        typeof product.weightGrams === 'number'
          ? product.weightGrams
          : undefined,
      policyAndPromotions:
        shopOverride?.policyAndPromotions ?? product.policyAndPromotions,
      reviewSummary: product.reviewSummary
        ? {
            ...product.reviewSummary,
            aiDigest: includeAiDigest ? (product.reviewSummary.aiDigest ?? null) : undefined,
          }
        : undefined,
      variants: (product.variants ?? []).map(toPublicSkuDto),
    };
  }

  private matchesGenderFilter(
    productGender: TargetGender | undefined,
    filterGender: TargetGender,
  ): boolean {
    const g = productGender ?? 'UNISEX';
    if (filterGender === 'UNISEX') return g === 'UNISEX';
    // On Shopee, Unisex fashion/skincare items appear under both Men & Women sections
    return g === filterGender || g === 'UNISEX';
  }

  private matchesKeyword(product: PublicProductDto, keyword: string): boolean {
    if (!keyword) return true;

    const pathText = (product.categoryPath ?? []).join(' ').toLowerCase();
    const specText = (product.specifications ?? [])
      .map((s) => `${s.name} ${s.value}`)
      .join(' ')
      .toLowerCase();
    const inProductText =
      product.name.toLowerCase().includes(keyword) ||
      (product.brand ?? '').toLowerCase().includes(keyword) ||
      product.description.toLowerCase().includes(keyword) ||
      specText.includes(keyword) ||
      product.shopName.toLowerCase().includes(keyword) ||
      (product.subCategory ?? '').toLowerCase().includes(keyword) ||
      pathText.includes(keyword);

    if (inProductText) return true;

    return product.variants.some((variant) => {
      if (variant.skuCode.toLowerCase().includes(keyword)) {
        return true;
      }
      return Object.values(variant.attributes).some((attrVal) =>
        String(attrVal).toLowerCase().includes(keyword),
      );
    });
  }

  private async loadActiveCatalog(): Promise<{
    products: PublicProductDto[];
    activeShops: Map<
      string,
      {
        shopId: string;
        shopName: string;
        policyAndPromotions: string;
        logoUrl: string | null;
        badge: 'NONE' | 'MALL' | 'PREFERRED';
        vouchers: ShopVoucherDto[];
      }
    >;
  }> {
    if (!this.productModel) {
      const activeSeed = IN_MEMORY_PRODUCTS.filter(isPubliclySellable);
      const activeShops = new Map<
        string,
        {
          shopId: string;
          shopName: string;
          policyAndPromotions: string;
          logoUrl: string | null;
          badge: 'NONE' | 'MALL' | 'PREFERRED';
          vouchers: ShopVoucherDto[];
        }
      >();
      for (const s of IN_MEMORY_SHOPS) {
        if (isPubliclySellable(s)) {
          activeShops.set(s.id, {
            shopId: s.id,
            shopName: s.name,
            policyAndPromotions: s.policyAndPromotions,
            logoUrl: s.logoUrl ?? null,
            badge: 'NONE',
            vouchers: (s.vouchers ?? []).filter((v) => v && v.isActive === true),
          });
        }
      }
      const products = activeSeed
        .filter((p) => activeShops.has(p.shopId))
        .map((p) => {
          const sInfo = activeShops.get(p.shopId);
          return this.toPublicProductDto(
            p,
            sInfo
              ? {
                  name: sInfo.shopName,
                  policyAndPromotions: sInfo.policyAndPromotions,
                }
              : undefined,
          );
        });
      return { products, activeShops };
    }

    const activeShops = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        policyAndPromotions: string;
        logoUrl: string | null;
        badge: 'NONE' | 'MALL' | 'PREFERRED';
        vouchers: ShopVoucherDto[];
      }
    >();

    if (this.shopModel) {
      const shopDocs = await this.shopModel.collection
        .find(publicSaleFilter)
        .toArray();
      for (const s of shopDocs) {
        const shopId = String(s._id);
        const rawVouchers = Array.isArray(s.vouchers)
          ? (s.vouchers as ShopVoucherDto[])
          : [];
        const rawBadge = s.badge === 'MALL' || s.badge === 'PREFERRED' ? s.badge : 'NONE';
        activeShops.set(shopId, {
          shopId,
          shopName: String(s.name),
          policyAndPromotions: String(
            s.policyAndPromotions ??
              'Hiện không có chương trình giảm giá đặc biệt.',
          ),
          logoUrl: (s.logoUrl as string | null) ?? null,
          badge: rawBadge,
          vouchers: rawVouchers.filter((v) => v && v.isActive === true),
        });
      }
    }

    const productDocs = (await this.productModel.collection
      .find(publicSaleFilter)
      .sort({ createdAt: -1 })
      .toArray()) as unknown as RawProductLike[];

    const activeDeals =
      (await this.platformCampaigns?.getActiveCampaignDealMap(
        productDocs.map((d) => String(d.id ?? d._id)),
      )) ?? new Map();

    const products = productDocs
      .filter((doc) =>
        this.shopModel ? activeShops.has(String(doc.shopId)) : true,
      )
      .map((doc) => {
        const shopInfo = activeShops.get(String(doc.shopId));
        const dto = this.toPublicProductDto(
          doc,
          shopInfo
            ? {
                name: shopInfo.shopName,
                policyAndPromotions: shopInfo.policyAndPromotions,
              }
            : undefined,
        );
        const deal = activeDeals.get(dto.id);
        return deal ? { ...dto, activeCampaignDeal: deal } : dto;
      });

    return { products, activeShops };
  }

  async listCategories(): Promise<CategoryTreeNode[]> {
    const { products } = await this.loadActiveCatalog();
    let baseTree: CategoryTreeNode[] = SHOPEE_CATEGORY_TREE.map((node) => ({
      ...node,
      subCategories: node.subCategories.map((sub) => ({ ...sub })),
    }));

    if (this.categoryModel) {
      const dbDocs = await this.categoryModel.collection
        .find({})
        .sort({ order: 1 })
        .toArray();
      if (dbDocs.length > 0) {
        baseTree = dbDocs.map((doc) => {
          const aiCat = doc.aiCategory as ProductCategory;
          const aiCats =
            Array.isArray(doc.aiCategories) && doc.aiCategories.length > 0
              ? (doc.aiCategories as ProductCategory[])
              : [aiCat];
          return {
            slug: String(doc.slug ?? doc._id),
            name: String(doc.name),
            aiCategory: aiCat,
            aiCategories: aiCats,
            targetGender: (doc.targetGender as TargetGender) ?? 'UNISEX',
            order: Number(doc.order ?? 0),
            subCategories: Array.isArray(doc.subCategories)
              ? doc.subCategories.map((s: { slug: string; name: string }) => ({
                  slug: String(s.slug),
                  name: String(s.name),
                }))
              : [],
          };
        });
      }
    }

    return baseTree.map((node) => {
      const matchingNodeProducts = products.filter((p) => {
        if (!node.aiCategories.includes(p.category)) return false;
        if (node.aiCategories.length === 1 && node.aiCategories[0] === 'FASHION') {
          return this.matchesGenderFilter(p.targetGender, node.targetGender);
        }
        return true;
      });

      const subWithCounts = node.subCategories.map((sub) => ({
        ...sub,
        productCount: matchingNodeProducts.filter((p) =>
          subCategoryMatches(p.subCategory, sub.name),
        ).length,
      }));

      return {
        ...node,
        productCount: matchingNodeProducts.length,
        subCategories: subWithCounts,
      };
    });
  }

  async listProducts(
    query: PublicCatalogQuery = {},
  ): Promise<PublicProductDto[]> {
    const rawCategory = query.category?.trim();
    let allowedCategories: ProductCategory[] | null = null;
    let rawGender = query.gender?.trim().toUpperCase();
    const rawSubCategory = query.subCategory?.trim();
    const rawSlug = query.categorySlug?.trim().toLowerCase();

    if (rawCategory) {
      if (!VALID_CATEGORIES.includes(rawCategory as ProductCategory)) {
        throw new BadRequestException(
          'Ngành hàng không hợp lệ. Chỉ chấp nhận FASHION, LIPSTICK, SKINCARE.',
        );
      }
      allowedCategories = [rawCategory as ProductCategory];
    }

    if (rawSlug) {
      const matchedNode = SHOPEE_CATEGORY_TREE.find((n) => n.slug === rawSlug);
      if (matchedNode) {
        if (!allowedCategories) {
          allowedCategories = [...matchedNode.aiCategories];
        }
        if (
          matchedNode.aiCategories.length === 1 &&
          matchedNode.aiCategories[0] === 'FASHION' &&
          !rawGender
        ) {
          rawGender = matchedNode.targetGender;
        }
      }
    }

    if (rawGender && !VALID_GENDERS.includes(rawGender as TargetGender)) {
      throw new BadRequestException(
        'Giới tính mục tiêu không hợp lệ. Chỉ chấp nhận MALE, FEMALE, UNISEX.',
      );
    }

    const keyword = query.q?.trim().toLowerCase() ?? '';
    const shopId = query.shopId?.trim() ?? '';
    const { products } = await this.loadActiveCatalog();

    return products.filter((product) => {
      if (allowedCategories && !allowedCategories.includes(product.category)) {
        return false;
      }
      if (
        rawGender &&
        !this.matchesGenderFilter(product.targetGender, rawGender as TargetGender)
      ) {
        return false;
      }
      if (
        rawSubCategory &&
        !subCategoryMatches(product.subCategory, rawSubCategory)
      ) {
        return false;
      }
      if (shopId && product.shopId !== shopId) return false;
      return this.matchesKeyword(product, keyword);
    });
  }

  async getProductById(id: string): Promise<PublicProductDto> {
    if (this.productModel) {
      const idFilter = Types.ObjectId.isValid(id)
        ? { $in: [id, new Types.ObjectId(id)] }
        : id;
      const doc = (await this.productModel.collection.findOne({
        _id: idFilter as never,
        ...publicSaleFilter,
      })) as unknown as RawProductLike | null;

      if (!doc) {
        throw new NotFoundException('Không tìm thấy sản phẩm đang hoạt động.');
      }

      let shopOverride:
        | { name: string; policyAndPromotions: string }
        | undefined;
      if (this.shopModel) {
        const shopFilter = Types.ObjectId.isValid(doc.shopId)
          ? { $in: [doc.shopId, new Types.ObjectId(doc.shopId)] }
          : doc.shopId;
        const shopDoc = await this.shopModel.collection.findOne({
          _id: shopFilter as never,
          ...publicSaleFilter,
        });
        if (!shopDoc) {
          throw new NotFoundException('Gian hàng hiện không hoạt động.');
        }
        shopOverride = {
          name: String(shopDoc.name),
          policyAndPromotions: String(shopDoc.policyAndPromotions ?? ''),
        };
      }

      const dto = this.toPublicProductDto(doc, shopOverride, true);
      const dealMap =
        (await this.platformCampaigns?.getActiveCampaignDealMap([dto.id])) ?? new Map();
      const deal = dealMap.get(dto.id);
      return deal ? { ...dto, activeCampaignDeal: deal } : dto;
    }

    const { products } = await this.loadActiveCatalog();
    const found = products.find((product) => product.id === id);
    if (!found) {
      throw new NotFoundException('Không tìm thấy sản phẩm đang hoạt động.');
    }
    return found;
  }

  private toShopSlug(shopName: string, fallbackId: string): string {
    const normalized = (shopName || '')
      .replace(/rom&nd/gi, 'romand')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return normalized || fallbackId;
  }

  async listShops(): Promise<PublicShopDto[]> {
    const { products, activeShops } = await this.loadActiveCatalog();
    const shopMap = new Map<string, PublicShopDto>();

    for (const [, shop] of activeShops) {
      shopMap.set(shop.shopId, {
        shopId: shop.shopId,
        shopName: shop.shopName,
        policyAndPromotions: shop.policyAndPromotions,
        logoUrl: shop.logoUrl,
        badge: shop.badge,
        vouchers: shop.vouchers,
        categories: [],
        productCount: 0,
        products: [],
      });
    }

    for (const product of products) {
      let existing = shopMap.get(product.shopId);
      if (!existing) {
        existing = {
          shopId: product.shopId,
          shopName: product.shopName,
          policyAndPromotions: product.policyAndPromotions,
          categories: [],
          productCount: 0,
          products: [],
        };
        shopMap.set(product.shopId, existing);
      }
      if (!existing.categories.includes(product.category)) {
        existing.categories.push(product.category);
      }
      existing.products.push(product);
      existing.productCount = existing.products.length;
    }

    const usedSlugs = new Set<string>();
    const list = Array.from(shopMap.values());
    for (const item of list) {
      let slug = this.toShopSlug(item.shopName, item.shopId);
      if (usedSlugs.has(slug)) {
        slug = `${slug}-${item.shopId.slice(0, 6).toLowerCase()}`;
      }
      usedSlugs.add(slug);
      item.shopSlug = slug;
    }

    return list;
  }

  async getShopById(shopIdOrSlug: string): Promise<PublicShopDto> {
    const rawKey = decodeURIComponent(shopIdOrSlug || '').trim();
    const lowerKey = rawKey.toLowerCase();
    const shops = await this.listShops();
    const shop = shops.find(
      (item) =>
        item.shopId === rawKey ||
        (item.shopSlug && item.shopSlug.toLowerCase() === lowerKey) ||
        this.toShopSlug(item.shopName, item.shopId) === lowerKey,
    );
    if (!shop) {
      throw new NotFoundException('Không tìm thấy gian hàng đang hoạt động.');
    }
    const resolvedShopId = shop.shopId;

    let description: string | null = null;
    let logoUrl: string | null = null;
    let coverUrl: string | null = null;
    let themeColor = '#111827';
    let vouchers: ShopVoucherDto[] = [];
    let storefrontLayout: StorefrontLayoutDto | null = null;

    if (this.shopModel) {
      const shopFilter = Types.ObjectId.isValid(resolvedShopId)
        ? { $in: [resolvedShopId, new Types.ObjectId(resolvedShopId)] }
        : resolvedShopId;
      const doc = await this.shopModel.collection.findOne({
        _id: shopFilter as never,
        ...publicSaleFilter,
      });
      if (doc) {
        description = (doc.description as string | null) ?? null;
        logoUrl = (doc.logoUrl as string | null) ?? null;
        coverUrl = (doc.coverUrl as string | null) ?? null;
        themeColor = (doc.themeColor as string) || '#111827';
        const rawVouchers = Array.isArray(doc.vouchers)
          ? (doc.vouchers as ShopVoucherDto[])
          : [];
        vouchers = rawVouchers.filter((v) => v && v.isActive === true);
        storefrontLayout =
          (doc.storefrontLayout as StorefrontLayoutDto | null) ?? null;
      }
    } else {
      const mem = IN_MEMORY_SHOPS.find((s) => s.id === resolvedShopId);
      if (mem) {
        description = mem.description ?? null;
        logoUrl = mem.logoUrl ?? null;
        coverUrl = mem.coverUrl ?? null;
        themeColor = mem.themeColor || '#111827';
        vouchers = (mem.vouchers ?? []).filter((v) => v && v.isActive === true);
        storefrontLayout = mem.storefrontLayout ?? null;
      }
    }

    // Compute shopStats (avgTrustRating, avgTrustScorePercent, totalReviews, replyRatePercent)
    let ratingSum = 0;
    let ratingCount = 0;
    let trustSum = 0;
    let trustCount = 0;
    let productReviewsSum = 0;

    for (const p of shop.products) {
      const rs = p.reviewSummary;
      if (!rs) continue;
      productReviewsSum += rs.reviewCount ?? 0;
      const tr = rs.trustWeightedRating ?? rs.avgRating ?? 0;
      if (tr > 0) {
        ratingSum += tr;
        ratingCount += 1;
      }
      if (typeof rs.trustScorePercent === 'number' && (rs.reviewCount ?? 0) > 0) {
        trustSum += rs.trustScorePercent;
        trustCount += 1;
      }
    }

    let totalReviews = productReviewsSum;
    let replyRatePercent = 100;
    if (this.reviewModel) {
      const shopReviews = await this.reviewModel
        .find({ shopId: resolvedShopId, isHiddenByAdmin: { $ne: true } }, { sellerReply: 1 })
        .lean();
      if (shopReviews.length > 0) {
        totalReviews = Math.max(totalReviews, shopReviews.length);
        const replied = shopReviews.filter((r) =>
          Boolean(r.sellerReply?.publishedText?.trim()),
        ).length;
        replyRatePercent = Math.round((replied / shopReviews.length) * 100);
      }
    }

    return {
      ...shop,
      description,
      logoUrl,
      coverUrl,
      themeColor,
      vouchers: vouchers.map(({ campaignProposalId, ...voucher }) => voucher),
      storefrontLayout,
      shopStats: {
        avgTrustRating:
          ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 100) / 100 : 0,
        avgTrustScorePercent:
          trustCount > 0 ? Math.round(trustSum / trustCount) : 100,
        totalReviews,
        replyRatePercent,
      },
    };
  }
}
