import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import { PlatformCampaignsService } from '../campaigns/platform-campaigns.service';
import { VisualSearchService } from '../catalog/visual-search.service';
import {
  AddressDto,
  ProductCategory,
  SellerProductDto,
  ShopStatus,
  TargetGender,
  toSellerSkuDto,
} from '../common/dto/sku-response.dto';
import {
  SellerShippingChannelsDto,
  ShopVoucherDto,
  StorefrontBlockDto,
  StorefrontBlockType,
  StorefrontLayoutDto,
} from '../common/dto/shop-storefront.dto';
import { inferDefaultTaxonomy } from '../catalog/shopee-taxonomy.constant';
import {
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
} from '../database/in-memory-store';
import {
  ProductDocument,
  ProductModel,
  ProductVariantSubdocument,
} from '../database/schemas/product-variant.schema';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';
import {
  sanitizeStorefrontHtmlFragment,
  validateStorefrontCss,
} from './storefront-css';
import { SellerCampaignStore } from './seller-campaign.store';
import { syncVoucherPolicy } from './seller-voucher-policy';

const VALID_CATEGORIES: readonly ProductCategory[] = [
  'FASHION',
  'LIPSTICK',
  'SKINCARE',
];

export interface SellerPickupAddressInput {
  recipientName?: string;
  fullName?: string;
  phone?: string;
  province: string;
  district?: string;
  ward?: string;
  streetAddress?: string;
  addressLine?: string;
  lat?: number | null;
  lng?: number | null;
  isDefault?: boolean;
}

export interface UpsertSellerShopDto {
  name: string;
  description?: string | null;
  policyAndPromotions: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  themeColor?: string;
  contactPhone?: string | null;
  shippingChannels?: SellerShippingChannelsDto;
  pickupAddress?: SellerPickupAddressInput | null;
  /** Any attempt to spoof another shopId in payload is rejected (`BR-CAT-01`). */
  shopId?: string;
}

export interface UpsertVariantInput {
  id?: string;
  skuCode: string;
  attributes?: Record<string, string>;
  sellingPrice: number;
  stock: number;
}

export interface CreateSellerProductDto {
  shopId?: string;
  category: ProductCategory;
  targetGender?: TargetGender;
  subCategory?: string;
  categoryPath?: string[];
  brand?: string | null;
  name: string;
  description: string;
  specifications?: Array<{ name: string; value: string }>;
  images?: string[];
  weightGrams?: number;
  status?: 'ACTIVE' | 'INACTIVE';
  variants: UpsertVariantInput[];
}

export interface UpdateSellerProductDto extends Partial<CreateSellerProductDto> {
  /** Optimistic locking version (`T011`). */
  version: number;
}

export interface UpdateShopDecorationDto {
  themeColor?: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  blocks: StorefrontBlockDto[];
  pageStyle?: StorefrontLayoutDto['pageStyle'];
  customCss?: string;
  composition?: StorefrontLayoutDto['composition'];
}

export interface UpdateShopVouchersDto {
  vouchers: ShopVoucherDto[];
}

export interface QuickUpdateSellerProductDto {
  status?: 'ACTIVE' | 'INACTIVE';
  variants?: Array<{
    id: string;
    sellingPrice?: number;
    stock?: number;
  }>;
}

export interface SellerShopResponseDto {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  policyAndPromotions: string;
  logoUrl: string | null;
  coverUrl: string | null;
  themeColor: string;
  contactPhone: string | null;
  shippingChannels: SellerShippingChannelsDto;
  pickupAddress: (AddressDto & { addressLine?: string; fullName?: string }) | null;
  vouchers: ShopVoucherDto[];
  storefrontLayout: StorefrontLayoutDto | null;
  status: ShopStatus;
}

@Injectable()
export class SellerService {
  constructor(
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    private readonly visualSearchService?: VisualSearchService,
    private readonly campaignStore: SellerCampaignStore = new SellerCampaignStore(),
    @Optional()
    private readonly platformCampaigns?: PlatformCampaignsService,
  ) {}

  private toSellerProductDto(raw: {
    _id?: string;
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
    specifications?: Array<{ name: string; value: string }>;
    images?: string[];
    weightGrams?: number;
    policyAndPromotions: string;
    status: 'ACTIVE' | 'INACTIVE';
    version: number;
    variants: Array<{
      id: string;
      skuCode: string;
      attributes: Record<string, string>;
      sellingPrice: number;
      stock: number;
      version?: number;
    }>;
  }): SellerProductDto {
    const inferred = inferDefaultTaxonomy(raw.category, raw.name, raw.targetGender);
    return {
      id: String(raw.id ?? raw._id),
      shopId: String(raw.shopId),
      shopName: raw.shopName,
      category: raw.category,
      targetGender: raw.targetGender ?? inferred.targetGender,
      subCategory: raw.subCategory ?? inferred.subCategory,
      categoryPath:
        Array.isArray(raw.categoryPath) && raw.categoryPath.length > 0
          ? raw.categoryPath
          : inferred.categoryPath,
      brand:
        typeof raw.brand === 'string' && raw.brand.trim().length > 0
          ? raw.brand.trim()
          : null,
      name: raw.name,
      description: raw.description,
      specifications: Array.isArray(raw.specifications)
        ? raw.specifications.filter(
            (s) =>
              s &&
              typeof s.name === 'string' &&
              s.name.trim() &&
              typeof s.value === 'string' &&
              s.value.trim(),
          )
        : [],
      images: raw.images ?? [],
      weightGrams: raw.weightGrams ?? 200,
      policyAndPromotions: raw.policyAndPromotions,
      status: raw.status,
      version: Number(raw.version ?? 1),
      variants: (raw.variants ?? []).map(toSellerSkuDto),
    };
  }

