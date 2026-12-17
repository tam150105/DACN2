import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isPubliclySellable } from '../database/admin-restriction';
import { Model } from 'mongoose';
import { AddressDto, ProductCategory } from '../common/dto/sku-response.dto';
import { ShopVoucherDto } from '../common/dto/shop-storefront.dto';
import { PlatformCampaignsService } from '../campaigns/platform-campaigns.service';
import {
  IN_MEMORY_CARTS,
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
  InMemoryCartItemRecord,
} from '../database/in-memory-store';
import { CartDocument, CartModel } from '../database/schemas/cart.schema';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';

export interface AddCartItemDto {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface UpdateCartItemDto {
  quantity?: number;
  selected?: boolean;
}

export interface EnrichedCartItemDto {
  productId: string;
  variantId: string;
  shopId: string;
  productName: string;
  skuCode: string;
  attributes: Record<string, string>;
  imageUrl: string | null;
  unitSellingPrice: number;
  originalUnitPrice?: number | null;
  category?: ProductCategory;
  campaignId?: string | null;
  campaignItemId?: string | null;
  campaignBadge?: string | null;
  campaignDiscountPct?: number | null;
  weightGrams: number;
  quantity: number;
  selected: boolean;
  lineTotal: number;
  currentStock: number;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export interface CartShopGroupDto {
  shopId: string;
  shopName: string;
  pickupAddress: AddressDto | null;
  availableVouchers: ShopVoucherDto[];
  items: EnrichedCartItemDto[];
  selectedItemCount: number;
  selectedSubtotal: number;
  selectedWeightGrams: number;
}

export interface BuyerCartResponseDto {
  cartId: string;
  buyerId: string;
  shopGroups: CartShopGroupDto[];
  availablePlatformVouchers?: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    fundingType: 'PLATFORM_100' | 'CO_FUNDED';
    platformSharePct: number;
    sellerSharePct: number;
    discountType: 'PERCENT' | 'FIXED';
    discountValue: number;
    maxDiscount: number | null;
    minOrderValue: number;
    applicableCategories: ProductCategory[];
    remainingUses: number;
    isClaimed: boolean;
    endsAt: string;
  }>;
  totalItems: number;
  selectedItemCount: number;
  selectedGoodsSubtotal: number;
}

interface ProductLookupResult {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  name: string;
  images: string[];
  weightGrams: number;
  status: 'ACTIVE' | 'INACTIVE';
  variants: Array<{
    id: string;
    skuCode: string;
    attributes: Record<string, string>;
    sellingPrice: number;
    stock: number;
  }>;
}

interface ShopLookupResult {
  id: string;
  name: string;
  status: string;
  pickupAddress: AddressDto | null;
  vouchers: ShopVoucherDto[];
}

function filterActiveVouchers(vouchers?: ShopVoucherDto[]): ShopVoucherDto[] {
  if (!Array.isArray(vouchers)) return [];
  const nowMs = Date.now();
  return vouchers.filter((v) => {
    if (!v || !v.isActive || !v.code) return false;
    if (v.expiresAt) {
      const raw = String(v.expiresAt).trim();
      const expiryMs = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? Date.parse(`${raw}T23:59:59+07:00`)
        : Date.parse(raw);
      if (Number.isFinite(expiryMs) && expiryMs < nowMs) return false;
    }
    return true;
  });
}

@Injectable()
export class CartService {
  constructor(
    @Optional()
    @InjectModel(CartModel.name)
    private readonly cartModel?: Model<CartDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
    @Optional()
    private readonly platformCampaigns?: PlatformCampaignsService,
  ) {}

  private async findProductById(
    productId: string,
  ): Promise<ProductLookupResult | null> {
    if (this.productModel) {
      const doc = await this.productModel.findById(productId).lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        shopId: String(doc.shopId),
        shopName: doc.shopName,
        category: doc.category as ProductCategory,
        name: doc.name,
        images: Array.isArray(doc.images) ? doc.images : [],
        weightGrams: typeof doc.weightGrams === 'number' ? doc.weightGrams : 200,
        status: isPubliclySellable(doc) ? 'ACTIVE' : 'INACTIVE',
        variants: (doc.variants ?? []).map((v) => ({
          id: v.id,
          skuCode: v.skuCode,
          attributes: v.attributes ?? {},
          sellingPrice: v.sellingPrice,
          stock: v.stock,
        })),
      };
    }

