import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  IN_MEMORY_ORDERS, IN_MEMORY_PRODUCTS, IN_MEMORY_REVIEWS, IN_MEMORY_SELLER_ACTION_PROPOSALS,
  IN_MEMORY_SHOPS, InMemoryProductRecord, InMemoryReviewRecord, InMemorySellerActionProposalRecord, InMemoryShopRecord,
} from '../database/in-memory-store';
import { OrderModel, ProductModel, ReviewModel, SellerActionProposalModel, ShopModel } from '../database/schemas';

export type CampaignShop = Pick<InMemoryShopRecord, 'id' | 'name' | 'themeColor' | 'vouchers' | 'storefrontLayout' | 'policyAndPromotions' | 'autopilotConfig'>;
export type CampaignProduct = Omit<InMemoryProductRecord, 'shopName'> & {
  shopName?: string;
};
type CampaignReview = Pick<InMemoryReviewRecord, 'id' | 'shopId' | 'productId' | 'skuCode' | 'buyerDisplayName' | 'rating' | 'content' | 'source'
  | 'sellerReply' | 'aiSummary' | 'isHiddenByAdmin' | 'createdAt'>;
type CampaignOrder = { createdAt: Date; items: Pick<OrderModel['items'][number], 'productId' | 'quantity'>[] };
export type CampaignProposal = InMemorySellerActionProposalRecord;

@Injectable()
export class SellerCampaignStore {
  private readonly locks = new Map<string, Promise<void>>();

  constructor(
    @Optional() @InjectModel(ShopModel.name) private readonly shops?: Model<ShopModel>,
    @Optional() @InjectModel(ProductModel.name) private readonly products?: Model<ProductModel>,
    @Optional() @InjectModel(SellerActionProposalModel.name) private readonly proposals?: Model<SellerActionProposalModel>,
    @Optional() @InjectModel(OrderModel.name) private readonly orders?: Model<OrderModel>,
    @Optional() @InjectModel(ReviewModel.name) private readonly reviews?: Model<ReviewModel>,
  ) {}

  async locked<T>(key: string, work: () => Promise<T>) {
    const previous = this.locks.get(key);
    let release!: () => void;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.locks.set(key, current);
    try {
      await previous;
      return await work();
    } finally {
      release();
      if (this.locks.get(key) === current) this.locks.delete(key);
    }
  }

  async atomic<T>(shopId: string, work: (session: ClientSession | null) => Promise<T>): Promise<T> {
    if (this.proposals) return this.proposals.db.transaction((session) => work(session));
    return this.locked(`shop:${shopId}`, async () => {
      const restores: Array<() => void> = [];
      const capture = <V extends { id: string }>(items: V[], belongs: (item: V) => boolean) => {
        const before = new Map(items.filter(belongs).map((item) => [item.id, structuredClone(item)]));
        restores.push(() => {
          for (let index = items.length - 1; index >= 0; index--) {
            if (!belongs(items[index])) continue;
            const saved = before.get(items[index].id);
            if (saved) {
              items[index] = saved;
              before.delete(saved.id);
            } else items.splice(index, 1);
          }
          items.push(...before.values());
        });
      };
      capture(IN_MEMORY_SHOPS, (shop) => shop.id === shopId);
      capture(IN_MEMORY_PRODUCTS, (product) => product.shopId === shopId);
      capture(IN_MEMORY_SELLER_ACTION_PROPOSALS, (proposal) => proposal.shopId === shopId);
      capture(IN_MEMORY_ORDERS, (order) => order.shopId === shopId);
      capture(IN_MEMORY_REVIEWS, (review) => review.shopId === shopId);
      try {
        return await work(null);
      } catch (error) {
        for (const restore of restores) restore();
        throw error;
      }
    });
  }

  async shop(shopId: string, session: ClientSession | null = null): Promise<CampaignShop | undefined> {
    if (!this.shops) return IN_MEMORY_SHOPS.find(({ id }) => id === shopId);
    const doc = await this.shops.findById(shopId).session(session).lean();
    return doc ? { ...doc, id: String(doc._id) } : undefined;
  }

  async writeShop(shopId: string, fields: Partial<CampaignShop>, session: ClientSession | null) {
    const entries = Object.entries(fields);
    const set = Object.fromEntries(entries.filter(([, value]) => value !== undefined));
    const unset = Object.fromEntries(entries.filter(([, value]) => value === undefined).map(([key]) => [key, 1]));
    if (this.shops) await this.shops.updateOne({ _id: shopId }, { $set: set, $unset: unset }, { session: session ?? undefined });
    else {
      const shop = IN_MEMORY_SHOPS.find(({ id }) => id === shopId)!;
      Object.assign(shop, set);
      for (const key of Object.keys(unset)) delete (shop as unknown as Record<string, unknown>)[key];
    }
  }