  private normalizePickupAddress(
    input: SellerPickupAddressInput | null | undefined,
    fallbackName: string,
    fallbackPhone?: string | null,
  ): (AddressDto & { addressLine?: string; fullName?: string }) | null {
    if (!input) return null;
    const province = (input.province ?? '').trim();
    if (!province) {
      throw new BadRequestException(
        'Địa chỉ kho lấy hàng (pickupAddress) cần có tỉnh/thành phố (province).',
      );
    }
    const street = (input.streetAddress ?? input.addressLine ?? '').trim();
    const recipient = (
      input.recipientName ??
      input.fullName ??
      fallbackName
    ).trim();
    const phone = (input.phone ?? fallbackPhone ?? '').trim();
    return {
      recipientName: recipient,
      fullName: recipient,
      phone,
      province,
      district: (input.district ?? '').trim(),
      ward: (input.ward ?? '').trim(),
      streetAddress: street,
      addressLine: (input.addressLine ?? street).trim(),
      lat: typeof input.lat === 'number' ? input.lat : null,
      lng: typeof input.lng === 'number' ? input.lng : null,
      isDefault: input.isDefault ?? true,
    };
  }

  private toShopResponseDto(raw: {
    _id?: unknown;
    id?: string;
    ownerId: string;
    name: string;
    description?: string | null;
    policyAndPromotions: string;
    logoUrl?: string | null;
    coverUrl?: string | null;
    themeColor?: string;
    contactPhone?: string | null;
    shippingChannels?: SellerShippingChannelsDto;
    pickupAddress?: (AddressDto & { addressLine?: string; fullName?: string }) | null;
    vouchers?: ShopVoucherDto[];
    storefrontLayout?: StorefrontLayoutDto | null;
    status: ShopStatus;
  }): SellerShopResponseDto {
    const pickup = raw.pickupAddress
      ? {
          ...raw.pickupAddress,
          fullName: raw.pickupAddress.fullName ?? raw.pickupAddress.recipientName,
          addressLine:
            raw.pickupAddress.addressLine ??
            [
              raw.pickupAddress.streetAddress,
              raw.pickupAddress.ward,
              raw.pickupAddress.district,
              raw.pickupAddress.province,
            ]
              .filter(Boolean)
              .join(', '),
        }
      : null;

    return {
      id: String(raw.id ?? raw._id),
      ownerId: raw.ownerId,
      name: raw.name,
      description: raw.description ?? null,
      policyAndPromotions: raw.policyAndPromotions,
      logoUrl: raw.logoUrl ?? null,
      coverUrl: raw.coverUrl ?? null,
      themeColor: raw.themeColor || '#111827',
      contactPhone: raw.contactPhone ?? null,
      shippingChannels: {
        standardEnabled: raw.shippingChannels?.standardEnabled ?? true,
        expressEnabled: raw.shippingChannels?.expressEnabled ?? true,
      },
      pickupAddress: pickup,
      vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
      storefrontLayout: raw.storefrontLayout ?? null,
      status: raw.status,
    };
  }

  async getMyShop(user: AuthenticatedUser): Promise<SellerShopResponseDto | null> {
    if (this.shopModel) {
      const doc = await this.shopModel.findOne({ ownerId: user.sub }).lean();
      if (!doc) return null;
      return this.toShopResponseDto(doc as never);
    }

    const mem = IN_MEMORY_SHOPS.find((s) => s.ownerId === user.sub);
    return mem ? this.toShopResponseDto(mem) : null;
  }

  async requireOwnedShop(user: AuthenticatedUser): Promise<SellerShopResponseDto> {
    const shop = await this.getMyShop(user);
    if (!shop) {
      throw new ForbiddenException(
        'Bạn chưa khởi tạo gian hàng. Vui lòng thiết lập hồ sơ gian hàng để tiếp tục.',
      );
    }
    if (shop.status === 'SUSPENDED') {
      throw new ForbiddenException('Gian hàng đang bị tạm khóa.');
    }
    return shop;
  }

  async upsertMyShop(
    user: AuthenticatedUser,
    dto: UpsertSellerShopDto,
  ): Promise<SellerShopResponseDto> {
    const name = (dto.name ?? '').trim();
    const policyAndPromotions = (dto.policyAndPromotions ?? '').trim();
    const description =
      dto.description !== undefined && dto.description !== null
        ? dto.description.trim()
        : null;

    if (!name || name.length > 120) {
      throw new BadRequestException('Tên gian hàng bắt buộc từ 1–120 ký tự.');
    }
    if (!policyAndPromotions) {
      throw new BadRequestException(
        'Chính sách & khuyến mãi (policyAndPromotions) không được để trống.',
      );
    }

    const existing = await this.getMyShop(user);
    if (dto.shopId && existing && dto.shopId !== existing.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không được phép chỉnh sửa shopId của chủ shop khác.',
      );
    }