    const mem = IN_MEMORY_PRODUCTS.find((p) => p.id === productId);
    if (!mem) return null;
    return {
      id: mem.id,
      shopId: mem.shopId,
      shopName: mem.shopName,
      category: mem.category,
      name: mem.name,
      images: Array.isArray(mem.images) ? mem.images : [],
      weightGrams: typeof mem.weightGrams === 'number' ? mem.weightGrams : 200,
      status: isPubliclySellable(mem) ? 'ACTIVE' : 'INACTIVE',
      variants: mem.variants.map((v) => ({
        id: v.id,
        skuCode: v.skuCode,
        attributes: v.attributes ?? {},
        sellingPrice: v.sellingPrice,
        stock: v.stock,
      })),
    };
  }

  private async findShopById(shopId: string): Promise<ShopLookupResult | null> {
    if (this.shopModel) {
      const doc = await this.shopModel.findById(shopId).lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        name: doc.name,
        status: isPubliclySellable(doc) ? 'ACTIVE' : 'INACTIVE',
        pickupAddress: (doc.pickupAddress as AddressDto | null) ?? null,
        vouchers: filterActiveVouchers(doc.vouchers),
      };
    }

    const mem = IN_MEMORY_SHOPS.find((s) => s.id === shopId);
    if (!mem) return null;
    return {
      id: mem.id,
      name: mem.name,
      status: isPubliclySellable(mem) ? 'ACTIVE' : 'INACTIVE',
      pickupAddress: mem.pickupAddress ?? null,
      vouchers: filterActiveVouchers(mem.vouchers),
    };
  }

  private async loadOrCreateRawCart(buyerId: string): Promise<{
    id: string;
    buyerId: string;
    items: InMemoryCartItemRecord[];
  }> {
    if (this.cartModel) {
      const existing = await this.cartModel.findOne({ buyerId }).lean();
      if (existing) {
        return {
          id: String(existing._id),
          buyerId: existing.buyerId,
          items: (existing.items ?? []).map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            shopId: item.shopId,
            quantity: item.quantity,
            selected: item.selected,
          })),
        };
      }
      const created = await this.cartModel.create({
        _id: randomUUID(),
        buyerId,
        items: [],
      });
      return {
        id: String(created._id),
        buyerId: created.buyerId,
        items: [],
      };
    }

    let mem = IN_MEMORY_CARTS.find((c) => c.buyerId === buyerId);
    if (!mem) {
      mem = {
        id: randomUUID(),
        buyerId,
        items: [],
      };
      IN_MEMORY_CARTS.push(mem);
    }
    return mem;
  }

  private async saveRawCartItems(
    buyerId: string,
    items: InMemoryCartItemRecord[],
  ): Promise<void> {
    if (this.cartModel) {
      await this.cartModel.findOneAndUpdate(
        { buyerId },
        { $set: { items } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      return;
    }

    let mem = IN_MEMORY_CARTS.find((c) => c.buyerId === buyerId);
    if (!mem) {
      mem = { id: randomUUID(), buyerId, items: [...items] };
      IN_MEMORY_CARTS.push(mem);
    } else {
      mem.items = [...items];
    }
  }

  private async buildCartResponse(
    cartId: string,
    buyerId: string,
    rawItems: InMemoryCartItemRecord[],
  ): Promise<BuyerCartResponseDto> {
    const productCache = new Map<string, ProductLookupResult | null>();
    const shopCache = new Map<string, ShopLookupResult | null>();
    const dealMap =
      (await this.platformCampaigns?.getActiveCampaignDealMap(
        rawItems.map((i) => i.productId),
      )) ?? new Map();

    const groupMap = new Map<string, CartShopGroupDto>();

    for (const raw of rawItems) {
      if (!productCache.has(raw.productId)) {
        productCache.set(raw.productId, await this.findProductById(raw.productId));
      }
      const product = productCache.get(raw.productId) ?? null;
      const shopId = product?.shopId ?? raw.shopId;

      if (!shopCache.has(shopId)) {
        shopCache.set(shopId, await this.findShopById(shopId));
      }
      const shop = shopCache.get(shopId) ?? null;

      const variant = product?.variants.find((v) => v.id === raw.variantId) ?? null;

      let isAvailable = true;
      let unavailableReason: string | null = null;

      if (!shop || shop.status !== 'ACTIVE') {
        isAvailable = false;
        unavailableReason = 'Gian hàng hiện tạm ngưng hoạt động.';
      } else if (!product || product.status !== 'ACTIVE') {
        isAvailable = false;
        unavailableReason = 'Sản phẩm hiện không còn kinh doanh (INACTIVE).';
      } else if (!variant) {
        isAvailable = false;
        unavailableReason = 'Phân loại (SKU) này không còn tồn tại.';
      } else if (variant.stock <= 0) {
        isAvailable = false;
        unavailableReason = 'Sản phẩm đã hết hàng.';
      } else if (raw.quantity > variant.stock) {
        isAvailable = false;
        unavailableReason = `Chỉ còn ${variant.stock} sản phẩm trong kho.`;
      }

      const basePrice = variant?.sellingPrice ?? 0;
      const activeDeal = dealMap.get(raw.productId);
      const applyDeal =
        Boolean(activeDeal) &&
        basePrice > 0 &&
        activeDeal!.campaignPrice < basePrice &&
        raw.quantity <= activeDeal!.remainingQuota;
      const unitSellingPrice = applyDeal ? activeDeal!.campaignPrice : basePrice;
      const originalUnitPrice = applyDeal ? basePrice : null;
      const weightGrams = product?.weightGrams ?? 200;
      const lineTotal = unitSellingPrice * raw.quantity;

      const enrichedItem: EnrichedCartItemDto = {
        productId: raw.productId,
        variantId: raw.variantId,
        shopId,
        productName: product?.name ?? 'Sản phẩm không còn tồn tại',
        skuCode: variant?.skuCode ?? '',
        attributes: variant?.attributes ?? {},
        imageUrl: product?.images?.[0] ?? null,
        unitSellingPrice,
        originalUnitPrice,
        category: product?.category,
        campaignId: applyDeal ? activeDeal!.campaignId : null,
        campaignItemId: applyDeal ? activeDeal!.campaignItemId : null,
        campaignBadge: applyDeal ? activeDeal!.campaignBadge : null,
        campaignDiscountPct: applyDeal ? activeDeal!.discountPct : null,
        weightGrams,
        quantity: raw.quantity,
        selected: raw.selected,
        lineTotal,
        currentStock: variant?.stock ?? 0,
        isAvailable,
        unavailableReason,
      };

      let group = groupMap.get(shopId);
      if (!group) {
        group = {
          shopId,
          shopName: shop?.name ?? product?.shopName ?? 'Gian hàng',
          pickupAddress: shop?.pickupAddress ?? null,
          availableVouchers: shop?.vouchers ?? [],
          items: [],
          selectedItemCount: 0,
          selectedSubtotal: 0,
          selectedWeightGrams: 0,
        };
        groupMap.set(shopId, group);
      }

      group.items.push(enrichedItem);
      if (enrichedItem.selected && enrichedItem.isAvailable) {
        group.selectedItemCount += enrichedItem.quantity;
        group.selectedSubtotal += enrichedItem.lineTotal;
        group.selectedWeightGrams += enrichedItem.weightGrams * enrichedItem.quantity;
      }
    }

    const shopGroups = Array.from(groupMap.values());
    const totalItems = rawItems.reduce((sum, item) => sum + item.quantity, 0);
    const selectedItemCount = shopGroups.reduce(
      (sum, g) => sum + g.selectedItemCount,
      0,
    );
    const selectedGoodsSubtotal = shopGroups.reduce(
      (sum, g) => sum + g.selectedSubtotal,
      0,
    );

    const availablePlatformVouchers =
      (await this.platformCampaigns?.listActivePlatformVouchers(buyerId)) ?? [];

    return {
      cartId,
      buyerId,
      shopGroups,
      availablePlatformVouchers,
      totalItems,
      selectedItemCount,
      selectedGoodsSubtotal,
    };
  }

  async getBuyNowCart(buyerId: string, item: AddCartItemDto): Promise<BuyerCartResponseDto> {
    if (typeof item?.productId !== 'string' || typeof item?.variantId !== 'string' ||
        !item.productId.trim() || !item.variantId.trim() ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw new BadRequestException('Thông tin sản phẩm hoặc số lượng mua ngay không hợp lệ.');
    }
    const product = await this.findProductById(item.productId);
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    const preview = await this.buildCartResponse('buy-now', buyerId, [{
      shopId: product.shopId,
      productId: product.id,
      variantId: item.variantId,
      quantity: item.quantity,
      selected: true,
    }]);
    const line = preview.shopGroups[0].items[0];
    if (!line.isAvailable) throw new BadRequestException(line.unavailableReason);
    return preview;
  }

  async getCart(buyerId: string): Promise<BuyerCartResponseDto> {
    const cart = await this.loadOrCreateRawCart(buyerId);
    return this.buildCartResponse(cart.id, buyerId, cart.items);
  }

  async addItem(
    buyerId: string,
    dto: AddCartItemDto,
  ): Promise<BuyerCartResponseDto> {
    const productId = (dto.productId ?? '').trim();
    const variantId = (dto.variantId ?? '').trim();
    const quantity = Number(dto.quantity);

    if (!productId || !variantId) {
      throw new BadRequestException('Thiếu productId hoặc variantId.');
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException('Số lượng thêm vào giỏ phải là số nguyên >= 1.');
    }

    const product = await this.findProductById(productId);
    if (!product) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }
    if (product.status !== 'ACTIVE') {
      throw new BadRequestException(
        'Sản phẩm đang tạm ẩn (INACTIVE), không thể thêm vào giỏ hàng.',
      );
    }

    const shop = await this.findShopById(product.shopId);
    if (!shop || shop.status !== 'ACTIVE') {
      throw new BadRequestException(
        'Gian hàng hiện không hoạt động, không thể thêm vào giỏ hàng.',
      );
    }

    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) {
      throw new NotFoundException('Không tìm thấy phân loại SKU của sản phẩm.');
    }
    if (variant.stock <= 0) {
      throw new BadRequestException('Phân loại sản phẩm này đã hết hàng.');
    }

    const cart = await this.loadOrCreateRawCart(buyerId);
    const nextItems = cart.items.map((item) => ({ ...item }));
    const existingIndex = nextItems.findIndex((i) => i.variantId === variantId);

    const nextQuantity =
      existingIndex >= 0 ? nextItems[existingIndex].quantity + quantity : quantity;

    if (nextQuantity > variant.stock) {
      throw new BadRequestException(
        `Số lượng yêu cầu (${nextQuantity}) vượt quá tồn kho hiện tại (${variant.stock}).`,
      );
    }

    if (existingIndex >= 0) {
      nextItems[existingIndex].quantity = nextQuantity;
      nextItems[existingIndex].selected = true;
    } else {
      nextItems.push({
        productId: product.id,
        variantId: variant.id,
        shopId: product.shopId,
        quantity,
        selected: true,
      });
    }

    await this.saveRawCartItems(buyerId, nextItems);
    return this.buildCartResponse(cart.id, buyerId, nextItems);
  }

  async updateItem(
    buyerId: string,
    variantId: string,
    dto: UpdateCartItemDto,
  ): Promise<BuyerCartResponseDto> {
    const cart = await this.loadOrCreateRawCart(buyerId);
    const nextItems = cart.items.map((item) => ({ ...item }));
    const idx = nextItems.findIndex((i) => i.variantId === variantId);

    if (idx < 0) {
      throw new NotFoundException('Không tìm thấy sản phẩm trong giỏ hàng.');
    }

    if (dto.quantity !== undefined) {
      const qty = Number(dto.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        throw new BadRequestException('Số lượng phải là số nguyên >= 1.');
      }

      const product = await this.findProductById(nextItems[idx].productId);
      if (!product || product.status !== 'ACTIVE') {
        throw new BadRequestException('Sản phẩm không còn kinh doanh.');
      }
      const variant = product.variants.find((v) => v.id === variantId);
      if (!variant) {
        throw new NotFoundException('Phân loại SKU không còn tồn tại.');
      }
      if (qty > variant.stock) {
        throw new BadRequestException(
          `Số lượng yêu cầu (${qty}) vượt quá tồn kho hiện tại (${variant.stock}).`,
        );
      }
      nextItems[idx].quantity = qty;
    }

    if (dto.selected !== undefined) {
      nextItems[idx].selected = Boolean(dto.selected);
    }

    await this.saveRawCartItems(buyerId, nextItems);
    return this.buildCartResponse(cart.id, buyerId, nextItems);
  }

  async removeItem(
    buyerId: string,
    variantId: string,
  ): Promise<BuyerCartResponseDto> {
    const cart = await this.loadOrCreateRawCart(buyerId);
    const nextItems = cart.items.filter((i) => i.variantId !== variantId);
    await this.saveRawCartItems(buyerId, nextItems);
    return this.buildCartResponse(cart.id, buyerId, nextItems);
  }

  /**
   * Utility for DAC-13 checkout to remove successfully ordered variants from Buyer's cart.
   */
  async removeVariants(buyerId: string, variantIds: string[]): Promise<void> {
    if (variantIds.length === 0) return;
    const idSet = new Set(variantIds);
    const cart = await this.loadOrCreateRawCart(buyerId);
    const remaining = cart.items.filter((i) => !idSet.has(i.variantId));
    await this.saveRawCartItems(buyerId, remaining);
  }
}
