import { randomBytes, scryptSync } from 'node:crypto';
import { createConnection, Types } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';

// Chỉ là dữ liệu giả lập của dự án; không phải dữ liệu lấy từ Shopee.
const id = (suffix: string) => new Types.ObjectId(suffix.padStart(24, '0'));
async function main() {
  const connection = await createConnection(mongoUri(), { serverSelectionTimeoutMS: 5000, autoIndex: false }).asPromise();
  try {
    if (connection.name !== 'dacn2_demo') throw new Error('Seed chỉ được chạy trong database dacn2_demo.');
    const m = registerModels(connection);
    const salt = randomBytes(16).toString('hex');
    const hash = `scrypt:${salt}:${scryptSync(randomBytes(32), salt, 64).toString('hex')}`;
    const fixtures = [
      [m.User, { _id: id('1'), email: 'seller@example.invalid', displayName: 'Người bán demo', passwordHash: hash, roles: ['buyer', 'seller'] }],
      [m.User, { _id: id('2'), email: 'buyer@example.invalid', displayName: 'Người mua demo', passwordHash: hash, roles: ['buyer'] }],
      [m.Shop, { _id: id('3'), ownerId: id('1'), name: 'Shop DACN2 Demo', slug: 'dacn2-demo' }],
      [m.Category, { _id: id('4'), name: 'Áo thun', slug: 'ao-thun', industry: 'fashion' }],
      [m.Category, { _id: id('5'), name: 'Son môi', slug: 'son-moi', industry: 'beauty' }],
      [m.Product, { _id: id('6'), shopId: id('3'), categoryId: id('4'), industry: 'fashion',
        name: '[DEMO] Áo thun cotton', description: 'Dữ liệu giả lập phục vụ kiểm thử.', status: 'active',
        attributes: { material: 'Cotton' }, optionGroups: [{ key: 'color', name: 'Màu', values: ['Đen', 'Trắng'] }, { key: 'size', name: 'Size', values: ['M', 'L'] }],
        variants: [
          { _id: id('61'), sku: 'DEMO-AO-DEN-M', options: { color: 'Đen', size: 'M' }, price: 120000, stock: 20 },
          { _id: id('62'), sku: 'DEMO-AO-TRANG-L', options: { color: 'Trắng', size: 'L' }, price: 125000, stock: 10 },
        ] }],
      [m.Product, { _id: id('7'), shopId: id('3'), categoryId: id('5'), industry: 'beauty',
        name: '[DEMO] Son môi', description: 'Dữ liệu giả lập phục vụ kiểm thử.', status: 'active',
        optionGroups: [{ key: 'color', name: 'Màu son', values: ['Đỏ đất', 'Hồng đất'] }],
        variants: [
          { _id: id('71'), sku: 'DEMO-SON-DO-DAT', options: { color: 'Đỏ đất' }, price: 150000, stock: 15 },
          { _id: id('72'), sku: 'DEMO-SON-HONG-DAT', options: { color: 'Hồng đất' }, price: 150000, stock: 12 },
        ] }],
      [m.Cart, { _id: id('8'), userId: id('2'), items: [] }],
      [m.Order, { _id: id('9'), orderNumber: 'DEMO-0001', buyerId: id('2'), shopId: id('3'),
        items: [{ _id: id('91'), productId: id('6'), variantId: id('61'), productName: '[DEMO] Áo thun cotton', sku: 'DEMO-AO-DEN-M', options: { color: 'Đen', size: 'M' }, unitPrice: 120000, quantity: 1, lineTotal: 120000 }],
        shippingAddress: { recipient: 'Người mua demo', phone: '0000000000', line: 'Địa chỉ giả lập', ward: 'Phường demo', province: 'Đà Nẵng' },
        subtotal: 120000, total: 120000, payment: { method: 'cod', status: 'paid', paidAt: new Date('2026-10-11T00:00:00Z') },
        status: 'completed', statusHistory: [{ status: 'completed', at: new Date('2026-10-11T00:00:00Z') }] }],
      [m.Review, { _id: id('a'), buyerId: id('2'), shopId: id('3'), productId: id('6'), variantId: id('61'), orderId: id('9'), orderItemId: id('91'),
        industry: 'fashion', rating: 4, text: 'Vải mềm, mặc hơi rộng nhưng giá hợp lý.', provenance: 'seed' }],
      [m.ReviewAnalysis, { _id: id('b'), reviewId: id('a'), reviewRevision: 1, industry: 'fashion',
        modelVersion: 'demo-pending-not-an-inference', status: 'pending', tokenCount: 0 }],
    ] as const;
    for (const [model, data] of fixtures) {
      // Validate document đầy đủ trước upsert vì update validators không chạy document middleware.
      const doc = new model(data);
      await doc.validate();
      const raw = doc.toObject();
      const now = new Date();
      const result = await model.collection.updateOne({ _id: raw._id }, {
        $setOnInsert: { ...raw, createdAt: now, updatedAt: now, __v: 0 },
      }, { upsert: true });
      console.log(`${model.collection.collectionName}: ${result.upsertedCount ? 'đã thêm demo' : 'đã có; giữ nguyên'}`);
    }
  } finally { await connection.close(); }
}
main().catch(() => { console.error('Seed không thành công. Chỉ dùng database dacn2_demo; kiểm tra MongoDB hoặc dữ liệu trùng.'); process.exitCode = 1; });