    const logoUrl =
      dto.logoUrl !== undefined
        ? (dto.logoUrl ?? '').trim() || null
        : existing?.logoUrl ?? null;
    const coverUrl =
      dto.coverUrl !== undefined
        ? (dto.coverUrl ?? '').trim() || null
        : existing?.coverUrl ?? null;
    const themeColor =
      dto.themeColor !== undefined && dto.themeColor.trim()
        ? dto.themeColor.trim()
        : existing?.themeColor || '#111827';
    const contactPhone =
      dto.contactPhone !== undefined
        ? (dto.contactPhone ?? '').trim() || null
        : existing?.contactPhone ?? null;
    const shippingChannels: SellerShippingChannelsDto = {
      standardEnabled:
        dto.shippingChannels?.standardEnabled ??
        existing?.shippingChannels?.standardEnabled ??
        true,
      expressEnabled:
        dto.shippingChannels?.expressEnabled ??
        existing?.shippingChannels?.expressEnabled ??
        true,
    };
    const pickupAddress =
      dto.pickupAddress !== undefined
        ? this.normalizePickupAddress(dto.pickupAddress, name, contactPhone)
        : existing?.pickupAddress ?? null;

    if (this.shopModel) {
      const shopId = existing ? existing.id : randomUUID();
      const saved = await this.shopModel
        .findOneAndUpdate(
          { ownerId: user.sub },
          {
            $set: {
              name,
              description,
              policyAndPromotions,
              logoUrl,
              coverUrl,
              themeColor,
              contactPhone,
              shippingChannels,
              pickupAddress,
            },
            $setOnInsert: {
              _id: shopId,
              ownerId: user.sub,
              vouchers: [],
              storefrontLayout: null,
              status: 'ACTIVE',
            },
          },
          { upsert: true, new: true },
        )
        .lean();

      if (this.productModel && saved) {
        await this.productModel.updateMany(
          { shopId: String(saved._id) },
          { $set: { shopName: name, policyAndPromotions } },
        );
      }

      return this.toShopResponseDto(saved as never);
    }

    if (existing) {
      const idx = IN_MEMORY_SHOPS.findIndex((s) => s.id === existing.id);
      IN_MEMORY_SHOPS[idx] = {
        ...IN_MEMORY_SHOPS[idx],
        name,
        description,
        policyAndPromotions,
        logoUrl,
        coverUrl,
        themeColor,
        contactPhone,
        shippingChannels,
        pickupAddress,
      };
      for (const p of IN_MEMORY_PRODUCTS) {
        if (p.shopId === existing.id) {
          p.shopName = name;
          p.policyAndPromotions = policyAndPromotions;
        }
      }
      return this.toShopResponseDto(IN_MEMORY_SHOPS[idx]);
    }