  async shopProducts(shopId: string, session: ClientSession | null = null, ids?: string[], full = false): Promise<CampaignProduct[]> {
    if (!this.products) {
      return IN_MEMORY_PRODUCTS.filter((product) => product.shopId === shopId && (!ids || ids.includes(product.id)));
    }
    const query = this.products.find({ shopId, ...(ids ? { _id: { $in: ids } } : {}) }).session(session);
    if (full) query.select('+visualEmbedding +visualEmbeddingModel');
    return (await query.lean()).map((product) => ({
      ...product, id: String(product._id), version: product.version ?? 1, variants: product.variants ?? [],
    }));
  }

  async writeProduct(shopId: string, id: string, fields: Partial<CampaignProduct>, session: ClientSession | null) {
    if (this.products) {
      const unset = Object.fromEntries(Object.entries(fields).filter(([, value]) => value === undefined).map(([key]) => [key, 1]));
      const set = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
      await this.products.updateOne({ _id: id, shopId }, { $set: set, $unset: unset, $inc: { version: 1 } }, { session: session ?? undefined });
    } else {
      const product = IN_MEMORY_PRODUCTS.find((item) => item.id === id && item.shopId === shopId);
      if (product) {
        Object.assign(product, fields);
        for (const [key, value] of Object.entries(fields)) if (value === undefined) delete (product as unknown as Record<string, unknown>)[key];
        product.version++;
      }
    }
  }

  async syncProductsPolicy(shopId: string, policy: string, session: ClientSession | null) {
    if (this.products) await this.products.updateMany({ shopId }, { $set: { policyAndPromotions: policy } }, { session: session ?? undefined });
    else for (const product of IN_MEMORY_PRODUCTS) if (product.shopId === shopId) product.policyAndPromotions = policy;
  }

  async list(shopId: string, session: ClientSession | null = null): Promise<CampaignProposal[]> {
    if (!this.proposals) return IN_MEMORY_SELLER_ACTION_PROPOSALS.filter((item) => item.shopId === shopId);
    const docs = await this.proposals.find({ shopId }).session(session).lean();
    return docs.map(({ _id, ...doc }) => ({ ...doc, id: String(_id) }));
  }

  async proposal(shopId: string, id: string, session: ClientSession | null = null): Promise<CampaignProposal | undefined> {
    if (!this.proposals) return IN_MEMORY_SELLER_ACTION_PROPOSALS.find((item) => item.shopId === shopId && item.id === id);
    const doc = await this.proposals.findOne({ shopId, _id: id }).session(session).lean();
    if (!doc) return undefined;
    const { _id, ...rest } = doc;
    return { ...rest, id: String(_id) };
  }

  async insert(proposal: CampaignProposal, session: ClientSession | null) {
    if (this.proposals) {
      const { id, ...fields } = proposal;
      await this.proposals.create([{ _id: id, ...fields }], { session });
    } else IN_MEMORY_SELLER_ACTION_PROPOSALS.push(proposal);
  }

  async update(shopId: string, id: string, fields: Partial<CampaignProposal>, session: ClientSession | null) {
    if (this.proposals) await this.proposals.updateOne({ _id: id, shopId }, { $set: fields }, { session: session ?? undefined, runValidators: true });
    else Object.assign(IN_MEMORY_SELLER_ACTION_PROPOSALS.find((item) => item.id === id && item.shopId === shopId)!, fields, { updatedAt: new Date() });
  }

  async shopOrders(shopId: string, earliest: Date, session: ClientSession | null = null): Promise<CampaignOrder[]> {
    if (!this.orders) return IN_MEMORY_ORDERS.filter((order) => order.shopId === shopId
      && order.orderStatus !== 'CANCELLED' && order.createdAt >= earliest);
    return this.orders.find({
      shopId, createdAt: { $gte: earliest }, orderStatus: { $ne: 'CANCELLED' },
    }, 'createdAt items').session(session).lean<CampaignOrder[]>();
  }

  async shopReviews(shopId: string, earliest: Date, session: ClientSession | null = null): Promise<CampaignReview[]> {
    if (!this.reviews) return IN_MEMORY_REVIEWS.filter((review) => review.shopId === shopId
      && !review.isHiddenByAdmin && !review.aiSummary?.isSuspicious && review.createdAt >= earliest);
    const docs = await this.reviews.find({
      shopId, createdAt: { $gte: earliest }, isHiddenByAdmin: { $ne: true }, 'aiSummary.isSuspicious': { $ne: true },
    }).session(session).lean<Array<Omit<CampaignReview, 'id'> & { _id: string }>>();
    return docs.map(({ _id, ...doc }) => ({ ...doc, id: String(_id) }));
  }

  async autoReply(shopId: string, id: string, text: string, at: Date, session: ClientSession | null) {
    if (this.reviews) {
      const result = await this.reviews.updateOne({
        _id: id, shopId, rating: 5, 'sellerReply.publishedText': { $in: [null, ''] },
      }, { $set: { 'sellerReply.publishedText': text, 'sellerReply.repliedAt': at } }, { session: session ?? undefined });
      return result.modifiedCount > 0;
    }
    const review = IN_MEMORY_REVIEWS.find((item) => item.id === id && item.shopId === shopId && item.rating === 5);
    if (!review || review.sellerReply.publishedText) return false;
    review.sellerReply.publishedText = text;
    review.sellerReply.repliedAt = at;
    return true;
  }
}
