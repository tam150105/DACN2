import { createHash } from 'node:crypto';
import { createConnection, Types } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';

const id = (key: string) => new Types.ObjectId(createHash('sha256').update(`dacn2-cosmetics-demo-v1:${key}`).digest('hex').slice(0, 24));
const items = [
  { key: 'cleanser', name: 'Gel rửa mặt Daily Clean', type: 'cleanser', category: 'sua-rua-mat', categoryName: 'Sữa rửa mặt', price: 129000, skinTypes: ['normal','oily','combination'], concerns: ['acne'], shop: 'demo-nang-lip-studio' },
  { key: 'moisturizer-light', name: 'Gel dưỡng ẩm Light Care', type: 'moisturizer', category: 'duong-am', categoryName: 'Dưỡng ẩm', price: 189000, skinTypes: ['oily','combination'], concerns: ['dryness'], shop: 'demo-nang-lip-studio' },
  { key: 'moisturizer-cream', name: 'Kem dưỡng ẩm Soft Care', type: 'moisturizer', category: 'duong-am', categoryName: 'Dưỡng ẩm', price: 239000, skinTypes: ['dry','normal'], concerns: ['dryness','fine_lines'], shop: 'demo-petal-beauty' },
  { key: 'serum', name: 'Serum Smooth Daily', type: 'serum', category: 'serum', categoryName: 'Serum', price: 299000, skinTypes: ['normal','dry'], concerns: ['fine_lines'], shop: 'demo-petal-beauty' },
  { key: 'sunscreen', name: 'Kem chống nắng Daily Shield', type: 'sunscreen', category: 'chong-nang', categoryName: 'Chống nắng', price: 219000, skinTypes: ['normal','dry','oily','combination'], concerns: ['sun_protection'], shop: 'demo-petal-beauty' },
  { key: 'toner', name: 'Toner Simple Balance', type: 'toner', category: 'toner', categoryName: 'Toner', price: 159000, skinTypes: ['normal','combination'], concerns: ['dryness'], shop: 'demo-nang-lip-studio' },
];

async function main() {
  const connection = await createConnection(mongoUri(), { serverSelectionTimeoutMS: 5000, autoIndex: false }).asPromise();
  try {
    if (connection.name !== 'dacn2_demo') throw new Error('Chỉ được seed trong dacn2_demo.');
    const models = registerModels(connection), plan: { model: any; data: any }[] = [];
    const categoryIds = new Map<string, Types.ObjectId>();
    for (const item of items) {
      const shop = await models.Shop.findOne({ slug: item.shop, status: 'active' }).lean();
      if (!shop || !shop.name.startsWith('[DEMO]')) throw new Error('Cần chạy seed-marketplace trước; chỉ dùng shop DEMO.');
      if (!categoryIds.has(item.category)) {
        const category = await models.Category.findOne({ slug: item.category }).lean();
        if (category && (category.industry !== 'beauty' || !category.active)) throw new Error('Danh mục không phù hợp: ' + item.category);
        const categoryId = category?._id ?? id('category:' + item.category);
        categoryIds.set(item.category, categoryId);
        if (!category) plan.push({ model: models.Category, data: { _id: categoryId, name: item.categoryName, slug: item.category, industry: 'beauty', active: true } });
      }
      plan.push({ model: models.Product, data: {
        _id: id(item.key), shopId: shop._id, categoryId: categoryIds.get(item.category), industry: 'beauty',
        name: '[DEMO] ' + item.name, description: 'Sản phẩm hoàn toàn giả lập để thử bộ lọc và chatbot DACN2. Không phải sản phẩm thật, không dùng làm hướng dẫn chăm sóc da.',
        attributes: { brand: shop.name + ' (giả lập)' }, images: [], optionGroups: [],
        variants: [{ _id: id('sku:' + item.key), sku: 'DEMO-SKIN-' + item.key.toUpperCase(), options: {}, price: item.price, stock: 12, active: true }],
        cosmeticDetails: { productType: item.type, skinTypes: item.skinTypes, concerns: item.concerns,
          ingredientList: '', keyIngredients: [], benefits: ['Nhãn nhu cầu/loại da là dữ liệu minh họa cho bộ lọc, chưa phải công dụng đã kiểm chứng.'],
          usageInstructions: '', warnings: ['Dữ liệu giả lập, không sử dụng để quyết định dùng mỹ phẩm thật.', 'Chưa có bảng thành phần và hướng dẫn sử dụng thật.'],
          sourceType: 'demo', sourceLabel: 'Fixture nghiên cứu DACN2; không có tài liệu nhà sản xuất.' }, status: 'active',
      } });
    }
    for (const { model, data } of plan) {
      await new model(data).validate();
      const existing = await model.findById(data._id).lean();
      if (existing && ['name','slug','shopId'].some(k => data[k] !== undefined && String(data[k]) !== String(existing[k])))
        throw new Error('ID fixture bị trùng với dữ liệu khác.');
    }
    let inserted = 0;
    for (const { model, data } of plan) {
      const raw = new model(data).toObject(), now = new Date();
      const result = await model.collection.updateOne({ _id: data._id }, { $setOnInsert: { ...raw, createdAt: now, updatedAt: now, __v: 0 } }, { upsert: true });
      inserted += result.upsertedCount;
    }
    console.log(JSON.stringify({ database: connection.name, inserted, demoProductIds: items.map(item => String(id(item.key))) }));
  } finally { await connection.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Không seed được mỹ phẩm demo.'); process.exitCode = 1; });