    const created = {
      id: randomUUID(),
      ownerId: user.sub,
      name,
      description,
      policyAndPromotions,
      logoUrl,
      coverUrl,
      themeColor,
      contactPhone,
      shippingChannels,
      pickupAddress,
      vouchers: [],
      storefrontLayout: null,
      status: 'ACTIVE' as ShopStatus,
    };
    IN_MEMORY_SHOPS.push(created);
    return this.toShopResponseDto(created);
  }

  private validateVariants(
    variants: UpsertVariantInput[],
    currentVariants: ProductVariantSubdocument[] = [],
  ): ProductVariantSubdocument[] {
    if (!Array.isArray(variants) || variants.length === 0) {
      throw new BadRequestException('Sản phẩm phải có ít nhất 1 biến thể SKU.');
    }

    const seenSkuCodes = new Set<string>();
    return variants.map((v) => {
      const skuCode = (v.skuCode ?? '').trim().toUpperCase();
      if (!skuCode) {
        throw new BadRequestException('Mã skuCode không được để trống.');
      }
      if (seenSkuCodes.has(skuCode)) {
        throw new ConflictException(`Trùng mã SKU '${skuCode}' trong cùng sản phẩm.`);
      }
      seenSkuCodes.add(skuCode);

      const sellingPrice = Number(v.sellingPrice);
      const stock = Number(v.stock);

      if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
        throw new BadRequestException(`Giá bán của SKU '${skuCode}' phải > 0.`);
      }
      if (!Number.isFinite(stock) || stock < 0) {
        throw new BadRequestException(`Tồn kho của SKU '${skuCode}' phải >= 0.`);
      }

      const id = v.id?.trim();
      const current = currentVariants.find((variant) =>
        id ? variant.id === id : variant.skuCode === skuCode,
      );
      return {
        id: id || randomUUID(),
        skuCode,
        attributes: v.attributes ?? {},
        sellingPrice,
        stock,
        version: 1,
        ...(current?.batchCode !== undefined ? { batchCode: current.batchCode } : {}),
        ...(current?.expiryDate !== undefined ? { expiryDate: current.expiryDate } : {}),
      };
    });
  }

  async listMyProducts(user: AuthenticatedUser): Promise<SellerProductDto[]> {
    const shop = await this.requireOwnedShop(user);
    if (this.productModel) {
      const docs = await this.productModel
        .find({ shopId: shop.id })
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) => this.toSellerProductDto(d as never));
    }

    return IN_MEMORY_PRODUCTS.filter((p) => p.shopId === shop.id).map((p) =>
      this.toSellerProductDto(p),
    );
  }

  async getMyProductById(
    user: AuthenticatedUser,
    productId: string,
  ): Promise<SellerProductDto> {
    const shop = await this.requireOwnedShop(user);

    if (this.productModel) {
      const doc = await this.productModel.findById(productId).lean();
      if (!doc) {
        throw new NotFoundException('Không tìm thấy sản phẩm.');
      }
      if (String(doc.shopId) !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Không có quyền truy cập sản phẩm quản trị của shop khác.',
        );
      }
      return this.toSellerProductDto(doc as never);
    }

    const mem = IN_MEMORY_PRODUCTS.find((p) => p.id === productId);
    if (!mem) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }
    if (mem.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không có quyền truy cập sản phẩm quản trị của shop khác.',
      );
    }
    return this.toSellerProductDto(mem);
  }

  async createMyProduct(
    user: AuthenticatedUser,
    dto: CreateSellerProductDto,
  ): Promise<SellerProductDto> {
    const shop = await this.requireOwnedShop(user);
    if (dto.shopId && dto.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không được phép đăng sản phẩm vào shopId của người khác.',
      );
    }

    if (!VALID_CATEGORIES.includes(dto.category)) {
      throw new BadRequestException(
        'Ngành hàng không hợp lệ (chỉ nhận FASHION, LIPSTICK, SKINCARE).',
      );
    }
    const name = (dto.name ?? '').trim();
    const description = (dto.description ?? '').trim();
    if (!name || name.length > 200) {
      throw new BadRequestException('Tên sản phẩm bắt buộc từ 1–200 ký tự.');
    }
    if (!description) {
      throw new BadRequestException('Mô tả sản phẩm không được để trống.');
    }

    const variants = this.validateVariants(dto.variants);
    const skuCodes = variants.map((v) => v.skuCode);
    const productId = randomUUID();
    const status = dto.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const inferredTax = inferDefaultTaxonomy(dto.category, name, dto.targetGender);
    const targetGender: TargetGender = dto.targetGender ?? inferredTax.targetGender;
    const subCategory = dto.subCategory?.trim() || inferredTax.subCategory;
    const categoryPath =
      Array.isArray(dto.categoryPath) && dto.categoryPath.length > 0
        ? dto.categoryPath
        : inferredTax.categoryPath;

    if (this.productModel) {
      const duplicateSku = await this.productModel
        .findOne({ shopId: shop.id, 'variants.skuCode': { $in: skuCodes } })
        .lean();
      if (duplicateSku) {
        throw new ConflictException('Mã SKU đã tồn tại trong gian hàng của bạn.');
      }

      const cleanSpecs = Array.isArray(dto.specifications)
        ? dto.specifications
            .filter((s) => s?.name?.trim() && s?.value?.trim())
            .map((s) => ({ name: s.name.trim(), value: s.value.trim() }))
        : [];
      const cleanBrand =
        typeof dto.brand === 'string' && dto.brand.trim().length > 0
          ? dto.brand.trim()
          : null;

      await this.productModel.create({
        _id: productId,
        shopId: shop.id,
        shopName: shop.name,
        category: dto.category,
        targetGender,
        subCategory,
        categoryPath,
        brand: cleanBrand,
        name,
        description,
        specifications: cleanSpecs,
        images: dto.images ?? [],
        weightGrams: dto.weightGrams ?? 200,
        policyAndPromotions: shop.policyAndPromotions,
        status,
        version: 1,
        variants,
      });
      if (dto.images?.[0]) {
        void this.visualSearchService?.embedAndSaveProductImage(
          productId,
          dto.images[0],
        );
      }
      return this.getMyProductById(user, productId);
    }

    const memDup = IN_MEMORY_PRODUCTS.some(
      (p) =>
        p.shopId === shop.id &&
        p.variants.some((v) => skuCodes.includes(v.skuCode)),
    );
    if (memDup) {
      throw new ConflictException('Mã SKU đã tồn tại trong gian hàng của bạn.');
    }

    const record = {
      id: productId,
      shopId: shop.id,
      shopName: shop.name,
      category: dto.category,
      name,
      description,
      images: dto.images ?? [],
      weightGrams: dto.weightGrams ?? 200,
      policyAndPromotions: shop.policyAndPromotions,
      status: status as 'ACTIVE' | 'INACTIVE',
      version: 1,
      variants,
    };
    IN_MEMORY_PRODUCTS.unshift(record);
    if (dto.images?.[0]) {
      void this.visualSearchService?.embedAndSaveProductImage(
        productId,
        dto.images[0],
      );
    }
    return this.toSellerProductDto(record);
  }

  async updateMyProduct(
    user: AuthenticatedUser,
    productId: string,
    dto: UpdateSellerProductDto,
  ): Promise<SellerProductDto> {
    const shop = await this.requireOwnedShop(user);
    if (dto.shopId && dto.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không được phép chuyển sản phẩm sang shop khác.',
      );
    }
    if (dto.version === undefined || !Number.isInteger(Number(dto.version))) {
      throw new BadRequestException(
        'Thiếu trường version để kiểm tra chống ghi đè (Optimistic Locking).',
      );
    }
    const expectedVersion = Number(dto.version);

    if (this.productModel) {
      const current = await this.productModel.findById(productId).lean();
      if (!current) {
        throw new NotFoundException('Không tìm thấy sản phẩm.');
      }
      if (String(current.shopId) !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Không được phép chỉnh sửa sản phẩm của shop khác.',
        );
      }
      if (Number(current.version) !== expectedVersion) {
        throw new ConflictException(
          `Xung đột phiên bản (expected=${expectedVersion}, actual=${current.version}). Vui lòng tải lại dữ liệu mới nhất.`,
        );
      }

      const nextCategory = dto.category ?? current.category;
      if (!VALID_CATEGORIES.includes(nextCategory)) {
        throw new BadRequestException('Ngành hàng không hợp lệ.');
      }
      const nextName = dto.name !== undefined ? dto.name.trim() : current.name;
      const nextDesc =
        dto.description !== undefined
          ? dto.description.trim()
          : current.description;
      if (!nextName || !nextDesc) {
        throw new BadRequestException('Tên và mô tả sản phẩm không được để trống.');
      }

      const nextVariants = dto.variants
        ? this.validateVariants(dto.variants, current.variants)
        : current.variants;

      // Mức 3: T-24h / Live Campaign Price Lock Guard
      const isDeactivating = dto.status === 'INACTIVE' && current.status !== 'INACTIVE';
      const oldPriceById = new Map(
        (current.variants ?? []).map((v) => [String(v.id), Number(v.sellingPrice)]),
      );
      const isPriceMutated =
        Boolean(dto.variants) &&
        nextVariants.some((v) => {
          const prev = oldPriceById.get(String(v.id));
          return prev !== undefined && prev !== Number(v.sellingPrice);
        });
      if (isDeactivating || isPriceMutated) {
        const lock = await this.platformCampaigns?.evaluateProductPriceLock(productId);
        if (lock?.locked) {
          throw new ConflictException(
            `Sản phẩm đang bị khóa giá (T-${lock.lockPriceBeforeHours ?? 24}h) vì đã được duyệt vào chiến dịch "${lock.campaignName}". Bạn vẫn có thể cập nhật tồn kho nhưng không thể đổi giá hoặc ẩn sản phẩm trong thời gian chiến dịch.`,
          );
        }
      }

      if (dto.variants) {
        const skuCodes = nextVariants.map((v) => v.skuCode);
        const dup = await this.productModel
          .findOne({
            _id: { $ne: productId },
            shopId: shop.id,
            'variants.skuCode': { $in: skuCodes },
          })
          .lean();
        if (dup) {
          throw new ConflictException('Mã SKU bị trùng với một sản phẩm khác của shop.');
        }
      }

      const nextInferred = inferDefaultTaxonomy(
        nextCategory,
        nextName,
        dto.targetGender ?? (current.targetGender as TargetGender | undefined),
      );
      const nextGender: TargetGender =
        dto.targetGender ??
        (current.targetGender as TargetGender | undefined) ??
        nextInferred.targetGender;
      const nextSubCategory =
        dto.subCategory !== undefined
          ? dto.subCategory.trim()
          : current.subCategory ?? nextInferred.subCategory;
      const nextCategoryPath =
        Array.isArray(dto.categoryPath) && dto.categoryPath.length > 0
          ? dto.categoryPath
          : Array.isArray(current.categoryPath) && current.categoryPath.length > 0
            ? current.categoryPath
            : nextInferred.categoryPath;

      const updated = await this.productModel
        .findOneAndUpdate(
          { _id: productId, shopId: shop.id, version: expectedVersion },
          {
            $set: {
              category: nextCategory,
              targetGender: nextGender,
              subCategory: nextSubCategory,
              categoryPath: nextCategoryPath,
              ...(dto.brand !== undefined
                ? { brand: dto.brand ? dto.brand.trim() : null }
                : {}),
              name: nextName,
              description: nextDesc,
              ...(Array.isArray(dto.specifications)
                ? {
                    specifications: dto.specifications
                      .filter((s) => s?.name?.trim() && s?.value?.trim())
                      .map((s) => ({
                        name: s.name.trim(),
                        value: s.value.trim(),
                      })),
                  }
                : {}),
              images: dto.images ?? current.images ?? [],
              weightGrams: dto.weightGrams ?? current.weightGrams ?? 200,
              status: dto.status ?? current.status,
              variants: nextVariants,
              version: expectedVersion + 1,
            },
          },
          { new: true },
        )
        .lean();

      if (!updated) {
        throw new ConflictException('Xung đột phiên bản khi lưu đồng thời.');
      }
      const prevPrimaryImg = current.images?.[0] ?? '';
      const nextPrimaryImg = dto.images?.[0] ?? '';
      if (nextPrimaryImg && nextPrimaryImg !== prevPrimaryImg) {
        void this.visualSearchService?.embedAndSaveProductImage(
          productId,
          nextPrimaryImg,
        );
      }
      return this.toSellerProductDto(updated as never);
    }

    const idx = IN_MEMORY_PRODUCTS.findIndex((p) => p.id === productId);
    if (idx < 0) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }
    const currentMem = IN_MEMORY_PRODUCTS[idx];
    if (currentMem.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không được phép chỉnh sửa sản phẩm của shop khác.',
      );
    }
    if (currentMem.version !== expectedVersion) {
      throw new ConflictException(
        `Xung đột phiên bản (expected=${expectedVersion}, actual=${currentMem.version}).`,
      );
    }

    const nextVariants = dto.variants
      ? this.validateVariants(dto.variants, currentMem.variants)
      : currentMem.variants;
    if (dto.variants) {
      const skuCodes = nextVariants.map((v) => v.skuCode);
      const dupMem = IN_MEMORY_PRODUCTS.some(
        (p) =>
          p.id !== productId &&
          p.shopId === shop.id &&
          p.variants.some((v) => skuCodes.includes(v.skuCode)),
      );
      if (dupMem) {
        throw new ConflictException('Mã SKU bị trùng với một sản phẩm khác của shop.');
      }
    }

    IN_MEMORY_PRODUCTS[idx] = {
      ...currentMem,
      category: dto.category ?? currentMem.category,
      name: dto.name !== undefined ? dto.name.trim() : currentMem.name,
      description:
        dto.description !== undefined ? dto.description.trim() : currentMem.description,
      images: dto.images ?? currentMem.images,
      weightGrams: dto.weightGrams ?? currentMem.weightGrams,
      status: dto.status ?? currentMem.status,
      variants: nextVariants,
      version: expectedVersion + 1,
    };
    const prevMemImg = currentMem.images?.[0] ?? '';
    const nextMemImg = dto.images?.[0] ?? '';
    if (nextMemImg && nextMemImg !== prevMemImg) {
      void this.visualSearchService?.embedAndSaveProductImage(
        productId,
        nextMemImg,
      );
    }
    return this.toSellerProductDto(IN_MEMORY_PRODUCTS[idx]);
  }

  /**
   * DAC-32: Save & publish Shop Decoration layout (`storefrontLayout` + `themeColor`/`logoUrl`/`coverUrl`).
   * Validates the supported block types and the 8-block limit (`D-047`).
   */
  async updateMyDecoration(
    user: AuthenticatedUser,
    dto: UpdateShopDecorationDto,
  ): Promise<{
    shopId: string;
    themeColor: string;
    logoUrl: string | null;
    coverUrl: string | null;
    storefrontLayout: StorefrontLayoutDto;
  }> {
    const shop = await this.requireOwnedShop(user);
    if (!Array.isArray(dto?.blocks)) {
      throw new BadRequestException('Danh sách blocks trang trí shop phải là một mảng.');
    }
    if (dto.blocks.length > 8) {
      throw new BadRequestException(
        'Bố cục Trang Trí Shop chỉ cho phép tối đa 8 block (D-047).',
      );
    }

    const allowedTypes: readonly StorefrontBlockType[] = [
      'HERO_BANNER',
      'PRODUCT_COLLECTION',
      'LOOKBOOK_GRID',
      'PROMO_HIGHLIGHT',
      'BRAND_STORY',
      'PRODUCT_SPOTLIGHT',
      'SHOP_THE_LOOK',
      'FLASH_DEAL',
      'SEASONAL_CAMPAIGN',
      'CUSTOM_HTML',
    ];

    const sanitizedBlocks: StorefrontBlockDto[] = dto.blocks.map((blk, i) => {
      if (!blk || typeof blk !== 'object') {
        throw new BadRequestException(`Block thứ ${i + 1} không hợp lệ.`);
      }
      if (!allowedTypes.includes(blk.type)) {
        throw new BadRequestException(
          `Loại block "${String(blk.type)}" không hợp lệ. Chỉ nhận: ${allowedTypes.join(', ')}.`,
        );
      }
      if (
        blk.width !== undefined &&
        blk.width !== null &&
        blk.width !== 'CONTENT' &&
        blk.width !== 'FULL'
      ) {
        throw new BadRequestException(`Chiều rộng block thứ ${i + 1} không hợp lệ.`);
      }
      const id = String(blk.id ?? '').trim() || `blk-${Date.now()}-${i + 1}`;
      return {
        ...blk,
        id,
        enabled: blk.enabled !== false,
        width: blk.width === 'FULL' ? 'FULL' : 'CONTENT',
        ...(blk.htmlContent !== undefined
          ? { htmlContent: sanitizeStorefrontHtmlFragment(blk.htmlContent) }
          : {}),
      };
    });

    const style = dto.pageStyle;
    const pageStyle = style === undefined ? shop.storefrontLayout?.pageStyle : style;
    if (pageStyle) {
      if (!['COMPACT', 'STANDARD', 'WIDE', 'FULL'].includes(pageStyle.contentWidth)) {
        throw new BadRequestException('Chiều rộng trang shop không hợp lệ.');
      }
      for (const color of [pageStyle.backgroundColor, pageStyle.surfaceColor]) {
        if (typeof color !== 'string' || !/^#[0-9a-fA-F]{3,8}$/.test(color)) {
          throw new BadRequestException('Màu nền trang shop phải là mã hex hợp lệ.');
        }
      }
      for (const [value, min, max] of [
        [pageStyle.sectionGap, 8, 96],
        [pageStyle.sidePadding, 0, 96],
        [pageStyle.cornerRadius, 0, 48],
        [pageStyle.coverHeight, 90, 440],
      ]) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
          throw new BadRequestException('Thông số kích thước trang shop không hợp lệ.');
        }
      }
      if (
        pageStyle.backgroundImageUrl &&
        (typeof pageStyle.backgroundImageUrl !== 'string' ||
          pageStyle.backgroundImageUrl.length > 2048 ||
          !/^(?:https?:\/\/|\/uploads\/)[^\s"'()<>]+$/i.test(pageStyle.backgroundImageUrl))
      ) {
        throw new BadRequestException('Ảnh nền phải là URL hợp lệ.');
      }
    }

    const nextVersion = (shop.storefrontLayout?.version ?? 0) + 1;
    const composition = dto.composition === undefined ? shop.storefrontLayout?.composition : dto.composition;
    if (composition !== undefined) {
      if (!Array.isArray(composition) || composition.length > 12) throw new BadRequestException('Bố cục mã trang shop không hợp lệ.');
      const used = new Set<string>();
      const known = new Set(sanitizedBlocks.map((block) => block.id));
      const check = (nodes: NonNullable<StorefrontLayoutDto['composition']>, depth: number) => {
        if (depth > 1 || nodes.length > 12) throw new BadRequestException('Bố cục trang shop quá sâu hoặc quá dài.');
        for (const node of nodes) {
          if (!node || typeof node !== 'object') throw new BadRequestException('Thành phần bố cục không hợp lệ.');
          if (node.type === 'BLOCK') {
            if (!known.has(node.blockId) || used.has(node.blockId) || (node.variant && !['PLAIN', 'CARD', 'SPLIT'].includes(node.variant))) throw new BadRequestException('Mã block trong bố cục không hợp lệ hoặc bị lặp.');
            used.add(node.blockId);
          } else if (node.type === 'ROW') {
            if (depth || ![2, 3].includes(node.columns) || !Array.isArray(node.children) || node.children.length < 1 || node.children.length > node.columns) throw new BadRequestException('Hàng trong bố cục không hợp lệ.');
            check(node.children, depth + 1);
          } else if (node.type === 'EDITORIAL') {
            if (typeof node.title !== 'string' || !node.title.trim() || node.title.length > 120 || (node.body && (typeof node.body !== 'string' || node.body.length > 400)) || (node.eyebrow && (typeof node.eyebrow !== 'string' || node.eyebrow.length > 60)) || (node.align && !['LEFT', 'CENTER'].includes(node.align))) throw new BadRequestException('Nội dung biên tập không hợp lệ.');
          } else throw new BadRequestException('Loại thành phần bố cục không hợp lệ.');
        }
      };
      check(composition, 0);
    }
    const customCss = validateStorefrontCss(dto.customCss === undefined ? shop.storefrontLayout?.customCss : dto.customCss);
    const storefrontLayout: StorefrontLayoutDto = {
      version: nextVersion,
      publishedAt: new Date().toISOString(),
      blocks: sanitizedBlocks,
      ...(pageStyle ? { pageStyle } : {}),
      customCss,
      ...(composition ? { composition } : {}),
    };

    const themeColor =
      dto.themeColor !== undefined && dto.themeColor.trim()
        ? dto.themeColor.trim()
        : shop.themeColor || '#111827';
    const logoUrl =
      dto.logoUrl !== undefined
        ? (dto.logoUrl ?? '').trim() || null
        : shop.logoUrl;
    const coverUrl =
      dto.coverUrl !== undefined
        ? (dto.coverUrl ?? '').trim() || null
        : shop.coverUrl;

    if (this.shopModel) {
      await this.shopModel.updateOne(
        { _id: shop.id },
        { $set: { themeColor, logoUrl, coverUrl, storefrontLayout } },
      );
    } else {
      const mem = IN_MEMORY_SHOPS.find((s) => s.id === shop.id);
      if (mem) {
        mem.themeColor = themeColor;
        mem.logoUrl = logoUrl;
        mem.coverUrl = coverUrl;
        mem.storefrontLayout = storefrontLayout;
      }
    }

    return {
      shopId: shop.id,
      themeColor,
      logoUrl,
      coverUrl,
      storefrontLayout,
    };
  }

  /**
   * DAC-32: Save up to 10 Shop Vouchers and automatically synchronize active voucher
   * summary into `policyAndPromotions` so AI Harness RAG never hallucinates (`D-048`).
   */
  async updateMyVouchers(
    user: AuthenticatedUser,
    dto: UpdateShopVouchersDto,
  ): Promise<{ vouchers: ShopVoucherDto[]; policyAndPromotions: string }> {
    const shop = await this.requireOwnedShop(user);
    if (!Array.isArray(dto?.vouchers)) {
      throw new BadRequestException('Danh sách vouchers phải là một mảng.');
    }
    if (dto.vouchers.length > 10) {
      throw new BadRequestException('Mỗi gian hàng chỉ được tạo tối đa 10 voucher.');
    }

    const seenCodes = new Set<string>();
    const vouchers: ShopVoucherDto[] = dto.vouchers.map((v, idx) => {
      const code = String(v?.code ?? '').trim().toUpperCase();
      const title = String(v?.title ?? '').trim();
      const discountType = v?.discountType;
      const discountValue = Number(v?.discountValue);
      const minOrderValue = Number(v?.minOrderValue ?? 0);
      const maxDiscount =
        v?.maxDiscount !== undefined && v?.maxDiscount !== null
          ? Number(v.maxDiscount)
          : null;

      if (!code || code.length > 32) {
        throw new BadRequestException(`Voucher #${idx + 1}: mã code không hợp lệ.`);
      }
      if (seenCodes.has(code)) {
        throw new BadRequestException(`Trùng mã voucher "${code}".`);
      }
      seenCodes.add(code);

      if (!title) {
        throw new BadRequestException(`Voucher "${code}": tiêu đề không được để trống.`);
      }
      if (discountType !== 'PERCENT' && discountType !== 'FIXED') {
        throw new BadRequestException(
          `Voucher "${code}": discountType chỉ nhận PERCENT hoặc FIXED.`,
        );
      }
      if (!Number.isFinite(discountValue) || discountValue <= 0) {
        throw new BadRequestException(`Voucher "${code}": discountValue phải > 0.`);
      }
      if (discountType === 'PERCENT' && discountValue > 100) {
        throw new BadRequestException(
          `Voucher "${code}": mức giảm PERCENT không được vượt quá 100%.`,
        );
      }
      if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
        throw new BadRequestException(`Voucher "${code}": minOrderValue phải >= 0.`);
      }

      return {
        code,
        title,
        discountType,
        discountValue,
        maxDiscount:
          maxDiscount !== null && Number.isFinite(maxDiscount) && maxDiscount > 0
            ? maxDiscount
            : null,
        minOrderValue,
        expiresAt: v?.expiresAt ? String(v.expiresAt).trim() : null,
        isActive: Boolean(v?.isActive),
      };
    });

    return this.campaignStore.atomic(shop.id, async (session) => {
      const current = await this.campaignStore.shop(shop.id, session);
      if (!current) throw new NotFoundException('Không tìm thấy gian hàng.');
      const managed = (current.vouchers ?? []).filter((voucher) => voucher.campaignProposalId);
      const managedCodes = new Set(managed.map((voucher) => voucher.code));
      const next = [
        ...vouchers.filter((voucher) => !managedCodes.has(voucher.code)),
        ...managed.map((voucher) => ({
          ...voucher,
          isActive: voucher.isActive && vouchers.some((entry) => entry.code === voucher.code && entry.isActive),
        })),
      ];
      if (next.length > 10) throw new BadRequestException('Mỗi gian hàng chỉ được tạo tối đa 10 voucher.');
      const policyAndPromotions = syncVoucherPolicy(current.policyAndPromotions, next);
      await this.campaignStore.writeShop(shop.id, { vouchers: next, policyAndPromotions }, session);
      await this.campaignStore.syncProductsPolicy(shop.id, policyAndPromotions, session);
      return { vouchers: next, policyAndPromotions };
    });
  }

  /**
   * DAC-32: Quick-update product `status` (`ACTIVE`/`INACTIVE`) and/or SKU `sellingPrice`/`stock`
   * directly from Seller Product table without sending full product form.
   */
  async quickUpdateMyProduct(
    user: AuthenticatedUser,
    productId: string,
    dto: QuickUpdateSellerProductDto,
  ): Promise<SellerProductDto> {
    const shop = await this.requireOwnedShop(user);

    if (
      dto.status !== undefined &&
      dto.status !== 'ACTIVE' &&
      dto.status !== 'INACTIVE'
    ) {
      throw new BadRequestException('Trạng thái chỉ nhận ACTIVE hoặc INACTIVE.');
    }

    const patchMap = new Map<string, { sellingPrice?: number; stock?: number }>();
    if (Array.isArray(dto.variants)) {
      for (const v of dto.variants) {
        const id = String(v?.id ?? '').trim();
        if (!id) {
          throw new BadRequestException('Mỗi biến thể sửa nhanh phải có id.');
        }
        if (v.sellingPrice !== undefined) {
          const price = Number(v.sellingPrice);
          if (!Number.isFinite(price) || price < 1000) {
            throw new BadRequestException('Giá bán sửa nhanh phải >= 1.000đ.');
          }
        }
        if (v.stock !== undefined) {
          const stock = Number(v.stock);
          if (!Number.isInteger(stock) || stock < 0) {
            throw new BadRequestException('Tồn kho phải là số nguyên >= 0.');
          }
        }
        patchMap.set(id, {
          sellingPrice: v.sellingPrice !== undefined ? Number(v.sellingPrice) : undefined,
          stock: v.stock !== undefined ? Number(v.stock) : undefined,
        });
      }
    }

    if (this.productModel) {
      const current = await this.productModel.findById(productId).lean();
      if (!current) {
        throw new NotFoundException('Không tìm thấy sản phẩm.');
      }
      if (String(current.shopId) !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Không có quyền sửa nhanh sản phẩm của shop khác.',
        );
      }

      const nextVariants = (current.variants ?? []).map((v) => {
        const patch = patchMap.get(v.id);
        if (!patch) return v;
        return {
          ...v,
          sellingPrice: patch.sellingPrice ?? v.sellingPrice,
          stock: patch.stock ?? v.stock,
        };
      });

      // Mức 3: T-24h / Live Campaign Price Lock Guard
      const isQuickDeactivating = dto.status === 'INACTIVE' && current.status !== 'INACTIVE';
      const isQuickPriceChanged = (current.variants ?? []).some((v) => {
        const patch = patchMap.get(v.id);
        return patch?.sellingPrice !== undefined && patch.sellingPrice !== Number(v.sellingPrice);
      });
      if (isQuickDeactivating || isQuickPriceChanged) {
        const lock = await this.platformCampaigns?.evaluateProductPriceLock(productId);
        if (lock?.locked) {
          throw new ConflictException(
            `Sản phẩm đang bị khóa giá (T-${lock.lockPriceBeforeHours ?? 24}h) vì đã được duyệt vào chiến dịch "${lock.campaignName}". Bạn chỉ có thể tăng tồn kho trong thời gian chiến dịch.`,
          );
        }
      }

      const updated = await this.productModel
        .findByIdAndUpdate(
          productId,
          {
            $set: {
              status: dto.status ?? current.status,
              variants: nextVariants,
              version: Number(current.version ?? 1) + 1,
            },
          },
          { new: true },
        )
        .lean();

      return this.toSellerProductDto(updated as never);
    }

    const idx = IN_MEMORY_PRODUCTS.findIndex((p) => p.id === productId);
    if (idx < 0) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }
    const currentMem = IN_MEMORY_PRODUCTS[idx];
    if (currentMem.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Không có quyền sửa nhanh sản phẩm của shop khác.',
      );
    }

    IN_MEMORY_PRODUCTS[idx] = {
      ...currentMem,
      status: dto.status ?? currentMem.status,
      variants: currentMem.variants.map((v) => {
        const patch = patchMap.get(v.id);
        if (!patch) return v;
        return {
          ...v,
          sellingPrice: patch.sellingPrice ?? v.sellingPrice,
          stock: patch.stock ?? v.stock,
        };
      }),
      version: currentMem.version + 1,
    };

    return this.toSellerProductDto(IN_MEMORY_PRODUCTS[idx]);
  }
}
